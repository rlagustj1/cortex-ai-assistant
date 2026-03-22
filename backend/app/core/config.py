import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    PROJECT_NAME: str = "Cortex AI Assistant"
    API_VERSION: str = "v1"

    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./cortex.db")

    # OpenAI
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "")
    GPT_MODEL: str = os.getenv("GPT_MODEL", "gpt-4o-mini")

    # Notion
    NOTION_API_KEY: str = os.getenv("NOTION_API_KEY", "")
    NOTION_DEFAULT_PARENT_PAGE_ID: str = os.getenv("NOTION_DEFAULT_PARENT_PAGE_ID", "")

    # CORS
    CORS_ORIGINS: list = ["*"]

    # Upload
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "./uploads")
    NOTES_DIR: str = os.getenv("NOTES_DIR", "./notes")

    # RAG
    CHROMA_DB_DIR: str = os.getenv("CHROMA_DB_DIR", "./chroma_data")
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "text-embedding-3-small")
    RAG_TOP_K: int = int(os.getenv("RAG_TOP_K", "5"))
    RAG_ENABLED: bool = os.getenv("RAG_ENABLED", "true").lower() == "true"


settings = Settings()
