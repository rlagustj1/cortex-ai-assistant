try:
    import pydub
    print("pydub installed")
    from pydub.utils import which
    print(f"ffmpeg: {which('ffmpeg')}")
except ImportError:
    print("pydub NOT installed")
except Exception as e:
    print(f"Error: {e}")
