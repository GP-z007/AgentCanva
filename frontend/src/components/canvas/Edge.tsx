import { Button } from '@heroui/react'
import { Icon } from '@iconify/react'
import { BaseEdge, EdgeLabelRenderer, EdgeProps, getBezierPath, useReactFlow } from '@xyflow/react'
import React, { useCallback, useMemo } from 'react'
import { useDispatch } from 'react-redux'

import type { NodeRunStatus } from '@/types/agentcanva'

import { deleteEdge } from '../../store/flowSlice'

const staticStyles = {
    labelContainer: {
        position: 'absolute' as const,
        pointerEvents: 'all' as const,
    },
    buttonContainer: {
        display: 'flex',
        gap: '5px',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'var(--ac-elevated, #FFFFFF)',
        padding: '4px',
        borderRadius: '8px',
        boxShadow: 'var(--ac-shadow-soft, 0 1px 3px rgba(26, 25, 21, 0.05))',
        border: '1px solid var(--ac-border, #E5E0D5)',
    },
} as const

/** Idle / default edge — warm stone */
const IDLE_STROKE = '#C4BDB0'
/** Running — terracotta dashed */
const RUNNING_STROKE = '#D97757'
/** Completed — forest */
const COMPLETED_STROKE = '#2E7D5B'
/** Failed — clay red */
const FAILED_STROKE = '#B83A2D'

type EdgeRunKind = 'running' | 'completed' | 'failed' | 'idle'

function normalizeStatus(status?: NodeRunStatus | string): string {
    return String(status || '').toUpperCase()
}

function resolveEdgeRunKind(sourceStatus?: string, targetStatus?: string): EdgeRunKind {
    const s = normalizeStatus(sourceStatus)
    const t = normalizeStatus(targetStatus)
    if (s === 'FAILED' || t === 'FAILED') return 'failed'
    if (s === 'RUNNING' || t === 'RUNNING') return 'running'
    if (s === 'COMPLETED' && (t === 'COMPLETED' || t === 'RUNNING' || !t)) return 'completed'
    if (s === 'COMPLETED' && t === 'PENDING') return 'completed'
    return 'idle'
}

function strokeForKind(kind: EdgeRunKind): string {
    switch (kind) {
        case 'running':
            return RUNNING_STROKE
        case 'completed':
            return COMPLETED_STROKE
        case 'failed':
            return FAILED_STROKE
        default:
            return IDLE_STROKE
    }
}

interface CustomEdgeProps extends EdgeProps {
    data: {
        onPopoverOpen?: (data: unknown) => void
        showPlusButton?: boolean
    }
    readOnly?: boolean
}

const CustomEdge: React.FC<CustomEdgeProps> = ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    style = {},
    data,
    markerEnd,
    source,
    target,
    readOnly = false,
}) => {
    const { onPopoverOpen, showPlusButton } = data || {}
    const reactFlowInstance = useReactFlow()
    const dispatch = useDispatch()
    const sourceNode = reactFlowInstance.getNode(source)
    const targetNode = reactFlowInstance.getNode(target)

    const sourceStatus = (sourceNode?.data as { taskStatus?: string } | undefined)?.taskStatus
    const targetStatus = (targetNode?.data as { taskStatus?: string } | undefined)?.taskStatus
    const runKind = resolveEdgeRunKind(sourceStatus, targetStatus)
    const edgeRunColor = runKind === 'idle' ? undefined : strokeForKind(runKind)

    const [edgePath, labelX, labelY] = useMemo(
        () =>
            getBezierPath({
                sourceX,
                sourceY,
                sourcePosition,
                targetX,
                targetY,
                targetPosition,
            }),
        [sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition]
    )

    const labelStyle = useMemo(
        () => ({
            ...staticStyles.labelContainer,
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
        }),
        [labelX, labelY]
    )

    const handleAddNode = useCallback(() => {
        if (!sourceNode || !targetNode) {
            console.error('Source or target node not found')
            return
        }
        onPopoverOpen?.({
            sourceNode: {
                id: sourceNode.id,
                position: sourceNode.position,
                data: sourceNode.data,
            },
            targetNode: {
                id: targetNode.id,
                position: targetNode.position,
                data: targetNode.data,
            },
            edgeId: id,
        })
    }, [sourceNode, targetNode, id, onPopoverOpen])

    const handleDeleteEdge = useCallback(
        (event: React.MouseEvent) => {
            event.stopPropagation()
            dispatch(deleteEdge({ edgeId: id }))
        },
        [id, dispatch]
    )

    const combinedStyle = useMemo(() => {
        const stroke = edgeRunColor ?? IDLE_STROKE
        return {
            strokeWidth: 2,
            stroke,
            // CSS variable consumed by canvasWarm.module.css (!important override)
            ['--ac-edge-stroke' as string]: stroke,
            ...(runKind === 'running'
                ? {
                      strokeDasharray: '7 5',
                      strokeWidth: 2.5,
                  }
                : edgeRunColor
                  ? { strokeWidth: 2.5 }
                  : {}),
            ...style,
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(style), edgeRunColor, runKind])

    return (
        <>
            <BaseEdge
                path={edgePath}
                markerEnd={markerEnd}
                style={combinedStyle}
                className={runKind !== 'idle' ? `ac-edge--${runKind}` : undefined}
            />

            {showPlusButton && !readOnly && (
                <EdgeLabelRenderer>
                    <div style={labelStyle} className="nodrag nopan">
                        <div style={staticStyles.buttonContainer}>
                            <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                radius="sm"
                                onClick={handleAddNode}
                                className="bg-background hover:bg-default-100"
                            >
                                <Icon
                                    icon="solar:add-circle-bold-duotone"
                                    style={{ color: 'var(--ac-accent, #D97757)' }}
                                    width={20}
                                />
                            </Button>
                            <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                radius="sm"
                                onClick={handleDeleteEdge}
                                className="bg-background hover:bg-default-100"
                            >
                                <Icon
                                    icon="solar:trash-bin-trash-bold-duotone"
                                    style={{ color: 'var(--ac-danger, #B83A2D)' }}
                                    width={20}
                                />
                            </Button>
                        </div>
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    )
}

export default React.memo(CustomEdge)
