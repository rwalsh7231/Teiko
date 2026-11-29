"""
Part 2: Data Display
Run the query in QUERY.txt against cell-count.db and write the results
to cell-data.json, which the dashboard (Dashboard.js) fetches and renders.
"""

import json
import sqlite3

with open("QUERY.txt") as f:
    query = f.read()

db = sqlite3.connect("cell-count.db")
cursor = db.cursor()
cursor.execute(query)
columns = [description[0] for description in cursor.description]
rows = cursor.fetchall()
db.close()

with open("cell-data.json", "w") as f:
    json.dump({"columns": columns, "rows": rows}, f, separators=(",", ":"))

print(f"Wrote {len(rows)} rows to cell-data.json")
