/**
 * Browser-local Gemini BYOK (bring-your-own-key).
 *
 * Keys live in sessionStorage so a normal browser session does not leak into
 * Incognito (empty storage) or other browsers. Never pre-fill UI from the
 * shared backend env-mgmt store.
 */

import { GEMINI_API_KEY_ENV } from '@/types/agentcanva'

export const GEMINI_BYOK_STORAGE_KEY = 'agentcanva.byok.GEMINI_API_KEY'
export const GEMINI_API_KEY_HEADER = 'X-Gemini-Api-Key'
/** Fired in-tab when the session BYOK key is set or cleared (sessionStorage has no same-tab storage event). */
export const GEMINI_BYOK_CHANGED_EVENT = 'agentcanva:gemini-byok-changed'

function notifyGeminiByokChanged(): void {
    if (typeof window === 'undefined') return
    try {
        window.dispatchEvent(new Event(GEMINI_BYOK_CHANGED_EVENT))
    } catch {
        // ignore
    }
}

function canUseStorage(): boolean {
    return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined'
}

/** Read the user-pasted Gemini key for this browser session only. */
export function getClientGeminiApiKey(): string {
    if (!canUseStorage()) return ''
    try {
        return (window.sessionStorage.getItem(GEMINI_BYOK_STORAGE_KEY) || '').trim()
    } catch {
        return ''
    }
}

export function setClientGeminiApiKey(value: string): void {
    if (!canUseStorage()) return
    const trimmed = value.trim()
    try {
        if (trimmed) {
            window.sessionStorage.setItem(GEMINI_BYOK_STORAGE_KEY, trimmed)
        } else {
            window.sessionStorage.removeItem(GEMINI_BYOK_STORAGE_KEY)
        }
        notifyGeminiByokChanged()
    } catch {
        // Ignore quota / private-mode write failures.
    }
}

export function clearClientGeminiApiKey(): void {
    if (!canUseStorage()) return
    try {
        window.sessionStorage.removeItem(GEMINI_BYOK_STORAGE_KEY)
        notifyGeminiByokChanged()
    } catch {
        // ignore
    }
}

export function hasClientGeminiApiKey(): boolean {
    return Boolean(getClientGeminiApiKey())
}

/** Axios/fetch headers: send BYOK key when present. */
export function geminiByokHeaders(): Record<string, string> {
    const key = getClientGeminiApiKey()
    if (!key) return {}
    return { [GEMINI_API_KEY_HEADER]: key }
}

export { GEMINI_API_KEY_ENV }
