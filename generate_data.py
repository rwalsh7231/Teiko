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

run_query(db_path, "PART_2_QUERY.txt", "cell-data.json")
run_query(db_path, "COMPARISON_QUERY.txt", "cell-comparison.json")
run_query(db_path, "EARLY_TREATMENT_QUERY.txt", "cell-early.json")
run_query(db_path, "METRICS_QUERY.txt", "cell-metrics.json")
