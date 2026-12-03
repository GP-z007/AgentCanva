import { Button, ButtonGroup, Tooltip } from '@heroui/react'
import { Icon } from '@iconify/react'
import { MiniMap } from '@xyflow/react'
import { memo } from 'react'

import { useModeStore } from '../../../store/modeStore'
import UndoRedo from './UndoRedo'
import ZoomInOut from './ZoomInOut'

interface OperatorProps {
    handleLayout: () => void
    handleDownloadImage: () => void
}

const Operator: React.FC<OperatorProps> = ({ handleLayout }) => {
    const mode = useModeStore((state) => state.mode)
    const setMode = useModeStore((state) => state.setMode)

    return (
        <>
            <MiniMap
                style={{
                    width: 120,
                    height: 84,
                }}
                pannable
                zoomable
                nodeColor={() => '#8C877B'}
                nodeStrokeColor={() => '#1A1915'}
                nodeStrokeWidth={2}
                nodeBorderRadius={6}
                maskColor="rgba(26, 25, 21, 0.1)"
                maskStrokeColor="#D97757"
                maskStrokeWidth={1.5}
                bgColor="#FFFFFF"
                className={`
                    canvas-minimap
                    !absolute
                    !right-4
                    !left-auto
                    !bottom-4
                    z-[9]
                    !m-0
                    !w-[120px]
                    !h-[84px]
                    !border
                    !border-[#E5E0D5]
                    !rounded-lg
                    !shadow-sm
                    !hidden
                    sm:!block
                `}
            />
            <div className="canvas-chrome canvas-operator-bar flex items-center gap-1 sm:gap-2 absolute left-2 right-2 sm:left-4 sm:right-auto bottom-4 z-[9] max-w-[calc(100vw-1rem)] overflow-x-auto">
                <ZoomInOut />
                <ButtonGroup>
                    <Tooltip
                        content={
                            <div className="px-1 py-2">
                                <div className="text-small font-bold">Select</div>
                                <div className="text-tiny">
                                    Press <kbd>V</kbd>
                                </div>
                            </div>
                        }
                        placement="bottom"
                    >
                        <Button
                            size="sm"
                            isIconOnly
                            onPress={() => setMode('pointer' as any)}
                            className="bg-background"
                            style={{
                                background: '#FFFFFF',
                                borderColor: '#E5E0D5',
                                color: mode === ('pointer' as any) ? '#D97757' : '#6B675E',
                            }}
                        >
                            <Icon
                                icon={mode === ('pointer' as any) ? 'solar:cursor-bold' : 'solar:cursor-linear'}
                                width={16}
                            />
                        </Button>
                    </Tooltip>
                    <Tooltip
                        content={
                            <div className="px-1 py-2">
                                <div className="text-small font-bold">Pan</div>
                                <div className="text-tiny">
                                    Press <kbd>Space</kbd>
                                </div>
                            </div>
                        }
                        placement="bottom"
                    >
                        <Button
                            size="sm"
                            isIconOnly
                            onPress={() => setMode('hand')}
                            className="bg-background"
                            style={{
                                background: '#FFFFFF',
                                borderColor: '#E5E0D5',
                                color: mode === 'hand' ? '#D97757' : '#6B675E',
                            }}
                        >
                            <Icon
                                icon={mode === 'hand' ? 'solar:hand-shake-bold' : 'solar:hand-shake-linear'}
                                width={16}
                            />
                        </Button>
                    </Tooltip>
                    <Tooltip
                        content={
                            <div className="px-1 py-2">
                                <div className="text-small font-bold">Layout Nodes</div>
                                <div className="text-tiny">
                                    Press <kbd>{navigator.platform.includes('Mac') ? '⌘ CMD' : 'Ctrl'}</kbd>+
                                    <kbd>L</kbd>
                                </div>
                            </div>
                        }
                        placement="bottom"
                    >
                        <Button
                            size="sm"
                            isIconOnly
                            onPress={handleLayout}
                            className="bg-background"
                            style={{ background: '#FFFFFF', borderColor: '#E5E0D5', color: '#1A1915' }}
                        >
                            <Icon icon="solar:ruler-angular-linear" width={16} />
                        </Button>
                    </Tooltip>
                </ButtonGroup>
                <ButtonGroup>
                    <UndoRedo />
                </ButtonGroup>
            </div>
        </>
    )
}

export default memo(Operator)
