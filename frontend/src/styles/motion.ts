import type { Transition, Variants } from 'framer-motion'

/**
 * Shared AgentCanva motion primitives.
 * Only GPU-composited properties (transform, opacity, clip-path) are animated
 * to keep 60fps alongside ReactFlow.
 */

export const PRIMARY_EASE = [0.22, 1, 0.36, 1] as const

export const PANEL_SPRING: Transition = {
    type: 'spring',
    stiffness: 320,
    damping: 32,
    mass: 0.9,
}

export const MICRO_SPRING: Transition = {
    type: 'spring',
    stiffness: 450,
    damping: 28,
}

export const EDITORIAL_TRANSITION: Transition = {
    duration: 0.24,
    ease: PRIMARY_EASE,
}

/** Landing ↔ Workspace page transition (fade + y + scale). */
export const ROUTE_TRANSITION: Transition = {
    duration: 0.28,
    ease: PRIMARY_EASE,
}

/** Chat / canvas expand & collapse width. */
export const PANEL_EXPAND_TRANSITION: Transition = {
    duration: 0.3,
    ease: PRIMARY_EASE,
}

export const routePageVariants: Variants = {
    initial: { opacity: 0, y: 10, scale: 0.99 },
    animate: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: ROUTE_TRANSITION,
    },
    exit: {
        opacity: 0,
        y: -8,
        scale: 0.99,
        transition: ROUTE_TRANSITION,
    },
}

/** Inspector / slide-over drawer — fixed 260ms (not spring). */
export const drawerSlideVariants: Variants = {
    initial: { x: '100%' },
    animate: {
        x: 0,
        transition: { duration: 0.26, ease: PRIMARY_EASE },
    },
    exit: {
        x: '100%',
        transition: { duration: 0.22, ease: PRIMARY_EASE },
    },
}

/** Popover / modal: fade + scale 0.96 → 1. */
export const popoverScaleVariants: Variants = {
    initial: { opacity: 0, scale: 0.96, y: -6 },
    animate: {
        opacity: 1,
        scale: 1,
        y: 0,
        transition: { duration: 0.18, ease: PRIMARY_EASE },
    },
    exit: {
        opacity: 0,
        scale: 0.96,
        y: -6,
        transition: { duration: 0.14, ease: PRIMARY_EASE },
    },
}

/** Centered modal: fade + scale 0.96 → 1 (no y drift). */
export const modalScaleVariants: Variants = {
    initial: { opacity: 0, scale: 0.96 },
    animate: {
        opacity: 1,
        scale: 1,
        transition: { duration: 0.2, ease: PRIMARY_EASE },
    },
    exit: {
        opacity: 0,
        scale: 0.96,
        transition: { duration: 0.15, ease: PRIMARY_EASE },
    },
}

/** Inspector body crossfade when selected node changes. */
export const inspectorCrossfadeVariants: Variants = {
    initial: { opacity: 0 },
    animate: {
        opacity: 1,
        transition: { duration: 0.18, ease: PRIMARY_EASE },
    },
    exit: {
        opacity: 0,
        transition: { duration: 0.14, ease: PRIMARY_EASE },
    },
}

export const userMessageVariants: Variants = {
    initial: { opacity: 0, y: 12 },
    animate: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.22, ease: PRIMARY_EASE },
    },
}

export const assistantMessageVariants: Variants = {
    initial: { opacity: 0, y: 6 },
    animate: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.26, ease: PRIMARY_EASE },
    },
}
