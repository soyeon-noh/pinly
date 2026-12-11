import type { Rect, Size, Viewport } from '../../../shared/lib/geometry'

/**
 * 손 툴·휠로 끝없이 밀려 그림을 잃어버리지 않게 막는다.
 * 규칙: 화면 가운데는 항상 그림(아트보드 + 요소) 위에 있어야 한다.
 * 그림 가장자리가 화면 가운데에 닿을 때까지는 옮길 수 있다 — 화면 절반까지는 빈 곳을 볼 수 있지만
 * 그림이 화면에서 사라지지는 않는다. 배율과 무관하게 같은 규칙이다.
 */
export function clampToContent(viewport: Viewport, container: Size, content: Rect): Viewport {
  const clampAxis = (offset: number, start: number, length: number, screen: number) => {
    const center = screen / 2
    // 그림의 화면상 왼쪽(위) 끝 ≤ 가운데 ≤ 오른쪽(아래) 끝
    const max = center - start * viewport.scale
    const min = center - (start + length) * viewport.scale
    return Math.min(max, Math.max(min, offset))
  }
  return {
    scale: viewport.scale,
    x: clampAxis(viewport.x, content.x, content.width, container.width),
    y: clampAxis(viewport.y, content.y, content.height, container.height),
  }
}
