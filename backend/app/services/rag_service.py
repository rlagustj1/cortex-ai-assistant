"""
RAG (Retrieval-Augmented Generation) Service
- ChromaDB 기반 벡터 데이터베이스 관리
- 텍스트 임베딩 및 유사도 검색
"""
import os
import hashlib
from typing import Optional
from openai import AsyncOpenAI
from app.core.config import settings

import chromadb
import tiktoken

# --- Global State ---
_chroma_client: Optional[chromadb.PersistentClient] = None
_collection: Optional[chromadb.Collection] = None
_openai_client: Optional[AsyncOpenAI] = None

COLLECTION_NAME = "cortex_knowledge"
CHUNK_SIZE = 500       # tokens per chunk
CHUNK_OVERLAP = 50     # token overlap between chunks


def init_chroma():
    """ChromaDB 클라이언트 및 컬렉션 초기화"""
    global _chroma_client, _collection, _openai_client

    os.makedirs(settings.CHROMA_DB_DIR, exist_ok=True)

    _chroma_client = chromadb.PersistentClient(path=settings.CHROMA_DB_DIR)
    _collection = _chroma_client.get_or_create_collection(
        name=COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"},
    )
    _openai_client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

    print(f"[RAG] ChromaDB initialized at {settings.CHROMA_DB_DIR}")
    print(f"[RAG] Collection '{COLLECTION_NAME}' loaded with {_collection.count()} documents")


def _get_collection() -> chromadb.Collection:
    """컬렉션 반환 (초기화 안 된 경우 자동 초기화)"""
    if _collection is None:
        init_chroma()
    return _collection


def _get_openai_client() -> AsyncOpenAI:
    """OpenAI 클라이언트 반환"""
    global _openai_client
    if _openai_client is None:
        _openai_client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    return _openai_client


# ──────────────────────────────────────────────
#  텍스트 청크 분할
# ──────────────────────────────────────────────

def _split_text_into_chunks(text: str) -> list[str]:
    """텍스트를 토큰 기준으로 청크로 분할 (오버랩 포함)"""
    enc = tiktoken.get_encoding("cl100k_base")
    tokens = enc.encode(text)

    if len(tokens) <= CHUNK_SIZE:
        return [text]

    chunks = []
    start = 0
    while start < len(tokens):
        end = min(start + CHUNK_SIZE, len(tokens))
        chunk_tokens = tokens[start:end]
        chunk_text = enc.decode(chunk_tokens)
        chunks.append(chunk_text)
        start += CHUNK_SIZE - CHUNK_OVERLAP

    return chunks


# ──────────────────────────────────────────────
#  임베딩
# ──────────────────────────────────────────────

async def embed_text(text: str) -> list[float]:
    """OpenAI Embedding API를 사용하여 텍스트 벡터 생성"""
    client = _get_openai_client()
    response = await client.embeddings.create(
        model=settings.EMBEDDING_MODEL,
        input=text,
    )
    return response.data[0].embedding


async def embed_texts(texts: list[str]) -> list[list[float]]:
    """여러 텍스트를 한 번에 임베딩 (배치)"""
    if not texts:
        return []
    client = _get_openai_client()
    response = await client.embeddings.create(
        model=settings.EMBEDDING_MODEL,
        input=texts,
    )
    return [item.embedding for item in response.data]


# ──────────────────────────────────────────────
#  문서 추가 / 삭제 / 검색
# ──────────────────────────────────────────────

async def add_document(
    doc_id: str,
    text: str,
    metadata: dict,
) -> int:
    """
    텍스트를 청크로 분할 → 임베딩 → ChromaDB 저장
    Returns: 저장된 청크 수
    """
    collection = _get_collection()

    # 기존 동일 doc_id의 청크 삭제 (업데이트 지원)
    await delete_document(doc_id)

    chunks = _split_text_into_chunks(text)
    if not chunks:
        return 0

    # 배치 임베딩
    embeddings = await embed_texts(chunks)

    # ChromaDB에 저장
    ids = []
    documents = []
    metadatas = []
    for i, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
        chunk_id = f"{doc_id}_chunk_{i}"
        ids.append(chunk_id)
        documents.append(chunk)
        metadatas.append({
            **metadata,
            "doc_id": doc_id,
            "chunk_index": i,
            "total_chunks": len(chunks),
        })

    collection.add(
        ids=ids,
        documents=documents,
        embeddings=embeddings,
        metadatas=metadatas,
    )

    return len(chunks)


async def search_similar(query: str, top_k: int = None) -> list[dict]:
    """
    쿼리 텍스트와 유사한 문서 청크를 검색
    Returns: [{"text": ..., "title": ..., "source_type": ..., "source_id": ..., "score": ...}]
    """
    if top_k is None:
        top_k = settings.RAG_TOP_K

    collection = _get_collection()

    if collection.count() == 0:
        return []

    query_embedding = await embed_text(query)

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=min(top_k, collection.count()),
        include=["documents", "metadatas", "distances"],
    )

    items = []
    if results and results["documents"] and results["documents"][0]:
        for doc, meta, dist in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0],
        ):
            items.append({
                "text": doc,
                "title": meta.get("title", ""),
                "source_type": meta.get("source_type", ""),
                "source_id": meta.get("source_id", ""),
                "doc_id": meta.get("doc_id", ""),
                "score": round(1 - dist, 4),  # cosine distance → similarity
            })

    return items


async def delete_document(doc_id: str):
    """특정 doc_id에 해당하는 모든 청크를 삭제"""
    collection = _get_collection()

    try:
        existing = collection.get(where={"doc_id": doc_id})
        if existing and existing["ids"]:
            collection.delete(ids=existing["ids"])
    except Exception:
        # doc_id 필터가 비어있으면 무시
        pass


async def update_document_metadata(doc_id: str, new_metadata: dict):
    """특정 doc_id에 해당하는 모든 청크의 메타데이터를 업데이트"""
    collection = _get_collection()
    
    try:
        existing = collection.get(where={"doc_id": doc_id}, include=["metadatas"])
        if existing and existing["ids"] and existing["metadatas"]:
            updated_metadatas = []
            for meta in existing["metadatas"]:
                # 기존 메타데이터에 새로운 메타데이터를 덮어씌움
                updated_metadatas.append({**meta, **new_metadata})
            
            collection.update(
                ids=existing["ids"],
                metadatas=updated_metadatas
            )
            print(f"[RAG] Document {doc_id} metadata updated")
    except Exception as e:
        print(f"[RAG] Document metadata update failed: {e}")


def get_all_documents() -> list[dict]:
    """저장된 전체 문서 메타데이터 목록 (중복 doc_id 제거)"""
    collection = _get_collection()

    if collection.count() == 0:
        return []

    all_data = collection.get(include=["metadatas"])

    # doc_id 기준으로 그룹핑
    doc_map: dict[str, dict] = {}
    for meta in all_data["metadatas"]:
        did = meta.get("doc_id", "")
        if did and did not in doc_map:
            doc_map[did] = {
                "doc_id": did,
                "title": meta.get("title", ""),
                "source_type": meta.get("source_type", ""),
                "source_id": meta.get("source_id", ""),
                "chunk_count": meta.get("total_chunks", 1),
            }

    return list(doc_map.values())


def generate_doc_id(source_type: str, source_id: int) -> str:
    """소스 타입과 ID로 고유한 doc_id 생성"""
    return f"{source_type}_{source_id}"
