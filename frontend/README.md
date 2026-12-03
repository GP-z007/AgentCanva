# Development

## Routes

The primary product surface is the unified Chat + Canvas **workspace**. Legacy entry points redirect there so bookmarks keep working.

| Path | Behavior |
| --- | --- |
| `/` | Marketing landing (CTAs → `/workspace`) |
| `/workspace` | **Primary** Chat (left) + live agent canvas (right) |
| `/dashboard` | Alias → redirects to `/workspace` |
| `/app` | Alias → redirects to `/workspace` |
| `/workflows/[id]` | Full workflow editor |
| `/runs/[id]` | Run detail |
| `/trace/[id]` | Trace view |
| `/rag`, `/tools`, `/evals` | Still present as pages; not in the minimal header nav |

Open [http://localhost:3000/workspace](http://localhost:3000/workspace) after `./start.sh`. `/dashboard` and `/app` also land in the same workspace.

## Theme

Apple.com **light** surfaces + OpenAI-inspired typography (Inter / JetBrains Mono), with **strict zero border-radius** app-wide. Design tokens live in `src/styles/globals.css` and `tailwind.config.js`.

## Branding / logo

Brand assets are maintained in the repo-root [`logo/`](../logo/) directory and copied into `public/` for Next.js.

| Public URL | File |
| --- | --- |
| `/logo.png` | `public/logo.png` (primary mark used by Header, landing, chat, favicon links) |
| `/favicon.ico` | `public/favicon.ico` |
| `/logo192.png` / `/logo512.png` | PWA icons (`manifest.json`) |
| `/logo/…` | Structured mirrors under `public/logo/` |

After updating files in `../logo/`, sync them into `public/` and `public/logo/` so the app stays consistent.

## Adding an NPM Package

```sh
cd frontend
npm install <package_name>
```
