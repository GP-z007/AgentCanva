import React from 'react'

type LoadingSpinnerProps = {
    size?: 'sm' | 'lg' | 'xl'
    label?: string
}

const sizeClass = {
    sm: 'acanva-spinner',
    lg: 'acanva-spinner acanva-spinner--lg',
    xl: 'acanva-spinner acanva-spinner--xl',
} as const

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size = 'xl', label }) => (
    <div className="flex flex-col items-center justify-center gap-3 h-full" role="status" aria-live="polite">
        <div className={sizeClass[size]} aria-hidden="true" />
        {label ? <p className="text-sm text-[#6E6E73]">{label}</p> : <span className="sr-only">Loading</span>}
    </div>
)

export default LoadingSpinner
