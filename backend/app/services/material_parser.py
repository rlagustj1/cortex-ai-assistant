import fitz  # PyMuPDF
from pptx import Presentation
import base64
import io
from openai import AsyncOpenAI
import mimetypes

async def extract_text_from_material(file_bytes: bytes, filename: str, ai_client: AsyncOpenAI) -> str:
    """Extracts text from PDF, PPTX, or Image files."""
    ext = filename.split('.')[-1].lower()
    
    # PDF Parsing
    if ext == 'pdf':
        text = ""
        try:
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            for page in doc:
                text += page.get_text() + "\n"
        except Exception as e:
            print(f"Failed to parse PDF: {e}")
        return text.strip()
        
    # PPTX Parsing
    elif ext in ['pptx', 'ppt']:
        text = ""
        try:
            with io.BytesIO(file_bytes) as f:
                prs = Presentation(f)
                for slide in prs.slides:
                    for shape in slide.shapes:
                        if hasattr(shape, "text"):
                            text += shape.text + "\n"
        except Exception as e:
            print(f"Failed to parse PPTX: {e}")
        return text.strip()
        
    # Image Parsing via OpenAI Vision
    elif ext in ['jpg', 'jpeg', 'png', 'webp']:
        base64_image = base64.b64encode(file_bytes).decode('utf-8')
        mime_type = mimetypes.guess_type(filename)[0] or "image/jpeg"
        
        try:
            response = await ai_client.chat.completions.create(
                model="gpt-4o",
                messages=[
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": "이 이미지에 적힌 모든 텍스트(판서, 인쇄물 등)를 빠짐없이 추출해주고, 구조화된 내용이라면 그 구조도 최대한 유지해서 텍스트로 옮겨줘. 이미지에 포함된 그림이나 표의 경우 그 의미를 간략하게 글로 풀어서 묘사해줘."},
                            {
                                "type": "image_url",
                                "image_url": {
                                    "url": f"data:{mime_type};base64,{base64_image}"
                                }
                            }
                        ]
                    }
                ],
                max_tokens=2000
            )
            return response.choices[0].message.content.strip()
        except Exception as e:
            print(f"Failed to parse image via Vision API: {e}")
            return ""
            
    else:
        # Unsupported file types
        return ""
