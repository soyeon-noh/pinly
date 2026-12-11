import avatarSample from '../../../assets/icons/avatar-sample.png'
import filterIcon from '../../../assets/icons/filter-12.svg'
import searchSmallIcon from '../../../assets/icons/search-12.svg'
import { IconButton } from '../../../shared/ui/IconButton'
import styles from './CommentPanel.module.css'

/**
 * 오른쪽 핀 패널 (PRD 4.6). 지금은 빈 상태만 있다. 목록·검색·필터 동작은 핀과 함께(S7) 채운다.
 * 헤더에 + 는 없다 — 핀은 캔버스를 눌러 만든다.
 */
export function CommentPanel() {
  return (
    <aside className={styles.panel} aria-label="핀 패널">
      <div className={styles.account}>
        {/* 인증이 붙기 전까지 쓰는 시안의 샘플 아바타 */}
        <img src={avatarSample} alt="" width={32} height={32} className={styles.avatar} />
      </div>
      <div className={styles.header}>
        <h2 className={styles.title}>핀</h2>
      </div>
      <div className={styles.searchRow}>
        <label className={styles.search}>
          <img src={searchSmallIcon} alt="" />
          <input className={styles.searchInput} type="search" placeholder="검색" aria-label="핀 검색" disabled />
        </label>
        <IconButton label="핀 필터" icon={filterIcon} disabled />
      </div>
      <div className={styles.empty}>
        <p className={styles.emptyTitle}>아직 핀이 없어요</p>
        <p className={styles.emptyText}>이미지 위 원하는 곳을 클릭해 첫 핀을 남겨 보세요</p>
      </div>
    </aside>
  )
}
