"""Schemas for Gemini Canvas Control (`POST /api/agent/canvas-plan`)."""

import json
from typing import Any, Dict, List, Literal, Optional, Union

from pydantic import BaseModel, Field


class CanvasPosition(BaseModel):
    x: float
    y: float


class AddNodeAction(BaseModel):
    type: Literal["add_node"] = "add_node"
    node_type: str = Field(
        ...,
        description="Node class name, e.g. SingleLLMCallNode, PythonFuncNode, InputNode",
    )
    label: str = Field(..., description="Display label for the new node")
    position: CanvasPosition
    config: Dict[str, Any] = Field(
        default_factory=dict,
        description=(
            "Node config. For LLM nodes include system_prompt and "
            'model: "gemini-2.5-flash" (Gemini only).'
        ),
    )
    id: Optional[str] = Field(
        default=None,
        description=(
            "Planned node id for later connect/update/move/delete/inspect. "
            "Must match connect_nodes source_id/target_id when connecting newly added nodes."
        ),
    )
    node_id: Optional[str] = Field(
        default=None,
        description="Alias for planned id (Gemini flat schema uses node_id on every action)",
    )


class ConnectNodesAction(BaseModel):
    type: Literal["connect_nodes"] = "connect_nodes"
    source_id: str
    target_id: str
    source_handle: Optional[str] = None
    target_handle: Optional[str] = None


class UpdateNodeAction(BaseModel):
    type: Literal["update_node"] = "update_node"
    node_id: str
    label: Optional[str] = None
    config_patch: Dict[str, Any] = Field(default_factory=dict)


class MoveNodeAction(BaseModel):
    type: Literal["move_node"] = "move_node"
    node_id: str
    position: CanvasPosition


class DeleteNodeAction(BaseModel):
    type: Literal["delete_node"] = "delete_node"
    node_id: str


class RunWorkflowAction(BaseModel):
    type: Literal["run_workflow"] = "run_workflow"
    input_payload: Dict[str, Any] = Field(default_factory=dict)


class InspectNodeAction(BaseModel):
    type: Literal["inspect_node"] = "inspect_node"
    node_id: str


CanvasAction = Union[
    AddNodeAction,
    ConnectNodesAction,
    UpdateNodeAction,
    MoveNodeAction,
    DeleteNodeAction,
    RunWorkflowAction,
    InspectNodeAction,
]


class CanvasGraphState(BaseModel):
    """Serialized ReactFlow / workflow canvas state."""

    nodes: List[Dict[str, Any]] = Field(default_factory=list)
    edges: List[Dict[str, Any]] = Field(default_factory=list)


class CanvasConversationTurn(BaseModel):
    role: str = Field(..., description="user or assistant")
    content: str = Field(..., description="Turn text")


class CanvasPlanRequest(BaseModel):
    message: str = Field(..., description="User chat text")
    graph: CanvasGraphState = Field(
        default_factory=CanvasGraphState,
        description="Current canvas nodes and edges",
    )
    available_node_types: Optional[List[str]] = Field(
        default=None,
        description="Optional list of allowed node type names",
    )
    conversation: Optional[List[CanvasConversationTurn]] = Field(
        default=None,
        description="Optional prior chat turns for context (frontend may send)",
    )


class CanvasActionPlan(BaseModel):
    """Structured plan returned by Gemini for virtual-cursor playback."""

    assistant_message: str = Field(
        ...,
        description="Concise explanation of what the agent is doing on the canvas",
    )
    actions: List[CanvasAction] = Field(
        default_factory=list,
        description=(
            "Ordered visual UI actions. Empty when answering without canvas changes."
        ),
    )


# Gemini response_schema: no `additionalProperties` (rejected by Generative Language API).
# Free-form maps are JSON strings. Gemini requires every property listed in `required`.
CANVAS_ACTION_PLAN_LLM_SCHEMA: Dict[str, Any] = {
    "type": "object",
    "properties": {
        "assistant_message": {
            "type": "string",
            "description": "Concise explanation of the plan for the user",
        },
        "actions": {
            "type": "array",
            "description": "Ordered canvas actions; empty array if no canvas changes",
            "items": {
                "type": "object",
                "properties": {
                    "type": {
                        "type": "string",
                        "enum": [
                            "add_node",
                            "connect_nodes",
                            "update_node",
                            "move_node",
                            "delete_node",
                            "run_workflow",
                            "inspect_node",
                        ],
                    },
                    "node_type": {
                        "type": "string",
                        "description": "For add_node; else empty string",
                    },
                    "label": {
                        "type": "string",
                        "description": "For add_node / update_node; else empty string",
                    },
                    "position": {
                        "type": "object",
                        "properties": {
                            "x": {"type": "number"},
                            "y": {"type": "number"},
                        },
                        "required": ["x", "y"],
                        "description": "For add_node / move_node; else {x:0,y:0}",
                    },
                    "config_json": {
                        "type": "string",
                        "description": (
                            'JSON object string for add_node config '
                            '(e.g. {"system_prompt":"...","model":"gemini-2.5-flash"}); else "{}"'
                        ),
                    },
                    "source_id": {"type": "string"},
                    "target_id": {"type": "string"},
                    "source_handle": {"type": "string"},
                    "target_handle": {"type": "string"},
                    "node_id": {
                        "type": "string",
                        "description": (
                            "For add_node: planned id reused by connect_nodes "
                            "source_id/target_id. For update/move/delete/inspect: "
                            "existing or planned node id. Else empty string."
                        ),
                    },
                    "config_patch_json": {
                        "type": "string",
                        "description": 'JSON object string for update_node; else "{}"',
                    },
                    "input_payload_json": {
                        "type": "string",
                        "description": 'JSON object string for run_workflow; else "{}"',
                    },
                },
                "required": [
                    "type",
                    "node_type",
                    "label",
                    "position",
                    "config_json",
                    "source_id",
                    "target_id",
                    "source_handle",
                    "target_handle",
                    "node_id",
                    "config_patch_json",
                    "input_payload_json",
                ],
            },
        },
    },
    "required": ["assistant_message", "actions"],
}


def strip_additional_properties(schema: Any) -> Any:
    """Recursively remove `additionalProperties` (Gemini rejects it)."""
    if isinstance(schema, dict):
        return {
            key: strip_additional_properties(value)
            for key, value in schema.items()
            if key != "additionalProperties"
        }
    if isinstance(schema, list):
        return [strip_additional_properties(item) for item in schema]
    return schema


def gemini_canvas_plan_response_schema() -> Dict[str, Any]:
    """Return a Gemini-safe response JSON schema (no additionalProperties)."""
    return strip_additional_properties(CANVAS_ACTION_PLAN_LLM_SCHEMA)


DEFAULT_AVAILABLE_NODE_TYPES: List[str] = [
    "InputNode",
    "OutputNode",
    "SingleLLMCallNode",
    "AgentNode",
    "PythonFuncNode",
    "RouterNode",
    "CoalesceNode",
    "MergeNode",
    "StaticValueNode",
    "RetrieverNode",
    "BestOfNNode",
]


def _parse_json_object_field(value: Any, field_name: str) -> Dict[str, Any]:
    """Parse a dict or JSON-object string into a dict."""
    if value is None or value == "":
        return {}
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        text = value.strip()
        if not text or text == "{}":
            return {}
        try:
            parsed = json.loads(text)
        except json.JSONDecodeError as e:
            raise ValueError(f"Invalid JSON in {field_name}: {e}") from e
        if not isinstance(parsed, dict):
            raise ValueError(f"{field_name} must be a JSON object")
        return parsed
    raise ValueError(f"{field_name} must be an object or JSON string")


def normalize_canvas_action(raw: Dict[str, Any]) -> CanvasAction:
    """Coerce a flat LLM action dict into a typed CanvasAction."""
    action_type = raw.get("type")
    if not action_type:
        raise ValueError("Action missing type")

    def _nonempty_str(value: Any) -> Optional[str]:
        if value is None:
            return None
        if isinstance(value, str) and value.strip() == "":
            return None
        return str(value)

    if action_type == "add_node":
        position = raw.get("position") or {"x": 0, "y": 0}
        config = _parse_json_object_field(
            raw.get("config_json", raw.get("config")), "config_json"
        )
        # Lock LLM nodes to Gemini when a model is set.
        if "model" not in config and raw.get("node_type") in (
            "SingleLLMCallNode",
            "AgentNode",
            "BestOfNNode",
        ):
            config = {**config, "model": "gemini-2.5-flash"}
        # Preserve planned ids so connect_nodes can reference the same keys.
        planned_id = _nonempty_str(raw.get("id")) or _nonempty_str(raw.get("node_id"))
        return AddNodeAction(
            node_type=str(raw.get("node_type") or "SingleLLMCallNode"),
            label=str(raw.get("label") or raw.get("node_type") or "Node"),
            position=CanvasPosition.model_validate(position),
            config=config,
            id=planned_id,
            node_id=planned_id,
        )

    if action_type == "connect_nodes":
        return ConnectNodesAction(
            source_id=str(raw["source_id"]),
            target_id=str(raw["target_id"]),
            source_handle=_nonempty_str(raw.get("source_handle")),
            target_handle=_nonempty_str(raw.get("target_handle")),
        )

    if action_type == "update_node":
        return UpdateNodeAction(
            node_id=str(raw["node_id"]),
            label=_nonempty_str(raw.get("label")),
            config_patch=_parse_json_object_field(
                raw.get("config_patch_json", raw.get("config_patch")),
                "config_patch_json",
            ),
        )

    if action_type == "move_node":
        return MoveNodeAction(
            node_id=str(raw["node_id"]),
            position=CanvasPosition.model_validate(raw.get("position") or {"x": 0, "y": 0}),
        )

    if action_type == "delete_node":
        return DeleteNodeAction(node_id=str(raw["node_id"]))

    if action_type == "run_workflow":
        return RunWorkflowAction(
            input_payload=_parse_json_object_field(
                raw.get("input_payload_json", raw.get("input_payload")),
                "input_payload_json",
            )
        )

    if action_type == "inspect_node":
        return InspectNodeAction(node_id=str(raw["node_id"]))

    raise ValueError(f"Unknown action type: {action_type}")


def _retriever_config_has_vector_index(config: Optional[Dict[str, Any]]) -> bool:
    """RetrieverNode requires a non-empty vector_index_id of a ready index."""
    if not isinstance(config, dict):
        return False
    vid = config.get("vector_index_id")
    return isinstance(vid, str) and bool(vid.strip())


def _drop_actions_for_removed_ids(
    actions: List[CanvasAction], removed_ids: set[str]
) -> List[CanvasAction]:
    """Remove connect/update/move/inspect/delete that reference dropped planned ids."""
    if not removed_ids:
        return actions
    kept: List[CanvasAction] = []
    for action in actions:
        if isinstance(action, ConnectNodesAction):
            if action.source_id in removed_ids or action.target_id in removed_ids:
                continue
        elif isinstance(action, (UpdateNodeAction, MoveNodeAction, DeleteNodeAction, InspectNodeAction)):
            if action.node_id in removed_ids:
                continue
        kept.append(action)
    return kept


def normalize_canvas_action_plan(raw: Dict[str, Any]) -> CanvasActionPlan:
    actions_raw = raw.get("actions") or []
    if not isinstance(actions_raw, list):
        raise ValueError("actions must be a list")

    # Pre-assign stable planned ids when Gemini forgets node_id on add_node but
    # still invents connect source_id/target_id like "node-1" / "node-2".
    add_seq = 0
    healed: List[Dict[str, Any]] = []
    for item in actions_raw:
        if not isinstance(item, dict):
            continue
        action = dict(item)
        if action.get("type") == "add_node":
            add_seq += 1
            planned = None
            for key in ("id", "node_id"):
                val = action.get(key)
                if isinstance(val, str) and val.strip():
                    planned = val.strip()
                    break
            if not planned:
                planned = f"node-{add_seq}"
            action["id"] = planned
            action["node_id"] = planned
        healed.append(action)

    actions = [normalize_canvas_action(a) for a in healed]

    # Drop RetrieverNode adds without a real vector_index_id. Chat PDFs must use
    # Input.file multimodal (url_variables), not an unwired/unindexed Retriever —
    # otherwise NodeFactory raises ValidationError and poisons the run.
    removed_ids: set[str] = set()
    filtered: List[CanvasAction] = []
    dropped_retriever = False
    for action in actions:
        if isinstance(action, AddNodeAction) and action.node_type == "RetrieverNode":
            if not _retriever_config_has_vector_index(action.config):
                dropped_retriever = True
                for key in (action.id, action.node_id):
                    if isinstance(key, str) and key.strip():
                        removed_ids.add(key.strip())
                continue
        filtered.append(action)

    filtered = _drop_actions_for_removed_ids(filtered, removed_ids)

    assistant_message = str(raw.get("assistant_message") or "")
    if dropped_retriever and "Retriever" in assistant_message:
        # Avoid promising a Retriever that we stripped from the plan.
        note = (
            " Using the chat document attachment on Input (multimodal) instead of "
            "Retriever — no ready vector index was configured."
        )
        if note.strip() not in assistant_message:
            assistant_message = (assistant_message.rstrip() + note).strip()

    return CanvasActionPlan(
        assistant_message=assistant_message,
        actions=filtered,
    )
