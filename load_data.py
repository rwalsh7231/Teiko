"""
Part 1: Data Management
Use the data provided in cell-count, make a database to hold the data

Here we initialize the database with a table and basic schema that will just hold the data
As per requirements, we load every row from the csv

We make use of sqlite3 to create our .db file and load the data, we use csv to easily access the data

The file is called load_data.py, located on root, creates a SQLite database in root, and is directly executable here.
"""

import sqlite3
import csv

database = sqlite3.connect("cell-count.db")

cursor = database.cursor()

# Drop any existing table so the script is safe to run repeatedly
cursor.execute("DROP TABLE IF EXISTS cellCounts")
cursor.execute("CREATE TABLE cellCounts (project TEXT, subject TEXT, condition TEXT, age INTEGER, sex TEXT, treatment TEXT, response TEXT, sample TEXT PRIMARY KEY, sample_type TEXT, time_from_treatment_start INTEGER, b_cell INTEGER, cd8_t_cell INTEGER, cd4_t_cell INTEGER, nk_cell INTEGER, monocyte INTEGER)")

with open("cell-count.csv", mode="r") as file:
    reader = csv.reader(file)

    header = next(reader)

    cursor.executemany("INSERT INTO cellCounts (project, subject, condition, age, sex, treatment, response, sample, sample_type, time_from_treatment_start, b_cell, cd8_t_cell, cd4_t_cell, nk_cell, monocyte) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", (reader))

database.commit()
database.close()