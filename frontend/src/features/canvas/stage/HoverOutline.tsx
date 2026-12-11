import type Konva from 'konva'
import type { KonvaEventObject } from 'konva/lib/Node'
import { useEffect, useRef } from 'react'
import { Rect } from 'react-konva'
import { useSelectionStore } from '../model/selectionStore'
import { selectEffectiveToolId, useToolStore } from '../tools/toolStore'

const ACCENT = '#ffa027'

const elementNodeOf = (target: Konva.Node | null) =>
  target?.hasName('element') ? target : (target?.findAncestor('.element') ?? null)

/**
 * 선택 툴에서 포인터가 올라간 요소의 외곽선 (PRD 4.8: 호버 = 외곽선, 선택 = 바운딩 박스).
 * 포인터가 움직일 때마다 React 를 거치지 않고 Konva 사각형만 고친다. 선택한 요소와 누르고 있는 동안에는 숨긴다.
 */
export function HoverOutline() {
  const ref = useRef<Konva.Rect>(null)
  const active = useToolStore((state) => selectEffectiveToolId(state) === 'select')

  useEffect(() => {
    const rect = ref.current
    const stage = rect?.getStage()
    const layer = rect?.getLayer()
    if (!rect || !stage || !layer) return

    const hide = () => {
      if (!rect.visible()) return
      rect.visible(false)
      layer.batchDraw()
    }
    if (!active) {
      hide()
      return
    }

    const onMove = (event: KonvaEventObject<PointerEvent>) => {
      const node = event.evt.buttons === 0 ? elementNodeOf(event.target) : null
      if (!node || useSelectionStore.getState().selectedIds.includes(node.id())) return hide()
      // 레이어 기준으로 재면 stage 의 이동이 한 번 더 더해진다. stage(문서) 좌표로 잰다
      const box = node.getClientRect({ relativeTo: stage, skipShadow: true })
      rect.setAttrs({ ...box, visible: true })
      layer.batchDraw()
    }

    stage.on('pointermove.hover', onMove)
    stage.on('pointerdown.hover pointerleave.hover', hide)
    // 선택이 바뀌면(방금 누른 요소 등) 외곽선을 치운다
    const unsubscribe = useSelectionStore.subscribe(hide)
    return () => {
      stage.off('.hover')
      unsubscribe()
      hide()
    }
  }, [active])

  return (
    <Rect
      ref={ref}
      name="hover-outline"
      visible={false}
      stroke={ACCENT}
      strokeWidth={1}
      strokeScaleEnabled={false}
      listening={false}
    />
  )
}
