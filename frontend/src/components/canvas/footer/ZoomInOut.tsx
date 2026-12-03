import { Button, Card, Tooltip } from '@heroui/react'
import { Icon } from '@iconify/react'
import { useReactFlow, useViewport } from '@xyflow/react'
import React from 'react'

const ZoomInOut: React.FC = () => {
    const { zoomIn, zoomOut } = useReactFlow()
    const { zoom } = useViewport()

    const handleZoomIn = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault()
        zoomIn()
    }

    const handleZoomOut = (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault()
        zoomOut()
    }

    return (
        <Card
            className="flex items-center justify-center shadow-none bg-background"
            style={{ background: '#FFFFFF', border: '1px solid #E5E0D5', borderRadius: 8 }}
        >
            <div className="zoom-controls flex items-center gap-2">
                <Tooltip
                    content={
                        <div className="px-1 py-2">
                            <div className="text-small font-bold">Zoom Out</div>
                            <div className="text-tiny">
                                Press <kbd>{navigator.platform.includes('Mac') ? '⌘ CMD' : 'Ctrl'}</kbd>+<kbd>-</kbd>
                            </div>
                        </div>
                    }
                    placement="bottom"
                >
                    <Button isIconOnly variant="light" onClick={handleZoomOut}>
                        <Icon icon="solar:minimize-square-linear" width={16} style={{ color: '#1A1915' }} />
                    </Button>
                </Tooltip>
                <span className="text-sm" style={{ color: '#6B675E' }}>
                    {(zoom * 100).toFixed(0)}%
                </span>
                <Tooltip
                    content={
                        <div className="px-1 py-2">
                            <div className="text-small font-bold">Zoom In</div>
                            <div className="text-tiny">
                                Press <kbd>{navigator.platform.includes('Mac') ? '⌘ CMD' : 'Ctrl'}</kbd>+<kbd>+</kbd>
                            </div>
                        </div>
                    }
                    placement="bottom"
                >
                    <Button isIconOnly variant="light" onClick={handleZoomIn}>
                        <Icon icon="solar:maximize-square-linear" width={16} style={{ color: '#1A1915' }} />
                    </Button>
                </Tooltip>
            </div>
        </Card>
    )
}

export default ZoomInOut
