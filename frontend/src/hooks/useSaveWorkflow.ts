import { debounce } from 'lodash'
import { useCallback, useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'

import { FlowWorkflowEdge as Edge, FlowWorkflowNode } from '@/types/api_types/nodeTypeSchemas'
import { SpurType, WorkflowCreateRequest, WorkflowNode } from '@/types/api_types/workflowSchemas'

import { setWorkflowID } from '../store/flowSlice'
import store, { RootState } from '../store/store'
import { createWorkflow, updateWorkflow } from '../utils/api'
import {
    WORKSPACE_WORKFLOW_STORAGE_KEY,
    broadcastWorkflowMeta,
} from '../utils/defaultGeminiAgentWorkflow'

function isLocalDraftId(workflowID: string | null | undefined): boolean {
    return !workflowID || workflowID === 'null' || workflowID === 'undefined' || workflowID.startsWith('local-')
}

/** Serialize current Redux flow into a WorkflowCreateRequest body. */
export function buildWorkflowCreateRequestFromState(
    state: RootState['flow'] = store.getState().flow
): WorkflowCreateRequest | null {
    const { nodes, edges, nodeConfigs, projectName, testInputs, spurType } = state
    if (!nodes.length) return null

    const updatedNodes = nodes
        .filter((node): node is FlowWorkflowNode => node !== null && node !== undefined)
        .map((node) => {
            const config = nodeConfigs[node.id] || {}
            const title = config.title || node.data.title

            if (node.type === 'RouterNode') {
                return {
                    ...node,
                    config: {
                        ...config,
                        route_map: config.route_map || {},
                    },
                    title,
                    parent_id: node.parentId || null,
                    dimensions: node.measured,
                }
            }

            return {
                ...node,
                config,
                title,
                parent_id: node.parentId || null,
                dimensions: node.type === 'ForLoopNode' ? node.measured : undefined,
            }
        })

    return {
        name: projectName,
        description: '',
        definition: {
            nodes: updatedNodes.map(
                (node) =>
                    ({
                        id: node.id,
                        title: node.title,
                        node_type: node.type,
                        config: node.config,
                        coordinates: node.position,
                        parent_id: node.parent_id || null,
                        dimensions: node.dimensions,
                    }) as WorkflowNode
            ),
            links: edges.map((edge: Edge) => {
                const sourceNode = updatedNodes.find((node) => node?.id === edge.source)
                const targetNode = updatedNodes.find((node) => node?.id === edge.target)

                if (sourceNode?.type === 'RouterNode') {
                    return {
                        source_id: sourceNode?.id || '',
                        target_id: targetNode?.id || '',
                        source_handle: edge.sourceHandle,
                        target_handle: edge.targetHandle,
                    }
                }
                return {
                    source_id: sourceNode?.id || '',
                    target_id: targetNode?.id || '',
                }
            }),
            test_inputs: testInputs,
            spur_type: spurType || SpurType.WORKFLOW,
        },
    }
}

/**
 * Immediately persist the live canvas so start_run sees canvas-plan mutations
 * (debounced autosave alone can race cursor playback → run).
 */
export async function persistWorkflowFromStore(workflowID?: string | null): Promise<string | null> {
    const state = store.getState().flow
    const id = workflowID ?? state.workflowID
    const body = buildWorkflowCreateRequestFromState(state)
    if (!body || isLocalDraftId(id)) return id || null
    try {
        await updateWorkflow(id as string, body)
        return id as string
    } catch (error) {
        console.warn('Failed to persist workflow before run:', error)
        return id as string
    }
}

export type SaveWorkflowOverrides = {
    /** Apply before debounce so rename isn't lost to a stale valuesRef. */
    workflowName?: string
}

export type SaveWorkflowFn = ((overrides?: SaveWorkflowOverrides) => void) & {
    /** Flush pending debounced save (blur / leave page). */
    flush: () => void
}

export const useSaveWorkflow = (): SaveWorkflowFn => {
    const dispatch = useDispatch()
    const nodes = useSelector((state: RootState) => state.flow.nodes)
    const edges = useSelector((state: RootState) => state.flow.edges)
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs)
    const workflowID = useSelector((state: RootState) => state.flow.workflowID)
    const workflowInputVariables = useSelector((state: RootState) => state.flow.workflowInputVariables)
    const workflowName = useSelector((state: RootState) => state.flow.projectName)
    const testInputs = useSelector((state: RootState) => state.flow.testInputs)
    const spurType = useSelector((state: RootState) => state.flow.spurType) || SpurType.WORKFLOW

    // Create a ref to store the current values
    const valuesRef = useRef({
        nodes,
        edges,
        nodeConfigs,
        workflowID,
        workflowInputVariables,
        workflowName,
        testInputs,
        spurType,
    })

    // Update the ref when values change
    useEffect(() => {
        valuesRef.current = {
            nodes,
            edges,
            nodeConfigs,
            workflowID,
            workflowInputVariables,
            workflowName,
            testInputs,
            spurType,
        }
    }, [nodes, edges, nodeConfigs, workflowID, workflowInputVariables, workflowName, testInputs, spurType])

    // Create the debounced save function once
    const debouncedSave = useRef(
        debounce(async () => {
            const { workflowID, workflowName } = valuesRef.current
            // Prefer live store so a flush mid-playback sees latest edges/nodes.
            const updatedWorkflow = buildWorkflowCreateRequestFromState(store.getState().flow)

            if (!updatedWorkflow) {
                // Canvas not initialized yet — renaming before initializeFlow would
                // overwrite the persisted definition with an empty graph.
                return
            }

            try {
                if (isLocalDraftId(workflowID)) {
                    // Persist local drafts (or race before redux ID is set) via create,
                    // never PUT /wf/local-*/ which 404s.
                    const created = await createWorkflow(updatedWorkflow)
                    dispatch(setWorkflowID(created.id))
                    if (typeof window !== 'undefined') {
                        window.localStorage.setItem(WORKSPACE_WORKFLOW_STORAGE_KEY, created.id)
                    }
                    broadcastWorkflowMeta({
                        id: created.id,
                        name: created.name || workflowName,
                        updated_at: created.updated_at || new Date().toISOString(),
                    })
                    return
                }

                // Write meta before await so Dashboard merge wins a navigate/fetch race.
                broadcastWorkflowMeta({
                    id: workflowID as string,
                    name: workflowName,
                    updated_at: new Date().toISOString(),
                })
                const saved = await updateWorkflow(workflowID as string, updatedWorkflow)
                broadcastWorkflowMeta({
                    id: saved?.id || (workflowID as string),
                    name: saved?.name || workflowName,
                    updated_at: saved?.updated_at || new Date().toISOString(),
                })
            } catch (error) {
                // Soft-fail: don't surface uncaught AxiosErrors in the Next overlay.
                console.warn('Failed to save workflow:', error)
            }
        }, 1000)
    ).current

    // Flush pending rename/save on leave — cancel() previously dropped header renames.
    useEffect(() => {
        return () => {
            void debouncedSave.flush()
        }
    }, [debouncedSave])

    const saveWorkflow = useCallback(
        (overrides?: SaveWorkflowOverrides) => {
            if (overrides?.workflowName !== undefined) {
                valuesRef.current.workflowName = overrides.workflowName
            }
            debouncedSave()
        },
        [debouncedSave]
    ) as SaveWorkflowFn

    saveWorkflow.flush = () => {
        void debouncedSave.flush()
    }

    return saveWorkflow
}
