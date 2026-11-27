# TaskFlow developer commands. Run `make` to list them.

COMPOSE := docker compose
BRANCH  := main
# Explicit refspec so origin/main updates even in clones without a default fetch config.
FETCH   := git fetch --prune origin +refs/heads/$(BRANCH):refs/remotes/origin/$(BRANCH)
export GIT_SHA := $(shell git rev-parse --short HEAD 2>/dev/null || echo unknown)

.DEFAULT_GOAL := help
.PHONY: help update sync up down restart logs ps status reset-db

help: ## List the available commands
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  make %-10s %s\n", $$1, $$2}'

update: sync ## Pull the latest main and run it (the one command after every change)
	@$(MAKE) --no-print-directory up

sync: ## Make this checkout match origin/main exactly (refuses if you have local edits)
	@if [ -n "$$(git status --porcelain)" ]; then \
		echo "You have uncommitted changes; commit or stash them first:"; git status --short; exit 1; \
	fi
	$(FETCH)
	git checkout -q $(BRANCH)
	git reset -q --hard origin/$(BRANCH)
	@echo "Checked out $$(git log --oneline -1)"

up: ## Build images from the current checkout and (re)start the stack
	@# A dropped connection to Docker's builder ("rpc error ... EOF") is usually
	@# transient, so retry once before giving up.
	@$(COMPOSE) up --build --detach --remove-orphans || { \
		echo "Build failed; retrying once in 5s..."; sleep 5; \
		$(COMPOSE) up --build --detach --remove-orphans || { \
			echo "Still failing. Restart Docker Desktop, then run: make up"; exit 1; }; }
	@$(MAKE) --no-print-directory status

down: ## Stop the stack (data is kept)
	$(COMPOSE) down --remove-orphans

restart: down up ## Stop and start again

logs: ## Follow the logs of every service
	$(COMPOSE) logs --follow --tail=100

ps: ## Show container state and health
	$(COMPOSE) ps

status: ## Show which commit is running versus checked out and on GitHub
	@$(FETCH) -q 2>/dev/null || true
	@echo "GitHub   origin/$(BRANCH): $$(git rev-parse --short origin/$(BRANCH) 2>/dev/null)"
	@echo "Checkout HEAD:        $$(git rev-parse --short HEAD)"
	@for svc in api web; do \
		id=$$($(COMPOSE) ps -q $$svc 2>/dev/null); \
		rev=$$([ -n "$$id" ] && docker inspect -f '{{ index .Config.Labels "org.opencontainers.image.revision" }}' $$id || echo "not running"); \
		printf "Running  %-13s %s\n" "$$svc:" "$$rev"; \
	done

reset-db: ## Delete the database volume and start fresh with demo data
	$(COMPOSE) down --volumes --remove-orphans
	$(COMPOSE) up --build --detach
