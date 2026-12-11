import type { Size, Viewport } from '../../../shared/lib/geometry'

export interface FitInsets {
  top: number
  bottom: number
  /** 좌우 공통 */
  x: number
}

/** 시안의 원고 영역. 아래쪽은 하단 툴바 자리를 비운다 */
export const CANVAS_FIT_INSETS: FitInsets = { top: 60, bottom: 92, x: 20 }

/**
 * 아트보드 전체가 여백 안쪽 가운데에 들어오는 뷰포트.
 * 작은 아트보드는 키우지 않는다(최대 배율 1) — 원고가 실제보다 크게 보이면 해상도를 착각하게 된다.
 */
export function fitToArtboard(
  container: Size,
  artboard: Size,
  insets: FitInsets = CANVAS_FIT_INSETS,
): Viewport {
  const availableWidth = Math.max(container.width - insets.x * 2, 1)
  const availableHeight = Math.max(container.height - insets.top - insets.bottom, 1)
  const scale = Math.min(availableWidth / artboard.width, availableHeight / artboard.height, 1)

  return {
    scale,
    x: (container.width - artboard.width * scale) / 2,
    y: insets.top + (availableHeight - artboard.height * scale) / 2,
  }
}
