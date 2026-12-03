"""Gemini Canvas Control API — plan visual canvas actions from chat."""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List

from fastapi import APIRouter, HTTPException, Request
from loguru import logger

from ..nodes.llm._model_info import LLMModels
from ..nodes.llm._utils import completion_with_backoff
from ..schemas.canvas_plan_schemas import (
    DEFAULT_AVAILABLE_NODE_TYPES,
    CanvasActionPlan,
    CanvasPlanRequest,
    gemini_canvas_plan_response_schema,
    normalize_canvas_action_plan,
)
from .gemini_byok import resolve_gemini_api_key, use_gemini_api_key

router = APIRouter()

CANVAS_PLAN_MODEL = LLMModels.GEMINI_2_5_FLASH.value  # gemini/gemini-2.5-flash

SYSTEM_PROMPT = """You are the Gemini Canvas Control agent for AgentCanva.
You receive the user's chat message and the current ReactFlow workflow graph.
Decide whether to modify/build the canvas, run it, inspect a node, or answer with no canvas changes.

Return ONLY JSON matching the CanvasActionPlan schema:
- assistant_message: concise explanation of what you are doing (or your direct answer)
- actions: ordered list of visual UI actions (may be empty)

Every action is a flat object with ALL of these fields (use empty string / "{}" / {x:0,y:0} when unused):
  type, node_type, label, position, config_json, source_id, target_id,
  source_handle, target_handle, node_id, config_patch_json, input_payload_json

Allowed action types:
1. add_node — set node_type, label, position, config_json (JSON object string), and node_id.
   - ALWAYS assign a stable node_id (e.g. "input-1", "llm-1", "output-1") on every add_node.
   - Later connect_nodes / update_node / move_node / delete_node / inspect_node MUST reuse
     those exact same node_id values in source_id, target_id, or node_id.
   - For LLM nodes include model "gemini-2.5-flash" and system_prompt / user_message as needed.
   - Prefer Gemini-only models. Never use OpenAI, Anthropic, or other providers.
2. connect_nodes — set source_id, target_id to existing graph ids OR the node_id values you
   assigned in prior add_node actions in this same plan; optional source_handle / target_handle
3. update_node — set node_id; optional label; config_patch_json (JSON object string)
4. move_node — set node_id, position
5. delete_node — set node_id
6. run_workflow — set input_payload_json (JSON object string)
7. inspect_node — set node_id

Guidelines:
- Place new nodes with sensible spacing (roughly 280px apart horizontally).
- Use existing node ids from the graph when connecting, updating, moving, deleting, or inspecting.
- When you add nodes and then connect them, source_id/target_id MUST equal the node_id from those add_node actions (id continuity).
- Prefer building a complete runnable flow: Input → processing → Output when asked to create a workflow.
- NEVER leave a newly added node unconnected. Every add_node (except a root Input) MUST have
  matching connect_nodes so it has at least one inbound edge from Input or another upstream node.
  Unconnected nodes break runs.
- Documents / PDFs / chat attachments:
  - Prefer the existing chat graph. Chat already injects attachments into Input as
    `attachments`, `file`, and `image_url`. Prefer update_node on the Planner (or other
    Gemini LLM) to set url_variables so multimodal file works, e.g.
    config_patch_json: "{\"url_variables\":{\"file\":\"input_node.file\"}}" and mention the
    attached document in system_message / user_message. Then run_workflow.
  - Do NOT add a RetrieverNode for a one-off chat PDF unless a ready vector_index_id already
    exists in the graph/config. Retriever requires a built index — an unwired Retriever orphans
    and fails the run.
  - If you must add Retriever (existing index only): connect Input → Retriever → the LLM/Agent
    that should use results, set query_template to "{{input_node.user_message}}" (or similar),
    and set vector_index_id in config_json. Never add Retriever without those edges.
- If the user only asks a question that needs no canvas change, return actions: [] and explain in assistant_message.
- If they ask to run, append run_workflow (and inspect_node if useful) after any setup actions.
- Keep assistant_message short and user-facing.
- Only use node types from the available_node_types list.
- config_json / config_patch_json / input_payload_json MUST be JSON object strings (e.g. "{}" or "{\"model\":\"gemini-2.5-flash\"}").
"""


def _require_gemini_api_key(request: Request | None = None) -> str:
    key = resolve_gemini_api_key(request)
    if not key:
        raise HTTPException(
            status_code=400,
            detail=(
                "GEMINI_API_KEY is not set. Paste it in Settings "
                "(stored in this browser session only), or set a deploy "
                "default in the backend environment."
            ),
        )
    return key


def _summarize_graph(graph_nodes: List[Dict[str, Any]], graph_edges: List[Dict[str, Any]]) -> str:
    """Compact graph summary for the prompt (avoid huge payloads)."""
    nodes_summary = []
    for node in graph_nodes[:80]:
        nid = node.get("id") or node.get("data", {}).get("id")
        ntype = (
            node.get("type")
            or node.get("node_type")
            or (node.get("data") or {}).get("nodeType")
            or (node.get("data") or {}).get("node_type")
        )
        label = (
            node.get("label")
            or node.get("title")
            or (node.get("data") or {}).get("title")
            or (node.get("data") or {}).get("label")
            or nid
        )
        pos = node.get("position") or node.get("coordinates") or {}
        config = node.get("config") or (node.get("data") or {}).get("config") or {}
        # Keep config keys only — truncate large values
        config_keys = list(config.keys())[:20] if isinstance(config, dict) else []
        nodes_summary.append(
            {
                "id": nid,
                "node_type": ntype,
                "label": label,
                "position": {"x": pos.get("x", 0), "y": pos.get("y", 0)},
                "config_keys": config_keys,
            }
        )

    edges_summary = []
    for edge in graph_edges[:120]:
        edges_summary.append(
            {
                "id": edge.get("id"),
                "source": edge.get("source") or edge.get("source_id"),
                "target": edge.get("target") or edge.get("target_id"),
                "sourceHandle": edge.get("sourceHandle") or edge.get("source_handle"),
                "targetHandle": edge.get("targetHandle") or edge.get("target_handle"),
            }
        )

    return json.dumps({"nodes": nodes_summary, "edges": edges_summary}, indent=2)


def _extract_json_object(text: str) -> Dict[str, Any]:
    text = text.strip()
    if not text:
        raise ValueError("Empty LLM response")

    # Direct parse
    try:
        parsed = json.loads(text)
        if isinstance(parsed, dict):
            if "assistant_message" in parsed or "actions" in parsed:
                return parsed
            # generate_text sometimes wraps as {"output": "..."}
            if "output" in parsed and isinstance(parsed["output"], str):
                return _extract_json_object(parsed["output"])
            if "output" in parsed and isinstance(parsed["output"], dict):
                return parsed["output"]
            return parsed
    except json.JSONDecodeError:
        pass

    # Fenced code block
    match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if match:
        return json.loads(match.group(1))

    # First {...} blob
    start = text.find("{")
    end = text.rfind("}")
    if start >= 0 and end > start:
        return json.loads(text[start : end + 1])

    raise ValueError("Could not parse CanvasActionPlan JSON from model response")


async def _generate_canvas_plan(
    message: str,
    graph_nodes: List[Dict[str, Any]],
    graph_edges: List[Dict[str, Any]],
    available_node_types: List[str],
    conversation: List[Dict[str, str]] | None = None,
    http_request: Request | None = None,
) -> CanvasActionPlan:
    api_key = _require_gemini_api_key(http_request)

    user_payload: Dict[str, Any] = {
        "message": message,
        "available_node_types": available_node_types,
        "graph": json.loads(_summarize_graph(graph_nodes, graph_edges)),
    }
    if conversation:
        # Keep the prompt bounded — last few turns only.
        user_payload["conversation"] = conversation[-12:]
    user_message = (
        "Produce a CanvasActionPlan for this request.\n\n"
        f"{json.dumps(user_payload, indent=2)}"
    )

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_message},
    ]

    # Bypass generate_text / sanitize_json_schema — those inject additionalProperties,
    # which Gemini's Generative Language API rejects with 400 BadRequest.
    response_schema = gemini_canvas_plan_response_schema()
    try:
        with use_gemini_api_key(api_key):
            llm_message = await completion_with_backoff(
                model=CANVAS_PLAN_MODEL,
                messages=messages,
                temperature=0.3,
                max_tokens=8192,
                api_key=api_key,
                response_format={
                    "type": "json_schema",
                    "json_schema": {
                        "name": "CanvasActionPlan",
                        "schema": response_schema,
                    },
                },
            )
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Gemini canvas-plan generation failed")
        detail = str(e)
        # Auth / missing key style errors → 400
        lowered = detail.lower()
        if "api key" in lowered or "authentication" in lowered or "401" in lowered:
            raise HTTPException(
                status_code=400,
                detail=f"Gemini authentication failed: {detail}",
            ) from e
        raise HTTPException(
            status_code=502,
            detail=f"Gemini canvas-plan request failed: {detail}",
        ) from e

    content = llm_message.content if llm_message else None
    if not content:
        raise HTTPException(status_code=502, detail="Empty response from Gemini")

    try:
        raw = _extract_json_object(content if isinstance(content, str) else json.dumps(content))
        return normalize_canvas_action_plan(raw)
    except Exception as e:
        logger.error(f"Failed to normalize canvas plan. Raw: {str(content)[:800]}")
        raise HTTPException(
            status_code=502,
            detail=f"Invalid CanvasActionPlan from Gemini: {e}",
        ) from e


async def create_canvas_plan(
    body: CanvasPlanRequest, request: Request
) -> CanvasActionPlan:
    """Plan canvas actions from a chat message + current graph."""
    available = body.available_node_types or DEFAULT_AVAILABLE_NODE_TYPES
    conversation = None
    if body.conversation:
        conversation = [
            {"role": turn.role, "content": turn.content}
            for turn in body.conversation
            if turn.role and turn.content is not None
        ]
    return await _generate_canvas_plan(
        message=body.message,
        graph_nodes=body.graph.nodes,
        graph_edges=body.graph.edges,
        available_node_types=available,
        conversation=conversation,
        http_request=request,
    )


# Both slash variants — redirect_slashes=False makes a missing slash a hard 404.
router.add_api_route(
    "/canvas-plan/",
    create_canvas_plan,
    methods=["POST"],
    response_model=CanvasActionPlan,
    summary="Plan Gemini canvas control actions",
)
router.add_api_route(
    "/canvas-plan",
    create_canvas_plan,
    methods=["POST"],
    response_model=CanvasActionPlan,
    include_in_schema=False,
)
