import React from 'react'

import styles from './DocsLayout.module.css'

/**
 * Landing-style SVG overview: Input → LLM → Output with warm rect language.
 */
export function OverviewDiagram() {
    return (
        <figure className={styles.diagram} aria-label="Typical agent graph: Input to LLM to Output">
            <svg
                className={styles.diagramSvg}
                viewBox="0 0 640 200"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
            >
                <title>Input node connected to an LLM call, then to Output</title>

                <rect
                    x="1"
                    y="1"
                    width="638"
                    height="198"
                    rx="8"
                    fill="#FAF9F5"
                    stroke="#E5E0D5"
                    strokeWidth="2"
                />

                {/* Input */}
                <rect x="48" y="68" width="120" height="56" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="64" y="86" width="56" height="8" rx="2" fill="#1A1915" opacity="0.55" />
                <rect x="64" y="100" width="40" height="6" rx="2" fill="#C4A35A" opacity="0.7" />
                <text x="108" y="160" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily="Inter, system-ui, sans-serif">
                    Input
                </text>

                <path d="M178 96 H230" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />
                <path d="M222 90 L234 96 L222 102" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />

                {/* LLM */}
                <rect x="240" y="60" width="160" height="72" rx="8" fill="#FFFFFF" stroke="#D97757" strokeWidth="1.75" />
                <rect x="260" y="82" width="72" height="8" rx="2" fill="#D97757" opacity="0.75" />
                <rect x="260" y="98" width="96" height="6" rx="2" fill="#8C877B" opacity="0.45" />
                <text x="320" y="160" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily="Inter, system-ui, sans-serif">
                    LLM Call
                </text>

                <path d="M410 96 H462" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" />
                <path d="M454 90 L466 96 L454 102" stroke="#D4CEC1" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />

                {/* Output */}
                <rect x="472" y="68" width="120" height="56" rx="8" fill="#FFFFFF" stroke="#E5E0D5" strokeWidth="1.5" />
                <rect x="488" y="86" width="56" height="8" rx="2" fill="#1A1915" opacity="0.55" />
                <rect x="488" y="100" width="40" height="6" rx="2" fill="#6B8F71" opacity="0.7" />
                <text x="532" y="160" textAnchor="middle" fill="#6B675E" fontSize="11" fontFamily="Inter, system-ui, sans-serif">
                    Output
                </text>
            </svg>
        </figure>
    )
}

