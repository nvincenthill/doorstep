# Python: Lint, Format, and Test After Edits

After any Python change, run lint, format, and tests before considering the task complete.

## Commands
Use the project's runner if it has one (`uv run`, `poetry run`, a `.venv`). Otherwise:
```bash
ruff check --fix .
ruff format .
pytest -q
```
If ruff is not installed, `uvx ruff` works without installing it.

## Acceptance criteria
- `ruff check` exits 0
- `pytest` exits 0 with no regressions

## Tests
- Every non-trivial function gets a test, written alongside the implementation
- Cover the happy path, one error/empty case, and one boundary condition
- Mock only at external boundaries (network, DB, filesystem, clock)
- Do not delete or skip tests to make them pass
