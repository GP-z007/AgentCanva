from fastapi import FastAPI

from ..nodes.registry import NodeRegistry

NodeRegistry.discover_nodes()

from ..integrations.google.auth import router as google_auth_router
from .agent_management import router as agent_management_router
from .ai_management import router as ai_management_router
from .dataset_management import router as dataset_management_router
from .evals_management import router as evals_management_router
from .file_management import router as file_management_router
from .key_management import router as key_management_router
from .node_management import router as node_management_router
from .openai_compatible_api import router as openai_compatible_api_router
from .openapi_management import router as openapi_router
from .output_file_management import router as output_file_management_router
from .rag_management import router as rag_management_router
from .run_management import router as run_management_router
from .session_management import router as session_management_router
from .slack_management import router as slack_management_router
from .template_management import router as template_management_router
from .user_management import router as user_management_router
from .workflow_code_convert import router as workflow_code_router
from .workflow_management import list_workflows
from .workflow_management import router as workflow_management_router
from .workflow_run import router as workflow_run_router
from ..schemas.workflow_schemas import WorkflowResponseSchema

# Create a sub-application for API routes.
# redirect_slashes=False avoids 307 Location: http://127.0.0.1:6080/... when a
# reverse proxy (Next rewrites) forwards a path without a trailing slash — that
# absolute redirect is unreachable from browsers that only have :3000 forwarded.
api_app = FastAPI(
    docs_url="/docs",
    redoc_url="/redoc",
    title="AgentCanva API",
    version="1.0.0",
    redirect_slashes=False,
)

api_app.include_router(node_management_router, prefix="/node", tags=["nodes"])
api_app.include_router(workflow_management_router, prefix="/wf", tags=["workflows"])
api_app.include_router(workflow_run_router, prefix="/wf", tags=["workflow runs"])
# Slashless list alias — browsers strip `/wf/?page=` → `/wf?page=` which would 404.
api_app.add_api_route(
    "/wf",
    list_workflows,
    methods=["GET"],
    response_model=list[WorkflowResponseSchema],
    include_in_schema=False,
    tags=["workflows"],
)
api_app.include_router(workflow_code_router, prefix="/code_convert", tags=["workflow code (beta)"])
api_app.include_router(dataset_management_router, prefix="/ds", tags=["datasets"])
api_app.include_router(run_management_router, prefix="/run", tags=["runs"])
api_app.include_router(output_file_management_router, prefix="/of", tags=["output files"])
api_app.include_router(key_management_router, prefix="/env-mgmt", tags=["environment management"])
api_app.include_router(template_management_router, prefix="/templates", tags=["templates"])
api_app.include_router(openai_compatible_api_router, prefix="/api", tags=["openai compatible"])
api_app.include_router(evals_management_router, prefix="/evals", tags=["evaluations"])
api_app.include_router(google_auth_router, prefix="/google", tags=["google auth"])
api_app.include_router(rag_management_router, prefix="/rag", tags=["rag"])
api_app.include_router(file_management_router, prefix="/files", tags=["files"])
api_app.include_router(ai_management_router, prefix="/ai", tags=["ai"])
api_app.include_router(agent_management_router, prefix="/agent", tags=["agent canvas"])
api_app.include_router(user_management_router, prefix="/user", tags=["users"])
api_app.include_router(session_management_router, prefix="/session", tags=["sessions"])
api_app.include_router(slack_management_router, prefix="/slack", tags=["slack integration"])
api_app.include_router(openapi_router, prefix="/openapi", tags=["openapi"])
