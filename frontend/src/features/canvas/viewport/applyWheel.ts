import type { Point } from '../../../shared/lib/geometry'
import { interpretWheel, type WheelInput } from './navigation'
import { useViewportStore } from './viewportStore'

/**
 * 휠·트랙패드 입력으로 화면을 옮기거나 확대한다. anchor 는 캔버스 컨테이너 기준 포인터 위치.
 * 캔버스 위에 뜬 DOM(핀 등)에서 받은 휠도 같은 동작을 하도록 함께 쓴다.
 */
export function applyWheel(event: WheelInput, anchor: Point) {
  const store = useViewportStore.getState()
  const action = interpretWheel(event)
  if (action.kind === 'zoom') store.zoomAt(anchor, action.factor)
  else store.panBy(action.dx, action.dy)
  store.pulseNavigating()
}
