# Instructions

### To run this project in the normal way, you can just execute the following
cd /var/home/rw/Desktop/Code/Teiko/Teiko
python3 generate_data.py        # (re)generate cell-data.json from the DB
python3 -m http.server 8000     # then open http://localhost:8000

### Otherwise from the root folder, you can just use the Makefile
make setup
make pipeline
make dashboard      # then open http://localhost:8000

# Dashboard Link: https://rwalsh7231.github.io/Teiko/