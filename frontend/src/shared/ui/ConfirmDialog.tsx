import { useEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import styles from './ConfirmDialog.module.css'

interface ConfirmDialogProps {
  title: string
  message: string
  confirmLabel: string
  /** 처리 중이면 버튼을 잠근다 */
  pending?: boolean
  onConfirm(): void
  onCancel(): void
}

/**
 * 되돌릴 수 없는 동작을 확인하는 모달. 모양은 Figma `confirm-modal`(node 586:1681).
 * 처음 포커스는 취소에 둔다 — Enter 를 연달아 눌러 지우는 실수를 막는다. Esc·바깥 클릭은 취소다.
 */
export function ConfirmDialog({ title, message, confirmLabel, pending, onConfirm, onCancel }: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  // 모달 안의 키 입력이 캔버스 단축키(Delete 등)로 가지 않게 한다
  const onKeyDown = (event: KeyboardEvent) => event.stopPropagation()

  return createPortal(
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      onCancel={(event) => {
        event.preventDefault()
        onCancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel()
      }}
      onKeyDown={onKeyDown}
    >
      {/* 바깥(backdrop) 클릭만 dialog 자신을 가리키도록 내용은 한 겹 감싼다 */}
      <div className={styles.content}>
      <div className={styles.text}>
        <h2 id="confirm-dialog-title" className={styles.title}>
          {title}
        </h2>
        <p id="confirm-dialog-message" className={styles.message}>
          {message}
        </p>
      </div>
      <div className={styles.buttons}>
        <button type="button" className={styles.secondary} autoFocus onClick={onCancel}>
          취소
        </button>
        <button type="button" className={styles.danger} disabled={pending} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
      </div>
    </dialog>,
    document.body,
  )
}
