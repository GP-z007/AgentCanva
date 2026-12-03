import { motion } from 'framer-motion'
import Link from 'next/link'
import React from 'react'

import { routePageVariants } from '@/styles/motion'

import { GEMINI_DEFAULT_MODEL } from '@/types/agentcanva'

import styles from './LandingPage.module.css'

/** Landing CTAs go to Dashboard so users can add a Gemini BYOK key before Workspace. */
const DASHBOARD_HREF = '/dashboard'
const LOGO_SRC = '/logo.png'

const FEATURES = [
    {
        eyebrow: 'Workspace',
        title: 'Chat + Live Canvas',
        body: 'Talk to Gemini on the left while a live graph builds on the right — plan, nodes, and runs stay visible as they unfold.',
    },
    {
        eyebrow: 'Autonomy',
        title: 'Autonomous Virtual Cursor',
        body: 'Watch a terracotta cursor place nodes, wire edges, and inspect configs — then take over whenever you want.',
    },
    {
        eyebrow: 'Gemini model',
        title: 'Gemini-Native Multimodal',
        body: `Built around ${GEMINI_DEFAULT_MODEL} and friends — text, images, and tools in one Gemini-only agent workflow.`,
    },
] as const

/** Editorial split diagram: chat bubbles left, node graph right, terracotta virtual cursor. */
function WorkspaceDiagram() {
    return (
        <figure className={styles.diagram} aria-label="Chat and live canvas workspace">
            <svg
                className={styles.diagramSvg}
                viewBox="0 0 640 320"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
            >
                <title>Chat on the left, live canvas graph on the right, with a virtual cursor</title>

                {/* Frame */}
                <rect
                    x="1"
                    y="1"
                    width="638"
                    height="318"
                    rx="8"
                    fill="#FAF9F5"
                    stroke="#E5E0D5"
                    strokeWidth="2"
                />

                {/* Chat pane */}
                <rect x="16" y="16" width="248" height="288" rx="8" fill="#F0EEE6" stroke="#E5E0D5" />
                <text x="32" y="44" fill="#6B675E" fontSize="11" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" letterSpacing="0.06em">
                    CHAT
                </text>
                <rect x="32" y="60" width="160" height="28" rx="8" fill="#FFFFFF" stroke="#E5E0D5" />
                <rect x="40" y="70" width="96" height="8" rx="2" fill="#E5E0D5" />
                <rect x="88" y="104" width="160" height="36" rx="8" fill="#F7EBE6" stroke="#E5E0D5" />
                <rect x="96" y="114" width="120" height="7" rx="2" fill="#D97757" opacity="0.45" />
                <rect x="96" y="126" width="80" height="7" rx="2" fill="#D97757" opacity="0.28" />
                <rect x="32" y="156" width="140" height="28" rx="8" fill="#FFFFFF" stroke="#E5E0D5" />
                <rect x="40" y="166" width="88" height="8" rx="2" fill="#E5E0D5" />
                <rect x="32" y="252" width="216" height="36" rx="8" fill="#FFFFFF" stroke="#E5E0D5" />
                <rect x="44" y="266" width="140" height="8" rx="2" fill="#E5E0D5" />
                <circle cx="228" cy="270" r="10" fill="#D97757" />

                {/* Divider */}
                <line x1="280" y1="24" x2="280" y2="296" stroke="#E5E0D5" strokeWidth="1.5" />

                {/* Canvas pane */}
                <rect x="296" y="16" width="328" height="288" rx="8" fill="#F5F3EC" stroke="#E5E0D5" />
                <text x="312" y="44" fill="#6B675E" fontSize="11" fontFamily="Inter, system-ui, sans-serif" fontWeight="600" letterSpacing="0.06em">
                    LIVE CANVAS
                </text>

                {/* Edges */}
                <path d="M380 120 H460 V168 H520" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />
                <path d="M380 120 H460 V220 H520" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />

                {/* Nodes */}
                <rect x="320" y="96" width="120" height="48" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="336" y="112" width="72" height="8" rx="2" fill="#1A1915" opacity="0.55" />
                <rect x="336" y="126" width="48" height="6" rx="2" fill="#8C877B" opacity="0.5" />

                <rect x="500" y="148" width="100" height="40" rx="8" fill="#FFFFFF" stroke="#D97757" strokeWidth="1.75" />
                <rect x="516" y="162" width="56" height="8" rx="2" fill="#D97757" opacity="0.7" />

                <rect x="500" y="200" width="100" height="40" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="516" y="214" width="48" height="8" rx="2" fill="#1A1915" opacity="0.4" />

                {/* Terracotta virtual cursor */}
                <g className={styles.cursor}>
                    <path
                        d="M548 178 L548 206 L555 200 L560 212 L566 209 L561 197 L570 197 Z"
                        fill="#D97757"
                        stroke="#C46445"
                        strokeWidth="1"
                        strokeLinejoin="round"
                    />
                    <circle cx="548" cy="178" r="3.5" fill="#D97757" opacity="0.35" />
                </g>
            </svg>
        </figure>
    )
}

/**
 * Calm Claude-like editorial landing for AgentCanva.
 */
export function LandingPage() {
    return (
        <motion.div
            className={styles.page}
            variants={routePageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
        >
            <header className={styles.header}>
                <div className={styles.headerInner}>
                    <Link href="/" className={styles.brand} aria-label="AgentCanva home">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={LOGO_SRC} alt="" className={styles.brandImg} width={28} height={28} />
                        <span className={styles.brandName}>AgentCanva</span>
                    </Link>
                    <div className={styles.headerActions}>
                        <Link href="/docs" className={styles.docsLink}>
                            Docs
                        </Link>
                        <Link href={DASHBOARD_HREF} className={styles.openWorkspace}>
                            Open Dashboard
                        </Link>
                    </div>
                </div>
            </header>

            <main>
                <section className={styles.hero} aria-labelledby="landing-headline">
                    <p className={styles.heroBrand}>AgentCanva</p>
                    <h1 id="landing-headline" className={styles.headline}>
                        See how Gemini thinks.
                    </h1>
                    <p className={styles.subhead}>
                        A calm workspace where chat and canvas move together — plan, build, and verify in one view.
                    </p>

                    <Link href={DASHBOARD_HREF} className={styles.heroCta}>
                        Open Dashboard
                    </Link>

                    <WorkspaceDiagram />
                </section>

                <section className={styles.features} aria-label="Features">
                    <div className={styles.featuresInner}>
                        {FEATURES.map((feature) => (
                            <article key={feature.title} className={styles.feature}>
                                <p className={styles.featureEyebrow}>{feature.eyebrow}</p>
                                <h2 className={styles.featureTitle}>{feature.title}</h2>
                                <p className={styles.featureBody}>{feature.body}</p>
                            </article>
                        ))}
                    </div>
                </section>
            </main>

            <footer className={styles.footer}>
                <div className={styles.footerInner}>
                    <Link href={DASHBOARD_HREF} className={styles.footerMark}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={LOGO_SRC} alt="" className={styles.footerMarkImg} width={16} height={16} />
                        AgentCanva
                    </Link>
                </div>
            </footer>
        </motion.div>
    )
}

export default LandingPage
