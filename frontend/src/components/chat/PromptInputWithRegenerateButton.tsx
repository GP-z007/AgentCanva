'use client'

/**
 * Legacy prompt shell — prefer `Composer` for new code.
 * Kept for any remaining imports; restyled to warm tokens.
 */

import { Button, Chip, Tooltip, cn } from '@heroui/react'
import { Icon } from '@iconify/react'
import React, { useRef } from 'react'

import type { ChatAttachment } from '@/types/agentcanva'

import { CHAT_STARTER_CHIPS } from './constants'
import PromptInput from './PromptInput'

interface PromptInputWithRegenerateButtonProps {
    onSendMessage?: (message: string, attachments?: ChatAttachment[]) => Promise<void>
    isLoading?: boolean
    placeholder?: string
    disabled?: boolean
    showRegenerateButton?: boolean
    showStarterChips?: boolean
}

export default function PromptInputWithRegenerateButton({
    onSendMessage,
    isLoading = false,
    placeholder = 'Message Gemini…',
    disabled = false,
    showRegenerateButton = false,
    showStarterChips = true,
}: PromptInputWithRegenerateButtonProps) {
    const [isRegenerating, setIsRegenerating] = React.useState(false)
    const [prompt, setPrompt] = React.useState('')
    const [attachments, setAttachments] = React.useState<ChatAttachment[]>([])
    const fileInputRef = useRef<HTMLInputElement>(null)
    const textareaRef = React.useRef<HTMLTextAreaElement>(null)

    const onRegenerate = () => {
        setIsRegenerating(true)
        setTimeout(() => setIsRegenerating(false), 1000)
    }

    const readFiles = async (files: FileList | null) => {
        if (!files?.length) return
        const next: ChatAttachment[] = []
        for (const file of Array.from(files)) {
            const data_url = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader()
                reader.onload = () => resolve(String(reader.result || ''))
                reader.onerror = () => reject(reader.error)
                reader.readAsDataURL(file)
            })
            next.push({
                name: file.name,
                mime_type: file.type || 'application/octet-stream',
                data_url,
            })
        }
        setAttachments((prev) => [...prev, ...next].slice(0, 6))
    }

    const handleSendMessage = () => {
        if (!prompt.trim() || !onSendMessage) return
        void onSendMessage(prompt, attachments)
        setPrompt('')
        setAttachments([])
    }

    const handleKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            if (prompt.trim() && !isLoading && !disabled) {
                handleSendMessage()
            }
        }
    }

    return (
        <div className="flex w-full flex-col gap-2">
            {showStarterChips && (
                <div className="flex flex-wrap gap-1.5 px-0.5">
                    {CHAT_STARTER_CHIPS.map((chip) => (
                        <Chip
                            key={chip}
                            size="sm"
                            variant="bordered"
                            className="max-w-full min-h-8 cursor-pointer border-[var(--ac-border)] bg-[var(--ac-surface)] text-[11px] text-[var(--ac-ink)] hover:bg-[var(--ac-accent-tint)]"
                            classNames={{ content: 'truncate max-w-[min(14rem,calc(100vw-4rem))]' }}
                            style={{ backgroundColor: '#F0EEE6' }}
                            onClick={() => {
                                if (disabled || isLoading || !onSendMessage) return
                                setPrompt('')
                                void onSendMessage(chip, attachments)
                            }}
                        >
                            {chip}
                        </Chip>
                    ))}
                </div>
            )}

            {attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                    {attachments.map((file) => (
                        <Chip
                            key={`${file.name}-${file.data_url.slice(0, 24)}`}
                            size="sm"
                            variant="flat"
                            onClose={() =>
                                setAttachments((prev) => prev.filter((a) => a.data_url !== file.data_url))
                            }
                        >
                            {file.name}
                        </Chip>
                    ))}
                </div>
            )}

            {showRegenerateButton && (
                <div>
                    <Button
                        isDisabled={isRegenerating || isLoading || disabled}
                        size="sm"
                        className="h-7 min-w-0 px-2"
                        radius="sm"
                        startContent={
                            <Icon
                                className={cn('text-medium', isRegenerating ? 'origin-center animate-spin' : '')}
                                icon="solar:restart-linear"
                                width={14}
                            />
                        }
                        variant="flat"
                        onPress={onRegenerate}
                    >
                        <span className="text-xs">Regenerate</span>
                    </Button>
                </div>
            )}

            <form
                className="flex w-full flex-col items-start rounded-[var(--ac-radius-composer)] border bg-white shadow-[var(--ac-shadow-soft)]"
                style={{ borderColor: '#D8D3C8' }}
                onSubmit={(e) => {
                    e.preventDefault()
                    handleSendMessage()
                }}
            >
                <PromptInput
                    ref={textareaRef}
                    classNames={{
                        inputWrapper: '!bg-transparent shadow-none border-none px-3 pt-3 pb-2',
                        innerWrapper: 'relative',
                        input: 'pt-1 pl-0 pb-3 !pr-24 text-medium max-h-28 text-[var(--ac-ink)] placeholder:text-[var(--ac-muted-soft)]',
                    }}
                    endContent={
                        <div className="flex items-end gap-1.5 pb-1.5 pr-1.5">
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept="image/*,.pdf,.txt,.md,.csv,.json"
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                    void readFiles(e.target.files)
                                    e.target.value = ''
                                }}
                            />
                            <Tooltip content="Attach file or image">
                                <Button
                                    isIconOnly
                                    size="sm"
                                    variant="light"
                                    radius="sm"
                                    isDisabled={disabled || isLoading}
                                    onPress={() => fileInputRef.current?.click()}
                                    aria-label="Attach file"
                                    className="min-w-10 h-10 w-10 sm:min-w-8 sm:h-8 sm:w-8"
                                >
                                    <Icon icon="solar:paperclip-linear" width={18} className="text-[var(--ac-muted)]" />
                                </Button>
                            </Tooltip>
                            <Tooltip content="Send message">
                                <Button
                                    isIconOnly
                                    size="sm"
                                    radius="full"
                                    isDisabled={!prompt.trim() || isLoading || disabled}
                                    isLoading={isLoading}
                                    onPress={handleSendMessage}
                                    aria-label="Send"
                                    className="min-w-10 h-10 w-10 text-white sm:min-w-8 sm:h-8 sm:w-8"
                                    style={{ backgroundColor: 'var(--ac-accent, #d97757)' }}
                                >
                                    <Icon icon="solar:arrow-up-linear" width={18} />
                                </Button>
                            </Tooltip>
                        </div>
                    }
                    minRows={1}
                    radius="sm"
                    value={prompt}
                    variant="bordered"
                    onValueChange={setPrompt}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    isDisabled={disabled}
                />
            </form>
        </div>
    )
}
