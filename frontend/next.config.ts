const isDev = process.env.NODE_ENV === 'development'
// Vercel sets VERCEL=1 during builds/runtime. Static `output: 'export'` cannot
// coexist with serverless rewrites, so skip export on Vercel.
const isVercel = Boolean(process.env.VERCEL)
const useApiProxy = isDev || isVercel
const backendUrl = process.env.BACKEND_URL || 'http://127.0.0.1:6080'

/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    // Avoid Next stripping trailing slashes on /api/* before the FastAPI proxy.
    skipTrailingSlashRedirect: true,
    // Static export is for packaging UI into the FastAPI static dir (local serve).
    // Skip it in `next dev` and on Vercel so rewrites can proxy /api → backend.
    ...(useApiProxy ? {} : { output: 'export' as const }),
    // Hide the floating Next.js / Turbopack development indicator badge.
    // Dev-only; production builds are unaffected.
    devIndicators: false,
    agentRules: false,
    experimental: {
        agentUpgrade: false,
    },
    async rewrites() {
        if (!useApiProxy) {
            return []
        }
        // Preserve the client's trailing slash (or lack of one). FastAPI's api_app
        // uses redirect_slashes=False with a mix of slashful list routes
        // (`/env-mgmt/`) and slashless leaf routes (`/env-mgmt/{name}`,
        // `/env-mgmt/providers`). Forcing a trailing slash on every upstream
        // destination made getApiKey/providers 404 through the Next proxy.
        return [
            // Browsers (incl. Electron) often strip trailing slash when a query string
            // is present: `/api/wf/?page=1` → `/api/wf?page=1`. FastAPI uses
            // redirect_slashes=False, so map the slashless list URL to `/api/wf/`.
            {
                source: '/api/wf',
                destination: `${backendUrl}/api/wf/`,
            },
            {
                source: '/api/:path*/',
                destination: `${backendUrl}/api/:path*/`,
            },
            {
                source: '/api/:path*',
                destination: `${backendUrl}/api/:path*`,
            },
        ]
    },
}

module.exports = nextConfig
