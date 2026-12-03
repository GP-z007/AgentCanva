"""RetrieverNode without vector_index_id must be stripped from canvas plans."""

from acanva.schemas.canvas_plan_schemas import (
    AddNodeAction,
    ConnectNodesAction,
    normalize_canvas_action_plan,
)


def test_drops_retriever_add_without_vector_index_id():
    plan = normalize_canvas_action_plan(
        {
            "assistant_message": "Added a Retriever for your PDF.",
            "actions": [
                {
                    "type": "add_node",
                    "node_type": "RetrieverNode",
                    "label": "Document Retriever",
                    "node_id": "retriever-1",
                    "position": {"x": 100, "y": 100},
                    "config_json": '{"top_k": 5}',
                },
                {
                    "type": "connect_nodes",
                    "source_id": "input_node",
                    "target_id": "retriever-1",
                },
                {
                    "type": "connect_nodes",
                    "source_id": "retriever-1",
                    "target_id": "Planner",
                },
                {"type": "run_workflow", "input_payload_json": "{}"},
            ],
        }
    )
    assert not any(
        isinstance(a, AddNodeAction) and a.node_type == "RetrieverNode" for a in plan.actions
    )
    assert not any(
        isinstance(a, ConnectNodesAction)
        and ("retriever-1" in (a.source_id, a.target_id))
        for a in plan.actions
    )
    assert any(a.type == "run_workflow" for a in plan.actions)
    assert "vector index" in plan.assistant_message.lower() or "multimodal" in plan.assistant_message.lower()


def test_keeps_retriever_with_vector_index_id():
    plan = normalize_canvas_action_plan(
        {
            "assistant_message": "Wired Retriever to the ready index.",
            "actions": [
                {
                    "type": "add_node",
                    "node_type": "RetrieverNode",
                    "label": "KB",
                    "node_id": "retriever-ok",
                    "position": {"x": 0, "y": 0},
                    "config_json": '{"vector_index_id": "VI1", "top_k": 3}',
                },
                {
                    "type": "connect_nodes",
                    "source_id": "input_node",
                    "target_id": "retriever-ok",
                },
            ],
        }
    )
    retrievers = [
        a for a in plan.actions if isinstance(a, AddNodeAction) and a.node_type == "RetrieverNode"
    ]
    assert len(retrievers) == 1
    assert retrievers[0].config.get("vector_index_id") == "VI1"
    assert any(
        isinstance(a, ConnectNodesAction) and a.target_id == "retriever-ok" for a in plan.actions
    )
