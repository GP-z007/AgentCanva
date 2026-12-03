import { useRouter } from 'next/router'
import React, { useEffect } from 'react'

import LoadingSpinner from '../components/LoadingSpinner'

/** Alias for the project picker (`/dashboard`). */
const AppAliasPage: React.FC = () => {
    const router = useRouter()

    useEffect(() => {
        void router.replace('/dashboard')
    }, [router])

    return <LoadingSpinner />
}

export default AppAliasPage
