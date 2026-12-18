# Agent Reliability Lab

[Open the hosted lab](https://agent-reliability-lab-brown.vercel.app) · [API health](https://agent-reliability-lab.onrender.com/health)

Compare agent configurations on identical tasks, inspect individual failures and score recorded outputs from your own code. Local mock agents run without an account or paid model.

I built this project to get experience with AI-assisted “vibe coding”, then debugged it myself. My focus was the path from an agent response to a reproducible, inspectable score.

**Made by Zax** · [GitHub](https://github.com/zaxgt) · [Email](mailto:zac.tristan.walters@gmail.com)

![Landing page](screens/home.png)

## Website update by [Zax](https://github.com/zaxgt) · 18 December 2026

I added model charts to every experiment report. Compare success, accuracy, failure rate, average latency and estimated cost. Choose **Bars**, **Donut** or **Line**. The line view shows cumulative performance through the selected task. Your browser remembers the chart type. Transitions run by default and respect reduced-motion settings.

Choose **Google Sheets** to copy a model summary or the full task table. Open a sheet and paste into A1. The summary leaves out prompts and answers. Use JSON when you need the exact original multiline text.

![Experiment comparison with three model success rates](screens/comparison.png)

## First run on Windows

The prepared workspace includes a compiled frontend. Double-click **Start-Lab.cmd** and keep its console open. It serves [the lab](http://127.0.0.1:8780) on loopback using Python with Pydantic 2. The launcher prefers a project virtual environment, then the bundled Codex Python runtime, then system Python. Stop it with Ctrl+C. A fresh Git checkout requires the build below.

1. Open **Dashboard** to explore nine labeled examples across three datasets. Select **My runs** to exclude examples.
2. Select **Model comparisons** and run the two default mock profiles against the same tasks. Inspect the live counts, then expand individual failures.
3. For real recorded outputs, paste an array like the one below in **Datasets**. In **New experiment**, select this dataset, deselect Atlas Pro and select **Replay outputs**. Export JSON for the complete configuration or CSV for task rows.
4. Save versioned mock profiles in **Settings**. Compare them together with a fixed seed and dataset. Up to six configurations and 200 tasks per run are supported.

~~~json
[
  {"prompt":"Return two colors","expected":"red blue","actual":"red"},
  {"prompt":"Return one fruit","expected":"pear","actual":"pear"}
]
~~~

![Dashboard with sample metrics](screens/dashboard.png)

## Scoring and interpretation

| Method | Score |
| --- | --- |
| Exact match | Character equality |
| Normalized | Case-insensitive equality after collapsing whitespace |
| Valid JSON | Parses one JSON value, independent of expected content |
| Keyword coverage | Fraction of distinct expected whitespace-separated words present, ignoring case |
| Starts with | Custom case-sensitive prefix function |

For the example above, keyword coverage yields 50% and 100%. A 100% threshold gives 75% accuracy (mean score) and 50% success (tasks meeting threshold). Failure rate is the complement of success. Dashboard metrics aggregate completed tasks. The trend shows the last 20 completed experiments in the selected scope.

Mock agents simulate outputs by copying expected answers or injecting seeded errors. Target reliability controls the probability of copying the answer. Some altered answers still pass permissive checks. Mock latency measures elapsed local time including synthetic delay. Mock cost is the configured estimate per test. Seed examples use simulated timing. Replay uses supplied outputs and contributes no latency or cost measurements. These synthetic profiles cannot establish a real model's reliability.

## Architecture

~~~mermaid
flowchart TD
  UI["React + TypeScript / Vite"] --> API["FastAPI or local HTTP adapter"]
  API --> S["Validation and run service"]
  S --> Q["Two worker threads"]
  Q --> M["Seeded mock or recorded output"]
  M --> E["Python scoring functions"]
  E --> DB["Workspace repository"]
  DB --> L[Local SQLite]
  DB --> F[Firestore with owner rules]
  S --> DB
  DB --> R["Progress, history and reports"]
  R --> UI
~~~

The React frontend uses TypeScript, Vite, CSS, Tailwind utilities and interactive SVG charts. Both server adapters call the same Pydantic service and SQLite repository. Local tasks commit independently. Hosted runs buffer task progress in memory and persist the report on completion. A restart marks unfinished runs interrupted. Keep one server process per database.

Register trusted Python functions in **CUSTOM** in engine.py. Each accepts expected and actual strings and returns a number from zero to one. Restart to expose the name in the UI. No code supplied through HTTP is executed. The API integrations screen sends requests directly from the browser to the chosen chat completions URL after confirmation. The provider must allow the site origin via CORS. Keys stay in the form. Never use a shared production key in a browser. The lab records completed batches as replay datasets, so provider billing and latency are unavailable. If a batch fails, previous provider calls can still cost money.

### Script integration

Under API integrations, copy a short-lived Firebase ID token into LAB_TOKEN for the current shell. Treat it as a password. For local mode use http://127.0.0.1:8780 and omit the Authorization header.

~~~python
import os, time, requests

url = "https://agent-reliability-lab.onrender.com/api"
headers = {"Authorization": "Bearer " + os.environ["LAB_TOKEN"]}
r = requests.post(url + "/submit", headers=headers, json={
    "name": f"regression-{time.time_ns()}",
    "evaluator": "Exact match",
    "tasks": [{"prompt": "2+2", "expected": "4", "actual": "4"}]
}, timeout=120)
r.raise_for_status()
print(requests.get(f"{url}/runs/{r.json()['id']}", headers=headers, timeout=30).json())
~~~

## Fresh development setup

Use Node 24, Python 3.12 and Chrome. From the project root in PowerShell with package registry access, run

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd install
npm.cmd run build
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8780
~~~

Open http://127.0.0.1:8780 or run **npm.cmd run dev** in another terminal for hot reload and the Vite API proxy. The offline alternative is **python local.py --open** after building. Direct dependencies are pinned. The offline installation used cached packages and has no registry-generated lockfile.

### Checks

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd run build
.\.venv\Scripts\python.exe check.py
~~~

The unit suite also works with **python -m unittest -v** and skips FastAPI if unavailable. The Playwright check starts a temporary database on port 8767, exercises the compiled UI in Chrome, verifies exports and refreshes the screenshots. The prepared workspace passed the standard-library tests and Chrome checks. Run pytest in the full Python environment to include FastAPI tests.

### Environment

| Variable | Default | Use |
| --- | --- | --- |
| LAB_DB | lab.sqlite | Writable SQLite path in an existing directory |
| FRONTEND_ORIGIN | http://localhost:5173 | Allowed cross-origin frontend for FastAPI |
| VITE_API_URL | empty | Public backend origin at build time, without trailing slash or /api |
| PORT | Render supplied | Uvicorn port in render.yaml |

Set Python variables in the process environment. Vite accepts .env.local. Never put secrets in VITE variables. Back up the SQLite file with the server stopped.

## Hosted configuration

Use a dedicated Firebase Spark project with email/password enabled. Create a default Firestore database and deploy firestore.rules. Each authenticated user can only access their own four collections. Model inputs, prompts and outputs are private to the account but visible to project administrators. Avoid sensitive data.

- Set FIREBASE_PROJECT_ID on Render to your project ID. The backend verifies Firebase tokens before forwarding the caller's identity to Firestore. Use a single worker. On Render, a missing project ID prevents startup.
- Use the free Render plan with render.yaml and set FRONTEND_ORIGIN to your exact Vercel site origin. GET /health should return firebase mode. Free services can sleep after idle periods. A restart interrupts active work.
- On Vercel Hobby set VITE_FIREBASE_API_KEY to the Firebase public web configuration key and VITE_API_URL to the Render origin. Use only for personal non-commercial projects. Never include a service account, provider key or user token in Vite environment variables.
- Hosted runs allow 200 results and 250 KB of combined task input. Four concurrent jobs share two worker threads. History is loaded in full and counts toward Firestore read quotas. The hosted service is intended for small portfolios and evaluation datasets.

## Roadmap

- Background queue that survives worker restarts
- Bulk history management and retention controls
- Paired regression reports across historical runs

## Credits

Made by Zax · [GitHub @zaxgt](https://github.com/zaxgt) · Discord zaxandmilo · zac.tristan.walters@gmail.com

MIT licensed.
