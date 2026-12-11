import type { ComponentProps } from 'react'
import styles from './IconButton.module.css'

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** 접근성 이름. 아이콘만 보이므로 필수 */
  label: string
  /** 이미지 경로. 크기는 파일의 원본 크기를 따른다 */
  icon: string
}

/** 패널 헤더의 아이콘 버튼 */
export function IconButton({ label, icon, ...props }: IconButtonProps) {
  return (
    <button type="button" className={styles.button} aria-label={label} title={label} {...props}>
      <img src={icon} alt="" />
    </button>
  )
}
