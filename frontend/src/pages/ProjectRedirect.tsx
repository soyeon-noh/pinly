import { Navigate, useParams } from 'react-router'
import { useProjectLogsQuery } from '../features/feedback'
import styles from './CanvasPage.module.css'

/** 프로젝트 주소로 들어오면 첫 카드의 최신 행으로 보낸다. 프로젝트에는 항상 로그가 있다 */
export function ProjectRedirect() {
  const { projectId = '' } = useParams()
  const logs = useProjectLogsQuery(projectId)

  if (logs.isPending) return <p className={styles.status}>프로젝트를 불러오는 중…</p>

  const canvasId = logs.data?.[0]?.feedbackLogs[0]?.canvasId
  if (!canvasId) {
    return (
      <p className={styles.status} role="alert">
        프로젝트를 찾을 수 없어요.
      </p>
    )
  }
  return <Navigate to={`/projects/${projectId}/canvases/${canvasId}`} replace />
}
