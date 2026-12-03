/**
 * Browser-local OpenAI BYOK for text embeddings / RAG.
 *
 * Keys live in sessionStorage so a normal browser session does not leak into
 * Incognito (empty storage) or other browsers. Never pre-fill UI from the
 * shared backend env-mgmt store.
 */

export const OPENAI_API_KEY_ENV = 'OPENAI_API_KEY'
export const OPENAI_BYOK_STORAGE_KEY = 'agentcanva.byok.OPENAI_API_KEY'
export const OPENAI_API_KEY_HEADER = 'X-OpenAI-Api-Key'
/** Fired in-tab when the session BYOK key is set or cleared. */
export const OPENAI_BYOK_CHANGED_EVENT = 'agentcanva:openai-byok-changed'

function notifyOpenAIByokChanged(): void {
    if (typeof window === 'undefined') return
    try {
        window.dispatchEvent(new Event(OPENAI_BYOK_CHANGED_EVENT))
    } catch {
        // ignore
    }
}

function canUseStorage(): boolean {
    return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
}

/** Read the user-pasted OpenAI key for this browser session only. */
export function getClientOpenAIApiKey(): string {
    if (!canUseStorage()) return ''
    try {
        return (window.sessionStorage.getItem(OPENAI_BYOK_STORAGE_KEY) || '').trim()
    } catch {
        return ''
    }
}

export function setClientOpenAIApiKey(value: string): void {
    if (!canUseStorage()) return
    const trimmed = value.trim()
    try {
        if (trimmed) {
            window.sessionStorage.setItem(OPENAI_BYOK_STORAGE_KEY, trimmed)
        } else {
            window.sessionStorage.removeItem(OPENAI_BYOK_STORAGE_KEY)
        }
        notifyOpenAIByokChanged()
    } catch {
        // Ignore quota / private-mode write failures.
    }
}

export function clearClientOpenAIApiKey(): void {
    if (!canUseStorage()) return
    try {
        window.sessionStorage.removeItem(OPENAI_BYOK_STORAGE_KEY)
        notifyOpenAIByokChanged()
    } catch {
        // ignore
    }
}

export function hasClientOpenAIApiKey(): boolean {
    return Boolean(getClientOpenAIApiKey())
}

/** Axios/fetch headers: send BYOK key when present. */
export function openaiByokHeaders(): Record<string, string> {
    const key = getClientOpenAIApiKey()
    if (!key) return {}
    return { [OPENAI_API_KEY_HEADER]: key }
}
