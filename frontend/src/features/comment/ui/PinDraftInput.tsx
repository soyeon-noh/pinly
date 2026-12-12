import type { FormEvent } from 'react'
import arrowUp from '../../../assets/pin/arrow-up.svg'
import styles from './PinDraftInput.module.css'
import { useEnterToSend } from './useEnterToSend'

interface PinDraftInputProps {
  body: string
  onChange(body: string): void
  onSubmit(body: string): void
  onCancel(): void
}

/**
 * 새 핀 입력창 (시안 `comment input field` 427:2379 / 427:2593).
 * Enter 로 남기고 Shift+Enter 로 줄을 바꾼다. Esc 는 취소.
 */
export function PinDraftInput({ body, onChange, onSubmit, onCancel }: PinDraftInputProps) {
  const text = body.trim()

  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (text) onSubmit(text)
  }
  const keys = useEnterToSend({ onSend: submit, onEscape: onCancel })

  return (
    <form className={styles.field} onSubmit={submit}>
      <textarea
        className={styles.input}
        rows={1}
        placeholder="핀 추가"
        aria-label="핀 내용"
        autoFocus
        value={body}
        onChange={(event) => onChange(event.target.value)}
        {...keys}
      />
      <button type="submit" className={styles.enter} aria-label="핀 남기기" disabled={!text}>
        <img src={arrowUp} alt="" width={16} height={16} />
      </button>
    </form>
  )
}
