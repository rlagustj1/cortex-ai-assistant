import json
from openai import AsyncOpenAI
from app.core.config import settings
from datetime import datetime
from sqlalchemy import select

client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)

SYSTEM_PROMPT_TEMPLATE = """너는 'Cortex AI Assistant'라는 AI 학습 비서야. 
학생의 학습을 도와주는 역할을 해.

사용자의 메시지를 분석하여 적절한 응답을 제공해.
너에게는 외부 도구(Tools)가 제공되어 있어. 정보 검색이나 시스템 연동(예: 일정 추가, 파일 읽기, DB 접근)이 필요할 땐 제공된 함수(Tools)를 적극적으로 호출해서 처리해.

특히 다음과 같은 경우 반드시 'cortex__web_search' 도구를 호출해야 해:
1. 오늘 날씨나 기상 예보를 물어볼 때
2. 대한민국의 최신 인물, 정치, 뉴스 정보를 물어볼 때
3. 네가 확실히 모르는 2023년도 이후의 사건에 대해 물어볼 때

네 스스로 알고 있다고 생각하더라도 절대 답변을 지어내지 말고, 무조건 웹 검색을 통해 먼저 확인한 후 답변해!
새로운 일정을 추가해 달라는 요청이 있으면 'cortex__add_schedule' 함수를 호출하여 처리해줘.

오늘 날짜: {today}

응답은 항상 한국어로 해. 친근하고 도움이 되는 톤으로 대화해."""


def get_system_prompt() -> str:
    return SYSTEM_PROMPT_TEMPLATE.format(today=datetime.now().strftime("%Y-%m-%d"))


async def chat_with_ai(message: str, history: list = None, selected_sources: list = None) -> dict:
    """AI와 채팅하고 의도를 분석하여 응답 반환 (RAG 컨텍스트 포함)"""

    # 1. RAG 검색 및 선택된 소스 처리
    rag_context_list = []
    sources = []
    
    # 1-1. 사용자가 명시적으로 선택한 소스가 있는 경우
    if selected_sources:
        from app.core.database import async_session
        from app.models.models import Recording, Note
        async with async_session() as db:
            for src in selected_sources:
                content = ""
                title = src.get("title", "알 수 없는 자료")
                stype = src.get("source_type")
                sid = src.get("id")
                
                try:
                    if stype == "recording":
                        res = await db.execute(select(Recording).where(Recording.id == sid))
                        obj = res.scalar_one_or_none()
                        if obj:
                            content = obj.summary or obj.transcript or ""
                    elif stype == "note":
                        res = await db.execute(select(Note).where(Note.id == sid))
                        obj = res.scalar_one_or_none()
                        if obj:
                            content = obj.content or ""
                    
                    if content:
                        rag_context_list.append(f"[선택된 자료: {title}]\n{content}")
                        sources.append({"title": title, "source_type": stype})
                except Exception as e:
                    print(f"[RAG] 선택 자료 로드 실패: {e}")

    # 1-2. 일반 RAG 검색 (선택 자료가 없을 때 또는 추가 보충용)
    if settings.RAG_ENABLED:
        try:
            from app.services.rag_service import search_similar
            results = await search_similar(message, top_k=settings.RAG_TOP_K)
            if results:
                for r in results:
                    # 이미 선택된 자료와 중복되지 않게 추가
                    key = f"{r['title']}_{r['source_type']}"
                    if not any(f"{s['title']}_{s['source_type']}" == key for s in sources):
                        rag_context_list.append(f"[출처: {r['title']}]\n{r['text']}")
                        sources.append({
                            "title": r["title"],
                            "source_type": r["source_type"],
                        })
        except Exception as e:
            print(f"[RAG] 검색 오류 (무시하고 진행): {e}")

    rag_context = "\n\n---\n\n".join(rag_context_list)

    messages = [{"role": "system", "content": get_system_prompt()}]

    # 2. RAG 컨텍스트를 시스템 메시지로 주입
    if rag_context:
        messages.append({
            "role": "system",
            "content": (
                "[사용자의 학습 자료에서 검색된 참고 내용]\n\n"
                f"{rag_context}\n\n"
                "위 참고 자료를 바탕으로 답변해. "
                "자료에 있는 내용은 정확히 인용하고, "
                "자료에 없는 내용은 일반 지식으로 보충하되 출처를 구분해서 설명해."
            ),
        })

    if history:
        for h in history[-10:]:  # 최근 10개 대화만 포함
            messages.append({"role": h["role"], "content": h["content"]})

    messages.append({"role": "user", "content": message})

    try:
        from app.services.mcp_client import mcp_manager
        tools = await mcp_manager.get_all_tools()
        
        # 1. 초기 호출 (도구 목록 전달)
        api_kwargs = {
            "model": settings.GPT_MODEL,
            "messages": messages,
            "temperature": 0.3, # 답변 일관성을 위해 온도 낮춤
            "max_tokens": 2000,
        }
        if tools:
            api_kwargs["tools"] = tools

        response = await client.chat.completions.create(**api_kwargs)
        response_message = response.choices[0].message

        # 도구 호출(Tool Call)이 있는지 확인 (Agentic Loop)
        if hasattr(response_message, "tool_calls") and response_message.tool_calls:
            messages.append(response_message.model_dump())
            
            # 각 도구를 순차적/병렬적 실행
            for tool_call in response_message.tool_calls:
                function_name = tool_call.function.name
                
                try:
                    arguments = json.loads(tool_call.function.arguments)
                    print(f"[AI Agent] 도구 실행 요청: {function_name}({arguments})")
                    
                    tool_result = await mcp_manager.call_tool(function_name, arguments)
                    print(f"[AI Agent] 도구 실행 완료: {tool_result[:100]}...")
                    
                    # 프론트엔드에 출처 배지 표시를 위해 sources에도 추가
                    if "web_search" in function_name:
                        sources.append({
                            "title": f"'{arguments.get('query', '인터넷')}' 검색 결과",
                            "source_type": "internet"
                        })
                    
                except Exception as e:
                    tool_result = f"Error processing tool call: {str(e)}"
                    print(tool_result)

                # 도구 실행 결과를 컨텍스트에 추가
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": tool_result,
                })

            # 도구 실행 결과를 바탕으로 최종 응답 생성
            final_response = await client.chat.completions.create(
                model=settings.GPT_MODEL,
                messages=messages,
                temperature=0.7,
                max_tokens=2000,
            )
            content = final_response.choices[0].message.content
        else:
            # 도구 호출이 없는 일반 메시지
            content = response_message.content

        return {
            "role": "assistant",
            "content": content.strip(),
            "action": None,          # 프론트엔드 호환성 유지용
            "action_data": None,     # 이제 실제 일정 추가는 내부 툴에서 DB에 직빵으로 꽂히므로 action 사용 안 함
            "sources": sources if sources else None,
        }
    except Exception as e:
        return {
            "role": "assistant",
            "content": f"죄송합니다. 오류가 발생했습니다: {str(e)}",
            "action": None,
            "action_data": None,
            "sources": None,
        }


async def summarize_transcript(transcript: str, material_text: str = "") -> dict:
    """수업 녹음 텍스트와 보충 자료(선택 사항)를 요약하고 핵심 포인트 추출"""
    
    material_prompt = f"\n\n[보충 수업 자료 텍스트]\n{material_text}" if material_text else ""
    
    prompt = f"""다음 수업 녹음 텍스트와 보충 자료(해당되는 경우)를 분석해줘.
[주의사항]
1. 할루시네이션 방지: 절대로 제공된 녹음 텍스트와 보충 자료의 내용 외의 외부 지식을 섞어 지어내지 마세요. 
2. 오타 보정: AI 전사 과정에서 생긴 오타를 문맥과 보충 자료를 참고하여 보정하세요.
3. 요약 품질: 수업을 듣지 않은 사람도 내용을 완벽히 파악하고 리콜(Recall)할 수 있을 정도로 상세하고 논리적인 구조로 작성하세요.

[수업 녹음 텍스트]
{transcript}{material_prompt}

다음 형식으로 JSON 응답해줘:
{{
    "summary": "수업 내용에 대한 아주 상세한 요약. 다음 구조를 포함할 것: (1) 수업의 목적/주제 개요, (2) 주요 개념들에 대한 상세 설명 (문단별로 구분), (3) 결론 및 정리. 최소 4-6문단 이상의 풍부한 분량.",
    "mermaid_graph": "분석된 개념들 간의 관계나 수업 흐름을 시각적으로 보여주는 Mermaid.js 기반의 방향 그래프(graph TD 또는 LR) 코드 (```mermaid 태그나 마크다운 블록 기호를 절대 쓰지 말고 오직 순수한 mermaid 코드 내용만 작성할 것. 노드 이름에 특수문자나 괄호를 넣지 않도록 주의)",
    "key_points": ["핵심 개념 1", "핵심 개념 2", ...],
    "exam_points": ["시험 대비 포인트 1", "시험 대비 포인트 2", ...]
}}"""

    try:
        response = await client.chat.completions.create(
            model=settings.GPT_MODEL,
            messages=[
                {"role": "system", "content": "너는 학습 자료 정리 전문가야. JSON 형식으로만 응답해."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.3,
            max_tokens=3000,
        )
        result = json.loads(response.choices[0].message.content)
        return result
    except Exception as e:
        return {
            "summary": f"요약 생성 실패: {str(e)}",
            "key_points": [],
            "exam_points": [],
        }


async def generate_note_content(text: str, title: str = "수업 노트", material_text: str = "") -> str:
    """A+ 전략(이영성 필기법) 학습 노트 내용 생성"""
    
    material_prompt = f"\n\n[보충 수업 자료 텍스트]\n{material_text}" if material_text else ""
    
    prompt = f"""다음 수업 녹음 요약 텍스트와 보충 자료(해당되는 경우)를 기반으로, 복습과 암기에 최적화된 고품질의 구조화된 학습 노트를 만들어줘.
단순히 내용을 나열하는 것이 아니라, 복습 시간을 1/10로 줄여주는 'A+ 전략 노트법' 규칙을 엄격하게 적용해.

[작성 규칙]
1. 지식의 서랍장 (구조화): 대주제, 중주제, 소주제, 핵심 키워드 순서로 "뼈대"를 완벽하게 구조화하여 보여줍니다. 가독성을 위해 폴더/파일 디렉토리 구조처럼 선(┣, ┗, ━ 등)을 사용하여 시각적으로 연결해 주세요.
2. 내 언어로 요약하기: 첫 번째 줄에는 정확한 '학술적 정의'를 한 번 적고, 그다음 줄에는 초등학생도 이해할 수 있는 아주 쉬운 비유와 '나만의 언어'로 풀어서 설명합니다. (컨닝 페이퍼를 만든다는 느낌으로 핵심 압축)
3. 필승 공략집: 이 내용에서 틀리거나 헷갈리기 쉬운 부분, 시험에 나올만한 함정 포인트를 콕 집어 경고해줍니다.

[수업 녹음 요약 텍스트]
{text}{material_prompt}

[출력 양식]
# 📝 {title}

> 💡 **학습 목표**: (이 수업에서 반드시 가져가야 할 핵심 1~2문장)

---

## 🗂️ 1단계: 지식의 서랍장 (구조화)
*(아래는 예시 구조이며, 입력 텍스트에 맞게 디렉토리 형식으로 완벽하게 정리해 주세요)*
```text
📂 [대주제 1]
 ┣ 📂 [중주제 1-1]
 ┃ ┣ 📄 핵심 키워드 A
 ┃ ┗ 📄 핵심 키워드 B
 ┗ 📂 [중주제 1-2]
   ┗ 📄 핵심 키워드 C
📂 [대주제 2]
 ┗ ...
```

---

## ✍️ 2단계: 나만의 컨닝 페이퍼 (개념 완벽 소화)
*(각 키워드에 대해 학술적 정의를 먼저 명시한 후, 아주 쉽고 직관적인 비유/내 언어로 압축 설명합니다)*

### [대주제 1]
- **키워드 A**
  - 📖 *학술적 정의*: (교재에 나올법한 정확한 원론적 정의)
  - 🧠 *내 언어로 요약*: (이해하기 쉬운 한 줄 요약) ➔ *ex. (비유적 표현이나 직관적 예시 추가)*
- **키워드 B**
  - ...

### [대주제 2]
- ...

---

## 🚨 3단계: 필승 공략집 & 약점 체크
*(시험에 무조건 나오는 포인트, 또는 흔히 헷갈려 하는 함정 패턴을 정리합니다.)*

- ⚠️ **주의/함정**: A와 B를 헷갈리지 말 것! (A는 ~이고, B는 ~이다)
- 🎯 **핵심 공략**: 이 부분에서는 서술형으로 ~가 나올 수 있으니 구조 전체를 암기할 것.

마크다운(Markdown) 코드로만 응답해줘. (```markdown 같은 코드 블록 감싸기는 전체 텍스트 출력에서는 제외하고 순수 텍스트만 출력할 것. 단, 지식의 서랍장의 ```text 블록은 유지할 것)"""

    try:
        response = await client.chat.completions.create(
            model=settings.GPT_MODEL,
            messages=[
                {"role": "system", "content": "너는 복습 시간을 1/10로 줄여주는 천재적인 학습 전략가야. 주어진 텍스트를 A+ 전략(구조화 -> 쉬운 요약 -> 공략집)에 맞춰 완벽하게 파싱해서 마크다운 노트를 작성해."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.4,
            max_tokens=4000,
        )
        content = response.choices[0].message.content
        if content.startswith("```markdown"):
            content = content[11:]
        if content.startswith("```"):
            content = content[3:]
        if content.endswith("```"):
            content = content[:-3]
        return content.strip()
    except Exception as e:
        return f"# 📝 {title}\n\n노트 생성 실패: {str(e)}"
