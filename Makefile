.PHONY: setup dev start stop test typecheck build e2e check
setup:
	./scripts/setup.sh
dev:
	./scripts/dev.sh
start:
	./scripts/start.sh
stop:
	./scripts/stop.sh
test:
	uv run pytest -q
typecheck:
	npm --prefix frontend run typecheck
build:
	npm --prefix frontend run build
e2e:
	PLAYWRIGHT_CHROMIUM="$$PLAYWRIGHT_CHROMIUM" npm --prefix frontend run test:e2e
check:
	uv run python scripts/check_repo.py
