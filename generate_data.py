"""
generate_data.py

An essential file that is used to run queries from the sqlite database and save them as json files to be easily readable by the dashboard.
"""

import json
import sqlite3


def run_query(db_path, query_path, json_path):
    with open(query_path) as f:
        query = f.read()

    db = sqlite3.connect(db_path)
    cursor = db.cursor()
    cursor.execute(query)
    columns = [description[0] for description in cursor.description]
    rows = cursor.fetchall()
    db.close()

    with open(json_path, "w") as f:
        json.dump({"columns": columns, "rows": rows}, f, separators=(",", ":"))

    print(f"Wrote {len(rows)} rows to {json_path}")


db_path = "cell-count.db"

run_query(db_path, "Queries/PART_2_QUERY.txt", "Data/cell-data.json")
run_query(db_path, "Queries/COMPARISON_QUERY.txt", "Data/cell-comparison.json")
run_query(db_path, "Queries/EARLY_TREATMENT_QUERY.txt", "Data/cell-early.json")
run_query(db_path, "Queries/METRICS_QUERY.txt", "Data/cell-metrics.json")
