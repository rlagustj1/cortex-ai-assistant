import os
from app.core.config import settings
from openai import AsyncOpenAI

client = AsyncOpenAI(api_key=settings.OPENAI_API_KEY)


async def transcribe_with_local_whisper(file_path: str, prompt: str = None) -> list:
    """OpenAI Whisper API를 사용하여 음성을 텍스트로 변환하고 타임스탬프 포함된 리스트 반환"""
    
    file_size = os.path.getsize(file_path)
    print(f"[Whisper API] Transcribing: {os.path.basename(file_path)} ({file_size / 1024 / 1024:.1f} MB)")
    
    # OpenAI Whisper API는 최대 25MB 파일을 지원
    if file_size > 25 * 1024 * 1024:
        # 큰 파일은 청크로 나누어 처리
        return await _transcribe_large_file(file_path, prompt)
    
    with open(file_path, "rb") as audio_file:
        transcript = await client.audio.transcriptions.create(
            model="whisper-1",
            file=audio_file,
            language="ko",
            response_format="verbose_json",
            timestamp_granularities=["segment"],
            prompt=prompt or "이것은 수업 강의 녹음입니다.",
        )
    
    results = []
    if hasattr(transcript, 'segments') and transcript.segments:
        for seg in transcript.segments:
            results.append({
                "start": round(seg['start'] if isinstance(seg, dict) else seg.start, 2),
                "end": round(seg['end'] if isinstance(seg, dict) else seg.end, 2),
                "text": (seg['text'] if isinstance(seg, dict) else seg.text).strip()
            })
    else:
        # segment 정보가 없으면 전체 텍스트로 반환
        results.append({
            "start": -1,
            "end": -1,
            "text": transcript.text.strip()
        })
    
    print(f"[Whisper API] Transcription complete: {len(results)} segments")
    return results


async def _transcribe_large_file(file_path: str, prompt: str = None) -> list:
    """25MB 이상의 파일을 처리하기 위해 pydub으로 분할"""
    try:
        from pydub import AudioSegment
    except ImportError:
        # pydub이 없으면 전체 파일 그대로 시도 (API가 알아서 잘라줄 수도 있음)
        print("[Whisper API] Warning: pydub not installed, trying full file...")
        with open(file_path, "rb") as audio_file:
            transcript = await client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                language="ko",
                response_format="verbose_json",
                timestamp_granularities=["segment"],
                prompt=prompt or "이것은 수업 강의 녹음입니다.",
            )
        results = []
        if hasattr(transcript, 'segments') and transcript.segments:
            for seg in transcript.segments:
                results.append({
                    "start": round(seg['start'] if isinstance(seg, dict) else seg.start, 2),
                    "end": round(seg['end'] if isinstance(seg, dict) else seg.end, 2),
                    "text": (seg['text'] if isinstance(seg, dict) else seg.text).strip()
                })
        else:
            results.append({"start": -1, "end": -1, "text": transcript.text.strip()})
        return results
    
    # 10분 단위로 분할
    audio = AudioSegment.from_file(file_path)
    chunk_ms = 10 * 60 * 1000  # 10분
    chunks = [audio[i:i + chunk_ms] for i in range(0, len(audio), chunk_ms)]
    
    all_results = []
    time_offset = 0.0
    
    for idx, chunk in enumerate(chunks):
        temp_path = file_path + f".chunk_{idx}.mp3"
        chunk.export(temp_path, format="mp3", bitrate="128k")
        
        try:
            with open(temp_path, "rb") as chunk_file:
                transcript = await client.audio.transcriptions.create(
                    model="whisper-1",
                    file=chunk_file,
                    language="ko",
                    response_format="verbose_json",
                    timestamp_granularities=["segment"],
                    prompt=prompt or "이것은 수업 강의 녹음입니다.",
                )
            
            if hasattr(transcript, 'segments') and transcript.segments:
                for seg in transcript.segments:
                    start = seg['start'] if isinstance(seg, dict) else seg.start
                    end = seg['end'] if isinstance(seg, dict) else seg.end
                    text = seg['text'] if isinstance(seg, dict) else seg.text
                    all_results.append({
                        "start": round(start + time_offset, 2),
                        "end": round(end + time_offset, 2),
                        "text": text.strip()
                    })
            else:
                all_results.append({
                    "start": round(time_offset, 2),
                    "end": round(time_offset + len(chunk) / 1000, 2),
                    "text": transcript.text.strip()
                })
        finally:
            if os.path.exists(temp_path):
                os.remove(temp_path)
        
        time_offset += len(chunk) / 1000
        print(f"[Whisper API] Chunk {idx + 1}/{len(chunks)} done")
    
    return all_results
