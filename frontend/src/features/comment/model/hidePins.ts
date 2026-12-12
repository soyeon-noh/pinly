import { dismissToast, showToast } from '../../../shared/ui/toastStore'
import { usePinUiStore } from './pinUiStore'

const HIDDEN_TOAST_ID = 'pins-hidden'

/**
 * 핀 숨기기·보이기 (시안 E1). 숨기면 "핀을 숨겼어요 · 보이기" 토스트가 5초 뜬다.
 * 패널 목록은 그대로 두고 캔버스 위의 핀만 숨긴다.
 */
export function setPinsHidden(hidden: boolean) {
  usePinUiStore.getState().setHidden(hidden)
  if (!hidden) dismissToast(HIDDEN_TOAST_ID)
  if (hidden) {
    showToast({
      id: HIDDEN_TOAST_ID,
      kind: 'info',
      message: '핀을 숨겼어요',
      action: { label: '보이기', onSelect: () => usePinUiStore.getState().setHidden(false) },
    })
  }
}

export const togglePinsHidden = () => setPinsHidden(!usePinUiStore.getState().hidden)
