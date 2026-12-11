import Konva from 'konva'
import type { Point } from '../../../shared/lib/geometry'
import { useDocumentStore } from '../model/documentStore'
import { isTransformable } from '../model/images'
import { drawingsInRect, rectFromPoints } from '../model/marquee'
import { useSelectionStore } from '../model/selectionStore'
import type { Tool } from './types'

/** 이보다 적게 움직이면 클릭으로 본다 (화면 px) */
const MOVE_THRESHOLD_PX = 3
const MARQUEE_STROKE = '#ffa027'
const MARQUEE_FILL = 'rgba(255, 160, 39, 0.08)'

interface MovingNode {
  id: string
  node: Konva.Node
  x: number
  y: number
}

/** 포인터가 닿은 요소 노드. 이미지·선은 이름에 `element` 를 가진다 */
const elementNodeOf = (target: Konva.Node | null) =>
  target?.hasName('element') ? target : (target?.findAncestor('.element') ?? null)

/**
 * 선택 툴 (Figma 방식).
 * - 요소를 누르면 선택하고, 끌면 선택한 요소를 함께 옮긴다 (원고는 고정). Shift 를 누르고 누르면 선택에 넣거나 뺀다
 * - 빈 곳에서 끌면 범위에 걸친 선을 고른다 (이미지·텍스트는 클릭으로만)
 * - 옮기는 동안은 Konva 노드만 움직이고, 손을 뗄 때 문서에 한 번 커밋한다 (계획 §3-3)
 * 크기 조절·회전은 SelectionTransformer 가 맡는다.
 */
export function createSelectTool(): Tool {
  let move: { start: Point; startStage: Point; nodes: MovingNode[]; moved: boolean } | null = null
  let marquee: { origin: Point; rect: Konva.Rect; base: string[] } | null = null

  const endMarquee = () => {
    const layer = marquee?.rect.getLayer()
    marquee?.rect.destroy()
    layer?.batchDraw()
    marquee = null
  }

  return {
    id: 'select',
    label: '선택',
    shortcut: 'v',
    cursor: 'default',

    onPointerDown(event, { stage }) {
      // 크기 조절 손잡이는 Transformer 가 직접 다룬다
      if (event.target?.findAncestor('Transformer')) return

      const selection = useSelectionStore.getState()
      const additive = event.native.shiftKey
      const elementNode = elementNodeOf(event.target)

      if (elementNode) {
        const id = elementNode.id()
        const selected = selection.selectedIds
        if (additive) {
          selection.select(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id])
          return
        }
        const ids = selected.includes(id) ? selected : [id]
        if (ids !== selected) selection.select(ids)

        const { document, readOnly } = useDocumentStore.getState()
        if (!document || readOnly) return
        const nodes = ids.flatMap((selectedId) => {
          const element = document.elements.find((candidate) => candidate.id === selectedId)
          const node = stage.findOne(`#${selectedId}`)
          return element && node && isTransformable(document, element) ? [{ id: selectedId, node, x: node.x(), y: node.y() }] : []
        })
        move = { start: event.screen, startStage: event.stage, nodes, moved: false }
        return
      }

      const base = additive ? selection.selectedIds : []
      if (!additive) selection.clear()
      const layer = stage.findOne<Konva.Layer>('.ui-layer')
      if (!layer) return
      const rect = new Konva.Rect({
        name: 'marquee',
        ...rectFromPoints(event.stage, event.stage),
        stroke: MARQUEE_STROKE,
        strokeWidth: 1,
        strokeScaleEnabled: false,
        fill: MARQUEE_FILL,
        listening: false,
      })
      layer.add(rect)
      marquee = { origin: event.stage, rect, base }
    },

    onPointerMove(event) {
      if (move) {
        const travelled = Math.hypot(event.screen.x - move.start.x, event.screen.y - move.start.y)
        if (!move.moved && travelled < MOVE_THRESHOLD_PX) return
        move.moved = true
        const dx = event.stage.x - move.startStage.x
        const dy = event.stage.y - move.startStage.y
        for (const { node, x, y } of move.nodes) node.position({ x: x + dx, y: y + dy })
        move.nodes[0]?.node.getLayer()?.batchDraw()
      }
      if (marquee) {
        marquee.rect.setAttrs(rectFromPoints(marquee.origin, event.stage))
        marquee.rect.getLayer()?.batchDraw()
      }
    },

    onPointerUp(event) {
      if (move) {
        if (move.moved && move.nodes.length > 0) {
          useDocumentStore.getState().updateElements(
            move.nodes.map(({ id, node }) => ({
              id,
              patch: { x: Math.round(node.x()), y: Math.round(node.y()) },
            })),
          )
        }
        move = null
      }
      if (marquee) {
        const rect = rectFromPoints(marquee.origin, event.stage)
        const elements = useDocumentStore.getState().document?.elements ?? []
        const hits = drawingsInRect(elements, rect)
        if (hits.length > 0 || marquee.base.length > 0) {
          useSelectionStore.getState().select([...new Set([...marquee.base, ...hits])])
        }
        endMarquee()
      }
    },

    onPointerCancel() {
      if (move) {
        for (const { node, x, y } of move.nodes) node.position({ x, y })
        move.nodes[0]?.node.getLayer()?.batchDraw()
        move = null
      }
      endMarquee()
    },
  }
}
