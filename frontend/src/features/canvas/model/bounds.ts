import type { Point, Rect } from '../../../shared/lib/geometry'
import type { CanvasDocument, CanvasElement } from './types'

type Transform = Pick<CanvasElement, 'x' | 'y' | 'rotation' | 'scaleX' | 'scaleY'>

/** 요소 안쪽 좌표 → stage 좌표 (요소의 위치·배율·회전 반영. Konva 와 같은 순서) */
export function toStagePoint(element: Transform, x: number, y: number): Point {
  const radians = (element.rotation * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const sx = x * element.scaleX
  const sy = y * element.scaleY
  return { x: element.x + sx * cos - sy * sin, y: element.y + sx * sin + sy * cos }
}

function boundsOf(points: Point[], pad = 0): Rect | null {
  if (points.length === 0) return null
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const x = Math.min(...xs) - pad
  const y = Math.min(...ys) - pad
  return { x, y, width: Math.max(...xs) + pad - x, height: Math.max(...ys) + pad - y }
}

/** 요소가 차지하는 영역 (회전하면 그 바깥 사각형) */
export function elementBounds(element: CanvasElement): Rect | null {
  switch (element.type) {
    case 'image': {
      const { width: w, height: h } = element
      return boundsOf([
        toStagePoint(element, 0, 0),
        toStagePoint(element, w, 0),
        toStagePoint(element, 0, h),
        toStagePoint(element, w, h),
      ])
    }
    case 'drawing': {
      const points: Point[] = []
      for (let i = 0; i + 1 < element.points.length; i += 2) {
        points.push(toStagePoint(element, element.points[i], element.points[i + 1]))
      }
      return boundsOf(points, element.strokeWidth / 2)
    }
    case 'text':
      return boundsOf([
        toStagePoint(element, 0, 0),
        toStagePoint(element, element.width ?? 0, element.fontSize),
      ])
  }
}

/** 아트보드와 모든 요소를 감싸는 영역. 판 밖에 놓은 참고 이미지·선까지 포함한다 */
export function documentBounds(document: CanvasDocument): Rect {
  let left = 0
  let top = 0
  let right = document.stage.width
  let bottom = document.stage.height
  for (const element of document.elements) {
    const rect = elementBounds(element)
    if (!rect) continue
    left = Math.min(left, rect.x)
    top = Math.min(top, rect.y)
    right = Math.max(right, rect.x + rect.width)
    bottom = Math.max(bottom, rect.y + rect.height)
  }
  return { x: left, y: top, width: right - left, height: bottom - top }
}
