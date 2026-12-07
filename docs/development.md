# Development setup

## Requirements

- Python 3.11 or newer
- Node.js 20.19+ or 22.12+ (required by Vite 8) and npm
- macOS, Linux or WSL (the one-command start script is a Bash script)

## One-command start

```bash
./start-demo.sh
```

The script:

1. creates `backend/.venv` and installs `backend/requirements.txt` on the first run;
2. copies `backend/.env.example` to `backend/.env` if it does not exist;
3. starts the backend on <http://localhost:8000>;
4. installs frontend dependencies (`npm ci`) on the first run and starts the frontend in server mode on
   <http://localhost:5173>.

`Ctrl+C` stops both. If the header shows *Локальная симуляция*, choose *Сервер аналитики* in
*Данные и настройки*.

## Manual start

**Backend** (pick one):

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

```bash
cd backend
uv sync
uv run uvicorn main:app --port 8000
```

On first start the API creates `backend/data/avia_radar.db` with the synthetic dataset and runs detection.
Later starts keep the database, including analyst decisions. Check <http://localhost:8000/health> and the
interactive API docs at <http://localhost:8000/docs>.

**Frontend:**

```bash
cd frontend
npm install
npm run dev                                                   # local simulation, no backend needed
VITE_DATA_MODE=api VITE_API_BASE_URL=http://localhost:8000 npm run dev   # server mode
```

## Configuration

### Backend (`backend/.env`, gitignored)

| Variable | Purpose | Default |
|---|---|---|
| `AVIA_DB_PATH` | SQLite file | `backend/data/avia_radar.db` |
| `AVIA_LLM_PROVIDER` | `anthropic` or `groq` | `anthropic` |
| `ANTHROPIC_API_KEY` | Anthropic key | empty → template mode |
| `GROQ_API_KEY` | Groq key | empty → template mode |
| `GROQ_BASE_URL` | Groq API base URL | `https://api.groq.com/openai/v1` |
| `AVIA_LLM_MODEL` | Model override | `claude-opus-5-5` / `openai/gpt-oss-20b` |
| `AVIA_LLM_TIMEOUT` | Seconds before the template is used | `12` |
| `AVIA_LLM_ENABLED` | `0` forces template mode | enabled when a key is set |
| `TRAVELPAYOUTS_TOKEN` | Optional Aviasales fare connector | empty → connector off |

Keys are server-side only. Never commit `.env` and never put a key in a `VITE_*` variable.

### Frontend (`frontend/.env.local`, gitignored)

| Variable | Purpose |
|---|---|
| `VITE_DATA_MODE` | `local` (browser simulation, default) or `api` (backend) |
| `VITE_API_BASE_URL` | Backend URL in `api` mode, default `http://localhost:8000` |
| `VITE_PUBLIC_DEMO` | Set by `npm run build:pages`; locks the app to local simulation |

Every `VITE_*` variable is embedded in the public browser bundle.

## Resetting the demo

```bash
curl -X POST localhost:8000/api/demo/reset      # or: cd backend && python generate_data.py
```

Both rebuild the synthetic database and wipe all decisions and scenario edits. In local simulation, use
*Сбросить демо* in the app.

## CSV import

Builds a **new** database from analyst-supplied weekly observations and runs the same detection on it:

```bash
cd backend
.venv/bin/python import_csv.py ../frontend/benchmark/weekly_synthetic.csv \
    --events ../frontend/benchmark/events_synthetic.csv \
    --db data/imported.db --classification unverified_external
AVIA_DB_PATH=data/imported.db .venv/bin/uvicorn main:app --port 8001
```

The import validates columns, codes, dates, non-negative numbers, duplicate keys and at least five weeks of
history. It reports every error with its row number and writes nothing on failure. It refuses the demo
database and any existing file. The format, validation rules, provenance metadata and caveats are documented
in [`backend/README.md`](../backend/README.md#csv-import-command-line).

There is no upload screen. Do not call `/api/demo/reset` on a server running an imported database: it rebuilds
the synthetic demo.

## Tests and quality checks

```bash
# Backend (91 tests): scenarios, API contract against the frontend's reference outputs,
# decisions and persistence, AI advisor and number guard, Groq provider, CSV import, fare connector
cd backend && .venv/bin/python -m pytest          # or: uv run pytest

# Frontend: typecheck + lint + unit tests (27) + production build
cd frontend && npm run check

# Individual frontend steps
npm run typecheck
npm run lint
npm test
npm run build
```

No test calls a real LLM or an external service. LLM behaviour is tested with stubs.

## Public demo build (GitHub Pages)

```bash
cd frontend
npm run build:pages          # outputs dist-pages/ (local simulation only, no backend, no LLM)
npx vite preview --outDir dist-pages
```

The build uses relative asset paths and hash-based routing, so it works under
`https://afa06.github.io/hyqanot-radar/`. GitHub Pages serves the `gh-pages` branch. To publish a new build,
replace the contents of that branch with `dist-pages/` (keep the `.nojekyll` file) and push it. The `main`
branch, including documentation changes, does not affect the live demo until the branch is updated.

## Regenerating derived files

```bash
cd frontend
npm run mock:export                      # reference JSON in mock/ and benchmark CSVs in benchmark/
node scripts/build-basemap.mjs 110m      # route map basemap (Natural Earth 1:110m)
```

## Repository layout

```text
backend/         FastAPI service, detection engine, AI advisor, CSV import, tests
frontend/        React application, browser simulation, benchmark datasets
docs/            Product and technical documentation, benchmark protocol, README assets
start-demo.sh    One-command local start
```
