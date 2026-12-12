import type { HTMLAttributes } from 'react'
import styles from './PinMarker.module.css'

/** 핀 모양 상태 (Figma `map-pin` 440:1112). 열린 핀은 안 읽은 핀처럼 주황으로 보인다 */
export type PinMarkerState = 'unread' | 'read' | 'resolved' | 'disabled'

interface PinMarkerProps extends HTMLAttributes<HTMLElement> {
  state: PinMarkerState
  /** 없으면 번호 없는 새 핀 (시안 `pin - adding a comment`) */
  number?: number
  /** 눌러서 열 수 있는 핀. 호버·누름 모양이 붙는다 */
  interactive?: boolean
  /** 끌어 옮기는 중 */
  dragging?: boolean
}

/**
 * 40×40 물방울 핀. 뾰족한 끝(20, 38.3)이 가리키는 자리다.
 * 호버·누름에서 1.2배(48px)로 커지는데, 끝을 기준으로 키워 가리키는 자리가 움직이지 않는다.
 */
export function PinMarker({ state, number, interactive, dragging, className, ...rest }: PinMarkerProps) {
  return (
    <span
      {...rest}
      className={[styles.pin, interactive && styles.interactive, className].filter(Boolean).join(' ')}
      data-state={number === undefined ? 'draft' : state}
      data-dragging={dragging || undefined}
    >
      <svg className={styles.shape} width="32" height="38.6667" viewBox="0 0 32 38.6667" aria-hidden="true">
        <path d="M31 16C31 27.6667 16 37.6667 16 37.6667C16 37.6667 1 27.6667 1 16C1 12.0218 2.58035 8.20644 5.3934 5.3934C8.20644 2.58035 12.0218 1 16 1C19.9782 1 23.7936 2.58035 26.6066 5.3934C29.4196 8.20644 31 12.0218 31 16Z" />
      </svg>
      {number !== undefined && (
        <span className={styles.number} data-digits={Math.min(String(number).length, 3)}>
          {number}
        </span>
      )}
    </span>
  )
}
