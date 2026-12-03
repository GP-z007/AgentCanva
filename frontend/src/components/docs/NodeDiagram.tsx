import React from 'react'

import styles from './DocsLayout.module.css'

const FONT = 'Inter, system-ui, sans-serif'

type DiagramNode = {
    x: number
    y: number
    w: number
    h: number
    label: string
    /** Accent stroke for the featured node */
    accent?: boolean
    accentColor?: string
    barColor?: string
}

type DiagramEdge = {
    d: string
}

export interface NodeDiagramProps {
    title: string
    width?: number
    height?: number
    nodes: DiagramNode[]
    edges?: DiagramEdge[]
    captions?: { x: number; y: number; text: string }[]
}

/**
 * Compact inline SVG in LandingPage hero language:
 * warm #FAF9F5 fill, #E5E0D5 stroke, rx=8 rects.
 */
export function NodeDiagram({
    title,
    width = 520,
    height = 180,
    nodes,
    edges = [],
    captions = [],
}: NodeDiagramProps) {
    return (
        <figure className={styles.diagram} aria-label={title}>
            <svg
                className={styles.diagramSvg}
                viewBox={`0 0 ${width} ${height}`}
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                preserveAspectRatio="xMidYMid meet"
            >
                <title>{title}</title>
                <rect
                    x="1"
                    y="1"
                    width={width - 2}
                    height={height - 2}
                    rx="8"
                    fill="#FAF9F5"
                    stroke="#E5E0D5"
                    strokeWidth="2"
                />

                {edges.map((edge, i) => (
                    <path
                        key={`e-${i}`}
                        d={edge.d}
                        stroke="#D4CEC1"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                    />
                ))}

                {nodes.map((n, i) => {
                    const stroke = n.accent ? n.accentColor || '#D97757' : '#E5E0D5'
                    const strokeW = n.accent ? 1.75 : 1.5
                    const bar = n.barColor || (n.accent ? '#D97757' : '#1A1915')
                    return (
                        <g key={`n-${i}`}>
                            <rect
                                x={n.x}
                                y={n.y}
                                width={n.w}
                                height={n.h}
                                rx="8"
                                fill="#FFFFFF"
                                stroke={stroke}
                                strokeWidth={strokeW}
                            />
                            <rect
                                x={n.x + 16}
                                y={n.y + n.h / 2 - 10}
                                width={Math.min(72, n.w - 40)}
                                height="8"
                                rx="2"
                                fill={bar}
                                opacity={n.accent ? 0.7 : 0.5}
                            />
                            <rect
                                x={n.x + 16}
                                y={n.y + n.h / 2 + 4}
                                width={Math.min(48, n.w - 56)}
                                height="6"
                                rx="2"
                                fill="#8C877B"
                                opacity="0.45"
                            />
                            <text
                                x={n.x + n.w / 2}
                                y={n.y + n.h + 18}
                                textAnchor="middle"
                                fill="#6B675E"
                                fontSize="11"
                                fontFamily={FONT}
                            >
                                {n.label}
                            </text>
                        </g>
                    )
                })}

                {captions.map((c, i) => (
                    <text
                        key={`c-${i}`}
                        x={c.x}
                        y={c.y}
                        textAnchor="middle"
                        fill="#8C877B"
                        fontSize="10"
                        fontFamily={FONT}
                    >
                        {c.text}
                    </text>
                ))}
            </svg>
        </figure>
    )
}

/** Left → featured → right linear flow */
export function LinearNodeDiagram({
    title,
    left,
    center,
    right,
    accentColor,
}: {
    title: string
    left: string
    center: string
    right: string
    accentColor?: string
}) {
    return (
        <NodeDiagram
            title={title}
            width={520}
            height={170}
            edges={[
                { d: 'M148 72 H198' },
                { d: 'M190 66 L202 72 L190 78' },
                { d: 'M348 72 H398' },
                { d: 'M390 66 L402 72 L390 78' },
            ]}
            nodes={[
                { x: 36, y: 44, w: 112, h: 56, label: left },
                {
                    x: 210,
                    y: 36,
                    w: 130,
                    h: 72,
                    label: center,
                    accent: true,
                    accentColor,
                    barColor: accentColor,
                },
                { x: 410, y: 44, w: 80, h: 56, label: right },
            ]}
        />
    )
}
