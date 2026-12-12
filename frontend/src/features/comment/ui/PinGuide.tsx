import styles from './PinGuide.module.css'

/** 원고는 있는데 핀이 없을 때 툴바 위에 뜨는 안내 (시안 `Empty state text` 388:1581) */
export function PinGuide() {
  return <p className={styles.guide}>원하는 곳을 클릭해 핀을 남겨 보세요</p>
}
