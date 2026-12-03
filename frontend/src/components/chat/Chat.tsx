'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'

import type { ChatInlineCallout } from '@/services/api'
import type { ChatAttachment, ChatMessage, ThinkingStep } from '@/types/agentcanva'
import { getSession } from '@/utils/api'

import type { CanvasPlaybackRunResult } from '../../hooks/useCanvasCursorPlayback'
import {
    ChatAttachment as HookChatAttachment,
    ExecutionStep,
    useChatWorkflowExecution,
} from '../../hooks/useChatWorkflowExecution'
import { RootState } from '../../store/store'
import { CHAT_NOTICE_THINKING, useAgentStore } from '../../store/useAgentStore'
import ChatPane from './ChatPane'

export interface ChatCanvasControl {
    handleChatSend: (
        message: string,
        attachments?: HookChatAttachment[],
        priorMessages?: Array<{ role: string; message: string }>
    ) => Promise<CanvasPlaybackRunResult>
    isPlaying: boolean
    isRunLoading: boolean
    runError: string | null
    /** Structured warm-red callout for ChatPane strip. */
    callout?: ChatInlineCallout | null
    liveSteps: ExecutionStep[]
    statusMessage: string | null
    /** Progressive status while Gemini plans / cursor plays / workflow runs. */
    progressStatus?: string | null
    clearStatusMessage: () => void
    /** Stop playback / cancel in-flight run (composer Stop). */
    cancel?: () => void
}

interface ChatProps {
    workflowID?: string
    onSendMessage?: (message: string) => Promise<void>
    /** Backend session id (sessions page) — loads messages from API. */
    sessionId?: string
    /** When set (workspace ChatCanvas), use canvas-plan / start_run path with shared execution state. */
    canvasControl?: ChatCanvasControl
    /** Deep-link / landing prompt — auto-sent once after hydrate. */
    initialPrompt?: string | null
    onStop?: () => void
    /** Collapse chat pane into the canvas (workspace chrome). */
    onHideChat?: () => void
}

interface LocalMessage {
    id?: string
    role: string
    message: string
    runId?: string
    steps?: ExecutionStep[]
    thinking?: string
}

function isPersistedWorkflowId(id: string | null | undefined): id is string {
    return !!id && id !== 'null' && id !== 'undefined' && !id.startsWith('local-')
}

/** Stable localStorage key for chat messages belonging to a workflow/project. */
function chatStorageKey(workflowId: string): string {
    return `agentcanva_chat_messages_${workflowId}`
}

function loadStoredMessages(workflowId: string): LocalMessage[] {
    if (typeof window === 'undefined') return []
    try {
        const raw = window.localStorage.getItem(chatStorageKey(workflowId))
        if (!raw) return []
        const parsed = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        return parsed
            .filter((m) => m && typeof m.role === 'string' && typeof m.message === 'string')
            .map((m) => ({
                role: m.role,
                message: m.message,
                runId: typeof m.runId === 'string' ? m.runId : undefined,
                thinking: typeof m.thinking === 'string' ? m.thinking : undefined,
            }))
    } catch (e) {
        console.error('Error parsing stored chat messages:', e)
        return []
    }
}

function saveStoredMessages(workflowId: string, messages: LocalMessage[]) {
    if (typeof window === 'undefined') return
    try {
        const slim = messages.map(({ role, message, runId, thinking }) => ({
            role,
            message,
            ...(runId ? { runId } : {}),
            ...(thinking ? { thinking } : {}),
        }))
        window.localStorage.setItem(chatStorageKey(workflowId), JSON.stringify(slim))
    } catch (e) {
        console.warn('Failed to persist chat messages:', e)
    }
}

function toThinkingSteps(steps?: ExecutionStep[]): ThinkingStep[] | undefined {
    if (!steps?.length) return undefined
    return steps.map((s, i) => ({
        id: `step-${s.nodeId || i}`,
        title: s.title,
        status: s.status,
        detail: s.detail,
        nodeId: s.nodeId,
    }))
}

function toChatMessages(messages: LocalMessage[]): ChatMessage[] {
    return messages.map((m, i) => ({
        id: m.id ?? `local-${i}`,
        role: m.role,
        message: m.message,
        content: m.message,
        runId: m.runId,
        steps: toThinkingSteps(m.steps),
        // Internal marker for canvas UX notices — never show as a Thinking panel.
        thinking: m.thinking === CHAT_NOTICE_THINKING ? undefined : m.thinking,
    }))
}

function stripAttachmentNote(message: string): string {
    return message.replace(/\n\n_Attached:[\s\S]*_$/m, '').trim()
}

const Chat = React.memo(function Chat({
    workflowID,
    onSendMessage,
    sessionId: backendSessionId,
    canvasControl,
    initialPrompt = null,
    onStop: onStopProp,
    onHideChat,
}: ChatProps) {
    const reduxWorkflowID = useSelector((state: RootState) => state.flow.workflowID)
    const effectiveWorkflowID = useMemo(() => {
        if (isPersistedWorkflowId(reduxWorkflowID)) return reduxWorkflowID
        if (isPersistedWorkflowId(workflowID)) return workflowID
        return workflowID
    }, [reduxWorkflowID, workflowID])

    // Backend session mode = sessions page (no canvasControl). Workspace passes a client session id
    // via canvasControl's shared hook — do not treat that as a backend transcript source.
    const useBackendSession = Boolean(backendSessionId && !canvasControl)

    const [messages, setMessages] = useState<LocalMessage[]>([])
    const [hydratedWorkflowId, setHydratedWorkflowId] = useState<string | null>(null)
    const initialPromptSentRef = React.useRef(false)

    // Standalone execution only when ChatCanvas is not providing canvasControl.
    const standalone = useChatWorkflowExecution({
        workflowID: canvasControl ? undefined : effectiveWorkflowID,
        sessionId: useBackendSession ? backendSessionId : null,
    })

    const isLoading = canvasControl
        ? canvasControl.isPlaying || canvasControl.isRunLoading
        : standalone.isLoading
    const error = canvasControl ? canvasControl.runError : standalone.error
    const callout = canvasControl?.callout ?? null
    const liveSteps = canvasControl ? canvasControl.liveSteps : standalone.liveSteps
    const statusMessage = canvasControl?.statusMessage ?? null
    const progressStatus = canvasControl?.progressStatus ?? null

    // Load history: backend session OR localStorage per workflow.
    useEffect(() => {
        if (useBackendSession && backendSessionId) {
            void (async () => {
                try {
                    const session = await getSession(backendSessionId)
                    setMessages(
                        session.messages.map((msg) => ({
                            role: msg.content.role,
                            message: msg.content.content,
                            runId: msg.run_id,
                        }))
                    )
                    setHydratedWorkflowId(effectiveWorkflowID || backendSessionId)
                } catch (err) {
                    console.error('Error fetching session messages:', err)
                }
            })()
            return
        }

        if (!effectiveWorkflowID) {
            setMessages([])
            setHydratedWorkflowId(null)
            return
        }

        setMessages(loadStoredMessages(effectiveWorkflowID))
        setHydratedWorkflowId(effectiveWorkflowID)
    }, [effectiveWorkflowID, backendSessionId, useBackendSession])

    // Persist workspace chat per workflow id across refresh.
    useEffect(() => {
        if (useBackendSession || !effectiveWorkflowID) return
        if (hydratedWorkflowId !== effectiveWorkflowID) return
        saveStoredMessages(effectiveWorkflowID, messages)
    }, [messages, effectiveWorkflowID, useBackendSession, hydratedWorkflowId])

    // Mirror canvas UX notices (invalid connections, etc.) from the agent store into the pane.
    useEffect(() => {
        return useAgentStore.subscribe((state, prev) => {
            if (state.messages === prev.messages) return
            const prevIds = new Set(prev.messages.map((m) => m.id).filter(Boolean))
            const added = state.messages.filter(
                (m) =>
                    m.thinking === CHAT_NOTICE_THINKING &&
                    m.id &&
                    !prevIds.has(m.id) &&
                    (m.message || m.content || '').trim()
            )
            if (added.length === 0) return
            setMessages((local) => {
                const localIds = new Set(local.map((m) => m.id).filter(Boolean) as string[])
                const next = added
                    .filter((m) => m.id && !localIds.has(m.id))
                    .map((m) => ({
                        id: m.id,
                        role: m.role || 'assistant',
                        message: m.message || m.content || '',
                        thinking: m.thinking,
                    }))
                return next.length ? [...local, ...next] : local
            })
        })
    }, [])

    const handleSendMessage = useCallback(
        async (messageText: string, attachments: ChatAttachment[] = []) => {
            if (!messageText.trim()) return

            const attachmentNote =
                attachments.length > 0
                    ? `\n\n_Attached: ${attachments.map((a) => a.name).join(', ')}_`
                    : ''

            const priorMessages = messages
            setMessages((prev) => [
                ...prev,
                {
                    role: 'user',
                    message: `${messageText}${attachmentNote}`,
                },
            ])

            try {
                if (onSendMessage) {
                    await onSendMessage(messageText)
                }

                if (canvasControl) {
                    // Primary workspace path: canvas-plan (with conversation) → play → start_run,
                    // or soft-fail fallback that still runs the live graph with priorMessages.
                    const result = await canvasControl.handleChatSend(
                        messageText,
                        attachments,
                        priorMessages
                    )
                    if (result.runResponse) {
                        const runMsg = result.runResponse as LocalMessage
                        if (
                            result.kind === 'fallback_run' &&
                            result.assistantMessage &&
                            result.assistantMessage !== runMsg.message
                        ) {
                            setMessages((prev) => [
                                ...prev,
                                {
                                    ...runMsg,
                                    message: `${result.assistantMessage}\n\n${runMsg.message}`,
                                },
                            ])
                        } else {
                            setMessages((prev) => [...prev, runMsg])
                        }
                    } else if (result.assistantMessage) {
                        setMessages((prev) => [
                            ...prev,
                            {
                                role: 'assistant',
                                message: result.assistantMessage,
                            },
                        ])
                    }
                    return
                }

                if (effectiveWorkflowID) {
                    const response = await standalone.executeWorkflow(
                        messageText,
                        attachments,
                        priorMessages
                    )
                    if (response) {
                        setMessages((prev) => [...prev, response])
                    }
                } else {
                    setTimeout(() => {
                        setMessages((prev) => [
                            ...prev,
                            {
                                role: 'assistant',
                                message: `This is a simulated response (no workflow connected): "${messageText}"`,
                            },
                        ])
                    }, 600)
                }
            } catch (err) {
                // AbortController cleanup on unmount / Take Over — not a user-facing failure.
                const aborted =
                    (err instanceof DOMException && err.name === 'AbortError') ||
                    (err instanceof Error && err.name === 'AbortError') ||
                    (err &&
                        typeof err === 'object' &&
                        'code' in err &&
                        (err as { code?: string }).code === 'ERR_CANCELED')
                if (aborted) return
                console.error('Error sending message:', err)
                setMessages((prev) => [
                    ...prev,
                    {
                        role: 'assistant',
                        message: 'Sorry, an error occurred while processing your message.',
                    },
                ])
            }
        },
        [onSendMessage, effectiveWorkflowID, canvasControl, standalone.executeWorkflow, messages]
    )

    const handleStop = useCallback(() => {
        if (onStopProp) {
            onStopProp()
            return
        }
        if (canvasControl?.cancel) {
            canvasControl.cancel()
            return
        }
        standalone.cleanup()
    }, [onStopProp, canvasControl, standalone.cleanup])

    const handleRegenerate = useCallback(
        (assistantMessage: ChatMessage) => {
            if (isLoading) return
            const body = assistantMessage.message || assistantMessage.content || ''
            let cutAt = messages.length - 1
            while (cutAt >= 0) {
                const m = messages[cutAt]
                if (
                    m.role === 'assistant' &&
                    (m.id === assistantMessage.id || m.message === body)
                ) {
                    break
                }
                cutAt -= 1
            }
            if (cutAt < 0) cutAt = messages.length
            const prior = messages.slice(0, cutAt)
            const lastUser = [...prior].reverse().find((m) => m.role === 'user')
            if (!lastUser) return
            const prompt = stripAttachmentNote(lastUser.message)
            // Drop the user+assistant pair; handleSendMessage re-appends the user turn.
            setMessages(prior.slice(0, -1))
            void handleSendMessage(prompt, [])
        },
        [isLoading, messages, handleSendMessage]
    )

    const handleInspectRun = useCallback((_runId: string, message: ChatMessage) => {
        const runId = message.runId || _runId
        if (!runId) return
        window.open(`/trace/${runId}`, '_blank', 'noopener,noreferrer')
    }, [])

    const handleClearChat = useCallback(() => {
        if (effectiveWorkflowID && !useBackendSession) {
            try {
                window.localStorage.removeItem(chatStorageKey(effectiveWorkflowID))
            } catch {
                // ignore
            }
        }
        setMessages([])
        canvasControl?.clearStatusMessage()
    }, [effectiveWorkflowID, useBackendSession, canvasControl])

    useEffect(() => {
        if (canvasControl) return
        return () => standalone.cleanup()
    }, [canvasControl, standalone.cleanup])

    // Landing CTA / ?prompt= — fire once after messages hydrate and canvas control is ready.
    useEffect(() => {
        const prompt = initialPrompt?.trim()
        if (!prompt || initialPromptSentRef.current) return
        if (!effectiveWorkflowID || hydratedWorkflowId !== effectiveWorkflowID) return
        if (!canvasControl) return
        initialPromptSentRef.current = true
        void handleSendMessage(prompt, [])
    }, [
        initialPrompt,
        effectiveWorkflowID,
        hydratedWorkflowId,
        canvasControl,
        handleSendMessage,
    ])

    return (
        <ChatPane
            className="h-full w-full max-w-full"
            width="100%"
            messages={toChatMessages(messages)}
            isLoading={isLoading}
            loadingMessage={
                progressStatus ||
                (canvasControl?.isPlaying
                    ? 'Planning…'
                    : canvasControl?.isRunLoading
                      ? 'Running…'
                      : isLoading
                        ? 'Planning…'
                        : null)
            }
            liveSteps={toThinkingSteps(liveSteps)}
            statusMessage={statusMessage}
            error={error}
            callout={callout}
            onDismissCallout={canvasControl?.clearStatusMessage}
            disabled={!effectiveWorkflowID}
            placeholder={effectiveWorkflowID ? 'Message Gemini…' : 'No workflow connected'}
            onSend={handleSendMessage}
            onStop={handleStop}
            onRegenerate={handleRegenerate}
            onInspectRun={handleInspectRun}
            onClear={handleClearChat}
            onHideChat={onHideChat}
        />
    )
})

export default Chat
