import React, { useCallback, useEffect, useRef, useState } from 'react'

import ColdStartModal, { ColdStartVariant } from '@/components/modals/ColdStartModal'
import { checkBackendHealth } from '@/utils/api'

/** Show wake popup after this long still unhealthy (from first failed check). */
const WAKE_HINT_MS = 20_000
/** Show admin contact after this long still unhealthy (from first failed check). */
const ADMIN_MS = 120_000
/** Gap between soft health probes while unhealthy. */
const POLL_INTERVAL_MS = 5_000

type ModalPhase = 'hidden' | 'wake' | 'admin'

/**
 * Session-scoped flags so Strict Mode remounts / client navigations do not
 * restart the 20s / 2min clocks or spam duplicate modals.
 */
const session = {
    started: false,
    firstFailureAt: null as number | null,
    resolvedHealthy: false,
    wakeShown: false,
    adminShown: false,
    wakeDismissed: false,
    adminDismissed: false,
}

/**
 * Mount once in `_app.tsx`. Probes same-origin `/api/...` in the background.
 * Timing (from first failed health check):
 * - 20s still down → wake modal
 * - 2min still down → admin modal
 * - healthy anytime before then → dismiss and stop
 */
export default function BackendWakeGuard() {
    const [phase, setPhase] = useState<ModalPhase>('hidden')
    const [variant, setVariant] = useState<ColdStartVariant>('wake')
    const cancelledRef = useRef(false)

    const applyPhase = useCallback((next: ModalPhase, nextVariant: ColdStartVariant) => {
        if (cancelledRef.current) return
        setVariant(nextVariant)
        setPhase(next)
    }, [])

    useEffect(() => {
        cancelledRef.current = false

        if (session.resolvedHealthy) {
            return
        }

        // Restore UI if remounting mid-session after a dismissible message.
        if (session.adminShown && !session.adminDismissed) {
            applyPhase('admin', 'admin')
        } else if (session.wakeShown && !session.wakeDismissed && !session.adminShown) {
            applyPhase('wake', 'wake')
        }

        let pollTimer: ReturnType<typeof setTimeout> | null = null
        let abort: AbortController | null = null

        const clearPoll = () => {
            if (pollTimer !== null) {
                clearTimeout(pollTimer)
                pollTimer = null
            }
        }

        const schedule = (delay: number, fn: () => void) => {
            clearPoll()
            pollTimer = setTimeout(fn, delay)
        }

        const markHealthy = () => {
            session.resolvedHealthy = true
            clearPoll()
            abort?.abort()
            applyPhase('hidden', 'wake')
        }

        const evaluateTimers = () => {
            if (session.resolvedHealthy || session.firstFailureAt === null) return

            const elapsed = Date.now() - session.firstFailureAt

            if (elapsed >= ADMIN_MS) {
                session.adminShown = true
                if (!session.adminDismissed) {
                    applyPhase('admin', 'admin')
                }
                return
            }

            if (elapsed >= WAKE_HINT_MS) {
                session.wakeShown = true
                if (!session.wakeDismissed && !session.adminShown) {
                    applyPhase('wake', 'wake')
                }
            }
        }

        const probe = async () => {
            if (cancelledRef.current || session.resolvedHealthy) return

            abort?.abort()
            abort = new AbortController()

            const result = await checkBackendHealth(abort.signal)
            if (cancelledRef.current || session.resolvedHealthy) return

            if (result === 'aborted') {
                return
            }

            if (result === 'healthy') {
                markHealthy()
                return
            }

            if (session.firstFailureAt === null) {
                session.firstFailureAt = Date.now()
                session.started = true
            }

            evaluateTimers()

            // Stop probing after admin threshold — user has the contact message.
            if (session.firstFailureAt !== null && Date.now() - session.firstFailureAt >= ADMIN_MS) {
                return
            }

            schedule(POLL_INTERVAL_MS, () => {
                void probe()
            })
        }

        // Immediate first probe on mount (or remount if still unresolved).
        void probe()

        // Tick UI thresholds even between slow probes.
        const tick = setInterval(() => {
            if (cancelledRef.current || session.resolvedHealthy) return
            evaluateTimers()
        }, 1_000)

        return () => {
            cancelledRef.current = true
            clearPoll()
            clearInterval(tick)
            abort?.abort()
        }
    }, [applyPhase])

    const handleDismiss = useCallback(() => {
        if (phase === 'wake') {
            session.wakeDismissed = true
            setPhase('hidden')
            return
        }
        if (phase === 'admin') {
            session.adminDismissed = true
            setPhase('hidden')
        }
    }, [phase])

    const isOpen = phase !== 'hidden'

    return (
        <ColdStartModal
            isOpen={isOpen}
            variant={variant}
            dismissible
            onDismiss={handleDismiss}
        />
    )
}
