# Instructions

### To run this project in the normal way, you can just execute the following

cd Teiko

python3 load_data.py            # create sqlite database if it doesn't already exist

python3 generate_data.py        # (re)generate json data from the DB queries

python3 -m http.server 8000     # then open http://localhost:8000

### Otherwise from the root folder, you can just use the Makefile

make setup          # if there were any real requirements it would install them

make pipeline       # runs both load and generate data

make dashboard      # then open http://localhost:8000

# Dashboard Link: https://rwalsh7231.github.io/Teiko/



# What is this?

A technical assessment for the company Teiko, the purpose of the site is to display the results of several queries from a sqlite database in an interactive dashboard.

Part 2 represents a searchable table which contains essentials about cell populations

Part 3 is an interactive graphical output which shows the frequencies of cell populations between responders and non-responders. It has functionality to highlight relevant data points, indicating that responders differ in some way.

Part 4 is a filtering system, similar to Part 2, but allowing the user to filter out projects, responses, and the Sex of the subject.

The last part, the Additonal Metrics, while not a requirement, is a representation of any additional metrics that need to be seen across the data. We can see metrics like Mean, Median, Standard Deviations, and so on while filtering out all but essential data. This is important to answer the final question of the assessment.