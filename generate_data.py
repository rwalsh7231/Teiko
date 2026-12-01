"""
Part 2: Data Display
Run the query in QUERY.txt against cell-count.db and write the results
to cell-data.json, which the dashboard (Dashboard.js) fetches and renders.

Also run COMPARISON_QUERY.txt and write the results to
cell-comparison.json, which the dashboard uses for the melanoma
miraclib responder vs. non-responder PBMC boxplot comparison.

Also run EARLY_TREATMENT_QUERY.txt and write the results to
cell-early.json, which the dashboard uses for the early treatment
analysis (melanoma miraclib PBMC samples at time 0), with project,
response, and sex filters.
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
