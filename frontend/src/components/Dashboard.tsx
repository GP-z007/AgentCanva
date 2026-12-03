import {
    Accordion,
    AccordionItem,
    Alert,
    Button,
    Chip,
    Spinner,
    Table,
    TableBody,
    TableCell,
    TableColumn,
    TableHeader,
    TableRow,
    getKeyValue,
} from '@heroui/react'
import { Icon } from '@iconify/react'
import { formatDistanceToNow } from 'date-fns'
import { Upload } from 'lucide-react'
import { useRouter } from 'next/router'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import { useSelector } from 'react-redux'

import { PausedWorkflowResponse, ResumeActionRequest } from '@/types/api_types/pausedWorkflowSchemas'
import { RunResponse } from '@/types/api_types/runSchemas'
import {
    WorkflowCreateRequest,
    WorkflowDefinition,
    WorkflowResponse,
} from '@/types/api_types/workflowSchemas'

import { RootState } from '../store/store'
import {
    cancelWorkflow,
    createWorkflow,
    deleteWorkflow,
    duplicateWorkflow,
    getWorkflowRuns,
    getWorkflows,
    listPausedWorkflows,
    takePauseAction,
} from '../utils/api'
import {
    WORKFLOW_META_STORAGE_KEY,
    WORKFLOW_UPDATED_EVENT,
    WorkflowMetaUpdate,
    buildDefaultGeminiAgentWorkflow,
    readLatestWorkflowMeta,
} from '../utils/defaultGeminiAgentWorkflow'
import { GEMINI_BYOK_CHANGED_EVENT, hasClientGeminiApiKey } from '../utils/geminiByok'
import SpurTypeChip from './chips/SpurTypeChip'
import HumanInputModal from './modals/HumanInputModal'
import WelcomeModal from './modals/WelcomeModal'

const openWorkspace = (workflowId: string) => `/workspace?id=${encodeURIComponent(workflowId)}`

function workflowDisplayName(workflow: WorkflowResponse | Record<string, unknown>): string {
    const w = workflow as WorkflowResponse & { title?: string }
    return (w.name || w.title || 'Untitled').trim() || 'Untitled'
}

function sortWorkflowsByUpdatedAt(list: WorkflowResponse[]): WorkflowResponse[] {
    return [...list].sort((a, b) => {
        const tb = new Date(b.updated_at || b.created_at || 0).getTime()
        const ta = new Date(a.updated_at || a.created_at || 0).getTime()
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0)
    })
}

interface DashboardProps {
    onOpenGeminiSettings?: () => void
}

const Dashboard: React.FC<DashboardProps> = ({ onOpenGeminiSettings }) => {
    const router = useRouter()
    const [workflows, setWorkflows] = useState<WorkflowResponse[]>([])
    const workflowsRef = useRef(workflows)
    workflowsRef.current = workflows
    const [showWelcome, setShowWelcome] = useState(false)
    const [hasGeminiKey, setHasGeminiKey] = useState(false)
    const hasSeenWelcome = useSelector((state: RootState) => state.userPreferences.hasSeenWelcome)
    const [workflowRuns, setWorkflowRuns] = useState<Record<string, RunResponse[]>>({})
    const [isLoadingWorkflows, setIsLoadingWorkflows] = useState(true)
    const [highlightedWorkflowId, setHighlightedWorkflowId] = useState<string | null>(null)
    const [workflowPage, setWorkflowPage] = useState(1)
    const [hasMoreWorkflows, setHasMoreWorkflows] = useState(true)
    const [isLoadingMore, setIsLoadingMore] = useState(false)
    const [pausedWorkflows, setPausedWorkflows] = useState<PausedWorkflowResponse[]>([])
    const [selectedWorkflow, setSelectedWorkflow] = useState<PausedWorkflowResponse | null>(null)
    const [isHumanInputModalOpen, setIsHumanInputModalOpen] = useState(false)
    const [isLoadingPaused, setIsLoadingPaused] = useState(false)
    const [alertMessage, setAlertMessage] = useState<string | null>(null)
    const [alertColor, setAlertColor] = useState<'success' | 'danger' | 'warning' | 'default'>('default')
    const [showAlert, setShowAlert] = useState(false)
    const [isCreatingCanvas, setIsCreatingCanvas] = useState(false)

    // Function to show alerts
    const onAlert = (message: string, color: 'success' | 'danger' | 'warning' | 'default' = 'default') => {
        setAlertMessage(message)
        setAlertColor(color)
        setShowAlert(true)

        // Auto-hide the alert after 5 seconds
        setTimeout(() => {
            setShowAlert(false)
        }, 5000)
    }

    const fetchWorkflowRuns = useCallback(async (workflowId: string) => {
        try {
            const runs = await getWorkflowRuns(workflowId)
            return runs.slice(0, 5)
        } catch (error) {
            console.error('Error fetching workflow runs:', error)
            return [] as RunResponse[]
        }
    }, [])

    const refreshWorkflows = useCallback(
        async (opts?: { silent?: boolean }) => {
            if (!opts?.silent) setIsLoadingWorkflows(true)
            try {
                const listed = await getWorkflows(1, 10)
                const runsMap = await Promise.all(listed.map((workflow) => fetchWorkflowRuns(workflow.id))).then(
                    (runs) => {
                        const map: Record<string, RunResponse[]> = {}
                        listed.forEach((workflow, i) => {
                            map[workflow.id] = runs[i] || []
                        })
                        return map
                    }
                )
                // Merge any just-renamed meta from localStorage so a race with PUT
                // doesn't flash the old name after navigate-back.
                const meta = readLatestWorkflowMeta()
                let next = listed as WorkflowResponse[]
                if (meta) {
                    next = next.map((w) =>
                        w.id === meta.id
                            ? { ...w, name: meta.name, updated_at: meta.updated_at || w.updated_at }
                            : w
                    )
                }
                setWorkflows(sortWorkflowsByUpdatedAt(next))
                setShowWelcome(!hasSeenWelcome && listed.length === 0)
                setWorkflowRuns(runsMap)
                setWorkflowPage(1)
                setHasMoreWorkflows(listed.length === 10)
            } catch (error) {
                console.error('Error fetching workflows:', error)
            } finally {
                if (!opts?.silent) setIsLoadingWorkflows(false)
            }
        },
        [hasSeenWelcome, fetchWorkflowRuns]
    )

    const applyWorkflowMeta = useCallback(
        (update: WorkflowMetaUpdate) => {
            if (!workflowsRef.current.some((w) => w.id === update.id)) {
                // Outside the current page window — one silent re-list.
                void refreshWorkflows({ silent: true })
                return
            }
            setWorkflows((prev) =>
                sortWorkflowsByUpdatedAt(
                    prev.map((w) =>
                        w.id === update.id
                            ? { ...w, name: update.name, updated_at: update.updated_at || w.updated_at }
                            : w
                    )
                )
            )
        },
        [refreshWorkflows]
    )

    useEffect(() => {
        void refreshWorkflows()
    }, [refreshWorkflows])

    // Re-list when returning to the dashboard (e.g. after New Canva / workspace).
    useEffect(() => {
        const onFocus = () => {
            void refreshWorkflows({ silent: true })
        }
        const onVisibility = () => {
            if (document.visibilityState === 'visible') onFocus()
        }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            window.removeEventListener('focus', onFocus)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [refreshWorkflows])

    // Same-tab CustomEvent + cross-tab storage — update Recent name without extra GETs.
    useEffect(() => {
        const onCustom = (event: Event) => {
            const detail = (event as CustomEvent<WorkflowMetaUpdate>).detail
            if (detail?.id && typeof detail.name === 'string') {
                applyWorkflowMeta(detail)
            }
        }
        const onStorage = (event: StorageEvent) => {
            if (event.key !== WORKFLOW_META_STORAGE_KEY || !event.newValue) return
            try {
                const parsed = JSON.parse(event.newValue) as WorkflowMetaUpdate
                if (parsed?.id && typeof parsed.name === 'string') {
                    applyWorkflowMeta(parsed)
                }
            } catch {
                // ignore malformed
            }
        }
        window.addEventListener(WORKFLOW_UPDATED_EVENT, onCustom)
        window.addEventListener('storage', onStorage)
        return () => {
            window.removeEventListener(WORKFLOW_UPDATED_EVENT, onCustom)
            window.removeEventListener('storage', onStorage)
        }
    }, [applyWorkflowMeta])

    // BYOK lives in sessionStorage — refresh after Settings save / tab focus.
    useEffect(() => {
        const syncGeminiKey = () => setHasGeminiKey(hasClientGeminiApiKey())
        syncGeminiKey()
        window.addEventListener(GEMINI_BYOK_CHANGED_EVENT, syncGeminiKey)
        window.addEventListener('focus', syncGeminiKey)
        const onVisibility = () => {
            if (document.visibilityState === 'visible') syncGeminiKey()
        }
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            window.removeEventListener(GEMINI_BYOK_CHANGED_EVENT, syncGeminiKey)
            window.removeEventListener('focus', syncGeminiKey)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [])

    useEffect(() => {
        const fetchPausedWorkflows = async () => {
            setIsLoadingPaused(true)
            try {
                const paused = await listPausedWorkflows()
                setPausedWorkflows(paused)
            } catch (error) {
                console.error('Error fetching paused workflows:', error)
            } finally {
                setIsLoadingPaused(false)
            }
        }

        fetchPausedWorkflows()
    }, [])


    const formatDate = (dateString: string) => {
        const date = new Date(dateString)
        return date.toLocaleString(undefined, {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    const columns = [
        { key: 'id', label: 'ID' },
        { key: 'name', label: 'Name' },
        { key: 'spur_type', label: 'Type' },
        { key: 'action', label: 'Action' },
        { key: 'recentRuns', label: 'Recent Runs' },
        { key: 'updated_at', label: 'Last Modified' },
    ]

    const handleEditClick = (workflow: WorkflowResponse) => {
        if (!hasClientGeminiApiKey()) {
            setHasGeminiKey(false)
            onOpenGeminiSettings?.()
            onAlert('Add your Gemini API key in Settings before opening Workspace.', 'warning')
            return
        }
        void router.push(openWorkspace(workflow.id))
    }

    const handleNewWorkflowClick = async () => {
        if (isCreatingCanvas) return
        // Guide BYOK before jumping into Workspace.
        if (!hasClientGeminiApiKey()) {
            setHasGeminiKey(false)
            onOpenGeminiSettings?.()
            onAlert('Add your Gemini API key in Settings before opening Workspace.', 'warning')
            return
        }
        setIsCreatingCanvas(true)
        try {
            const uniqueName = `New Gemini Agent ${new Date().toLocaleString()}`
            const createdWorkflow = await createWorkflow(buildDefaultGeminiAgentWorkflow(uniqueName))
            void router.push(openWorkspace(createdWorkflow.id))
        } catch (error) {
            console.error('Error creating new workflow:', error)
            onAlert('Failed to create new canva', 'danger')
            setIsCreatingCanvas(false)
        }
    }

    const handleImportWorkflowClick = async () => {
        try {
            const fileInput = document.createElement('input')
            fileInput.type = 'file'
            fileInput.accept = 'application/json'

            fileInput.onchange = async (event: Event) => {
                const target = event.target as HTMLInputElement
                const file = target.files?.[0]
                if (!file) {
                    alert('No file selected. Please try again.')
                    return
                }

                const reader = new FileReader()
                reader.onload = async (e: ProgressEvent<FileReader>) => {
                    try {
                        const result = e.target?.result
                        if (typeof result !== 'string') return

                        const jsonContent: WorkflowCreateRequest = JSON.parse(result)
                        const uniqueName = `Imported Canva ${new Date().toLocaleString()}`

                        const newWorkflow: WorkflowCreateRequest = {
                            name: uniqueName,
                            description: jsonContent.description,
                            definition: jsonContent.definition as WorkflowDefinition,
                        }
                        const createdWorkflow = await createWorkflow(newWorkflow)
                        void router.push(openWorkspace(createdWorkflow.id))
                    } catch (error) {
                        console.error('Error processing the JSON file:', error)
                        alert('Failed to import workflow. Please ensure the file is a valid JSON.')
                    }
                }
                reader.readAsText(file)
            }
            fileInput.click()
        } catch (error) {
            console.error('Error importing workflow:', error)
        }
    }

    const handleDeleteClick = async (workflow: WorkflowResponse) => {
        if (window.confirm(`Are you sure you want to delete workflow "${workflow.name}"?`)) {
            try {
                await deleteWorkflow(workflow.id)
                setWorkflows((prevWorkflows) => prevWorkflows.filter((w) => w.id !== workflow.id))
            } catch (error) {
                console.error('Error deleting workflow:', error)
                alert('Failed to delete workflow. Please try again.')
            }
        }
    }

    const handleDuplicateClick = async (workflow: WorkflowResponse) => {
        try {
            const duplicatedWorkflow = await duplicateWorkflow(workflow.id)
            setWorkflows((prevWorkflows) => [duplicatedWorkflow, ...prevWorkflows])
            setHighlightedWorkflowId(duplicatedWorkflow.id)
            setTimeout(() => {
                setHighlightedWorkflowId(null)
            }, 2000)
        } catch (error) {
            console.error('Error duplicating workflow:', error)
            alert('Failed to duplicate workflow. Please try again.')
        }
    }

    const handlePreviousRunClick = (runId: string) => {
        window.open(`/trace/${runId}`, '_blank')
    }

    const handleLoadMore = async () => {
        setIsLoadingMore(true)
        try {
            const nextPage = workflowPage + 1
            const moreWorkflows = await getWorkflows(nextPage)

            if (moreWorkflows.length > 0) {
                const runsMap = await Promise.all(moreWorkflows.map((workflow) => fetchWorkflowRuns(workflow.id))).then(
                    (runs) => {
                        const map: Record<string, RunResponse[]> = {}
                        moreWorkflows.forEach((workflow, i) => {
                            map[workflow.id] = runs[i] || []
                        })
                        return map
                    }
                )

                setWorkflows((prev) => sortWorkflowsByUpdatedAt([...prev, ...moreWorkflows]))
                setWorkflowRuns((prev) => ({ ...prev, ...runsMap }))
                setWorkflowPage(nextPage)
                setHasMoreWorkflows(moreWorkflows.length === 10)
            } else {
                setHasMoreWorkflows(false)
            }
        } catch (error) {
            console.error('Error loading more workflows:', error)
        } finally {
            setIsLoadingMore(false)
        }
    }

    const handleHumanInputSubmit = async (
        action: 'APPROVE' | 'DECLINE' | 'OVERRIDE',
        inputData: Record<string, any>,
        comments: string
    ) => {
        if (!selectedWorkflow) return

        try {
            // Log the workflow object structure for debugging
            console.log('Selected workflow:', selectedWorkflow)
            console.log('Input data:', inputData)

            // Get run ID - this should always be available
            const runId = selectedWorkflow.run.id

            // Get workflow ID directly from the run object (not needed for takePauseAction but keeping for logs)
            const workflowId = selectedWorkflow.run.workflow_id

            console.log('Workflow ID:', workflowId)
            console.log('Run ID:', runId)

            if (runId) {
                try {
                    // Create the action request object
                    const actionRequest: ResumeActionRequest = {
                        inputs: inputData,
                        user_id: 'current-user',
                        action,
                        comments,
                    }

                    // Call takePauseAction with the request
                    await takePauseAction(runId, actionRequest)

                    // Show success message
                    onAlert(`Workflow resumed with action: ${action}`, 'success')

                    // Close the modal
                    setIsHumanInputModalOpen(false)
                    setSelectedWorkflow(null)
                } catch (resumeError) {
                    console.error('Error resuming workflow:', resumeError)
                    onAlert('Failed to resume workflow', 'danger')
                }
            } else {
                console.error('Cannot resume workflow: Run ID is missing or invalid')
                onAlert('Cannot resume workflow: missing run ID', 'danger')
            }

            // Refresh paused workflows
            const paused = await listPausedWorkflows()
            setPausedWorkflows(paused)
        } catch (error) {
            console.error('Error submitting human input:', error)
            onAlert('Error submitting human input', 'danger')
        }
    }

    // Handle quick actions (approve/decline) directly from the dashboard
    const handleQuickAction = async (workflow: PausedWorkflowResponse, action: 'APPROVE' | 'DECLINE') => {
        try {
            const runId = workflow.run.id

            if (runId) {
                // Create a simple action request with empty inputs and comments
                const actionRequest: ResumeActionRequest = {
                    inputs: {},
                    user_id: 'current-user',
                    action,
                    comments: `Quick ${action.toLowerCase()} from dashboard`,
                }

                // Call takePauseAction with the request
                await takePauseAction(runId, actionRequest)

                // Show success message
                onAlert(`Workflow ${action.toLowerCase()}d successfully`, 'success')

                // Refresh paused workflows
                const paused = await listPausedWorkflows()
                setPausedWorkflows(paused)
            } else {
                console.error('Cannot perform action: Run ID is missing or invalid')
                onAlert('Cannot perform action: missing run ID', 'danger')
            }
        } catch (error) {
            console.error(`Error performing ${action} action:`, error)
            onAlert(`Failed to ${action.toLowerCase()} workflow`, 'danger')
        }
    }

    // Handle cancellation of a workflow
    const handleCancelWorkflow = async (workflow: PausedWorkflowResponse) => {
        try {
            const runId = workflow.run.id

            if (runId) {
                if (window.confirm(`Are you sure you want to cancel this workflow? This action cannot be undone.`)) {
                    // Call the cancelWorkflow API
                    await cancelWorkflow(runId)

                    // Show success message
                    onAlert('Workflow canceled successfully', 'success')

                    // Refresh paused workflows
                    const paused = await listPausedWorkflows()
                    setPausedWorkflows(paused)
                }
            } else {
                console.error('Cannot cancel workflow: Run ID is missing or invalid')
                onAlert('Cannot cancel workflow: missing run ID', 'danger')
            }
        } catch (error) {
            console.error('Error canceling workflow:', error)
            onAlert('Failed to cancel workflow', 'danger')
        }
    }

    const onJSONDrop = useCallback(
        (acceptedFiles: File[]) => {
            const file = acceptedFiles[0]
            if (!file) return
            const reader = new FileReader()
            reader.onload = async (e) => {
                try {
                    const result = e.target?.result
                    if (typeof result !== 'string') return
                    const jsonContent = JSON.parse(result)
                    const uniqueName = `Imported Canva ${new Date().toLocaleString()}`
                    const newWorkflow: WorkflowCreateRequest = {
                        name: uniqueName,
                        description: jsonContent.description,
                        definition: jsonContent.definition as WorkflowDefinition,
                    }
                    const createdWorkflow = await createWorkflow(newWorkflow)
                    void router.push(openWorkspace(createdWorkflow.id))
                } catch (error) {
                    console.error('Error processing dropped JSON file:', error)
                    alert('Failed to import workflow. Please ensure the file is a valid JSON.')
                }
            }
            reader.readAsText(file)
        },
        [router]
    )

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop: onJSONDrop,
        accept: { 'application/json': ['.json'] },
        noClick: true,
        noKeyboard: true,
    })


    return (
        <div
            {...getRootProps()}
            className="relative flex flex-col gap-2 max-w-7xl w-full mx-auto pt-2 px-4 sm:px-6"
        >
            <input {...getInputProps()} />
            {isDragActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-primary/10 backdrop-blur-sm border-2 border-dashed border-primary rounded-lg z-50 transition-all duration-300 animate-in fade-in">
                    <Upload className="w-16 h-16 text-primary mb-4" />
                    <p className="text-primary text-xl font-bold">Drop canva JSON file here</p>
                    <p className="text-primary/80 text-sm mt-2">Release to import your workflow</p>
                </div>
            )}
            {/* Alert message */}
            {showAlert && alertMessage && (
                <Alert className="mb-4" variant="solid" color={alertColor} onClose={() => setShowAlert(false)}>
                    {alertMessage}
                </Alert>
            )}

            <WelcomeModal isOpen={showWelcome} onClose={() => setShowWelcome(false)} />
            <div>
                {/* Dashboard Header */}
                <header className="mb-6 flex w-full flex-col gap-2">
                    {!hasGeminiKey && (
                            <div className="w-full min-w-0">
                                <Alert
                                    variant="bordered"
                                    hideIcon
                                    className="mb-2"
                                    classNames={{
                                        base: 'items-start gap-x-0 py-2.5 px-3 sm:py-3 sm:px-4',
                                        mainWrapper:
                                            'ms-0 min-h-0 h-auto justify-start items-start text-start',
                                    }}
                                >
                                    <p className="w-full text-small leading-relaxed text-start break-words">
                                        Add your{' '}
                                        <button
                                            type="button"
                                            className="inline underline text-primary font-medium break-words"
                                            onClick={() => onOpenGeminiSettings?.()}
                                        >
                                            Google Gemini API key in Settings
                                        </button>{' '}
                                        (browser session only) before opening Workspace.
                                    </p>
                                </Alert>
                            </div>
                        )}
                    <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="flex flex-col max-w-fit" id="dashboard-title">
                            <h1 className="text-lg font-bold text-default-900 lg:text-2xl">Dashboard</h1>
                            <p className="text-small text-default-400 lg:text-medium">Manage your canvas</p>
                        </div>
                        <div
                            className="flex w-full min-w-0 flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row sm:flex-wrap sm:items-center"
                            id="new-workflow-entries"
                        >
                            <Button
                                className="min-h-11 w-full bg-foreground text-background dark:bg-foreground/90 dark:text-background/90 sm:w-auto"
                                startContent={
                                    !isCreatingCanvas ? (
                                        <Icon className="flex-none text-background/60" icon="lucide:plus" width={16} />
                                    ) : undefined
                                }
                                isLoading={isCreatingCanvas}
                                onPress={handleNewWorkflowClick}
                            >
                                New Canva
                            </Button>
                            <Button
                                className="min-h-11 w-full bg-foreground text-background dark:bg-foreground/90 dark:text-background/90 sm:w-auto"
                                startContent={
                                    <Icon className="flex-none text-background/60" icon="lucide:upload" width={16} />
                                }
                                onPress={handleImportWorkflowClick}
                            >
                                <span className="sm:hidden">Import Canva</span>
                                <span className="hidden sm:inline">Import Canva (or drop JSON file)</span>
                            </Button>
                        </div>
                    </div>
                </header>

                {/* Wrap sections in Accordion */}
                <Accordion
                    defaultExpandedKeys={new Set(['workflows', 'human-tasks'])}
                    selectionMode="multiple"
                >
                    <AccordionItem
                        key="workflows"
                        aria-label="Recent Canvas"
                        title={<h3 className="text-xl font-semibold">Recent Canvas</h3>}
                    >
                        {isLoadingWorkflows ? (
                            <div className="flex justify-center p-4">
                                <Spinner size="lg" />
                            </div>
                        ) : workflows.length > 0 ? (
                            <div className="flex flex-col gap-2">
                                {/* Mobile: stacked recent cards */}
                                <div className="flex flex-col gap-3 sm:hidden">
                                    {workflows.map((workflow) => (
                                        <div
                                            key={workflow.id}
                                            className={`rounded-lg border border-[#D2D2D7] bg-[#FAFAFC] p-3 transition-colors ${
                                                highlightedWorkflowId === workflow.id
                                                    ? 'bg-primary-50 dark:bg-primary-800/10'
                                                    : ''
                                            }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <button
                                                    type="button"
                                                    className="min-w-0 flex-1 text-left"
                                                    onClick={() => handleEditClick(workflow)}
                                                >
                                                    <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                                                        {workflow.name}
                                                    </p>
                                                    <p className="mt-0.5 truncate text-[11px] text-[#86868B]">
                                                        {workflow.id}
                                                    </p>
                                                </button>
                                                <SpurTypeChip spurType={workflow.definition.spur_type} />
                                            </div>
                                            <p className="mt-2 text-xs text-[#6E6E73]">
                                                {formatDate(workflow.updated_at)}
                                            </p>
                                            {workflowRuns[workflow.id]?.length > 0 && (
                                                <div className="mt-2 flex flex-wrap gap-1.5">
                                                    {workflowRuns[workflow.id]?.map((run) => (
                                                        <Chip
                                                            key={run.id}
                                                            size="sm"
                                                            variant="flat"
                                                            className="cursor-pointer"
                                                            onClick={() => handlePreviousRunClick(run.id)}
                                                        >
                                                            {run.id}
                                                        </Chip>
                                                    ))}
                                                </div>
                                            )}
                                            <div className="mt-3 flex items-center gap-1 border-t border-[#E5E5EA] pt-2">
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    radius="sm"
                                                    className="min-w-10 w-10 h-10"
                                                    aria-label="Edit"
                                                    onPress={() => handleEditClick(workflow)}
                                                >
                                                    <Icon icon="solar:pen-bold" width={18} className="text-[#6E6E73]" />
                                                </Button>
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    radius="sm"
                                                    className="min-w-10 w-10 h-10"
                                                    aria-label="Duplicate"
                                                    onPress={() => handleDuplicateClick(workflow)}
                                                >
                                                    <Icon icon="solar:copy-bold" width={18} className="text-[#6E6E73]" />
                                                </Button>
                                                <Button
                                                    isIconOnly
                                                    size="sm"
                                                    variant="light"
                                                    radius="sm"
                                                    className="min-w-10 w-10 h-10"
                                                    aria-label="Delete"
                                                    onPress={() => handleDeleteClick(workflow)}
                                                >
                                                    <Icon
                                                        icon="solar:trash-bin-trash-bold"
                                                        width={18}
                                                        className="text-[#6E6E73]"
                                                    />
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Desktop: table */}
                                <div className="hidden sm:block overflow-x-auto">
                                    <Table aria-label="Saved Workflows" isHeaderSticky>
                                        <TableHeader columns={columns}>
                                            {(column) => (
                                                <TableColumn key={column.key}>{column.label}</TableColumn>
                                            )}
                                        </TableHeader>
                                        <TableBody items={workflows}>
                                            {(workflow) => (
                                                <TableRow
                                                    key={workflow.id}
                                                    className={`transition-colors duration-200 hover:bg-primary-50 dark:hover:bg-primary-800/10 ${
                                                        highlightedWorkflowId === workflow.id
                                                            ? 'bg-primary-50 dark:bg-primary-800/10'
                                                            : ''
                                                    }`}
                                                >
                                                    {(columnKey) => (
                                                        <TableCell>
                                                            {columnKey === 'action' ? (
                                                                <div className="flex items-center gap-2">
                                                                    <Icon
                                                                        icon="solar:pen-bold"
                                                                        className="cursor-pointer text-default-400"
                                                                        height={18}
                                                                        width={18}
                                                                        onClick={() => handleEditClick(workflow)}
                                                                        aria-label="Edit"
                                                                    />
                                                                    <Icon
                                                                        icon="solar:copy-bold"
                                                                        className="cursor-pointer text-default-400"
                                                                        height={18}
                                                                        width={18}
                                                                        onClick={() => handleDuplicateClick(workflow)}
                                                                        aria-label="Duplicate"
                                                                    />
                                                                    <Icon
                                                                        icon="solar:trash-bin-trash-bold"
                                                                        className="cursor-pointer text-default-400"
                                                                        height={18}
                                                                        width={18}
                                                                        onClick={() => handleDeleteClick(workflow)}
                                                                        aria-label="Delete"
                                                                    />
                                                                </div>
                                                            ) : columnKey === 'recentRuns' ? (
                                                                <div className="flex flex-wrap gap-2">
                                                                    {workflowRuns[workflow.id]?.map((run) => (
                                                                        <Chip
                                                                            key={run.id}
                                                                            size="sm"
                                                                            variant="flat"
                                                                            className="cursor-pointer"
                                                                            onClick={() =>
                                                                                handlePreviousRunClick(run.id)
                                                                            }
                                                                        >
                                                                            {run.id}
                                                                        </Chip>
                                                                    ))}
                                                                    {workflowRuns[workflow.id]?.length >= 5 && (
                                                                        <Chip
                                                                            size="sm"
                                                                            variant="flat"
                                                                            className="cursor-pointer"
                                                                            onClick={() =>
                                                                                window.open(
                                                                                    `/runs/${workflow.id}`,
                                                                                    '_blank'
                                                                                )
                                                                            }
                                                                            startContent={
                                                                                <Icon
                                                                                    icon="solar:playlist-linear"
                                                                                    width={14}
                                                                                />
                                                                            }
                                                                        >
                                                                            See All
                                                                        </Chip>
                                                                    )}
                                                                </div>
                                                        ) : columnKey === 'name' ? (
                                                            <Chip
                                                                size="sm"
                                                                variant="flat"
                                                                className="cursor-pointer"
                                                                onClick={() => handleEditClick(workflow)}
                                                            >
                                                                {workflowDisplayName(workflow)}
                                                            </Chip>
                                                        ) : columnKey === 'spur_type' ? (
                                                                <SpurTypeChip
                                                                    spurType={workflow.definition.spur_type}
                                                                />
                                                            ) : columnKey === 'updated_at' ? (
                                                                <span className="text-default-500">
                                                                    {formatDate(getKeyValue(workflow, columnKey))}
                                                                </span>
                                                            ) : (
                                                                getKeyValue(workflow, columnKey)
                                                            )}
                                                        </TableCell>
                                                    )}
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                                {hasMoreWorkflows && (
                                    <div className="flex justify-center mt-4">
                                        <Button
                                            variant="flat"
                                            onPress={handleLoadMore}
                                            isLoading={isLoadingMore}
                                            startContent={!isLoadingMore && <Icon icon="lucide:plus" width={16} />}
                                        >
                                            {isLoadingMore ? 'Loading...' : 'Load More'}
                                        </Button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-6 sm:p-12 my-4 sm:my-8 bg-background rounded-xl border-border border shadow-sm">
                                <div className="max-w-2xl text-center mb-8 sm:mb-12">
                                    <h3 className="text-xl sm:text-2xl font-semibold mb-4 text-foreground flex items-center justify-center gap-2">
                                        Welcome to AgentCanva!
                                    </h3>
                                    <p className="text-base sm:text-lg text-muted-foreground">
                                        Looks like you haven&apos;t created any canvas yet - let&apos;s get you started
                                        on your journey!
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 w-full max-w-3xl">
                                    <div
                                        className="flex flex-col items-center p-5 sm:p-6 bg-background hover:bg-accent/5 rounded-xl border-border border transition-all hover:shadow-md cursor-pointer"
                                        onClick={handleNewWorkflowClick}
                                    >
                                        <div className="rounded-full bg-background p-4 mb-4 border border-border">
                                            <Icon icon="lucide:plus" className="w-8 h-8 text-foreground" />
                                        </div>
                                        <h4 className="text-lg font-medium mb-3 text-foreground">Create New</h4>
                                        <p className="text-medium text-center text-muted-foreground">
                                            Start fresh with your own creation using the &quot;New Canva&quot; button
                                            above
                                        </p>
                                    </div>

                                    <div
                                        className="flex flex-col items-center p-6 bg-background hover:bg-accent/5 rounded-xl border-border border transition-all hover:shadow-md cursor-pointer"
                                        onClick={handleImportWorkflowClick}
                                    >
                                        <div className="rounded-full bg-background p-4 mb-4 border border-border">
                                            <Icon icon="lucide:upload" className="w-8 h-8 text-foreground" />
                                        </div>
                                        <h4 className="text-lg font-medium mb-3 text-foreground">Import Existing</h4>
                                        <p className="text-medium text-center text-muted-foreground">
                                            Have a canva saved as JSON? Use the &quot;Import Canva&quot; button to bring
                                            it in
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </AccordionItem>
                    <AccordionItem
                        key="human-tasks"
                        aria-label="Human Tasks"
                        title={
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-semibold sm:text-xl">
                                    Canvas Awaiting Human Approval
                                </h3>
                                {pausedWorkflows.length > 0 && (
                                    <Chip color="warning" variant="flat" size="sm">
                                        {pausedWorkflows.length}
                                    </Chip>
                                )}
                            </div>
                        }
                    >
                        {isLoadingPaused ? (
                            <div className="flex justify-center p-4">
                                <Spinner size="lg" />
                            </div>
                        ) : pausedWorkflows.length > 0 ? (
                            <div className="space-y-4">
                                {pausedWorkflows.map((workflow) => (
                                    <div
                                        key={workflow.run.id}
                                        className="flex flex-col gap-3 p-4 bg-content2 rounded-lg border border-border sm:flex-row sm:items-center sm:justify-between"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="mb-1 flex flex-wrap items-center gap-2">
                                                <h4 className="font-medium break-words">
                                                    {(workflow.workflow as WorkflowResponse).name}
                                                </h4>
                                                <Chip size="sm" color="warning">
                                                    Paused
                                                </Chip>
                                            </div>
                                            <p className="text-sm text-default-500 mb-2 break-words">
                                                {workflow.current_pause.pause_message}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-default-400">
                                                <span className="break-all">Run ID: {workflow.run.id}</span>
                                                <span className="hidden sm:inline">•</span>
                                                <span>
                                                    Paused{' '}
                                                    {formatDistanceToNow(new Date(workflow.current_pause.pause_time), {
                                                        addSuffix: true,
                                                    })}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 gap-2">
                                            <Button
                                                color="success"
                                                variant="flat"
                                                onPress={() => handleQuickAction(workflow, 'APPROVE')}
                                                startContent={<Icon icon="lucide:check" width={16} />}
                                                isIconOnly
                                                size="sm"
                                                className="min-w-10 w-10 h-10"
                                                aria-label="Approve"
                                            />
                                            <Button
                                                color="danger"
                                                variant="flat"
                                                onPress={() => handleQuickAction(workflow, 'DECLINE')}
                                                startContent={<Icon icon="lucide:x" width={16} />}
                                                isIconOnly
                                                size="sm"
                                                className="min-w-10 w-10 h-10"
                                                aria-label="Decline"
                                            />
                                            <Button
                                                color="primary"
                                                variant="bordered"
                                                onPress={() => {
                                                    setSelectedWorkflow(workflow)
                                                    setIsHumanInputModalOpen(true)
                                                }}
                                                startContent={<Icon icon="lucide:more-horizontal" width={16} />}
                                                isIconOnly
                                                size="sm"
                                                className="min-w-10 w-10 h-10"
                                                aria-label="Details"
                                            />
                                            <Button
                                                color="default"
                                                variant="light"
                                                onPress={() => handleCancelWorkflow(workflow)}
                                                startContent={<Icon icon="lucide:trash-2" width={16} />}
                                                isIconOnly
                                                size="sm"
                                                className="min-w-10 w-10 h-10"
                                                aria-label="Cancel Workflow"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-8 text-center">
                                <p className="text-muted-foreground">No tasks currently requiring human approval.</p>
                            </div>
                        )}
                    </AccordionItem>
                </Accordion>
            </div>
            {selectedWorkflow && (
                <HumanInputModal
                    isOpen={isHumanInputModalOpen}
                    onClose={() => {
                        setIsHumanInputModalOpen(false)
                        setSelectedWorkflow(null)
                    }}
                    workflow={selectedWorkflow}
                    onSubmit={handleHumanInputSubmit}
                />
            )}
        </div>
    )
}

export default Dashboard
