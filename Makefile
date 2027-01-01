#################################################################################
# GLOBALS                                                                       #
#################################################################################

PYTHON_VERSION = 3.13

# Colors
GREEN  := \033[0;32m
YELLOW := \033[0;33m
BLUE   := \033[0;34m
RESET  := \033[0m

#################################################################################
# HELP                                                                          #
#################################################################################

.PHONY: help
help: ## Show this help message
	@echo "$(BLUE)Available commands:$(RESET)"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; \
		{printf "  $(GREEN)%-22s$(RESET) %s\n", $$1, $$2}'

#################################################################################
# COMMANDS                                                                      #
#################################################################################

.PHONY: create-environment
create-environment: ## Set up Python environment using uv
	uv venv --python $(PYTHON_VERSION)

.PHONY: install-requirements
install-requirements: ## Install dependencies
	uv sync --extra dev --extra docs
	uv lock
	pre-commit install --hook-type commit-msg --hook-type pre-push

.PHONY: lint
lint: ## Lint using ruff (use `make format` to do formatting)
	uv run ruff format --check
	uv run ruff check

.PHONY: format
format: ## Format source code with ruff
	uv run ruff check --fix
	uv run ruff format

.PHONY: test
test: ## Run unit tests
	uv run pytest

.PHONY: clean
clean: ## Delete all compiled Python files
	find . -type f -name "*.py[co]" -delete
	find . -type d -name "__pycache__" -delete

########## Application web ##########

.PHONY: web-install
web-install: ## Install web dependencies
	npm --prefix web ci

.PHONY: db-start
db-start: ## Start the local Supabase (needs Docker)
	npx supabase start

.PHONY: dev
dev: ## Run the web app locally
	npm --prefix web run dev

.PHONY: map
map: ## Generate the Le Crestet base map in maps/crestet
	uv run boussole map --lat 45.0143 --lon 4.6520 --title "Le Crestet" --out maps/crestet

.PHONY: demo
demo: ## Create a local admin account and a test race
	npm --prefix web run demo

.PHONY: test-web
test-web: ## Unit, database and browser tests (needs the local Supabase)
	npm --prefix web test
	npm --prefix web run test:db
	npm --prefix web run e2e

.PHONY: docs
docs: ## Serve project docs locally
	uv run mkdocs serve -a localhost:8001 -w src/
