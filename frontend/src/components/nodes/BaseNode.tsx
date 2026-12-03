import { Button, Card, CardBody, CardHeader, Divider, Input } from '@heroui/react'
import { Icon } from '@iconify/react'
import { createSelector } from '@reduxjs/toolkit'
import { Handle, Position, useConnection, useNodeConnections, useUpdateNodeInternals } from '@xyflow/react'
import { debounce } from 'lodash'
import isEqual from 'lodash/isEqual'
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'

import usePartialRun from '@/hooks/usePartialRun'
import store, { RootState } from '@/store/store'
import { FlowWorkflowNode } from '@/types/api_types/nodeTypeSchemas'
import { TaskStatus } from '@/types/api_types/taskSchemas'
import { getNodeTypeBorderColor } from '@/utils/connectionValidation'
import { isTargetAncestorOfSource } from '@/utils/cyclicEdgeUtils'
import { deleteNode, duplicateNode, getNodeTitle } from '@/utils/flowUtils'
import { convertToPythonVariableName } from '@/utils/variableNameUtils'

import { updateNodeDataOnly, updateNodeParentAndCoordinates, updateNodeTitle } from '../../store/flowSlice'
import { AlertContext } from '../canvas/EditorCanvas'
import styles from './BaseNode.module.css'
import NodeControls from './NodeControls'
import NodeErrorDisplay from './NodeErrorDisplay'
import NodeOutputDisplay from './NodeOutputDisplay'

export interface BaseNodeProps {
    isCollapsed: boolean
    setIsCollapsed: (collapsed: boolean) => void
    id: string
    data?: FlowWorkflowNode['data']
    children?: React.ReactNode
    style?: React.CSSProperties
    isInputNode?: boolean
    className?: string
    isResizable?: boolean
    handleOpenModal?: (isModalOpen: boolean) => void
    positionAbsoluteX?: number
    positionAbsoluteY?: number
    renderOutputHandles?: () => React.ReactNode
    hideHandles?: boolean
}

const staticStyles = {
    container: {
        position: 'relative' as const,
    },
    targetHandle: {
        top: '50%',
        left: 0,
        width: '30%',
        height: '100%',
        zIndex: 10,
        opacity: 0,
        pointerEvents: 'auto' as const,
    },
    dragHandle: {
        width: '100%',
        height: '100%',
        pointerEvents: 'none' as const,
    },
    controlsCard: {
        position: 'absolute' as const,
        top: '-45px',
        right: '0px',
        padding: '8px',
        backdropFilter: 'blur(8px)',
        backgroundColor: 'var(--background)',
        border: '1px solid var(--default-200)',
        borderRadius: '12px',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)',
        pointerEvents: 'auto' as const,
    },
    collapseButton: {
        minWidth: 'auto',
        height: '28px',
        width: '28px',
        padding: '0',
        fontSize: '0.8rem',
        marginRight: '8px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '8px',
        transition: 'all 0.2s ease',
        backgroundColor: 'var(--background)',
        border: '1px solid var(--default-200)',
    },
    controlsContainer: {
        position: 'absolute' as const,
        top: '8px',
        right: '8px',
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
    },
} as const

const baseNodeComparator = (prev: BaseNodeProps, next: BaseNodeProps) => {
    return (
        prev.isCollapsed === next.isCollapsed &&
        prev.id === next.id &&
        isEqual(prev.data, next.data) &&
        isEqual(prev.style, next.style) &&
        prev.isInputNode === next.isInputNode &&
        prev.className === next.className &&
        prev.isResizable === next.isResizable &&
        prev.positionAbsoluteX === next.positionAbsoluteX &&
        prev.positionAbsoluteY === next.positionAbsoluteY &&
        isEqual(prev.children, next.children)
    )
}

const selectInitialInputs = createSelector(
    (state: RootState) => state.flow.nodes,
    (state: RootState) => state.flow.testInputs,
    (nodes, testInputs) => {
        const inputNode = nodes.find((node) => node.type === 'InputNode')
        const inputNodeId = inputNode?.data?.title || inputNode?.id
        if (testInputs && Array.isArray(testInputs) && testInputs.length > 0) {
            const { id, ...rest } = testInputs[0]
            return { [inputNodeId as string]: rest }
        }
        return { [inputNodeId as string]: {} }
    }
)

const selectAvailableOutputs = createSelector([(state: RootState) => state.flow.nodes], (nodes) => {
    const outputs: Record<string, any> = {}
    nodes.forEach((node) => {
        if (node.data?.run) {
            outputs[node.data?.title || node.id] = node.data.run
        }
    })
    return outputs
})

const BaseNode: React.FC<BaseNodeProps> = ({
    isCollapsed,
    setIsCollapsed,
    handleOpenModal,
    id,
    data,
    children,
    style = {},
    isInputNode = false,
    className = '',
    isResizable = false,
    positionAbsoluteX,
    positionAbsoluteY,
    renderOutputHandles,
    hideHandles = false,
}) => {
    const [editingTitle, setEditingTitle] = useState(false)
    const [isRunning, setIsRunning] = useState(false)
    const [titleInputValue, setTitleInputValue] = useState('')
    const dispatch = useDispatch()

    // Use the AlertContext
    const { showAlert } = useContext(AlertContext)

    const connection = useConnection()

    // Only keep the selectors we need for this component's functionality
    const selectedNodeId = useSelector((state: RootState) => state.flow.selectedNode)
    const parentId = useSelector((state: RootState) => state.flow.nodes.find((n) => n.id === id)?.parentId)
    const nodePosition = useSelector((state: RootState) => state.flow.nodes.find((n) => n.id === id)?.position)
    const parentPosition = useSelector((state: RootState) =>
        parentId ? state.flow.nodes.find((n) => n.id === parentId)?.position : undefined
    )
    const isTool = useSelector((state: RootState) => {
        const node = state.flow.nodes.find((n) => n.id === id)
        if (node?.data?.isTool) return true

        // Check if parent is an AgentNode
        const parentNode = node?.parentId ? state.flow.nodes.find((n) => n.id === node.parentId) : undefined

        return parentNode?.type === 'AgentNode'
    })

    const initialInputs = useSelector(selectInitialInputs, isEqual)

    const availableOutputs = useSelector(selectAvailableOutputs, isEqual)

    const { executePartialRun, loading } = usePartialRun(dispatch)

    const handleDelete = () => {
        deleteNode(id, selectedNodeId, dispatch)
    }

    const handleDuplicate = () => {
        if (!data) {
            console.error('Node data not found')
            return
        }

        duplicateNode(id, dispatch, store.getState as () => RootState)
    }
    const nodeData = data
    const edges = useSelector((state: RootState) => state.flow.edges, isEqual)
    const nodes = useSelector((state: RootState) => state.flow.nodes, isEqual)
    const node = nodes.find((n) => n.id === id)
    const nodeType = node?.type

    const updateNodeInternals = useUpdateNodeInternals()

    const [predecessorNodes, setPredecessorNodes] = useState(() => {
        return edges
            .filter((edge) => edge.target === id)
            .map((edge) => {
                const sourceNode = nodes.find((node) => node.id === edge.source)
                if (!sourceNode) return null
                if (sourceNode.type === 'RouterNode' && edge.sourceHandle) {
                    return {
                        ...sourceNode,
                        handle_id: edge.targetHandle,
                    }
                }
                return sourceNode
            })
            .filter(Boolean)
    })

    const handleDetach = () => {
        if (!data || !nodePosition || !parentPosition) return

        // Add parent's position to maintain absolute position after detaching
        const absolutePosition = {
            x: nodePosition.x + parentPosition.x,
            y: nodePosition.y + parentPosition.y,
        }

        dispatch(
            updateNodeParentAndCoordinates({
                nodeId: id,
                parentId: undefined,
                position: absolutePosition,
            })
        )
    }

    const handlePartialRun = async () => {
        if (!data) {
            return
        }
        setIsRunning(true)
        // Clear the current node's run data before starting new run
        dispatch(
            updateNodeDataOnly({
                id,
                data: {
                    run: undefined,
                    taskStatus: 'RUNNING',
                    error: undefined,
                },
            })
        )

        const rerunPredecessors = false
        const workflowId = window.location.pathname.split('/').pop()
        if (!workflowId) return

        try {
            const result = await executePartialRun({
                workflowId,
                nodeId: data.title,
                initialInputs,
                partialOutputs: availableOutputs,
                rerunPredecessors,
            })

            if (result) {
                showAlert('Node execution completed successfully', 'success')
            }
        } catch (error: any) {
            console.error('Error running node:', error)
            const errorMessage =
                error.response?.data?.detail || 'Node execution failed. Please check the inputs and try again.'
            showAlert(errorMessage, 'danger')
        } finally {
            setIsRunning(false)
        }
    }

    const isSelected = String(id) === String(selectedNodeId)

    const status = data?.run ? 'completed' : ''

    const nodeRunStatus: TaskStatus = data?.taskStatus as TaskStatus
    const statusAttr = String(nodeRunStatus || (status === 'completed' ? 'COMPLETED' : '')).toUpperCase()

    // Warm AgentCanva borders (terracotta / forest) — not Apple blue.
    let borderColor = 'var(--ac-border, #E5E0D5)'
    let borderWidth = 1

    switch (nodeRunStatus) {
        case 'PENDING':
            borderColor = '#C4A35A'
            borderWidth = 2
            break
        case 'RUNNING':
            borderColor = 'var(--ac-accent, #D97757)'
            borderWidth = 2
            break
        case 'COMPLETED':
            borderColor = 'var(--ac-success, #2E7D5B)'
            borderWidth = 2
            break
        case 'FAILED':
            borderColor = 'var(--ac-danger, #B83A2D)'
            borderWidth = 2
            break
        case 'CANCELED':
            borderColor = 'var(--ac-stone, #8C877B)'
            borderWidth = 2
            break
        case 'PAUSED':
            borderColor = '#C4A35A'
            borderWidth = 2
            break
        default:
            if (status === 'completed') {
                borderColor = 'var(--ac-success, #2E7D5B)'
                borderWidth = 2
            } else if (isSelected) {
                borderColor = 'var(--ac-accent, #D97757)'
                borderWidth = 2
            }
    }

    const { backgroundColor, ...restStyle } = style || {}
    const typeRingColor = getNodeTypeBorderColor(nodeType, data?.color)

    const cardStyle = React.useMemo(
        () =>
            ({
                ...restStyle,
                backgroundColor: backgroundColor || 'var(--ac-elevated, #FFFFFF)',
                borderWidth,
                borderStyle: 'solid' as const,
                borderColor,
                outline: 'none',
                boxShadow: 'var(--ac-shadow-soft, 0 1px 3px rgba(26, 25, 21, 0.05))',
                transition: 'border-color 0.2s ease, border-width 0.2s ease, box-shadow 0.2s ease',
                pointerEvents: 'auto' as const,
                color: 'var(--ac-ink, #1A1915)',
                // Always visible so connection handles outside the card edge aren't clipped
                overflow: 'visible',
                ...(isCollapsed
                    ? {
                          minHeight: 0,
                          height: 'auto',
                          maxHeight: 'none',
                      }
                    : {}),
                ['--node-type-ring' as string]: typeRingColor,
            }) as React.CSSProperties,
        [restStyle, backgroundColor, borderColor, borderWidth, typeRingColor, isCollapsed]
    )

    const handleTitleChange = (newTitle: string) => {
        const validTitle = convertToPythonVariableName(newTitle)
        if (validTitle && validTitle !== getNodeTitle(data)) {
            dispatch(updateNodeTitle({ nodeId: id, newTitle: validTitle }))
        }
    }

    const headerStyle = React.useMemo(
        () => ({
            position: 'relative' as const,
            paddingTop: isCollapsed ? '6px' : '8px',
            paddingBottom: isCollapsed ? '6px' : '16px',
            overflow: 'visible' as const,
        }),
        [isCollapsed]
    )

    const titleStyle = React.useMemo(
        () => ({
            marginBottom: isCollapsed ? '0px' : '8px',
        }),
        [isCollapsed]
    )

    const resizableClass = isResizable ? 'w-full h-full' : ''

    interface HandleRowProps {
        id: string
        keyName: string
    }

    const InputHandleRow: React.FC<HandleRowProps> = ({ id, keyName }) => {
        const connections = useNodeConnections({ id: id, handleType: 'target', handleId: keyName })
        // Keep collapsed nodes connectable; only block already-occupied non-branch targets
        const isConnectable = connections.length === 0 || String(keyName).startsWith('branch')
        return (
            <div
                className={`${styles.handleRow} ${isCollapsed ? styles.handleRowCollapsed : ''} w-full justify-end`}
                key={keyName}
                id={`input-${keyName}-row`}
            >
                <div className={`${styles.handleCell} ${styles.inputHandleCell}`} id={`input-${keyName}-handle`}>
                    <Handle
                        type="target"
                        position={Position.Left}
                        id={String(id)}
                        className={`${styles.handle} ${styles.handleLeft} ${isCollapsed ? styles.collapsedHandleInput : ''}`}
                        isConnectable={isConnectable}
                    />
                </div>
                {!isCollapsed && (
                    <>
                        <div className="border-r border-gray-200 h-full mx-0" />
                        <div
                            className="align-center flex flex-grow flex-shrink ml-[0.5rem] max-w-full overflow-hidden"
                            id={`input-${keyName}-label`}
                        >
                            <span
                                className={`${styles.handleLabel} text-sm font-medium cursor-pointer hover:text-primary
                                mr-auto overflow-hidden text-ellipsis whitespace-nowrap`}
                            >
                                {String(keyName)}
                            </span>
                        </div>
                    </>
                )}
            </div>
        )
    }

    const finalPredecessors = useMemo(() => {
        const updatedPredecessorNodes = edges
            .filter((edge) => edge.target === id)
            .map((edge) => {
                const sourceNode = nodes.find((node) => node.id === edge.source)
                if (!sourceNode) return null
                if (sourceNode.type === 'RouterNode' && edge.sourceHandle) {
                    return {
                        ...sourceNode,
                        handle_id: edge.sourceHandle,
                    }
                }
                return sourceNode
            })
            .filter(Boolean)

        let result = updatedPredecessorNodes

        if (connection.inProgress && connection.toNode && connection.toNode.id === id) {
            // Check if nodes have the same parent or both have no parent
            const fromNodeParentId = connection.fromNode?.parentId
            const toNodeParentId = connection.toNode?.parentId
            const canConnect =
                fromNodeParentId === toNodeParentId &&
                !isTargetAncestorOfSource(connection.fromNode.id, connection.toNode.id, nodes, edges)

            if (
                canConnect &&
                connection.fromNode &&
                !updatedPredecessorNodes.find((node: any) => node.id === connection.fromNode.id)
            ) {
                if (connection.fromNode.type === 'RouterNode' && connection.fromHandle) {
                    result = [
                        ...updatedPredecessorNodes,
                        {
                            id: connection.fromNode.id,
                            type: connection.fromNode.type,
                            handle_id: connection.fromHandle.id,
                            data: {
                                title:
                                    (connection.fromNode.data as { title?: string })?.title || connection.fromNode.id,
                            },
                        },
                    ]
                } else {
                    result = [
                        ...updatedPredecessorNodes,
                        {
                            id: connection.fromNode.id,
                            type: connection.fromNode.type,
                            data: {
                                title:
                                    (connection.fromNode.data as { title?: string })?.title || connection.fromNode.id,
                            },
                        },
                    ]
                }
            }
        }
        // deduplicate
        result = result.filter((node, index, self) => self.findIndex((n) => n.id === node.id) === index)
        return result
    }, [edges, nodes, connection, id])

    useEffect(() => {
        // Use lodash's isEqual for efficient deep comparison
        if (!isEqual(finalPredecessors, predecessorNodes)) {
            setPredecessorNodes(finalPredecessors)
            // Defer internals while a wire is in progress — ephemeral preview handles
            // resize the node; updating internals mid-drag fueled layout storms.
            if (connection.inProgress) return
            updateNodeInternals(id)
        }
    }, [finalPredecessors, predecessorNodes, id, updateNodeInternals, connection.inProgress])

    // After a wire drag ends, refresh handle geometry once (skipped updates above).
    const wasConnectingRef = useRef(false)
    useEffect(() => {
        if (connection.inProgress) {
            wasConnectingRef.current = true
            return
        }
        if (!wasConnectingRef.current) return
        wasConnectingRef.current = false
        const raf = requestAnimationFrame(() => updateNodeInternals(id))
        return () => cancelAnimationFrame(raf)
    }, [connection.inProgress, id, updateNodeInternals])

    // Recalculate handle/edge positions after collapse toggles (DOM size changes)
    useEffect(() => {
        // Defer one frame so layout has applied collapsed/expanded dimensions
        const raf = requestAnimationFrame(() => {
            updateNodeInternals(id)
        })
        return () => cancelAnimationFrame(raf)
    }, [isCollapsed, id, updateNodeInternals])

    const renderHandles = () => {
        if (!nodeData || hideHandles || isTool) {
            return null
        }
        const dedupedPredecessors = finalPredecessors.filter(
            (node, index, self) => self.findIndex((n) => n.id === node.id) === index
        )

        return (
            <div className={`${styles.handlesWrapper}`} id="handles">
                {/* Input Handles */}
                <div className={`${styles.handlesColumn} ${styles.inputHandlesColumn}`} id="input-handles">
                    {dedupedPredecessors.map((node) => {
                        const handleId =
                            node.type === 'RouterNode' && node.handle_id
                                ? node.data?.title + '.' + node.handle_id
                                : String(node.data?.title || node.id || '')
                        // set node id for router node as node.id + node.data.title
                        const nodeId = node.type === 'RouterNode' ? node?.id + '.' + node?.handle_id : node?.id
                        return (
                            <InputHandleRow
                                key={`input-handle-row-${node.id}-${handleId}`}
                                id={nodeId}
                                keyName={handleId}
                            />
                        )
                    })}
                </div>

                {/* Output Handles */}
                {renderOutputHandles && renderOutputHandles()}
            </div>
        )
    }

    const nodeRef = useRef<HTMLDivElement | null>(null)

    const debouncedTitleChange = useMemo(
        () =>
            debounce((newTitle: string) => {
                handleTitleChange(newTitle)
            }, 300),
        []
    )

    // Cleanup debounced function
    useEffect(() => {
        return () => {
            debouncedTitleChange.cancel()
        }
    }, [debouncedTitleChange])

    return (
        <>
            <div
                style={staticStyles.container}
                draggable={false}
                className={`group ${resizableClass}`}
                id={`node-${id}`}
            >
                <div className={resizableClass}>
                    {connection.inProgress && (
                        <Handle
                            key={`handle-${id}`}
                            type="target"
                            position={Position.Left}
                            id={`node-body-${id}`}
                            style={staticStyles.targetHandle}
                            isConnectable={true}
                            isConnectableStart={false}
                        />
                    )}

                    <div className={`react-flow__node-drag-handle ${resizableClass}`} style={staticStyles.dragHandle}>
                        <Card
                            key={`card-${id}`}
                            className={[
                                'base-node',
                                className || '',
                                resizableClass,
                                isCollapsed ? styles.collapsedCard : '',
                                nodeRunStatus === 'RUNNING' ? styles.runningBreath : '',
                                statusAttr === 'COMPLETED' || status === 'completed'
                                    ? styles.completed
                                    : '',
                            ]
                                .filter(Boolean)
                                .join(' ')}
                            data-status={statusAttr || undefined}
                            data-collapsed={isCollapsed ? 'true' : undefined}
                            style={cardStyle}
                            shadow="none"
                            radius="sm"
                            classNames={{
                                base: `bg-[var(--ac-elevated,#FFFFFF)] text-[var(--ac-ink,#1A1915)] border-solid border-[var(--ac-border,#E5E0D5)] shadow-none !outline-none !overflow-visible ${
                                    isCollapsed ? '!min-h-0 h-auto' : ''
                                } ${
                                    isSelected
                                        ? 'border-[2px] !border-[var(--ac-accent,#D97757)]'
                                        : nodeRunStatus === 'RUNNING'
                                          ? 'border-[2px] !border-[var(--ac-accent,#D97757)]'
                                          : nodeRunStatus === 'COMPLETED' || status === 'completed'
                                            ? 'border-[2px] !border-[var(--ac-success,#2E7D5B)]'
                                            : nodeRunStatus === 'FAILED'
                                              ? 'border-[2px] !border-[var(--ac-danger,#B83A2D)]'
                                              : 'border'
                                } group-hover:border-[var(--ac-border-hover,#D4CEC1)]`,
                                body: isCollapsed
                                    ? '!overflow-visible !min-h-0 !p-0 !py-0 !px-0'
                                    : '!overflow-visible',
                                header: '!overflow-visible',
                            }}
                        >
                            {data && (
                                <CardHeader key={`header-${id}`} style={headerStyle}>
                                    {editingTitle ? (
                                        <Input
                                            autoFocus
                                            value={titleInputValue}
                                            size="sm"
                                            variant="bordered"
                                            radius="lg"
                                            onChange={(e) => {
                                                const validValue = convertToPythonVariableName(e.target.value)
                                                setTitleInputValue(validValue)
                                                debouncedTitleChange(validValue)
                                            }}
                                            onBlur={() => setEditingTitle(false)}
                                            onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                                                if (e.key === 'Enter' || e.key === 'Escape') {
                                                    e.stopPropagation()
                                                    e.preventDefault()
                                                    debouncedTitleChange.flush()
                                                    setEditingTitle(false)
                                                }
                                            }}
                                            classNames={{
                                                input: 'text-foreground dark:text-white',
                                                inputWrapper:
                                                    'dark:bg-default-100/50 bg-default-100/50 backdrop-blur-sm',
                                            }}
                                        />
                                    ) : (
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                marginBottom: isCollapsed ? 0 : undefined,
                                            }}
                                        >
                                            {data.logo && !isCollapsed && (
                                                <img
                                                    src={data.logo}
                                                    alt="Node Logo"
                                                    className="mr-2 max-h-8 max-w-8 mb-3"
                                                />
                                            )}
                                            <h3
                                                className={`${styles.nodeTitle} text-sm font-semibold cursor-pointer hover:text-primary transition-colors`}
                                                style={titleStyle}
                                                onClick={() => {
                                                    setTitleInputValue(getNodeTitle(data))
                                                    setEditingTitle(true)
                                                }}
                                            >
                                                {getNodeTitle(data)}
                                            </h3>
                                        </div>
                                    )}

                                    <div style={staticStyles.controlsContainer}>
                                        <Button
                                            key={`collapse-btn-${id}`}
                                            size="sm"
                                            variant="flat"
                                            className="dark:bg-default-100/20 dark:border-default-700"
                                            style={staticStyles.collapseButton}
                                            onPress={() => {
                                                setIsCollapsed(!isCollapsed)
                                            }}
                                        >
                                            <Icon
                                                icon={
                                                    isCollapsed
                                                        ? 'solar:alt-arrow-down-linear'
                                                        : 'solar:alt-arrow-up-linear'
                                                }
                                                width={16}
                                                className="text-default-600 dark:text-default-400"
                                            />
                                        </Button>
                                    </div>
                                </CardHeader>
                            )}
                            {!isCollapsed && <Divider key={`divider-${id}`} className="dark:bg-default-700" />}

                            <CardBody
                                key={`body-${id}`}
                                className={isCollapsed ? 'px-0 py-0 min-h-0' : 'px-3 py-2'}
                            >
                                <div
                                    className={`${styles.nodeWrapper} ${isCollapsed ? styles.nodeWrapperCollapsed : ''}`}
                                    ref={nodeRef}
                                    id={`node-${id}-wrapper`}
                                >
                                    {renderHandles()}
                                </div>
                                {/* Children own their collapsed chrome (handles must stay for InputNode). */}
                                {children}
                                {/* Drop heavy body chrome when collapsed so the card can shrink */}
                                {!isCollapsed && nodeData?.error && <NodeErrorDisplay error={nodeData?.error} />}
                                {!isCollapsed && nodeData?.run ? (
                                    <div
                                        className={styles.liveOutputPreview}
                                        data-live-output-preview
                                        onWheelCapture={(e) => e.stopPropagation()}
                                    >
                                        <NodeOutputDisplay
                                            key={`output-display-${id}`}
                                            output={nodeData.run}
                                            maxHeight="none"
                                        />
                                    </div>
                                ) : null}
                            </CardBody>
                        </Card>
                    </div>
                </div>

                <NodeControls
                    id={id}
                    isRunning={isRunning}
                    loading={loading}
                    isInputNode={isInputNode}
                    hasRun={data?.run !== undefined}
                    handlePartialRun={handlePartialRun}
                    handleDelete={!isInputNode && nodeType !== 'OutputNode' ? handleDelete : undefined}
                    handleDuplicate={!isInputNode && nodeType !== 'OutputNode' ? handleDuplicate : undefined}
                    handleOpenModal={handleOpenModal}
                    handleDetach={parentId ? handleDetach : undefined}
                />
            </div>
        </>
    )
}

export default React.memo(BaseNode, baseNodeComparator)
