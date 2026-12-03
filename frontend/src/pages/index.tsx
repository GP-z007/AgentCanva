import Head from 'next/head'
import React from 'react'

import { LandingPage } from '@/components/landing'

/**
 * Editorial landing — primary CTA routes to `/dashboard` (BYOK + project picker).
 */
export default function Landing() {
    return (
        <>
            <Head>
                <title>AgentCanva — See how Gemini thinks</title>
                <meta
                    name="description"
                    content="A calm workspace where chat and canvas move together — plan, build, and verify with Gemini."
                />
                <link rel="icon" href="/favicon.ico" />
                <link rel="icon" type="image/png" href="/logo.png" />
            </Head>
            <LandingPage />
        </>
    )
}
