import { useProjectsQuery } from '../api/queries'
import styles from './ProjectTitle.module.css'

/** 프로젝트 이름. 다른 프로젝트로는 로고를 눌러 홈에서 옮긴다 */
export function ProjectTitle({ projectId }: { projectId: string }) {
  const project = useProjectsQuery().data?.find(({ id }) => id === projectId)
  return <h1 className={styles.name}>{project?.name}</h1>
}
