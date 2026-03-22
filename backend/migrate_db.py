import sqlite3
import os

db_path = os.path.join("f:\\aiasisit", "backend", "cortex.db")
print("Database path:", db_path)
conn = sqlite3.connect(db_path)
cursor = conn.cursor()
try:
    cursor.execute("ALTER TABLE recordings ADD COLUMN material_text TEXT DEFAULT ''")
    conn.commit()
    print("Column added successfully.")
except sqlite3.OperationalError as e:
    print("Error:", e)
conn.close()
