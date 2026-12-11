import { showToast } from '../../../shared/ui/toastStore'
import styles from './ShareButton.module.css'

/** 현재 주소를 클립보드에 복사하고 토스트로 알린다 (PRD LP-03). 토큰 기반 공유는 백엔드가 생긴 뒤에 붙인다 */
export function ShareButton() {
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      showToast({ id: 'share', kind: 'info', message: '링크를 복사했어요' })
    } catch {
      // 권한 거부·비보안 페이지에서는 복사할 수 없다
      showToast({ id: 'share', kind: 'error', message: '링크를 복사하지 못했어요' })
    }
  }

  return (
    <button type="button" className={styles.share} onClick={share}>
      공유
    </button>
  )
}
