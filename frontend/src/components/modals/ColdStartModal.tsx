import { AnimatePresence, motion } from 'framer-motion'
import React, { useEffect, useId } from 'react'

import { modalScaleVariants } from '@/styles/motion'

import styles from './ColdStartModal.module.css'

export type ColdStartVariant = 'wake' | 'admin'

export interface ColdStartModalProps {
    isOpen: boolean
    variant: ColdStartVariant
    /** Optional dismiss for the wake message; admin may also dismiss. */
    onDismiss?: () => void
    dismissible?: boolean
}

const SUPPORT_EMAIL = 'support@agentcanva.local'

/**
 * In-site popup when the Render free-tier backend is cold-starting or unreachable.
 */
export default function ColdStartModal({
    isOpen,
    variant,
    onDismiss,
    dismissible = true,
}: ColdStartModalProps) {
    const titleId = useId()
    const canDismiss = dismissible && typeof onDismiss === 'function'

    useEffect(() => {
        if (!isOpen || !canDismiss) return
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onDismiss?.()
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isOpen, canDismiss, onDismiss])

    return (
        <AnimatePresence>
            {isOpen ? (
                <div className={styles.root} role="presentation">
                    <motion.button
                        type="button"
                        className={styles.backdrop}
                        aria-label={canDismiss ? 'Dismiss' : undefined}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        onClick={canDismiss ? onDismiss : undefined}
                    />
                    <motion.div
                        className={styles.panel}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby={titleId}
                        variants={modalScaleVariants}
                        initial="initial"
                        animate="animate"
                        exit="exit"
                    >
                        {variant === 'wake' ? (
                            <>
                                <h2 id={titleId} className={styles.title}>
                                    Waking up the server
                                </h2>
                                <p className={styles.body}>
                                    The backend is starting after a period of inactivity. This usually
                                    takes about 1–2 minutes on the free tier — please hang tight.
                                </p>
                                <div className={styles.statusRow} aria-live="polite">
                                    <span className={styles.spinner} aria-hidden />
                                    Checking connection…
                                </div>
                                {canDismiss ? (
                                    <div className={styles.actions}>
                                        <button
                                            type="button"
                                            className={`${styles.btn} ${styles.btnGhost}`}
                                            onClick={onDismiss}
                                        >
                                            Continue browsing
                                        </button>
                                    </div>
                                ) : null}
                            </>
                        ) : (
                            <>
                                <h2 id={titleId} className={styles.title}>
                                    Couldn’t reach the server
                                </h2>
                                <p className={styles.body}>
                                    The backend still isn’t responding after waiting for it to start.
                                    Please contact the site admin — the problem could not be resolved
                                    automatically.
                                </p>
                                <p className={styles.body}>
                                    Reach us at{' '}
                                    <a className={styles.link} href={`mailto:${SUPPORT_EMAIL}`}>
                                        {SUPPORT_EMAIL}
                                    </a>
                                    .
                                </p>
                                {canDismiss ? (
                                    <div className={styles.actions}>
                                        <button
                                            type="button"
                                            className={`${styles.btn} ${styles.btnPrimary}`}
                                            onClick={onDismiss}
                                        >
                                            Got it
                                        </button>
                                    </div>
                                ) : null}
                            </>
                        )}
                    </motion.div>
                </div>
            ) : null}
        </AnimatePresence>
    )
}
