import { Head, Html, Main, NextScript } from 'next/document'

export default function Document() {
    return (
        <Html lang="en" className="light" style={{ colorScheme: 'light' }}>
            <Head>
                <link rel="icon" href="/favicon.ico" />
                <link rel="icon" type="image/png" href="/logo.png" />
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
                <link
                    href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400;1,6..72,500&display=swap"
                    rel="stylesheet"
                />
                <meta name="theme-color" content="#FAF9F5" />
            </Head>
            <body className="bg-[var(--ac-page)] text-[var(--ac-ink)] antialiased">
                <Main />
                <NextScript />
            </body>
        </Html>
    )
}
