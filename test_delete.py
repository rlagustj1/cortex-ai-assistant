import requests

# Assuming there is a recording with ID 1 or something. 
# But wait, I don't know the IDs.
# I'll list them first.

API_BASE = "http://localhost:8000"

def test_delete():
    # 1. Get recordings
    r = requests.get(f"{API_BASE}/api/recordings")
    recordings = r.json()
    if not recordings:
        print("No recordings to delete.")
        return
    
    first_id = recordings[0]['id']
    print(f"Attempting to delete recording ID: {first_id}")
    
    # 2. Delete
    r_del = requests.delete(f"{API_BASE}/api/recordings/{first_id}")
    print(f"Status Code: {r_del.status_code}")
    print(f"Response: {r_del.json()}")

if __name__ == "__main__":
    try:
        test_delete()
    except Exception as e:
        print(f"Error: {e}")
