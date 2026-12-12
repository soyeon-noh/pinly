import type { Tool } from '../../canvas'
import pinCursor from '../../../assets/pin/cursor-pin.svg'
import { usePinUiStore } from '../model/pinUiStore'

/** 이만큼 움직이면 클릭이 아니라 드래그로 본다 (화면 px) */
const CLICK_SLOP_PX = 4

/**
 * 핀 툴 (P). 캔버스를 누른 자리에 새 핀 입력창을 띄운다 (시안 `pin - adding a comment`).
 * - 스레드가 열려 있거나 글을 쓰던 입력창이 있으면 이번 클릭은 그것을 닫는 데만 쓴다
 *   (닫기는 PinLayer 의 바깥 클릭 처리가 한다). 쓰던 글은 잃지 않게 남겨 둔다
 * - 드래그는 무시한다. 캔버스를 옮기려면 Space 나 손 툴을 쓴다
 * 핀은 문서(JSONB)가 아니라 comment 테이블에 저장되므로 editsDocument 가 아니다.
 */
export function createPinTool(): Tool {
  let start: { x: number; y: number } | null = null
  let consumed = false

  return {
    id: 'comment',
    label: '핀',
    shortcut: 'p',
    // 시안 `cursor-pin-default-onCanvas`(node 422:1354). 핀 끝(12, 23)이 누르는 자리다
    cursor: `url("${pinCursor}") 12 23, crosshair`,

    onPointerDown(event) {
      const ui = usePinUiStore.getState()
      start = event.screen
      consumed = ui.openPinId !== null || (ui.draft !== null && ui.draft.body.trim() !== '')
    },

    onPointerUp(event) {
      const from = start
      start = null
      if (!from || consumed) return
      if (Math.hypot(event.screen.x - from.x, event.screen.y - from.y) > CLICK_SLOP_PX) return
      usePinUiStore.getState().startDraft({ x: Math.round(event.stage.x), y: Math.round(event.stage.y) })
    },

    onPointerCancel() {
      start = null
    },
  }
}
