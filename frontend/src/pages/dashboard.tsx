import React, { useCallback, useState } from 'react'

import Dashboard from '../components/Dashboard'
import Header, { SettingsOpenRequest } from '../components/Header'

/**
 * Project picker: list workflows, create, and import.
 * Opening a project navigates to `/workspace?id=...` (Chat + Canvas).
 */
const DashboardPage: React.FC = () => {
    const [settingsOpenRequest, setSettingsOpenRequest] = useState<SettingsOpenRequest | null>(null)

    const openGeminiSettings = useCallback(() => {
        setSettingsOpenRequest((prev) => ({
            requestId: (prev?.requestId ?? 0) + 1,
            focusProviderId: 'gemini',
        }))
    }, [])

    return (
        <div className="min-h-screen flex flex-col overflow-x-hidden bg-[#FFFFFF] text-[#1D1D1F]">
            <Header activePage="dashboard" settingsOpenRequest={settingsOpenRequest} />
            <main className="flex-1 pb-10">
                <Dashboard onOpenGeminiSettings={openGeminiSettings} />
            </main>
        </div>
    )
}

export default DashboardPage
