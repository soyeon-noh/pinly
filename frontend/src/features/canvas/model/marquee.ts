import type { Point, Rect } from '../../../shared/lib/geometry'
import { toStagePoint } from './bounds'
import type { CanvasElement, DrawingElement } from './types'

/** 두 점을 꼭짓점으로 하는 사각형 (드래그 방향과 무관) */
export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  }
}

const contains = (rect: Rect, p: Point) =>
  p.x >= rect.x && p.x <= rect.x + rect.width && p.y >= rect.y && p.y <= rect.y + rect.height

const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

const onSegment = (a: Point, b: Point, p: Point) =>
  Math.min(a.x, b.x) <= p.x && p.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= p.y && p.y <= Math.max(a.y, b.y)

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point) {
  const d1 = cross(c, d, a)
  const d2 = cross(c, d, b)
  const d3 = cross(a, b, c)
  const d4 = cross(a, b, d)
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
  return (
    (d1 === 0 && onSegment(c, d, a)) ||
    (d2 === 0 && onSegment(c, d, b)) ||
    (d3 === 0 && onSegment(a, b, c)) ||
    (d4 === 0 && onSegment(a, b, d))
  )
}

function segmentTouchesRect(a: Point, b: Point, rect: Rect) {
  if (contains(rect, a) || contains(rect, b)) return true
  const tl = { x: rect.x, y: rect.y }
  const tr = { x: rect.x + rect.width, y: rect.y }
  const br = { x: rect.x + rect.width, y: rect.y + rect.height }
  const bl = { x: rect.x, y: rect.y + rect.height }
  return (
    segmentsIntersect(a, b, tl, tr) ||
    segmentsIntersect(a, b, tr, br) ||
    segmentsIntersect(a, b, br, bl) ||
    segmentsIntersect(a, b, bl, tl)
  )
}

/** 선의 점들을 stage 좌표로 (요소의 위치·배율·회전 반영) */
function stagePoints(element: DrawingElement): Point[] {
  const points: Point[] = []
  for (let i = 0; i + 1 < element.points.length; i += 2) {
    points.push(toStagePoint(element, element.points[i], element.points[i + 1]))
  }
  return points
}

/** 선이 사각형에 조금이라도 걸치는가. 선 굵기만큼 너그럽게 본다 */
export function drawingTouchesRect(element: DrawingElement, rect: Rect) {
  const pad = (element.strokeWidth / 2) * Math.max(Math.abs(element.scaleX), Math.abs(element.scaleY))
  const area = { x: rect.x - pad, y: rect.y - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }
  const points = stagePoints(element)
  if (points.length === 1) return contains(area, points[0])
  return points.some((point, i) => i > 0 && segmentTouchesRect(points[i - 1], point, area))
}

/** 드래그 범위에 걸친 선들. 범위 선택은 선만 대상이다 (계획 §8-1) */
export const drawingsInRect = (elements: CanvasElement[], rect: Rect) =>
  elements
    .filter((element): element is DrawingElement => element.type === 'drawing')
    .filter((element) => drawingTouchesRect(element, rect))
    .map((element) => element.id)
