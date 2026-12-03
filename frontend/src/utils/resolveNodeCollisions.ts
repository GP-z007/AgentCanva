/**
 * Deterministic AABB collision solver for React Flow–style nodes.
 *
 * Keeps `anchorNodeId` fixed and pushes overlapping neighbors on the shortest
 * separation axis, preferring +x then +y (downstream / right / down).
 *
 * Smoke example:
 *   resolveNodeCollisions([
 *     { id: 'a', position: { x: 0, y: 0 }, width: 280, height: 140 },
 *     { id: 'b', position: { x: 200, y: 5 }, width: 280, height: 140 },
 *   ], 'a')
 *   // → b at { x: 316, y: 5 } (280 + GAP on +x; shortest axis); a unchanged
 */

/** Padding (px) required between node boxes after resolution. */
export const COLLISION_GAP = 36
export const COLLISION_DEFAULT_WIDTH = 280
export const COLLISION_DEFAULT_HEIGHT = 140
/** Relaxation iterations so cascade pushes settle. */
const RELAXATION_PASSES = 18

/** Minimal node shape compatible with `@xyflow/react` Node. */
export type CollidableNode = {
    id: string
    position: { x: number; y: number }
    width?: number | null
    height?: number | null
    measured?: { width?: number | null; height?: number | null } | null
}

type Box = { id: string; x: number; y: number; w: number; h: number }

function nodeSize(node: CollidableNode): { w: number; h: number } {
    const w = node.measured?.width ?? node.width ?? COLLISION_DEFAULT_WIDTH
    const h = node.measured?.height ?? node.height ?? COLLISION_DEFAULT_HEIGHT
    return {
        w: typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : COLLISION_DEFAULT_WIDTH,
        h: typeof h === 'number' && Number.isFinite(h) && h > 0 ? h : COLLISION_DEFAULT_HEIGHT,
    }
}

function toBox(node: CollidableNode): Box {
    const { w, h } = nodeSize(node)
    return {
        id: node.id,
        x: node.position?.x ?? 0,
        y: node.position?.y ?? 0,
        w,
        h,
    }
}

/** True when AABBs overlap including {@link COLLISION_GAP} between edges. */
function overlaps(a: Box, b: Box, gap: number): boolean {
    return (
        a.x < b.x + b.w + gap &&
        a.x + a.w + gap > b.x &&
        a.y < b.y + b.h + gap &&
        a.y + a.h + gap > b.y
    )
}

function overlapX(a: Box, b: Box, gap: number): number {
    return Math.min(a.x + a.w + gap - b.x, b.x + b.w + gap - a.x)
}

function overlapY(a: Box, b: Box, gap: number): number {
    return Math.min(a.y + a.h + gap - b.y, b.y + b.h + gap - a.y)
}

/**
 * Resolve one colliding pair. Never moves `anchorId`.
 * Shortest axis; ties prefer X. Separation always pushes the movable node +x / +y.
 */
function resolvePair(a: Box, b: Box, anchorId: string, gap: number): void {
    if (a.id === anchorId && b.id === anchorId) return
    if (!overlaps(a, b, gap)) return

    const ox = overlapX(a, b, gap)
    const oy = overlapY(a, b, gap)
    const resolveOnX = ox <= oy // prefer +x axis on tie

    const aFixed = a.id === anchorId
    const bFixed = b.id === anchorId

    if (resolveOnX) {
        if (aFixed) {
            b.x = a.x + a.w + gap
        } else if (bFixed) {
            a.x = b.x + b.w + gap
        } else if (a.x > b.x || (a.x === b.x && a.id > b.id)) {
            a.x = b.x + b.w + gap
        } else {
            b.x = a.x + a.w + gap
        }
    } else if (aFixed) {
        b.y = a.y + a.h + gap
    } else if (bFixed) {
        a.y = b.y + b.h + gap
    } else if (a.y > b.y || (a.y === b.y && a.id > b.id)) {
        a.y = b.y + b.h + gap
    } else {
        b.y = a.y + a.h + gap
    }
}

/**
 * Keep `anchorNodeId` fixed; push overlapping neighbors apart with GAP padding.
 * Runs several relaxation passes for cascade overlaps, then integer-snaps x/y.
 * Pure: returns a new array (unchanged nodes keep identity when position is unchanged).
 */
export function resolveNodeCollisions<T extends CollidableNode>(
    nodes: T[],
    anchorNodeId: string
): T[] {
    if (nodes.length < 2) return nodes

    const boxes = nodes.map(toBox)
    const gap = COLLISION_GAP

    for (let pass = 0; pass < RELAXATION_PASSES; pass++) {
        let moved = false
        for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
                const a = boxes[i]
                const b = boxes[j]
                const ax = a.x
                const ay = a.y
                const bx = b.x
                const by = b.y
                resolvePair(a, b, anchorNodeId, gap)
                if (a.x !== ax || a.y !== ay || b.x !== bx || b.y !== by) {
                    moved = true
                }
            }
        }
        if (!moved) break
    }

    return nodes.map((node, i) => {
        const box = boxes[i]
        const nextX = Math.round(box.x)
        const nextY = Math.round(box.y)
        const prevX = node.position?.x ?? 0
        const prevY = node.position?.y ?? 0
        if (nextX === prevX && nextY === prevY) return node
        return {
            ...node,
            position: { ...node.position, x: nextX, y: nextY },
        }
    })
}

export default resolveNodeCollisions
