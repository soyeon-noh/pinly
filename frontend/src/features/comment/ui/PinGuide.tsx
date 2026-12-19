import styles from './PinGuide.module.css'

/**
 * 원고는 있는데 핀이 없을 때 툴바 위에 뜨는 안내 (시안 `Empty state text` 388:1581).
 * 핀 툴일 때만 보인다 (Space 로 잠깐 손 툴일 때도 숨김). 시안은 툴 구분이 없지만 12/20 사용자 결정
 */
export function PinGuide() {
  return <p className={styles.guide}>원하는 곳을 클릭해 핀을 남겨 보세요</p>
}
