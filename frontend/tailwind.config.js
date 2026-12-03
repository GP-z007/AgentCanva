const { heroui } = require('@heroui/theme')
/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ['class'],
    content: [
        './app/**/*.{js,ts,jsx,tsx,mdx}',
        './pages/**/*.{js,ts,jsx,tsx,mdx}',
        './components/**/*.{js,ts,jsx,tsx,mdx}',
        './node_modules/@heroui/theme/dist/components/(button|navbar|table|ripple|spinner|checkbox|spacer).js',
        './src/**/*.{js,ts,jsx,tsx}',
        './node_modules/@heroui/theme/dist/**/*.{js,ts,jsx,tsx}',
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['var(--ac-font-ui)'],
                display: ['var(--ac-font-display)'],
                mono: ['var(--ac-font-mono)'],
            },
            borderRadius: {
                none: '0px',
                sm: 'calc(var(--ac-radius) - 4px)',
                DEFAULT: 'var(--ac-radius)',
                md: 'var(--ac-radius)',
                lg: 'var(--ac-radius)',
                xl: 'var(--ac-radius-composer)',
                '2xl': 'var(--ac-radius-composer)',
                '3xl': 'var(--ac-radius-composer)',
                full: '9999px',
            },
            boxShadow: {
                soft: 'var(--ac-shadow-soft)',
            },
            colors: {
                background: 'var(--ac-page)',
                foreground: 'var(--ac-ink)',
                card: {
                    DEFAULT: 'var(--ac-surface)',
                    foreground: 'var(--ac-ink)',
                },
                popover: {
                    DEFAULT: 'var(--ac-elevated)',
                    foreground: 'var(--ac-ink)',
                },
                primary: {
                    DEFAULT: 'var(--ac-accent)',
                    foreground: 'var(--ac-elevated)',
                },
                secondary: {
                    DEFAULT: 'var(--ac-surface)',
                    foreground: 'var(--ac-ink)',
                },
                muted: {
                    DEFAULT: 'var(--ac-surface)',
                    foreground: 'var(--ac-muted)',
                },
                accent: {
                    DEFAULT: 'var(--ac-accent)',
                    foreground: 'var(--ac-elevated)',
                },
                destructive: {
                    DEFAULT: 'var(--ac-danger)',
                    foreground: 'var(--ac-elevated)',
                },
                border: 'var(--ac-border)',
                input: 'var(--ac-border)',
                ring: 'var(--ac-accent)',
                chart: {
                    1: 'var(--ac-accent)',
                    2: 'var(--ac-success)',
                    3: 'var(--ac-danger)',
                    4: 'var(--ac-muted)',
                    5: 'var(--ac-border)',
                },
                /* Direct AgentCanva token map */
                ac: {
                    page: 'var(--ac-page)',
                    canvas: 'var(--ac-canvas)',
                    'canvas-dot': 'var(--ac-canvas-dot)',
                    surface: 'var(--ac-surface)',
                    elevated: 'var(--ac-elevated)',
                    border: 'var(--ac-border)',
                    'border-hover': 'var(--ac-border-hover)',
                    'border-composer': 'var(--ac-border-composer)',
                    ink: 'var(--ac-ink)',
                    muted: 'var(--ac-muted)',
                    'muted-soft': 'var(--ac-muted-soft)',
                    accent: 'var(--ac-accent)',
                    'accent-hover': 'var(--ac-accent-hover)',
                    'accent-tint': 'var(--ac-accent-tint)',
                    success: 'var(--ac-success)',
                    'success-tint': 'var(--ac-success-tint)',
                    danger: 'var(--ac-danger)',
                },
                /* Legacy acanva.* utilities → warm tokens (Phase 1 bridge) */
                acanva: {
                    bg: 'var(--ac-page)',
                    surface: 'var(--ac-surface)',
                    elevated: 'var(--ac-elevated)',
                    border: 'var(--ac-border)',
                    'border-inner': 'var(--ac-border)',
                    'border-hover': 'var(--ac-border-hover)',
                    accent: 'var(--ac-accent)',
                    'accent-hover': 'var(--ac-accent-hover)',
                    success: 'var(--ac-success)',
                    danger: 'var(--ac-danger)',
                    body: 'var(--ac-ink)',
                    muted: 'var(--ac-muted)',
                    subtle: 'var(--ac-muted-soft)',
                    grid: 'var(--ac-canvas-dot)',
                },
            },
        },
    },
    plugins: [
        require('tailwindcss-animate'),
        heroui({
            defaultTheme: 'light',
            defaultExtendTheme: 'light',
            layout: {
                radius: {
                    small: '4px',
                    medium: '8px',
                    large: '8px',
                },
                borderWidth: {
                    small: '1px',
                    medium: '1px',
                    large: '1px',
                },
            },
            themes: {
                light: {
                    colors: {
                        background: '#FAF9F5',
                        foreground: '#1A1915',
                        divider: '#E5E0D5',
                        focus: '#D97757',
                        content1: '#F0EEE6',
                        content2: '#FFFFFF',
                        content3: '#F5F3EC',
                        content4: '#E5E0D5',
                        default: {
                            DEFAULT: '#F0EEE6',
                            foreground: '#1A1915',
                        },
                        primary: {
                            DEFAULT: '#D97757',
                            foreground: '#FFFFFF',
                        },
                        secondary: {
                            DEFAULT: '#F0EEE6',
                            foreground: '#1A1915',
                        },
                        success: {
                            DEFAULT: '#2E7D5B',
                            foreground: '#FFFFFF',
                        },
                        warning: {
                            DEFAULT: '#C46445',
                            foreground: '#FFFFFF',
                        },
                        danger: {
                            DEFAULT: '#B83A2D',
                            foreground: '#FFFFFF',
                        },
                    },
                    layout: {
                        radius: {
                            small: '4px',
                            medium: '8px',
                            large: '8px',
                        },
                    },
                },
                dark: {
                    // Light-only app; dark theme mirrors warm light for forcedTheme safety
                    colors: {
                        background: '#FAF9F5',
                        foreground: '#1A1915',
                        divider: '#E5E0D5',
                        focus: '#D97757',
                        content1: '#F0EEE6',
                        content2: '#FFFFFF',
                        content3: '#F5F3EC',
                        content4: '#E5E0D5',
                        default: {
                            DEFAULT: '#F0EEE6',
                            foreground: '#1A1915',
                        },
                        primary: {
                            DEFAULT: '#D97757',
                            foreground: '#FFFFFF',
                        },
                        secondary: {
                            DEFAULT: '#F0EEE6',
                            foreground: '#1A1915',
                        },
                        success: {
                            DEFAULT: '#2E7D5B',
                            foreground: '#FFFFFF',
                        },
                        warning: {
                            DEFAULT: '#C46445',
                            foreground: '#FFFFFF',
                        },
                        danger: {
                            DEFAULT: '#B83A2D',
                            foreground: '#FFFFFF',
                        },
                    },
                    layout: {
                        radius: {
                            small: '4px',
                            medium: '8px',
                            large: '8px',
                        },
                    },
                },
            },
        }),
    ],
}
