import os
import shutil
import tempfile
import threading
from contextlib import ExitStack, asynccontextmanager
from importlib.resources import as_file, files
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from loguru import logger

from .api_app import api_app

load_dotenv()

# Create an ExitStack to manage resources
exit_stack = ExitStack()
temporary_static_dir = None
socket_manager = None
socket_thread = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage application lifespan and cleanup."""
    global temporary_static_dir, socket_manager, socket_thread

    # Setup: Create temporary directory and extract static files
    temporary_static_dir = Path(tempfile.mkdtemp())

    # Extract static files to temporary directory
    static_files = files("acanva").joinpath("static")
    static_dir = exit_stack.enter_context(as_file(static_files))

    # Copy static files to temporary directory
    if static_dir.exists():
        shutil.copytree(static_dir, temporary_static_dir, dirs_exist_ok=True)


    yield

    # Cleanup: Stop socket manager and remove temporary directory
    if socket_manager:
        logger.info("Stopping socket manager...")
        socket_manager.stopping = True
        if socket_thread and socket_thread.is_alive():
            try:
                # Give the thread a chance to stop gracefully
                socket_thread.join(timeout=5)
            except Exception as e:
                logger.error(f"Error stopping socket manager thread: {e}")

    exit_stack.close()
    shutil.rmtree(temporary_static_dir, ignore_errors=True)


app = FastAPI(lifespan=lifespan)

# CORS: set CORS_ORIGINS to a comma-separated list of allowed origins
# (e.g. https://your-app.vercel.app). Default "*" allows all (credentials off).
_cors_origins_raw = os.getenv("CORS_ORIGINS", "*").strip()
if _cors_origins_raw == "*":
    _cors_allow_origins = ["*"]
    _cors_allow_credentials = False
else:
    _cors_allow_origins = [o.strip() for o in _cors_origins_raw.split(",") if o.strip()]
    _cors_allow_credentials = True

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_allow_origins,
    allow_credentials=_cors_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount the API routes under /api
app.mount("/api", api_app, name="api")

# Optionally, mount directories for assets that you want served directly:
if temporary_static_dir and Path.joinpath(temporary_static_dir, "images").exists():
    app.mount(
        "/images",
        StaticFiles(directory=str(temporary_static_dir.joinpath("images"))),
        name="images",
    )
if temporary_static_dir and Path.joinpath(temporary_static_dir, "_next").exists():
    app.mount(
        "/_next", StaticFiles(directory=str(temporary_static_dir.joinpath("_next"))), name="_next"
    )


def _frontend_missing_response():
    """Return a clear HTML page when the UI has not been built yet."""
    from fastapi.responses import HTMLResponse

    return HTMLResponse(
        status_code=503,
        content="""<!DOCTYPE html>
<html><head><title>AgentCanva — Frontend Missing</title></head>
<body style="font-family: system-ui; max-width: 40rem; margin: 3rem auto; line-height: 1.5;">
  <h1>Frontend not built</h1>
  <p>The API is running, but the UI static files are missing.</p>
  <p>From the repo root, build and copy the frontend:</p>
  <pre style="background:#f4f4f4;padding:1rem;overflow:auto;">cd frontend
npm install
npm run build
cp -a out/. ../backend/acanva/static/
</pre>
  <p>Then restart <code>acanva serve --sqlite</code>.</p>
</body></html>""",
    )


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend(full_path: str):
    if not temporary_static_dir:
        raise RuntimeError("Static directory not initialized")

    index_path = temporary_static_dir.joinpath("index.html")
    if not index_path.exists():
        return _frontend_missing_response()

    # If the request is empty, serve index.html
    if full_path == "":
        return FileResponse(index_path)

    # remove trailing slash
    if full_path[-1] == "/":
        full_path = full_path[:-1]

    # Build a candidate file path from the request.
    candidate = temporary_static_dir.joinpath(full_path)

    # If candidate is a directory, try its index.html.
    if candidate.is_dir():
        candidate_index = candidate.joinpath("index.html")
        if candidate_index.exists():
            return FileResponse(candidate_index)

    # If no direct file, try appending ".html" (for files like dashboard.html)
    candidate_html = temporary_static_dir.joinpath(full_path + ".html")
    if candidate_html.exists():
        return FileResponse(candidate_html)

    # If a file exists at that candidate, serve it.
    if candidate.exists():
        return FileResponse(candidate)

    # Check if the parent directory contains a file named "[id].html"
    parts = full_path.split("/")
    if len(parts) >= 2:
        parent = temporary_static_dir.joinpath(*parts[:-1])
        dynamic_file = parent.joinpath("[id].html")
        if dynamic_file.exists():
            return FileResponse(dynamic_file)

    # Fallback: serve the main index.html for client‑side routing.
    return FileResponse(index_path)
