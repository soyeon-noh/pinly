import { useLayoutEffect, useRef } from 'react'
import { dropHintLabel } from './dropHintLabel'
import type { ImageDrag } from './useImageUpload'
import styles from './DropHint.module.css'

/** 포인터에서 띄우는 거리. 운영체제가 그리는 끌기 미리보기와 겹치지 않게 아래로 비켜 둔다 */
const OFFSET_X_PX = 12
const OFFSET_Y_PX = 20
const EDGE_MARGIN_PX = 16

interface DropHintProps {
  drag: ImageDrag
}

/**
 * 원고가 있는 캔버스에 참고 이미지를 끄는 동안 포인터를 따라다니는 안내 (Figma D3 `drop-hint` 543:2867).
 * 시안의 반투명 미리보기(`drag-preview`)는 운영체제가 끌기 이미지로 그린다.
 * 놓기 전에는 브라우저가 파일 내용을 주지 않아 직접 그릴 수 없다.
 */
export function DropHint({ drag }: DropHintProps) {
  const ref = useRef<HTMLDivElement>(null)
  const { x, y } = drag.point

  // 캔버스 오른쪽·아래 끝에서도 잘리지 않게 안쪽으로 당긴다
  useLayoutEffect(() => {
    const hint = ref.current
    const parent = hint?.offsetParent as HTMLElement | null
    if (!hint || !parent) return
    hint.style.left = `${Math.min(x + OFFSET_X_PX, parent.clientWidth - hint.offsetWidth - EDGE_MARGIN_PX)}px`
    hint.style.top = `${Math.min(y + OFFSET_Y_PX, parent.clientHeight - hint.offsetHeight - EDGE_MARGIN_PX)}px`
  }, [x, y])

  return (
    <div ref={ref} className={styles.hint} aria-hidden="true">
      {dropHintLabel(drag.count)}
    </div>
  )
}
