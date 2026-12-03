'use client'

import { Icon } from '@iconify/react'
import { useReactFlow } from '@xyflow/react'
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useDispatch, useSelector } from 'react-redux'

import type {
    FlowWorkflowNodeType,
    FlowWorkflowNodeTypesByCategory,
} from '@/store/nodeTypesSlice'
import { createNodeAtCenter } from '@/utils/flowUtils'

import { RootState } from '../../store/store'
import { CANVAS_FIT_VIEW_OPTS } from './canvasFit'

export interface CanvasToolbarProps {
    /** Start / re-run the workflow graph. Phase 2 may supply this. */
    onRun?: () => void
    /** Disable Run while a run or cursor playback is active. */
    runDisabled?: boolean
    className?: string
}

/**
 * Warm canvas chrome: full node-type Add menu (entire registry) + Fit View + Run.
 * Does not apply the core-only palette allowlist — every type in `nodeTypes` is listed.
 */
const CanvasToolbar: React.FC<CanvasToolbarProps> = ({ onRun, runDisabled, className }) => {
    const dispatch = useDispatch()
    const reactFlowInstance = useReactFlow()
    const nodes = useSelector((state: RootState) => state.flow.nodes)
    const nodeTypes = useSelector((state: RootState) => state.nodeTypes.data as FlowWorkflowNodeTypesByCategory)
    const [menuOpen, setMenuOpen] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set())
    const rootRef = useRef<HTMLDivElement>(null)
    const triggerRef = useRef<HTMLButtonElement>(null)
    const menuRef = useRef<HTMLDivElement>(null)
    const searchRef = useRef<HTMLInputElement>(null)
    const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

    const addNode = useCallback(
        (nodeType: string) => {
            if (!nodeType || !reactFlowInstance) return
            createNodeAtCenter(nodes, nodeTypes, nodeType, reactFlowInstance, dispatch)
            setMenuOpen(false)
            setSearchTerm('')
        },
        [nodes, nodeTypes, reactFlowInstance, dispatch]
    )

    const fitView = useCallback(() => {
        reactFlowInstance?.fitView({ ...CANVAS_FIT_VIEW_OPTS, duration: 200 })
    }, [reactFlowInstance])

    /** All categories/nodes from the registry — no core-only / OAuth hide filter. */
    const categorizedNodes = useMemo(() => {
        if (!nodeTypes) return {} as FlowWorkflowNodeTypesByCategory
        const query = searchTerm.trim().toLowerCase()
        return Object.keys(nodeTypes).reduce((acc, category) => {
            const list = nodeTypes[category] || []
            const filtered =
                query.length === 0
                    ? list
                    : list.filter((node: FlowWorkflowNodeType) => {
                          const title = (node.config?.title || node.name).toLowerCase()
                          return title.includes(query) || node.name.toLowerCase().includes(query)
                      })
            if (filtered.length > 0) {
                acc[category] = filtered
            }
            return acc
        }, {} as FlowWorkflowNodeTypesByCategory)
    }, [nodeTypes, searchTerm])

    const categoryKeys = useMemo(() => Object.keys(categorizedNodes), [categorizedNodes])
    // Stable string key so async nodeTypes load doesn't thrash expansion state.
    const categoryKeysSig = categoryKeys.join('\0')

    useEffect(() => {
        if (!menuOpen) return
        if (searchTerm.trim()) {
            setExpandedCategories(new Set(categoryKeys))
            return
        }
        setExpandedCategories((prev) => {
            if (prev.size > 0) return prev
            return new Set(categoryKeys.slice(0, 2))
        })
        // categoryKeysSig tracks membership; avoid depending on a fresh array identity.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [menuOpen, searchTerm, categoryKeysSig])

    const updateMenuPosition = useCallback(() => {
        const trigger = triggerRef.current
        if (!trigger) return
        const rect = trigger.getBoundingClientRect()
        const width = Math.min(18 * 16, Math.max(240, window.innerWidth - 32))
        let left = rect.left
        if (left + width > window.innerWidth - 12) {
            left = Math.max(12, window.innerWidth - width - 12)
        }
        const top = rect.bottom + 6
        setMenuPos({ top, left, width })
    }, [])

    useLayoutEffect(() => {
        if (!menuOpen) {
            setMenuPos(null)
            return
        }
        updateMenuPosition()
        const onReposition = () => updateMenuPosition()
        window.addEventListener('resize', onReposition)
        // Capture scroll from any ancestor (canvas panes often scroll/overflow).
        window.addEventListener('scroll', onReposition, true)
        return () => {
            window.removeEventListener('resize', onReposition)
            window.removeEventListener('scroll', onReposition, true)
        }
    }, [menuOpen, updateMenuPosition])

    useEffect(() => {
        if (menuOpen) {
            // Defer focus so the portal mounts first.
            const t = requestAnimationFrame(() => searchRef.current?.focus())
            return () => cancelAnimationFrame(t)
        }
    }, [menuOpen])

    useEffect(() => {
        if (!menuOpen) return
        const onPointerDown = (event: MouseEvent) => {
            const target = event.target as Node
            if (rootRef.current?.contains(target)) return
            if (menuRef.current?.contains(target)) return
            setMenuOpen(false)
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setMenuOpen(false)
            }
        }
        // Use pointerdown in bubble phase so category toggles inside the portal still work.
        window.addEventListener('pointerdown', onPointerDown)
        window.addEventListener('keydown', onKeyDown)
        return () => {
            window.removeEventListener('pointerdown', onPointerDown)
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [menuOpen])

    const toggleCategory = (category: string) => {
        setExpandedCategories((prev) => {
            const next = new Set(prev)
            if (next.has(category)) next.delete(category)
            else next.add(category)
            return next
        })
    }

    const totalCount = useMemo(
        () => categoryKeys.reduce((sum, key) => sum + (categorizedNodes[key]?.length ?? 0), 0),
        [categoryKeys, categorizedNodes]
    )

    const menu =
        menuOpen && menuPos && typeof document !== 'undefined'
            ? createPortal(
                  <div
                      ref={menuRef}
                      role="dialog"
                      aria-label="Available nodes"
                      data-node-panel
                      data-expanded="true"
                      data-acanva-add-node-menu
                      onPointerDown={(e) => e.stopPropagation()}
                      onMouseDown={(e) => e.stopPropagation()}
                      style={{
                          position: 'fixed',
                          top: menuPos.top,
                          left: menuPos.left,
                          zIndex: 1200,
                          width: menuPos.width,
                          maxHeight: 'min(70dvh, 28rem)',
                          display: 'flex',
                          flexDirection: 'column',
                          background: 'var(--ac-elevated, #FFFFFF)',
                          border: '1px solid var(--ac-border, #E5E0D5)',
                          borderRadius: 'var(--ac-radius, 8px)',
                          boxShadow: '0 8px 24px rgba(26, 25, 21, 0.1)',
                          overflow: 'hidden',
                          fontFamily: 'var(--ac-font-ui, Inter, sans-serif)',
                      }}
                  >
                      <div style={{ padding: '8px 8px 4px' }}>
                          <div
                              style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 6,
                                  padding: '6px 8px',
                                  borderRadius: 6,
                                  border: '1px solid var(--ac-border, #E5E0D5)',
                                  background: 'var(--ac-surface, #F0EEE6)',
                              }}
                          >
                              <Icon icon="lucide:search" width={14} style={{ color: 'var(--ac-muted, #6B675E)' }} />
                              <input
                                  ref={searchRef}
                                  type="search"
                                  placeholder="Search all nodes…"
                                  value={searchTerm}
                                  onChange={(e) => setSearchTerm(e.target.value)}
                                  aria-label="Search nodes"
                                  style={{
                                      flex: 1,
                                      border: 'none',
                                      outline: 'none',
                                      background: 'transparent',
                                      fontSize: 12,
                                      color: 'var(--ac-ink, #1A1915)',
                                      fontFamily: 'inherit',
                                      minWidth: 0,
                                  }}
                              />
                          </div>
                          <div
                              style={{
                                  marginTop: 6,
                                  padding: '0 2px',
                                  fontSize: 10,
                                  color: 'var(--ac-muted, #6B675E)',
                              }}
                          >
                              {totalCount} node{totalCount === 1 ? '' : 's'}
                              {categoryKeys.length > 0 ? ` · ${categoryKeys.length} categories` : ''}
                          </div>
                      </div>

                      <div
                          style={{
                              flex: 1,
                              minHeight: 0,
                              overflowY: 'auto',
                              padding: '4px 6px 8px',
                          }}
                      >
                          {categoryKeys.length === 0 ? (
                              <div
                                  style={{
                                      padding: '16px 10px',
                                      textAlign: 'center',
                                      fontSize: 12,
                                      color: 'var(--ac-muted, #6B675E)',
                                  }}
                              >
                                  {nodeTypes && Object.keys(nodeTypes).length > 0
                                      ? 'No nodes match your search'
                                      : 'Loading node types…'}
                              </div>
                          ) : (
                              categoryKeys.map((category) => {
                                  const open = expandedCategories.has(category)
                                  const items = categorizedNodes[category]
                                  return (
                                      <div key={category} style={{ marginBottom: 4 }}>
                                          <button
                                              type="button"
                                              onClick={() => toggleCategory(category)}
                                              aria-expanded={open}
                                              style={{
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 6,
                                                  width: '100%',
                                                  padding: '6px 8px',
                                                  border: 'none',
                                                  borderRadius: 6,
                                                  background: open
                                                      ? 'var(--ac-stone-tint, #F0EEE6)'
                                                      : 'transparent',
                                                  color: 'var(--ac-ink, #1A1915)',
                                                  cursor: 'pointer',
                                                  fontFamily: 'inherit',
                                                  fontSize: 11,
                                                  fontWeight: 600,
                                                  textAlign: 'left',
                                              }}
                                          >
                                              <Icon
                                                  icon={open ? 'lucide:chevron-down' : 'lucide:chevron-right'}
                                                  width={12}
                                                  style={{ color: 'var(--ac-muted, #6B675E)', flexShrink: 0 }}
                                              />
                                              <span style={{ flex: 1 }}>{category}</span>
                                              <span
                                                  style={{
                                                      fontSize: 10,
                                                      fontWeight: 500,
                                                      color: 'var(--ac-muted, #6B675E)',
                                                  }}
                                              >
                                                  {items.length}
                                              </span>
                                          </button>
                                          {open
                                              ? items.map((node) => (
                                                    <button
                                                        key={node.name}
                                                        type="button"
                                                        onClick={() => addNode(node.name)}
                                                        title={node.config?.title || node.name}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: 8,
                                                            width: '100%',
                                                            padding: '7px 8px 7px 26px',
                                                            border: 'none',
                                                            borderRadius: 6,
                                                            background: 'transparent',
                                                            color: 'var(--ac-ink, #1A1915)',
                                                            cursor: 'pointer',
                                                            fontFamily: 'inherit',
                                                            fontSize: 12,
                                                            textAlign: 'left',
                                                        }}
                                                        onMouseEnter={(e) => {
                                                            e.currentTarget.style.background =
                                                                'var(--ac-accent-tint, #F7EBE6)'
                                                        }}
                                                        onMouseLeave={(e) => {
                                                            e.currentTarget.style.background = 'transparent'
                                                        }}
                                                    >
                                                        <NodeGlyph node={node} />
                                                        <span
                                                            style={{
                                                                flex: 1,
                                                                overflow: 'hidden',
                                                                textOverflow: 'ellipsis',
                                                                whiteSpace: 'nowrap',
                                                            }}
                                                        >
                                                            {node.config?.title || node.name}
                                                        </span>
                                                    </button>
                                                ))
                                              : null}
                                      </div>
                                  )
                              })
                          )}
                      </div>
                  </div>,
                  document.body
              )
            : null

    return (
        <div
            ref={rootRef}
            className={className}
            role="toolbar"
            aria-label="Canvas tools"
            style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 4,
                padding: '6px 8px',
                background: 'var(--ac-elevated, #FFFFFF)',
                border: '1px solid var(--ac-border, #E5E0D5)',
                borderRadius: 'var(--ac-radius, 8px)',
                boxShadow: 'var(--ac-shadow-soft, 0 1px 3px rgba(26, 25, 21, 0.05))',
                fontFamily: 'var(--ac-font-ui, Inter, sans-serif)',
                pointerEvents: 'auto',
                maxWidth: 'calc(100vw - 1.5rem)',
                position: 'relative',
            }}
        >
            <div style={{ position: 'relative' }}>
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={() => setMenuOpen((open) => !open)}
                    title="Add node"
                    aria-label="Add node"
                    aria-expanded={menuOpen}
                    aria-haspopup="dialog"
                    style={toolBtnStyle(true)}
                >
                    <Icon icon="lucide:plus" width={15} />
                    <span className="hidden sm:inline" style={{ fontSize: 11, fontWeight: 500 }}>
                        Add node
                    </span>
                    <Icon icon={menuOpen ? 'lucide:chevron-up' : 'lucide:chevron-down'} width={12} />
                </button>
                {menu}
            </div>

            <div
                aria-hidden
                style={{
                    width: 1,
                    alignSelf: 'stretch',
                    background: 'var(--ac-border, #E5E0D5)',
                    margin: '2px 4px',
                }}
            />

            <button type="button" onClick={fitView} title="Fit View" aria-label="Fit View" style={toolBtnStyle(false)}>
                <Icon icon="lucide:scan" width={15} />
                <span className="hidden sm:inline" style={{ fontSize: 11, fontWeight: 500 }}>
                    Fit View
                </span>
            </button>

            <button
                type="button"
                onClick={() => onRun?.()}
                disabled={runDisabled || !onRun}
                title="Run"
                aria-label="Run workflow"
                style={{
                    ...toolBtnStyle(true),
                    background: runDisabled || !onRun ? 'var(--ac-stone-tint, #F0EEE6)' : 'var(--ac-accent, #D97757)',
                    color: runDisabled || !onRun ? 'var(--ac-muted, #6B675E)' : '#FFFFFF',
                    borderColor: 'transparent',
                    opacity: runDisabled || !onRun ? 0.65 : 1,
                    cursor: runDisabled || !onRun ? 'not-allowed' : 'pointer',
                }}
            >
                <Icon icon="lucide:play" width={15} />
                <span className="hidden sm:inline" style={{ fontSize: 11, fontWeight: 600 }}>
                    Run
                </span>
            </button>
        </div>
    )
}

function NodeGlyph({ node }: { node: FlowWorkflowNodeType }) {
    if (node.logo) {
        return (
            <img
                src={node.logo}
                alt=""
                width={18}
                height={18}
                style={{ width: 18, height: 18, objectFit: 'contain', flexShrink: 0 }}
            />
        )
    }
    const color = node.visual_tag?.color || 'var(--ac-accent, #D97757)'
    const acronym = node.visual_tag?.acronym || (node.config?.title || node.name).slice(0, 2).toUpperCase()
    return (
        <span
            aria-hidden
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 20,
                height: 20,
                borderRadius: 999,
                background: color,
                color: '#FFFFFF',
                fontSize: 9,
                fontWeight: 700,
                flexShrink: 0,
                lineHeight: 1,
            }}
        >
            {acronym}
        </span>
    )
}

function toolBtnStyle(accent: boolean): React.CSSProperties {
    return {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 32,
        padding: '4px 10px',
        borderRadius: 6,
        border: `1px solid ${accent ? 'transparent' : 'var(--ac-border, #E5E0D5)'}`,
        background: accent ? 'var(--ac-accent-tint, #F7EBE6)' : 'var(--ac-elevated, #FFFFFF)',
        color: accent ? 'var(--ac-accent-hover, #C46445)' : 'var(--ac-ink, #1A1915)',
        cursor: 'pointer',
        fontFamily: 'inherit',
        whiteSpace: 'nowrap',
    }
}

export default CanvasToolbar
