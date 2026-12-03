import {
    Alert,
    Button,
    Dropdown,
    DropdownItem,
    DropdownMenu,
    DropdownTrigger,
    Input,
    Link,
    Navbar,
    NavbarBrand,
    NavbarContent,
    NavbarItem,
    NavbarMenu,
    NavbarMenuItem,
    NavbarMenuToggle,
    Tooltip,
} from '@heroui/react'
import { Icon } from '@iconify/react'
import React, { useEffect, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useDispatch, useSelector } from 'react-redux'

import { useSaveWorkflow } from '../hooks/useSaveWorkflow'
import { useWorkflowExecution } from '../hooks/useWorkflowExecution'
import { setProjectName, setRunModalOpen } from '../store/flowSlice'
import { RootState } from '../store/store'
import { AlertState } from '../types/alert'
import { getWorkflow } from '../utils/api'
import { broadcastWorkflowMeta } from '../utils/defaultGeminiAgentWorkflow'
import RunModal from './modals/RunModal'
import SettingsModal from './modals/SettingsModal'

export interface SettingsOpenRequest {
    requestId: number
    focusProviderId?: string
}

interface HeaderProps {
    activePage:
        | 'dashboard'
        | 'workspace'
        | 'workflow'
        | 'evals'
        | 'trace'
        | 'runs'
        | 'rag'
        | 'tools'
        | 'docs'
    associatedWorkflowId?: string
    runId?: string
    handleDownloadImage?: () => void
    settingsOpenRequest?: SettingsOpenRequest | null
}

const Header: React.FC<HeaderProps> = ({
    activePage,
    associatedWorkflowId,
    handleDownloadImage,
    settingsOpenRequest,
}) => {
    const dispatch = useDispatch()
    const nodes = useSelector((state: RootState) => state.flow.nodes)
    const edges = useSelector((state: RootState) => state.flow.edges)
    const nodeConfigs = useSelector((state: RootState) => state.flow.nodeConfigs)
    const projectName = useSelector((state: RootState) => state.flow.projectName)
    const workflowId = useSelector((state: RootState) => state.flow.workflowID)
    const spurType = useSelector((state: RootState) => state.flow.spurType)
    const [alert, setAlert] = useState<AlertState>({
        message: '',
        color: 'default',
        isVisible: false,
    })
    const testInputs = useSelector((state: RootState) => state.flow.testInputs)
    const selectedTestInputId = useSelector((state: RootState) => state.flow.selectedTestInputId)
    const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false)
    const [settingsFocusProviderId, setSettingsFocusProviderId] = useState<string | null>(null)
    const [isMenuOpen, setIsMenuOpen] = useState(false)
    const isRunModalOpen = useSelector((state: RootState) => state.flow.isRunModalOpen)
    const isEditorChrome =
        activePage === 'workflow' ||
        activePage === 'workspace' ||
        activePage === 'trace' ||
        activePage === 'runs'
    /** Docs lives with Dashboard / Workspace / RAG — hidden in workspace mode. */
    const showDocsNav = activePage !== 'workspace'

    useEffect(() => {
        if (!settingsOpenRequest?.requestId) return
        setSettingsFocusProviderId(settingsOpenRequest.focusProviderId ?? null)
        setIsSettingsModalOpen(true)
    }, [settingsOpenRequest?.requestId])

    const showAlert = (message: string, color: AlertState['color']) => {
        setAlert({ message, color, isVisible: true })
        setTimeout(() => setAlert((prev) => ({ ...prev, isVisible: false })), 3000)
    }

    const { executeWorkflow } = useWorkflowExecution({ onAlert: showAlert })

    const saveWorkflow = useSaveWorkflow()

    const handleProjectNameChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
        const name = e.target.value
        dispatch(setProjectName(name))
        // Pass name into the save ref immediately so debounce isn't stuck on the prior title.
        saveWorkflow({ workflowName: name })
    }

    const handleProjectNameCommit = (): void => {
        // Optimistic meta so Dashboard Recent can show the new name while PUT finishes.
        if (workflowId && !workflowId.startsWith('local-') && workflowId !== 'null') {
            broadcastWorkflowMeta({
                id: workflowId,
                name: projectName,
                updated_at: new Date().toISOString(),
            })
        }
        // Flush pending PUT so persistence isn't cancelled by unmount/navigation.
        saveWorkflow.flush()
    }

    const downloadWorkflowJsonBlob = (details: {
        name: string
        definition: unknown
        description?: string
    }) => {
        const blob = new Blob([JSON.stringify(details, null, 2)], {
            type: 'application/json',
        })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `${(details.name || projectName || 'workflow').replace(/\s+/g, '_')}.json`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
    }

    const buildLocalWorkflowExport = () => {
        const exportNodes = nodes
            .filter((node): node is NonNullable<typeof node> => Boolean(node))
            .map((node) => {
                const config = nodeConfigs[node.id] || {}
                return {
                    id: node.id,
                    title: config.title || node.data?.title,
                    node_type: node.type,
                    config,
                    coordinates: node.position,
                    parent_id: node.parentId || null,
                    dimensions: node.measured,
                }
            })

        return {
            name: projectName,
            description: '',
            definition: {
                nodes: exportNodes,
                links: edges.map((edge) => ({
                    source_id: edge.source,
                    target_id: edge.target,
                    ...(edge.sourceHandle ? { source_handle: edge.sourceHandle } : {}),
                    ...(edge.targetHandle ? { target_handle: edge.targetHandle } : {}),
                })),
                test_inputs: testInputs,
                spur_type: spurType,
            },
        }
    }

    const handleDownloadWorkflow = async (): Promise<void> => {
        const isLocal =
            !workflowId ||
            workflowId === 'null' ||
            workflowId === 'undefined' ||
            workflowId.startsWith('local-')

        try {
            if (!isLocal) {
                const workflow = await getWorkflow(workflowId)
                downloadWorkflowJsonBlob({
                    name: workflow.name,
                    definition: workflow.definition,
                    description: workflow.description,
                })
                return
            }
            downloadWorkflowJsonBlob(buildLocalWorkflowExport())
        } catch (error) {
            console.error('Error downloading workflow:', error)
            try {
                downloadWorkflowJsonBlob(buildLocalWorkflowExport())
            } catch (fallbackError) {
                console.error('Error exporting local workflow:', fallbackError)
                showAlert('Could not download workflow JSON', 'danger')
            }
        }
    }

    const showDownload =
        activePage === 'workflow' || activePage === 'workspace' || activePage === 'trace'

    useEffect(() => {
        if (activePage === 'workflow' || activePage === 'trace' || activePage === 'runs') {
            document.title = `${projectName} - AgentCanva`
        }
        if (activePage === 'workspace' || activePage === 'dashboard') {
            document.title = `Workspace - AgentCanva`
        }
        if (activePage === 'rag') {
            document.title = `RAG - AgentCanva`
        }
        if (activePage === 'docs') {
            document.title = `Docs - AgentCanva`
        }
    }, [projectName, activePage])

    useHotkeys(
        ['mod+enter'],
        (e) => {
            e.preventDefault()

            if (testInputs.length === 0) {
                dispatch(setRunModalOpen(true))
                return
            }

            // If a test case is explicitly selected, use that
            // Otherwise, use the most recent test case (last one in the array)
            const testCase =
                testInputs.find((row) => row.id.toString() === selectedTestInputId) || testInputs[testInputs.length - 1]

            if (testCase) {
                const { id, ...inputValues } = testCase
                const inputNode = nodes.find((node) => node.type === 'InputNode')
                const inputNodeId = inputNode?.id

                if (inputNodeId) {
                    const initialInputs = {
                        [inputNodeId]: inputValues,
                    }
                    executeWorkflow(initialInputs)
                }
            }
        },
        {
            enableOnFormTags: true,
            enabled: activePage === 'workflow' || activePage === 'workspace',
        }
    )

    return (
        <>
            {alert.isVisible && (
                <div className="fixed bottom-4 right-4 z-50">
                    <Alert color={alert.color}>{alert.message}</Alert>
                </div>
            )}
            <Navbar
                isMenuOpen={isMenuOpen}
                onMenuOpenChange={setIsMenuOpen}
                maxWidth="full"
                classNames={{
                    base: 'h-12 min-h-12 shadow-none border-b border-[#D2D2D7] bg-[rgba(255,255,255,0.82)] backdrop-saturate-180 backdrop-blur-[20px] overflow-visible',
                    wrapper: 'relative max-w-7xl w-full mx-auto px-2 sm:px-6 gap-1 sm:gap-4 overflow-visible',
                    item: [
                        'flex',
                        'relative',
                        'h-full',
                        'items-center',
                        "data-[active=true]:after:content-['']",
                        'data-[active=true]:after:absolute',
                        'data-[active=true]:after:bottom-0',
                        'data-[active=true]:after:left-0',
                        'data-[active=true]:after:right-0',
                        'data-[active=true]:after:h-[2px]',
                        'data-[active=true]:after:rounded-[2px]',
                        'data-[active=true]:after:bg-primary',
                        'data-[active=true]:after:text-primary',
                    ],
                }}
            >
                <NavbarContent className="basis-auto !flex-grow-0 gap-0 sm:gap-1 shrink-0" justify="start">
                    <NavbarBrand className="h-full max-w-fit mr-0 shrink-0">
                        <Link href="/dashboard" className="cursor-pointer" aria-label="AgentCanva home">
                            <div className="flex items-center gap-1 sm:gap-2">
                                <img
                                    src="/logo.png"
                                    alt=""
                                    width={28}
                                    height={28}
                                    className="acanva-logo block h-6 w-6 sm:h-7 sm:w-7 shrink-0 border-0 outline-none shadow-none ring-0"
                                />
                                <p className="font-semibold text-[#1D1D1F] tracking-tight text-sm sm:text-lg whitespace-nowrap">
                                    AgentCanva
                                </p>
                            </div>
                        </Link>
                    </NavbarBrand>
                </NavbarContent>

                {isEditorChrome && (
                    <NavbarContent
                        className="min-w-0 flex-1 justify-start sm:justify-center overflow-hidden rounded-full bg-transparent px-1 sm:absolute sm:left-1/2 sm:top-1/2 sm:z-[1] sm:h-12 sm:w-auto sm:max-w-[min(42vw,22rem)] sm:flex-none sm:-translate-x-1/2 sm:-translate-y-1/2 sm:px-0"
                        id="workflow-title"
                        justify="center"
                    >
                        <Input
                            className="min-w-0 w-full max-w-full px-0"
                            classNames={{
                                base: 'min-w-0 w-full',
                                inputWrapper:
                                    'h-9 min-h-9 sm:h-8 sm:min-h-8 bg-transparent shadow-none border-none min-w-0',
                                input: 'text-sm text-left sm:text-center truncate font-medium min-w-0',
                            }}
                            type="text"
                            placeholder="Project Name"
                            value={projectName}
                            onChange={handleProjectNameChange}
                            onBlur={handleProjectNameCommit}
                            disabled={activePage !== 'workflow' && activePage !== 'workspace'}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.currentTarget.blur()
                                }
                            }}
                            aria-label="Workflow title"
                        />
                    </NavbarContent>
                )}
                {activePage === 'trace' && associatedWorkflowId && (
                    <NavbarContent
                        className="hidden sm:flex h-12 max-w-fit items-center gap-0 rounded-full p-0"
                        justify="end"
                    >
                        <NavbarItem>
                            <Link href={`/workflows/${associatedWorkflowId}`}>
                                <Button variant="light">Go To Workflow</Button>
                            </Link>
                        </NavbarItem>
                    </NavbarContent>
                )}
                {activePage === 'runs' && associatedWorkflowId && (
                    <NavbarContent
                        className="hidden sm:flex h-12 max-w-fit items-center gap-0 rounded-full p-0"
                        justify="end"
                    >
                        <NavbarItem>
                            <Link href={`/workflows/${associatedWorkflowId}`}>
                                <Button variant="light">Go To Workflow</Button>
                            </Link>
                        </NavbarItem>
                    </NavbarContent>
                )}
                {/* Mobile: menu toggle on the right so brand stays visible on the left */}
                <NavbarContent className="sm:hidden basis-auto !flex-grow-0 shrink-0 gap-0" justify="end">
                    <NavbarMenuToggle
                        aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                        className="min-w-9 w-9 h-9 text-[#1D1D1F]/80"
                    />
                </NavbarContent>
                <NavbarContent
                    className="hidden sm:flex h-12 max-w-fit items-center gap-3 bg-transparent p-0"
                    justify="end"
                    id="dashboard-editor-nav"
                >
                    <NavbarItem isActive={activePage === 'dashboard'}>
                        <Link className="flex gap-2 text-[#1D1D1F] font-medium" href="/dashboard">
                            Dashboard
                        </Link>
                    </NavbarItem>
                    <NavbarItem isActive={activePage === 'workspace'}>
                        <Link className="flex gap-2 text-[#1D1D1F] font-medium" href="/workspace">
                            Workspace
                        </Link>
                    </NavbarItem>
                    <NavbarItem isActive={activePage === 'rag'}>
                        <Link className="flex gap-2 text-[#1D1D1F] font-medium" href="/rag">
                            RAG
                        </Link>
                    </NavbarItem>
                    {showDocsNav && (
                        <NavbarItem isActive={activePage === 'docs'}>
                            <Link className="flex gap-2 text-[#1D1D1F] font-medium" href="/docs">
                                Docs
                            </Link>
                        </NavbarItem>
                    )}
                    {activePage === 'workflow' && <NavbarItem isActive={activePage === 'workflow'}>Editor</NavbarItem>}
                    {activePage === 'trace' && <NavbarItem isActive={activePage === 'trace'}>Trace</NavbarItem>}
                    {showDownload && (
                        <NavbarItem>
                            <Dropdown>
                                <DropdownTrigger>
                                    <Button
                                        isIconOnly
                                        radius="none"
                                        variant="light"
                                        title="Download workflow JSON or canvas image"
                                        aria-label="Download"
                                    >
                                        <Icon className="text-[#6E6E73]" icon="solar:download-linear" width={22} />
                                    </Button>
                                </DropdownTrigger>
                                <DropdownMenu aria-label="Download options">
                                    <DropdownItem
                                        key="download-json-workflow"
                                        onPress={handleDownloadWorkflow}
                                        startContent={
                                            <Icon
                                                className="text-[#6E6E73]"
                                                icon="solar:document-text-linear"
                                                width={18}
                                            />
                                        }
                                    >
                                        Download JSON
                                    </DropdownItem>
                                    <DropdownItem
                                        key="download-image-workflow"
                                        onPress={() => handleDownloadImage?.()}
                                        isDisabled={!handleDownloadImage}
                                        startContent={
                                            <Icon
                                                className="text-[#6E6E73]"
                                                icon="solar:gallery-linear"
                                                width={18}
                                            />
                                        }
                                    >
                                        Download Image
                                    </DropdownItem>
                                </DropdownMenu>
                            </Dropdown>
                        </NavbarItem>
                    )}
                    <NavbarItem>
                        <Tooltip content="Settings — Gemini & vector databases">
                            <Button
                                isIconOnly
                                radius="none"
                                variant="light"
                                onPress={() => {
                                    setSettingsFocusProviderId('gemini')
                                    setIsSettingsModalOpen(true)
                                }}
                                aria-label="Settings"
                            >
                                <Icon className="text-[#6E6E73]" icon="solar:settings-linear" width={22} />
                            </Button>
                        </Tooltip>
                    </NavbarItem>
                </NavbarContent>

                <NavbarMenu className="bg-[rgba(255,255,255,0.96)] border-b border-[#D2D2D7] pt-4 gap-0">
                    <NavbarMenuItem isActive={activePage === 'dashboard'}>
                        <Link
                            className="flex min-h-11 w-full items-center text-[#1D1D1F] font-medium"
                            href="/dashboard"
                            onClick={() => setIsMenuOpen(false)}
                        >
                            Dashboard
                        </Link>
                    </NavbarMenuItem>
                    <NavbarMenuItem isActive={activePage === 'workspace'}>
                        <Link
                            className="flex min-h-11 w-full items-center text-[#1D1D1F] font-medium"
                            href="/workspace"
                            onClick={() => setIsMenuOpen(false)}
                        >
                            Workspace
                        </Link>
                    </NavbarMenuItem>
                    <NavbarMenuItem isActive={activePage === 'rag'}>
                        <Link
                            className="flex min-h-11 w-full items-center text-[#1D1D1F] font-medium"
                            href="/rag"
                            onClick={() => setIsMenuOpen(false)}
                        >
                            RAG
                        </Link>
                    </NavbarMenuItem>
                    {showDocsNav && (
                        <NavbarMenuItem isActive={activePage === 'docs'}>
                            <Link
                                className="flex min-h-11 w-full items-center text-[#1D1D1F] font-medium"
                                href="/docs"
                                onClick={() => setIsMenuOpen(false)}
                            >
                                Docs
                            </Link>
                        </NavbarMenuItem>
                    )}
                    {activePage === 'workflow' && (
                        <NavbarMenuItem isActive>
                            <span className="flex min-h-11 w-full items-center text-foreground">Editor</span>
                        </NavbarMenuItem>
                    )}
                    {activePage === 'trace' && (
                        <NavbarMenuItem isActive>
                            <span className="flex min-h-11 w-full items-center text-foreground">Trace</span>
                        </NavbarMenuItem>
                    )}
                    {showDownload && (
                        <>
                            <NavbarMenuItem>
                                <button
                                    type="button"
                                    className="flex min-h-11 w-full items-center text-left text-foreground"
                                    onClick={() => {
                                        setIsMenuOpen(false)
                                        void handleDownloadWorkflow()
                                    }}
                                >
                                    Download JSON
                                </button>
                            </NavbarMenuItem>
                            <NavbarMenuItem>
                                <button
                                    type="button"
                                    className="flex min-h-11 w-full items-center text-left text-foreground disabled:opacity-50"
                                    disabled={!handleDownloadImage}
                                    onClick={() => {
                                        setIsMenuOpen(false)
                                        handleDownloadImage?.()
                                    }}
                                >
                                    Download Image
                                </button>
                            </NavbarMenuItem>
                        </>
                    )}
                    <NavbarMenuItem>
                        <button
                            type="button"
                            className="flex min-h-11 w-full items-center text-left text-foreground"
                            onClick={() => {
                                setIsMenuOpen(false)
                                setSettingsFocusProviderId('gemini')
                                setIsSettingsModalOpen(true)
                            }}
                        >
                            Settings
                        </button>
                    </NavbarMenuItem>
                </NavbarMenu>
            </Navbar>
            <RunModal
                isOpen={isRunModalOpen}
                onOpenChange={(isOpen) => dispatch(setRunModalOpen(isOpen))}
                onRun={async (selectedInputs) => {
                    await executeWorkflow(selectedInputs)
                    dispatch(setRunModalOpen(false))
                }}
            />
            <SettingsModal
                isOpen={isSettingsModalOpen}
                onOpenChange={(open) => {
                    setIsSettingsModalOpen(open)
                    if (!open) setSettingsFocusProviderId(null)
                }}
                focusProviderId={settingsFocusProviderId}
            />
        </>
    )
}

export default Header
