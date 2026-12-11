import type Konva from 'konva'
import { useEffect, useRef } from 'react'
import { Transformer } from 'react-konva'
import { useDocumentStore } from '../model/documentStore'
import { isTransformable } from '../model/images'
import { useSelectionStore } from '../model/selectionStore'
import type { CanvasElement } from '../model/types'
import { selectEffectiveToolId, useToolStore } from '../tools/toolStore'

const ACCENT = '#ffa027'
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right']
const round2 = (value: number) => Math.round(value * 100) / 100
/** 노드가 생기기를 기다리는 최대 프레임 수 (약 2초) */
const MAX_ATTACH_FRAMES = 120

/**
 * 변형을 문서 값으로 굳힌다. 배율은 남기지 않는다 —
 * 이미지는 표시 크기로, 선은 점 좌표로 옮겨 선 굵기가 변하지 않게 한다.
 */
function bakeTransform(node: Konva.Node, element: CanvasElement): Partial<CanvasElement> {
  const scaleX = node.scaleX()
  const scaleY = node.scaleY()
  node.scale({ x: 1, y: 1 })
  const base = { x: Math.round(node.x()), y: Math.round(node.y()), rotation: round2(node.rotation()), scaleX: 1, scaleY: 1 }
  if (element.type === 'image') {
    return {
      ...base,
      width: Math.max(1, Math.round(element.width * scaleX)),
      height: Math.max(1, Math.round(element.height * scaleY)),
    }
  }
  if (element.type === 'drawing') {
    return { ...base, points: element.points.map((value, i) => Math.round(value * (i % 2 === 0 ? scaleX : scaleY))) }
  }
  return { ...base, scaleX, scaleY }
}

/**
 * 선택한 요소의 바운딩 박스와 모서리 손잡이 (PRD 4.8). 선택 툴일 때만 보인다.
 * 원고는 크기를 바꿀 수 없다. 선·이미지 모두 비율을 지켜 조절하고, Shift 를 누르고 있으면 비율을 풀어 준다. 회전은 없다.
 */
export function SelectionTransformer() {
  const ref = useRef<Konva.Transformer>(null)
  const selectedIds = useSelectionStore((state) => state.selectedIds)
  const elements = useDocumentStore((state) => state.document?.elements)
  const readOnly = useDocumentStore((state) => state.readOnly)
  const active = useToolStore((state) => selectEffectiveToolId(state) === 'select')

  const document = useDocumentStore((state) => state.document)
  const selected = elements?.filter((element) => selectedIds.includes(element.id)) ?? []
  // 원고가 섞여 있으면 테두리만 보여주고 손잡이는 숨긴다
  const editable =
    !readOnly && !!document && selected.length > 0 && selected.every((element) => isTransformable(document, element))

  // 요소가 바뀌면 노드도 새로 만들어질 수 있어 매번 다시 붙인다.
  // 방금 올린 이미지는 파일을 다 읽은 뒤에야 노드가 생기므로, 빠진 노드가 있으면 몇 프레임 더 찾아본다
  useEffect(() => {
    const transformer = ref.current
    const stage = transformer?.getStage()
    if (!transformer || !stage) return
    let frame = 0
    let tries = 0
    const attach = () => {
      const wanted = active ? selectedIds : []
      const nodes = wanted.flatMap((id) => {
        const node = stage.findOne(`#${id}`)
        return node ? [node] : []
      })
      transformer.nodes(nodes)
      transformer.getLayer()?.batchDraw()
      if (nodes.length < wanted.length && tries++ < MAX_ATTACH_FRAMES) frame = requestAnimationFrame(attach)
    }
    attach()
    return () => cancelAnimationFrame(frame)
  }, [selectedIds, elements, active])

  const commit = () => {
    const transformer = ref.current
    const document = useDocumentStore.getState().document
    if (!transformer || !document) return
    const patches = transformer.nodes().flatMap((node) => {
      const element = document.elements.find((candidate) => candidate.id === node.id())
      return element ? [{ id: element.id, patch: bakeTransform(node, element) }] : []
    })
    useDocumentStore.getState().updateElements(patches)
  }

  return (
    <Transformer
      ref={ref}
      name="selection"
      keepRatio
      shiftBehavior="inverted"
      enabledAnchors={CORNERS}
      resizeEnabled={editable}
      rotateEnabled={false}
      borderStroke={ACCENT}
      anchorStroke={ACCENT}
      anchorFill="#ffffff"
      anchorSize={8}
      anchorCornerRadius={2}
      ignoreStroke
      flipEnabled={false}
      onTransformEnd={commit}
    />
  )
}
