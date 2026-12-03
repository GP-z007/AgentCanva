import { HeroUIProvider } from '@heroui/react'
import { ThemeProvider as NextThemesProvider } from 'next-themes'
import { AppProps } from 'next/app'
import Head from 'next/head'
import { Router } from 'next/router'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { useRouter } from 'next/router'
import posthog from 'posthog-js'
import { PostHogProvider } from 'posthog-js/react'
import React, { useEffect, useState } from 'react'
import { Provider } from 'react-redux'

import BackendWakeGuard from '@/components/BackendWakeGuard'
import { getAnonDataStatus } from '@/utils/api'

import store from '../store/store'
import '../styles/globals.css'

const PAGE_SHELL_STYLE: React.CSSProperties = {
    background: 'var(--ac-page, #FAF9F5)',
}

/** Full-viewport shells where the document must not scroll (chat list + inspector only). */
function usesShellLock(pathname: string): boolean {
    return pathname === '/workspace' || pathname.startsWith('/workflows/')
}

const MyApp: React.FC<AppProps> = ({ Component, pageProps }) => {
    const router = useRouter()
    const [disableTracking, setDisableTracking] = useState(false)
    const [hasDataStatusBeenChecked, setHasDataStatusBeenChecked] = useState(false)
    const shellLock = usesShellLock(router.pathname)

    useEffect(() => {
        let cleanupRouteListener: (() => void) | undefined

        const initializePostHog = async () => {
            try {
                const status = await getAnonDataStatus()
                setDisableTracking(status)
                setHasDataStatusBeenChecked(true)
                if (status) {
                    console.log('Anon data tracking is disabled')
                    return
                }

                posthog.init('phc_4pzMZbAOQXaTwYMdZm7x5P9GW4eEqsxgRcFQDWGOepP' as string, {
                    api_host: 'https://us.i.posthog.com' as string,
                    autocapture: true,
                    person_profiles: 'always',
                    loaded: (posthog) => {
                        if (process.env.NODE_ENV === 'development') posthog.debug()
                    },
                })

                const handleRouteChange = () => posthog?.capture('$pageview')

                Router.events.on('routeChangeComplete', handleRouteChange)
                cleanupRouteListener = () => {
                    Router.events.off('routeChangeComplete', handleRouteChange)
                }
            } catch (error) {
                // Never leave an uncaught rejection; render the app without PostHog.
                console.warn('PostHog initialization skipped:', error)
                setDisableTracking(true)
                setHasDataStatusBeenChecked(true)
            }
        }

        void initializePostHog()

        return () => {
            cleanupRouteListener?.()
        }
    }, [])

    // Lock html/body/#__next height so workspace never double-scrolls with the document.
    useEffect(() => {
        const root = document.documentElement
        const { body } = document
        root.classList.toggle('ac-shell-lock', shellLock)
        body.classList.toggle('ac-shell-lock', shellLock)
        return () => {
            root.classList.remove('ac-shell-lock')
            body.classList.remove('ac-shell-lock')
        }
    }, [shellLock])

    const page = (
        <AnimatePresence mode="wait" initial={false}>
            <Component key={router.pathname} {...pageProps} />
        </AnimatePresence>
    )

    return (
        <Provider store={store}>
            <Head>
                <link rel="icon" href="/favicon.ico" />
                <link rel="icon" type="image/png" href="/logo.png" />
                <link rel="apple-touch-icon" href="/logo.png" />
                <title>AgentCanva</title>
            </Head>
            <HeroUIProvider>
                <NextThemesProvider attribute="class" defaultTheme="light" forcedTheme="light" enableSystem={false}>
                    <MotionConfig reducedMotion="user">
                        {/* Persistent warm App shell — locks height on workspace to prevent double-scroll. */}
                        <div
                            className={
                                shellLock
                                    ? 'App flex h-full min-h-0 h-[100dvh] h-screen flex-col overflow-hidden'
                                    : 'App min-h-[100dvh]'
                            }
                            style={PAGE_SHELL_STYLE}
                        >
                            {hasDataStatusBeenChecked && !disableTracking ? (
                                <PostHogProvider client={posthog}>{page}</PostHogProvider>
                            ) : (
                                page
                            )}
                            <BackendWakeGuard />
                        </div>
                    </MotionConfig>
                </NextThemesProvider>
            </HeroUIProvider>
        </Provider>
    )
}

export default MyApp
