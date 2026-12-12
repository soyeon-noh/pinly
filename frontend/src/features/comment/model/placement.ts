import type { Point, Size, Viewport } from '../../../shared/lib/geometry'

/** 핀 상자(40×40) 안에서 뾰족한 끝의 위치. 끝이 핀이 가리키는 자리다 (Figma `map-pin`) */
export const PIN_SIZE = 40
export const PIN_TIP = { x: 20, y: 38.33 }
/** 카드가 캔버스 가장자리와 띄우는 거리 */
const EDGE_MARGIN = 8

/** stage 좌표 → 캔버스 컨테이너 기준 화면 좌표 */
export const toScreen = (point: Point, viewport: Viewport): Point => ({
  x: viewport.x + point.x * viewport.scale,
  y: viewport.y + point.y * viewport.scale,
})

/**
 * 핀 옆에 붙는 카드(스레드·입력창)의 왼쪽 위.
 * 핀 오른쪽에 gap 만큼 띄워 핀 윗변에 맞추고 (시안 `pin+card`: 핀 40 + 간격 8 + 카드),
 * 오른쪽이 모자라면 왼쪽으로 뒤집는다. 위아래는 캔버스 안으로 당긴다.
 */
export function cardPosition(tip: Point, card: Size, gap: number, container: Size): Point {
  const right = tip.x - PIN_TIP.x + PIN_SIZE + gap
  const left = tip.x - PIN_TIP.x - gap - card.width
  const fitsRight = right + card.width <= container.width - EDGE_MARGIN
  const x = fitsRight || left < EDGE_MARGIN ? right : left
  const top = tip.y - PIN_TIP.y
  const maxTop = container.height - EDGE_MARGIN - card.height
  return { x, y: Math.max(EDGE_MARGIN, Math.min(top, maxTop)) }
}
