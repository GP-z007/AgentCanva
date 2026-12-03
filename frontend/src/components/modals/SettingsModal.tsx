import type { CardProps } from '@heroui/react'
import {
    Accordion,
    AccordionItem,
    Button,
    Card,
    CardBody,
    CardFooter,
    Input,
    Modal,
    ModalBody,
    ModalContent,
    ModalHeader,
} from '@heroui/react'
import { Icon } from '@iconify/react'
import React, { useEffect, useState } from 'react'

import { deleteApiKey, getApiKey, setApiKey } from '@/utils/api'

// Provider Types
interface ProviderParameter {
    name: string
    description: string
    required: boolean
    type: string
}

interface ProviderConfig {
    id: string
    name: string
    description: string
    category: string
    parameters: ProviderParameter[]
    icon: string
}

/** Local fallback so Settings stays usable if /providers fails. */
const GEMINI_PROVIDER_FALLBACK: ProviderConfig = {
    id: 'gemini',
    name: 'Google Gemini',
    description: "Google's Gemini models",
    category: 'llm',
    icon: 'google',
    parameters: [
        {
            name: 'GEMINI_API_KEY',
            description: 'Google AI API Key',
            required: true,
            type: 'password',
        },
    ],
}

/** OpenAI embeddings / RAG BYOK — shown in AI Models alongside Gemini. */
const OPENAI_EMBEDDINGS_PROVIDER_FALLBACK: ProviderConfig = {
    id: 'openai',
    name: 'OpenAI Embeddings',
    description: 'Text embedding models for RAG / Retriever',
    category: 'llm',
    icon: 'openai',
    parameters: [
        {
            name: 'OPENAI_API_KEY',
            description: 'OpenAI API Key (text embeddings / RAG)',
            required: true,
            type: 'password',
        },
    ],
}

const AI_MODEL_PROVIDER_FALLBACKS: ProviderConfig[] = [
    GEMINI_PROVIDER_FALLBACK,
    OPENAI_EMBEDDINGS_PROVIDER_FALLBACK,
]

const SESSION_BYOK_KEYS = new Set(['GEMINI_API_KEY', 'OPENAI_API_KEY'])

/** Vector DB fallbacks when the providers API is unavailable. */
const VECTOR_STORE_PROVIDER_FALLBACKS: ProviderConfig[] = [
    {
        id: 'pinecone',
        name: 'Pinecone',
        description: 'Production-ready vector database',
        category: 'vectorstore',
        icon: 'pinecone',
        parameters: [
            { name: 'PINECONE_API_KEY', description: 'Pinecone API Key', required: true, type: 'password' },
            { name: 'PINECONE_ENVIRONMENT', description: 'Pinecone Environment', required: true, type: 'text' },
            { name: 'PINECONE_INDEX', description: 'Pinecone Index Name', required: true, type: 'text' },
        ],
    },
    {
        id: 'weaviate',
        name: 'Weaviate',
        description: 'Multi-modal vector search engine',
        category: 'vectorstore',
        icon: 'weaviate',
        parameters: [
            { name: 'WEAVIATE_API_KEY', description: 'Weaviate API Key', required: true, type: 'password' },
            { name: 'WEAVIATE_URL', description: 'Weaviate Instance URL', required: true, type: 'text' },
        ],
    },
    {
        id: 'qdrant',
        name: 'Qdrant',
        description: 'Vector database for production',
        category: 'vectorstore',
        icon: 'qdrant',
        parameters: [
            { name: 'QDRANT_API_KEY', description: 'Qdrant API Key', required: true, type: 'password' },
            { name: 'QDRANT_URL', description: 'Qdrant Instance URL', required: true, type: 'text' },
        ],
    },
    {
        id: 'chroma',
        name: 'Chroma',
        description: 'Open-source embedding database',
        category: 'vectorstore',
        icon: 'chroma',
        parameters: [
            { name: 'CHROMA_IN_MEMORY', description: 'Run Chroma in memory', required: true, type: 'text' },
            {
                name: 'CHROMA_PERSISTENCE_DIR',
                description: 'Directory for Chroma persistence',
                required: true,
                type: 'text',
            },
            { name: 'CHROMA_HOST', description: 'Chroma server host', required: true, type: 'text' },
            { name: 'CHROMA_PORT', description: 'Chroma server port', required: true, type: 'text' },
            { name: 'CHROMA_COLLECTION', description: 'Chroma collection name', required: true, type: 'text' },
        ],
    },
    {
        id: 'supabase',
        name: 'Supabase',
        description: 'Open-source vector database',
        category: 'vectorstore',
        icon: 'supabase',
        parameters: [
            { name: 'SUPABASE_URL', description: 'Supabase Project URL', required: true, type: 'text' },
            {
                name: 'SUPABASE_ANON_KEY',
                description: 'Supabase Anonymous Key',
                required: false,
                type: 'password',
            },
            {
                name: 'SUPABASE_SERVICE_ROLE_KEY',
                description: 'Supabase Service Role Key',
                required: false,
                type: 'password',
            },
        ],
    },
]

const PROVIDER_FALLBACKS: ProviderConfig[] = [
    ...AI_MODEL_PROVIDER_FALLBACKS,
    ...VECTOR_STORE_PROVIDER_FALLBACKS,
]

/** Gemini + OpenAI (embeddings) + vectorstore providers. Keep Slack / other SaaS out. */
const isAllowedProvider = (provider: ProviderConfig): boolean =>
    provider.id === 'gemini' || provider.id === 'openai' || provider.category === 'vectorstore'

const isAiModelsProvider = (provider: ProviderConfig): boolean =>
    provider.id === 'gemini' || provider.id === 'openai'

const getProviderIcon = (iconName: string) => {
    const iconMap: Record<string, string> = {
        google: 'logos:google-icon',
        openai: 'logos:openai-icon',
        pinecone: 'logos:pinecone',
        weaviate: 'logos:weaviate',
        qdrant: 'logos:qdrant',
        chroma: 'solar:database-minimalistic-bold',
        supabase: 'logos:supabase-icon',
        database: 'solar:database-bold',
    }
    return iconMap[iconName] || iconMap.database
}

const collectKeyNames = (providerList: ProviderConfig[]): string[] => {
    const names = new Set<string>()
    providerList.forEach((p) => p.parameters.forEach((param) => names.add(param.name)))
    return Array.from(names)
}

interface APIKeysProps extends CardProps {
    focusProviderId?: string | null
}

// APIKeys Component
const APIKeys = ({ focusProviderId, ...props }: APIKeysProps): React.ReactElement => {
    const [keys, setKeys] = useState<{ name: string; value: string }[]>([
        { name: 'GEMINI_API_KEY', value: '' },
        { name: 'OPENAI_API_KEY', value: '' },
    ])
    const [originalKeys, setOriginalKeys] = useState<{ name: string; value: string }[]>([
        { name: 'GEMINI_API_KEY', value: '' },
        { name: 'OPENAI_API_KEY', value: '' },
    ])
    const [providers, setProviders] = useState<ProviderConfig[]>(PROVIDER_FALLBACKS)
    const [isSaving, setIsSaving] = useState(false)
    const [saveError, setSaveError] = useState<string | null>(null)

    const fetchProviders = async () => {
        try {
            const response = await fetch('/api/env-mgmt/providers')
            if (!response.ok) {
                setProviders(PROVIDER_FALLBACKS)
                return
            }
            const data = await response.json()
            if (Array.isArray(data)) {
                const allowed = data.filter((p: ProviderConfig) => isAllowedProvider(p))
                const hasVector = allowed.some((p) => p.category === 'vectorstore')
                // Prefer embeddings-focused OpenAI copy over generic GPT provider label.
                const byId = new Map<string, ProviderConfig>()
                for (const p of allowed) {
                    if (p.id === 'openai') {
                        byId.set('openai', {
                            ...p,
                            name: OPENAI_EMBEDDINGS_PROVIDER_FALLBACK.name,
                            description: OPENAI_EMBEDDINGS_PROVIDER_FALLBACK.description,
                            parameters: OPENAI_EMBEDDINGS_PROVIDER_FALLBACK.parameters,
                            icon: p.icon || 'openai',
                        })
                    } else {
                        byId.set(p.id, p)
                    }
                }
                if (!byId.has('gemini')) byId.set('gemini', GEMINI_PROVIDER_FALLBACK)
                if (!byId.has('openai')) byId.set('openai', OPENAI_EMBEDDINGS_PROVIDER_FALLBACK)
                const aiOrdered = ['gemini', 'openai']
                    .map((id) => byId.get(id))
                    .filter((p): p is ProviderConfig => Boolean(p))
                const others = Array.from(byId.values()).filter((p) => !isAiModelsProvider(p))
                const merged = [
                    ...aiOrdered,
                    ...others,
                    ...(hasVector ? [] : VECTOR_STORE_PROVIDER_FALLBACKS),
                ]
                setProviders(merged.length > 0 ? merged : PROVIDER_FALLBACKS)
            } else {
                console.error('Expected providers data to be an array')
                setProviders(PROVIDER_FALLBACKS)
            }
        } catch (error) {
            console.error('Error fetching providers:', error)
            setProviders(PROVIDER_FALLBACKS)
        }
    }

    const fetchApiKeys = async (providerList: ProviderConfig[]) => {
        const keyNames = collectKeyNames(providerList)
        if (keyNames.length === 0) {
            keyNames.push('GEMINI_API_KEY', 'OPENAI_API_KEY')
        }
        try {
            const keyValues = await Promise.all(
                keyNames.map(async (name) => {
                    const value = await getApiKey(name)
                    return { name: value?.name || name, value: value?.value || '' }
                })
            )
            setKeys(keyValues)
            setOriginalKeys(keyValues)
        } catch (error) {
            console.error('Error fetching API keys:', error)
            const empty = keyNames.map((name) => ({ name, value: '' }))
            setKeys(empty)
            setOriginalKeys(empty)
        }
    }

    useEffect(() => {
        fetchProviders()
    }, [])

    useEffect(() => {
        fetchApiKeys(providers)
    }, [providers])

    useEffect(() => {
        if (!focusProviderId) return
        const timer = window.setTimeout(() => {
            document.getElementById(`settings-provider-${focusProviderId}`)?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
            })
        }, 150)
        return () => window.clearTimeout(timer)
    }, [focusProviderId, providers])

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target
        setKeys((prevKeys) => {
            const exists = prevKeys.some((key) => key.name === name)
            if (!exists) {
                return [...prevKeys, { name, value }]
            }
            return prevKeys.map((key) => (key.name === name ? { ...key, value } : key))
        })
        setSaveError(null)
    }

    const handleDeleteKey = async (name: string) => {
        setSaveError(null)
        try {
            await deleteApiKey(name)
        } catch (error) {
            // Treat missing key as already cleared.
            console.warn(`Clear API key ${name}:`, error)
        }
        setKeys((prev) => prev.map((key) => (key.name === name ? { ...key, value: '' } : key)))
        setOriginalKeys((prev) => prev.map((key) => (key.name === name ? { ...key, value: '' } : key)))
    }

    const saveApiKeys = async () => {
        setIsSaving(true)
        setSaveError(null)
        try {
            await Promise.all(
                keys.map(async ({ name, value }) => {
                    const originalKey = originalKeys.find((k) => k.name === name)
                    const trimmedValue = value.trim()
                    const originalValue = originalKey?.value ?? ''

                    if (trimmedValue === originalValue) {
                        return
                    }

                    if (trimmedValue !== '') {
                        await setApiKey(name, trimmedValue)
                    } else if (originalValue) {
                        await deleteApiKey(name)
                    }
                })
            )
            await fetchApiKeys(providers)
        } catch (error) {
            console.error('Error saving API keys:', error)
            setSaveError('Could not save API keys. Check that the backend is running.')
        } finally {
            setIsSaving(false)
        }
    }

    const hasChanges = () => {
        return keys.some((key) => {
            const originalKey = originalKeys.find((k) => k.name === key.name)
            return (originalKey?.value ?? '') !== key.value.trim()
        })
    }

    const renderProviderInputs = (provider: ProviderConfig) => {
        return (
            <div className="space-y-3 py-2">
                {provider.parameters.map((param) => {
                    const key = keys.find((k) => k.name === param.name)
                    const isSessionByok = SESSION_BYOK_KEYS.has(param.name)
                    const isOpenAI = param.name === 'OPENAI_API_KEY'
                    const displayValue = key?.value || ''
                    // Never show server-masked secrets; session BYOK keys are session-only.
                    const safeValue = displayValue.includes('*') ? '' : displayValue
                    return (
                        <Input
                            key={param.name}
                            label={param.description}
                            placeholder={
                                isOpenAI
                                    ? 'Paste OPENAI_API_KEY for embeddings (this browser session)…'
                                    : isSessionByok
                                      ? 'Paste GEMINI_API_KEY for this browser session…'
                                      : `Paste your ${param.description.toLowerCase()}`
                            }
                            description={
                                isOpenAI
                                    ? 'Used for text embeddings / RAG index + Retriever. Saved in sessionStorage only.'
                                    : isSessionByok
                                      ? 'Saved in sessionStorage only. Incognito and other browsers start empty.'
                                      : undefined
                            }
                            name={param.name}
                            value={safeValue}
                            type={param.type === 'password' ? 'password' : 'text'}
                            size="sm"
                            variant="bordered"
                            isClearable
                            onClear={() => {
                                setKeys((prev) =>
                                    prev.map((k) => (k.name === param.name ? { ...k, value: '' } : k))
                                )
                                setSaveError(null)
                                if (isSessionByok) {
                                    void handleDeleteKey(param.name)
                                }
                            }}
                            onFocus={() => {
                                // Masked values from the API are placeholders; clear on focus
                                // so the user can paste a new key without appending to stars.
                                const current = keys.find((k) => k.name === param.name)?.value || ''
                                if (current.includes('*')) {
                                    setKeys((prevKeys) =>
                                        prevKeys.map((k) =>
                                            k.name === param.name ? { ...k, value: '' } : k
                                        )
                                    )
                                }
                            }}
                            onChange={handleInputChange}
                        />
                    )
                })}
            </div>
        )
    }

    const aiModelProviders = providers.filter(isAiModelsProvider)
    const vectorStoreProviders = providers.filter((p) => p.category === 'vectorstore')
    const aiModelsToShow =
        aiModelProviders.length > 0 ? aiModelProviders : AI_MODEL_PROVIDER_FALLBACKS
    const vectorToShow =
        vectorStoreProviders.length > 0 ? vectorStoreProviders : VECTOR_STORE_PROVIDER_FALLBACKS

    const renderProviderSection = (
        title: string,
        description: string,
        icon: string,
        providerList: ProviderConfig[]
    ) => {
        if (providerList.length === 0) return null

        return (
            <Accordion defaultExpandedKeys={title === 'AI Models' ? [title] : []}>
                <AccordionItem
                    key={title}
                    aria-label={title}
                    title={
                        <div className="flex items-center gap-2">
                            <Icon icon={icon} className="text-primary" width={20} />
                            <div>
                                <h4 className="text-medium font-medium">{title}</h4>
                                <p className="text-tiny text-default-400">{description}</p>
                            </div>
                        </div>
                    }
                >
                    <div className="space-y-4 px-1">
                        {providerList.map((provider) => (
                            <Card
                                key={provider.id}
                                id={`settings-provider-${provider.id}`}
                                className={`border border-default-200 rounded-none ${
                                    focusProviderId === provider.id ? 'ring-2 ring-primary border-primary' : ''
                                }`}
                            >
                                <CardBody className="gap-4">
                                    <div className="flex items-center gap-2">
                                        <Icon icon={getProviderIcon(provider.icon)} width={24} />
                                        <div>
                                            <h5 className="text-small font-medium">{provider.name}</h5>
                                            <p className="text-tiny text-default-400">{provider.description}</p>
                                        </div>
                                    </div>
                                    {renderProviderInputs(provider)}
                                </CardBody>
                            </Card>
                        ))}
                    </div>
                </AccordionItem>
            </Accordion>
        )
    }

    return (
        <Card {...props}>
            <CardBody className="gap-4 p-0">
                <div className="space-y-4">
                    {renderProviderSection(
                        'AI Models',
                        'Gemini + OpenAI embeddings keys stay in this browser session (BYOK) — not shared across Incognito/other browsers',
                        'solar:brain-bold',
                        aiModelsToShow
                    )}
                    {renderProviderSection(
                        'Vector Databases',
                        'Pinecone, Weaviate, Qdrant, Chroma, Supabase',
                        'solar:database-bold',
                        vectorToShow
                    )}
                    {saveError && <p className="text-small text-danger px-1">{saveError}</p>}
                </div>
            </CardBody>
            <CardFooter className="px-0 pt-4">
                <div className="flex w-full flex-col-reverse gap-2 sm:w-auto sm:flex-row sm:ml-auto">
                    {hasChanges() && (
                        <>
                            <Button
                                size="lg"
                                variant="light"
                                className="min-h-11 w-full sm:w-auto"
                                isDisabled={isSaving}
                                onPress={() => {
                                    setKeys(originalKeys)
                                    setSaveError(null)
                                }}
                                startContent={<Icon icon="solar:close-circle-bold" width={20} />}
                            >
                                Cancel
                            </Button>
                            <Button
                                size="lg"
                                color="primary"
                                className="min-h-11 w-full sm:w-auto"
                                isLoading={isSaving}
                                onPress={saveApiKeys}
                                startContent={
                                    !isSaving ? <Icon icon="solar:disk-bold" width={20} /> : undefined
                                }
                            >
                                Save
                            </Button>
                        </>
                    )}
                </div>
            </CardFooter>
        </Card>
    )
}

interface SettingsModalProps {
    isOpen: boolean
    onOpenChange: (isOpen: boolean) => void
    focusProviderId?: string | null
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onOpenChange, focusProviderId = null }) => {
    useEffect(() => {
        if (!isOpen) return

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onOpenChange(false)
            }
        }

        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, onOpenChange])

    return (
        <Modal
            isOpen={isOpen}
            onOpenChange={onOpenChange}
            size="2xl"
            scrollBehavior="inside"
            radius="sm"
            classNames={{
                wrapper: 'items-end sm:items-center p-0 sm:p-4',
                base: 'm-0 sm:m-auto w-full max-w-full sm:max-w-2xl h-[92dvh] sm:h-auto max-h-[92dvh] sm:max-h-[90vh] rounded-t-lg sm:rounded-lg',
                body: 'px-3 sm:px-6 overflow-y-auto',
                header: 'px-4 sm:px-6',
            }}
        >
            <ModalContent>
                {() => (
                    <>
                        <ModalHeader className="border-b border-[#D2D2D7]">
                            <div className="flex items-center gap-2">
                                <Icon icon="solar:settings-bold" width={20} />
                                Settings
                            </div>
                        </ModalHeader>
                        <ModalBody>
                            <div className="px-0 sm:px-1 py-2">
                                <APIKeys
                                    className="border-none shadow-none bg-transparent rounded-none"
                                    focusProviderId={focusProviderId || 'gemini'}
                                />
                            </div>
                        </ModalBody>
                    </>
                )}
            </ModalContent>
        </Modal>
    )
}

export default SettingsModal
