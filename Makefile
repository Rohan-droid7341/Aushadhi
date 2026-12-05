# Owner: Shared — Anjali (P1 / developer tooling)
.PHONY: setup dev api db test check contracts
setup:
	npm install
	python3 -m venv .venv
	.venv/bin/pip install -e 'services/api[dev]'
dev:
	npm run dev
api:
	.venv/bin/uvicorn app.main:app --app-dir services/api --reload
db:
	npm run db:start
	npm run db:reset
test:
	npm test
	.venv/bin/pytest services/api/tests
check:
	npm run typecheck
	npm run lint
	.venv/bin/ruff check services/api scripts
contracts:
	.venv/bin/python scripts/export_contracts.py
