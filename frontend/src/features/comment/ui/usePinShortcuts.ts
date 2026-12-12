import { useEffect } from 'react'
import { isTypingTarget } from '../../canvas'
import { togglePinsHidden } from '../model/hidePins'
import { usePinUiStore } from '../model/pinUiStore'

/**
 * 핀 단축키 — ⇧C 핀 숨기기·보이기 (시안 B7 메뉴), Esc 스레드·빈 입력창 닫기.
 * 툴 전환(P)은 핀 툴이 캔버스 단축키로 받는다.
 */
export function usePinShortcuts(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || isTypingTarget(event.target)) return
      if (event.code === 'KeyC' && event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        togglePinsHidden()
        return
      }
      if (event.key === 'Escape') {
        const ui = usePinUiStore.getState()
        if (ui.openPinId) ui.close()
        if (ui.draft && !ui.draft.body.trim()) ui.cancelDraft()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
