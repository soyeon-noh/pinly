import { useReadOnlyReason } from '../model/documentStore'
import { useAutosave } from './useAutosave'
import styles from './CanvasSaveStatus.module.css'

/**
 * 자동저장을 돌리고, 사람이 알아야 할 때만 캔버스 위에 알린다. 시안에는 저장 표시가 없다.
 * - 저장됨·저장 중: 자동저장이라 알릴 필요가 없어 보이지 않는다 (Figma·Google Docs 처럼 평소엔 조용히)
 * - 저장 실패·충돌·보기만 가능: 모른 채 작업하면 변경을 잃으니 배너로 알린다
 * 상태가 바뀌어도 스테이지가 다시 그려지지 않도록 CanvasStage 와 분리했다.
 */
interface CanvasSaveStatusProps {
  canvasId: string
  /** 남이 만든 로그라 고칠 수 없을 때 보여줄 안내 */
  permissionNotice?: string
}

export function CanvasSaveStatus({ canvasId, permissionNotice }: CanvasSaveStatusProps) {
  const { status, retry } = useAutosave(canvasId)
  const readOnlyReason = useReadOnlyReason()

  // 이전 라운드는 핀 패널의 안내("이전 라운드예요 · 보기만 가능해요")로 알린다 (시안 우측 패널 9)
  if (readOnlyReason === 'round') return null

  if (readOnlyReason) {
    return (
      <div className={styles.banner} role="status">
        {readOnlyReason === 'version'
          ? '새 버전의 pinly에서 만든 캔버스라 보기만 할 수 있어요. 새로고침해 주세요.'
          : (permissionNotice ?? '이 피드백은 보기만 할 수 있어요.')}
      </div>
    )
  }

  if (status === 'conflict') {
    return (
      <div className={styles.banner} role="alert">
        다른 곳에서 이 캔버스를 먼저 저장했어요. 새로고침하면 최신 내용을 불러오고, 저장하지 않은 변경은 사라져요.
        <button type="button" className={styles.action} onClick={() => window.location.reload()}>
          새로고침
        </button>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <div className={styles.banner} role="alert" data-testid="save-status" data-status={status}>
        저장하지 못했어요. 이 창을 닫으면 저장하지 않은 변경이 사라져요.
        <button type="button" className={styles.action} onClick={retry}>
          다시 시도
        </button>
      </div>
    )
  }

  // 저장됨·저장 중은 화면에 그리지 않는다. 상태는 data-status 로만 남겨 E2E 가 저장 완료를 기다린다
  return <div hidden data-testid="save-status" data-status={status} />
}
