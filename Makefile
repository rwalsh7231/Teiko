PYTHON ?= python3
PORT ?= 8000

.PHONY: setup pipeline dashboard

setup:
	@command -v $(PYTHON) >/dev/null 2>&1 || { echo "error: $(PYTHON) not found. Install Python 3."; exit 1; }
	@echo "Python: $$($(PYTHON) --version 2>&1)"
	@if [ -f requirements.txt ] && grep -qE '^[^#[:space:]]' requirements.txt; then \
		$(PYTHON) -m pip install -r requirements.txt; \
	else \
		echo "No third-party dependencies to install (stdlib only: sqlite3, csv, json)."; \
	fi

pipeline:
	@echo "==> Loading cell-count.csv into SQLite database..."
	@rm -f cell-count.db
	@$(PYTHON) load_data.py
	@echo "==> Running dashboard queries..."
	@$(PYTHON) generate_data.py
	@echo "==> Pipeline complete."

dashboard:
	@echo "Serving dashboard at http://localhost:$(PORT)"
	@$(PYTHON) -m http.server $(PORT)
