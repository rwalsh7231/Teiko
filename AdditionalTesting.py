import sqlite3

database = sqlite3.connect("cell-count.db")

cursor = database.cursor()

cursor.execute("Select avg(b_cell) from cellCounts where sex='M' and condition='melanoma' and time_from_treatment_start=0")

print(cursor.fetchall())

database.close()