/** Starter chips shown on the empty chat state. */
export const CHAT_STARTER_CHIPS = [
    'Build & run a 3-agent research canvas',
    'Add a Python verification node',
    'Optimize & arrange my graph',
] as const

export type ChatStarterChip = (typeof CHAT_STARTER_CHIPS)[number]

export const CHAT_EMPTY_GREETING = 'What should we build on the canvas?'

/** Default left-pane width relative to the workspace shell. */
export const CHAT_PANE_WIDTH = '42%'
