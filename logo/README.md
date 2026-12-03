# AgentCanva brand assets

Canonical logo and icon files live in this directory. The Next.js app serves copies from `frontend/public/` (and the built backend static tree mirrors those).

## Files

| File | Purpose |
| --- | --- |
| `logo.png` | Primary mark (512×512 PNG) |
| `logo.svg` | Vector mark (white on black) |
| `logo192.png` | PWA / apple-touch mid size |
| `logo512.png` | PWA large size |
| `logo28.png` | Header / navbar display size |
| `favicon.ico` | Browser favicon (16/32/48) |
| `logo-source.png` | Original source PNG |
| `logo-hex.svg` | Legacy hex mark (archived) |

## Public URL (runtime)

The app loads the logo at **`/logo.png`** (from `frontend/public/logo.png`).

Structured mirrors are also available under `/logo/` (for example `/logo/logo.png`, `/logo/logo28.png`).

## Updating the logo

1. Replace files in `/logo/` (canonical).
2. Copy the same files into `frontend/public/` and `frontend/public/logo/`.
3. Rebuild the frontend (or copy into `backend/acanva/static/`) if you serve the static UI from the API.
