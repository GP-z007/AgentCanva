# AgentCanva Frontend Rebuild — Phase 0 Contract

Shared imports for **all** Phase 1 subagents:

- Types: `@/types/agentcanva` (`frontend/src/types/agentcanva.ts`)
- Tokens: `frontend/src/styles/tokens.css` (import into `globals.css` in Phase 1 Agent 1)
- Existing canvas-plan types remain authoritative for action shapes: `frontend/src/types/canvasPlan.ts` (re-exported by `agentcanva.ts`)

Do **not** rewrite landing/workspace/chat/canvas in Phase 0. Do **not** delete old components yet.

---

## Verified API paths

`API_BASE_URL` resolves to same-origin `/api` (browser) or `BACKEND_URL/api` (SSR). Dev proxy: `next.config.ts` rewrites `/api/*` → `http://127.0.0.1:6080/api/*`.

| Purpose | Method + path | Notes |
| --- | --- | --- |
| Canvas plan (Gemini) | `POST /api/agent/canvas-plan` | Also registered: `/api/agent/canvas-plan/`. Body: `CanvasPlanRequest` → `CanvasActionPlan`. |
| Start run | `POST /api/wf/{workflow_id}/start_run/?run_type=non_blocking` | Body: `{ initial_inputs?, parent_run_id? }`. |
| Run status poll | **`GET /api/run/{run_id}/status/`** | **Singular `run`**, not `runs`. Backend: `api_app` prefix `/run` + `/{run_id}/status/`. Frontend: `getRunStatus` in `utils/api.ts`. |
| Run detail | `GET /api/run/{run_id}/` | Same singular prefix. |
| Env keys | `GET/POST /api/env-mgmt/`, `GET/DELETE /api/env-mgmt/{name}` | Gemini key name: **`GEMINI_API_KEY`**. |

### Incorrect paths to avoid

- ~~`GET /api/runs/{run_id}/status/`~~ — appears in `DeployModal` docs only; **not** the live route.
- Do not invent `/api/runs/…` for status polling.

### Gemini-only locking

- Canvas-plan uses `GEMINI_2_5_FLASH` / `gemini-2.5-flash`; requires `GEMINI_API_KEY` (backend `.env` or env-mgmt).
- LLM node configs default/force Gemini models; no OpenAI/Anthropic in the rebuild UI.
- Settings / inspector: Gemini-only key + model pills (`gemini-2.5-flash`, `gemini-2.5-pro`).

### CanvasAction union (backend + frontend)

`add_node` | `connect_nodes` | `update_node` | `move_node` | `delete_node` | `run_workflow` | `inspect_node`

---

## Pages router entry (current)

| Route | File | Role |
| --- | --- | --- |
| `/` | `frontend/src/pages/index.tsx` | Landing |
| `/dashboard` | `frontend/src/pages/dashboard.tsx` | Project picker |
| `/workspace` | `frontend/src/pages/workspace.tsx` | Chat + Canvas (`ChatCanvas`) |
| Config | `frontend/next.config.ts` | Dev `/api` rewrite; `skipTrailingSlashRedirect` |
| Document / fonts | `frontend/src/pages/_document.tsx` | Prefer this over `frontend/index.html` (Pages router) |

Phase 2 wires the unified shell; Phase 1 agents own component trees listed below.

---

## Phase 1 ownership table (7 agents — no overlapping writes)

| # | Agent | Exclusive write paths | Task (summary) |
| --- | --- | --- | --- |
| 1 | Theme, Fonts & Global Styling | `frontend/src/styles/globals.css`, `frontend/tailwind.config.*`, `frontend/src/pages/_document.tsx` (fonts; use instead of non-existent `index.html` if needed) | Import `tokens.css`; load Newsreader / Inter / JetBrains Mono; map Tailwind to `--ac-*`; strip dark/n8n/Apple-blue overrides; warm scrollbars + ReactFlow base on `#FAF9F5`. |
| 2 | State Store & API Client | `frontend/src/store/useAgentStore.ts` **(new)**, `frontend/src/services/api.ts` **(new)** | Zustand/store + thin client: canvas-plan, `start_run?run_type=non_blocking`, poll **`GET /api/run/{id}/status/`** (~500ms), Gemini models, default Gemini workflow seed. Import types from `@/types/agentcanva`. **Do not** rewrite `utils/api.ts` unless Phase 2; prefer new `services/api.ts` that can wrap/call verified paths. |
| 3 | Editorial Landing | `frontend/src/components/landing/*` **(new)** | Calm `#FAF9F5` landing: translucent header, Newsreader hero, prompt → workspace, 3 feature columns, footer credit. |
| 4 | Chat Pane | `frontend/src/components/chat/*` | Left ~42% pane: serif empty state, starter chips, message stream + Thinking accordion, floating white composer (attachments, Gemini pill, terracotta send). |
| 5 | Live Canvas | `frontend/src/components/canvas/*` | Right ~58% ReactFlow on `#F5F3EC` + dot grid; warm node cards; run/complete/fail colors; minimal Gemini-native toolbar. |
| 6 | Virtual Cursor & Choreographer | `frontend/src/components/cursor/*` **(new)** | `VirtualCursor.tsx` + `useCursorChoreographer.ts`; terracotta cursor; speed strip + Take Over. Move logic out of old canvas cursor files without editing Agent 5’s tree during Phase 1 (Agent 5 may keep thin re-exports if needed; prefer Agent 6 owns new `cursor/` only). |
| 7 | Inspector & API Key | `frontend/src/components/inspector/*` **(new)**, `frontend/src/components/common/ApiKeyModal.tsx` **(new)** | Slide-over inspector (`inspect_node`); Gemini model + JSON I/O; `GEMINI_API_KEY` popover only. |

### Shared read-only for all Phase 1 agents

- `frontend/src/types/agentcanva.ts`
- `frontend/src/types/canvasPlan.ts`
- `frontend/src/styles/tokens.css`
- `frontend/src/REBUILD_CONTRACT.md`
- Backend schemas under `backend/acanva/schemas/canvas_plan_schemas.py`

### Phase 2 (done)

- `WorkspaceLayout` (`components/workspace/`) — ChatPane ~42% + warm canvas ~58% via ChatCanvas; mounts `cursor/*` VirtualCursor + CursorControlBar, NodeInspector, ApiKeyModal; syncs `useAgentStore`
- Routes: `/` → LandingPage; `/workspace` → WorkspaceLayout (`?id=` / `?prompt=`); `/dashboard` kept as project picker → `/workspace?id=`
- `tsc --noEmit` + `npm run build` green
- Launch: `acanva serve --sqlite` + `npm run dev` (or `./start.sh`)

---

## Canvas-plan request / response (quick)

**Request:** `{ message, graph: { nodes, edges }, available_node_types?, conversation?: [{ role, content }] }`

**Response:** `{ assistant_message, actions: CanvasAction[] }`
