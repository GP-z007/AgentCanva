# AgentCanva

Local development playground for building and iterating on AI agents with a graph UI.

**Author:** Gokulprasath Saravana Bavan

> Local development only — this package is not published to PyPI or any external registry.

## Requirements

- Python **3.11 or 3.12** (3.14 is too new for several pinned dependencies)
- Node.js 20+
- [uv](https://docs.astral.sh/uv/) recommended (system `pip` is often PEP 668 blocked)

## Quick start

### 1. One-time backend setup

```sh
cd backend
uv venv .venv --python 3.12
source .venv/bin/activate
uv pip install -e .
cd ..
```

### 2. Run locally

```sh
./start.sh
```

This starts FastAPI (`acanva serve --sqlite` on port **6080**) and Next.js (`npm run dev` on port **3000**). In dev, Next proxies `/api/*` to the backend.

Open [http://localhost:3000/workspace](http://localhost:3000/workspace).

### 3. AI model BYOK (Settings → AI Models)

Paste your **Gemini** and/or **OpenAI embeddings** API keys in **Settings** (stored in `sessionStorage` for the tab only). No server `GEMINI_API_KEY` / `OPENAI_API_KEY` is required for the BYOK path — the UI sends `X-Gemini-Api-Key` / `X-OpenAI-Api-Key` on relevant API calls.

## Useful commands

| Command | Description |
| --- | --- |
| `./start.sh` | Backend + frontend together |
| `acanva serve --sqlite` | Backend only (SQLite) |
| `acanva serve` | Backend with Postgres from `.env` |
| `acanva --help` | CLI help |

## Screenshots

UI captures from local AgentCanva (ordered by capture time):

![Screenshot 1.15.36 AM](phtoes/Screenshot%202026-12-04%20at%201.15.36%E2%80%AFAM.png)

![Screenshot 1.15.43 AM](phtoes/Screenshot%202026-12-04%20at%201.15.43%E2%80%AFAM.png)

![Screenshot 1.16.01 AM](phtoes/Screenshot%202026-12-04%20at%201.16.01%E2%80%AFAM.png)

![Screenshot 1.16.13 AM](phtoes/Screenshot%202026-12-04%20at%201.16.13%E2%80%AFAM.png)

![Screenshot 1.16.21 AM](phtoes/Screenshot%202026-12-04%20at%201.16.21%E2%80%AFAM.png)

![Screenshot 1.16.28 AM](phtoes/Screenshot%202026-12-04%20at%201.16.28%E2%80%AFAM.png)

![Screenshot 1.16.37 AM](phtoes/Screenshot%202026-12-04%20at%201.16.37%E2%80%AFAM.png)

![Screenshot 1.16.50 AM](phtoes/Screenshot%202026-12-04%20at%201.16.50%E2%80%AFAM.png)

![Screenshot 1.18.17 AM](phtoes/Screenshot%202026-12-04%20at%201.18.17%E2%80%AFAM.png)

![Screenshot 1.18.24 AM](phtoes/Screenshot%202026-12-04%20at%201.18.24%E2%80%AFAM.png)

![Screenshot 1.18.44 AM](phtoes/Screenshot%202026-12-04%20at%201.18.44%E2%80%AFAM.png)

![Screenshot 1.20.19 AM](phtoes/Screenshot%202026-12-04%20at%201.20.19%E2%80%AFAM.png)

![Screenshot 1.23.15 AM](phtoes/Screenshot%202026-12-04%20at%201.23.15%E2%80%AFAM.png)

## Branding / logo

Canonical brand assets live in [`logo/`](./logo/). The Next.js frontend serves them from `frontend/public/`.

## License

Apache-2.0
