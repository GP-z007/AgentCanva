'use client'

/**
 * Legacy message card — restyled to warm AgentCanva tokens.
 * Prefer `MessageBubble` for new code.
 */

import { Avatar, Badge, Button, Chip, Link, Tooltip, cn } from '@heroui/react'
import { useClipboard } from '@heroui/use-clipboard'
import { Icon } from '@iconify/react'
import React from 'react'
import ReactMarkdown from 'react-markdown'

import type { ThinkingStep } from '@/types/agentcanva'

import ThinkingPanel from './ThinkingPanel'

export type MessageExecutionStep = {
    nodeId: string
    title: string
    status: string
    detail?: string
}

export type MessageCardProps = React.HTMLAttributes<HTMLDivElement> & {
    avatar?: string
    showFeedback?: boolean
    message?: string | React.ReactNode
    currentAttempt?: number
    status?: 'success' | 'failed' | 'loading'
    attempts?: number
    messageClassName?: string
    runId?: string
    steps?: MessageExecutionStep[]
    thinking?: string
    onAttemptChange?: (attempt: number) => void
    onMessageCopy?: (content: string | string[]) => void
    onFeedback?: (feedback: 'like' | 'dislike') => void
    onAttemptFeedback?: (feedback: 'like' | 'dislike' | 'same') => void
}

function toThinkingSteps(steps?: MessageExecutionStep[]): ThinkingStep[] | undefined {
    if (!steps?.length) return undefined
    return steps.map((s, i) => ({
        id: `step-${s.nodeId || i}`,
        title: s.title,
        status: s.status,
        detail: s.detail,
        nodeId: s.nodeId,
    }))
}

const MessageCard = React.forwardRef<HTMLDivElement, MessageCardProps>(
    (
        {
            avatar,
            message,
            showFeedback,
            attempts = 1,
            currentAttempt = 1,
            status,
            runId,
            steps,
            thinking,
            onMessageCopy,
            onAttemptChange,
            onFeedback,
            onAttemptFeedback,
            className,
            messageClassName,
            ...props
        },
        ref
    ) => {
        const [feedback, setFeedback] = React.useState<'like' | 'dislike'>()
        const [attemptFeedback, setAttemptFeedback] = React.useState<'like' | 'dislike' | 'same'>()

        const messageRef = React.useRef<HTMLDivElement>(null)
        const { copied, copy } = useClipboard()

        const hasFailed = status === 'failed'
        const isLoading = status === 'loading'

        const failedMessage = (
            <p>
                Something went wrong, if the issue persists please contact us through our help center
                at&nbsp;
                <Link href="mailto:support@agentcanva.local" size="sm">
                    support@agentcanva.local
                </Link>
            </p>
        )

        const loadingMessage = (
            <div className="flex items-center gap-2 text-[var(--ac-muted)]">
                <span
                    className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--ac-border)] border-t-[var(--ac-accent)]"
                    aria-hidden
                />
                <p>{typeof message === 'string' && message.trim() ? message : 'Generating response…'}</p>
            </div>
        )

        const handleCopy = React.useCallback(() => {
            let stringValue = ''

            if (typeof message === 'string') {
                stringValue = message
            } else if (Array.isArray(message)) {
                message.forEach((child) => {
                    // @ts-ignore
                    const childString = typeof child === 'string' ? child : child?.props?.children?.toString()
                    if (childString) stringValue += childString + '\n'
                })
            }

            const valueToCopy = stringValue || messageRef.current?.textContent || ''
            copy(valueToCopy)
            onMessageCopy?.(valueToCopy)
        }, [copy, message, onMessageCopy])

        const handleFeedback = React.useCallback(
            (liked: boolean) => {
                setFeedback(liked ? 'like' : 'dislike')
                onFeedback?.(liked ? 'like' : 'dislike')
            },
            [onFeedback]
        )

        const handleAttemptFeedback = React.useCallback(
            (fb: 'like' | 'dislike' | 'same') => {
                setAttemptFeedback(fb)
                onAttemptFeedback?.(fb)
            },
            [onAttemptFeedback]
        )

        return (
            <div {...props} ref={ref} className={cn('flex min-w-0 gap-3', className)}>
                <div className="relative flex-none">
                    <Badge
                        isOneChar
                        color="danger"
                        content={<Icon className="text-background" icon="gravity-ui:circle-exclamation-fill" />}
                        isInvisible={!hasFailed}
                        placement="bottom-right"
                        shape="circle"
                    >
                        <Avatar
                            src={avatar}
                            className={
                                avatar && String(avatar).includes('logo')
                                    ? 'bg-transparent shadow-none ring-0 border-none'
                                    : undefined
                            }
                        />
                    </Badge>
                </div>
                <div className="flex w-full min-w-0 flex-col gap-4">
                    <div
                        className={cn(
                            'relative w-full max-w-full break-words rounded-[var(--ac-radius)] border border-[var(--ac-border)] px-3 py-3 text-[var(--ac-ink)] sm:px-4',
                            hasFailed && 'border-[var(--ac-danger)]/40',
                            isLoading && 'bg-[var(--ac-page)]',
                            messageClassName
                        )}
                        style={{
                            backgroundColor: messageClassName?.includes('user') ? undefined : '#FAF9F5',
                        }}
                    >
                        <ThinkingPanel
                            thinking={thinking}
                            steps={toThinkingSteps(steps)}
                            defaultOpen={isLoading && Boolean(steps?.length)}
                        />
                        <div ref={messageRef} className="pr-4 text-[13.5px] leading-relaxed">
                            {hasFailed ? (
                                failedMessage
                            ) : isLoading ? (
                                loadingMessage
                            ) : typeof message === 'string' ? (
                                <ReactMarkdown>{message}</ReactMarkdown>
                            ) : (
                                message
                            )}
                        </div>
                        {showFeedback && !hasFailed && !isLoading && (
                            <div className="absolute right-2 top-2 flex rounded-full bg-[var(--ac-elevated)] shadow-[var(--ac-shadow-soft)]">
                                <Button isIconOnly radius="full" size="sm" variant="light" onPress={handleCopy}>
                                    {copied ? (
                                        <Icon className="text-lg text-[var(--ac-muted)]" icon="gravity-ui:check" />
                                    ) : (
                                        <Icon className="text-lg text-[var(--ac-muted)]" icon="gravity-ui:copy" />
                                    )}
                                </Button>
                                <Button
                                    isIconOnly
                                    radius="full"
                                    size="sm"
                                    variant="light"
                                    onPress={() => handleFeedback(true)}
                                >
                                    <Icon
                                        className="text-lg text-[var(--ac-muted)]"
                                        icon={
                                            feedback === 'like'
                                                ? 'gravity-ui:thumbs-up-fill'
                                                : 'gravity-ui:thumbs-up'
                                        }
                                    />
                                </Button>
                                <Button
                                    isIconOnly
                                    radius="full"
                                    size="sm"
                                    variant="light"
                                    onPress={() => handleFeedback(false)}
                                >
                                    <Icon
                                        className="text-lg text-[var(--ac-muted)]"
                                        icon={
                                            feedback === 'dislike'
                                                ? 'gravity-ui:thumbs-down-fill'
                                                : 'gravity-ui:thumbs-down'
                                        }
                                    />
                                </Button>
                            </div>
                        )}
                        {attempts > 1 && !hasFailed && !isLoading && (
                            <div className="flex w-full items-center justify-end">
                                <button onClick={() => onAttemptChange?.(currentAttempt > 1 ? currentAttempt - 1 : 1)}>
                                    <Icon
                                        className="cursor-pointer text-[var(--ac-muted-soft)] hover:text-[var(--ac-muted)]"
                                        icon="gravity-ui:circle-arrow-left"
                                    />
                                </button>
                                <button
                                    onClick={() =>
                                        onAttemptChange?.(
                                            currentAttempt < attempts ? currentAttempt + 1 : attempts
                                        )
                                    }
                                >
                                    <Icon
                                        className="cursor-pointer text-[var(--ac-muted-soft)] hover:text-[var(--ac-muted)]"
                                        icon="gravity-ui:circle-arrow-right"
                                    />
                                </button>
                                <p className="px-1 text-[11px] font-medium text-[var(--ac-muted)]">
                                    {currentAttempt}/{attempts}
                                </p>
                            </div>
                        )}
                        {runId && (
                            <div className="mt-2 flex w-full items-center justify-end">
                                <Chip
                                    size="sm"
                                    variant="flat"
                                    className="cursor-pointer"
                                    onClick={() => window.open(`/trace/${runId}`, '_blank')}
                                >
                                    {runId}
                                </Chip>
                            </div>
                        )}
                    </div>
                    {showFeedback && attempts > 1 && !hasFailed && !isLoading && (
                        <div className="flex items-center justify-between rounded-[var(--ac-radius)] border border-[var(--ac-border)] px-4 py-3 shadow-[var(--ac-shadow-soft)]">
                            <p className="text-sm text-[var(--ac-muted)]">Was this response better or worse?</p>
                            <div className="flex gap-1">
                                <Tooltip content="Better">
                                    <Button
                                        isIconOnly
                                        radius="full"
                                        size="sm"
                                        variant="light"
                                        onPress={() => handleAttemptFeedback('like')}
                                    >
                                        <Icon
                                            className="text-lg text-[var(--ac-muted)]"
                                            icon={
                                                attemptFeedback === 'like'
                                                    ? 'gravity-ui:thumbs-up-fill'
                                                    : 'gravity-ui:thumbs-up'
                                            }
                                        />
                                    </Button>
                                </Tooltip>
                                <Tooltip content="Worse">
                                    <Button
                                        isIconOnly
                                        radius="full"
                                        size="sm"
                                        variant="light"
                                        onPress={() => handleAttemptFeedback('dislike')}
                                    >
                                        <Icon
                                            className="text-lg text-[var(--ac-muted)]"
                                            icon={
                                                attemptFeedback === 'dislike'
                                                    ? 'gravity-ui:thumbs-down-fill'
                                                    : 'gravity-ui:thumbs-down'
                                            }
                                        />
                                    </Button>
                                </Tooltip>
                                <Tooltip content="Same">
                                    <Button
                                        isIconOnly
                                        radius="full"
                                        size="sm"
                                        variant="light"
                                        onPress={() => handleAttemptFeedback('same')}
                                    >
                                        <Icon className="text-lg text-[var(--ac-muted)]" icon="gravity-ui:face-sad" />
                                    </Button>
                                </Tooltip>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        )
    }
)

export default MessageCard

MessageCard.displayName = 'MessageCard'
