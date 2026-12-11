import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import styles from './InlineNameEditor.module.css'

interface InlineNameEditorProps {
  value: string
  label: string
  onCommit(name: string): void
  onCancel(): void
}

/** 이름 자리에서 바로 고치는 입력창. Enter·포커스 이동으로 확정, Esc 로 취소 */
export function InlineNameEditor({ value, label, onCommit, onCancel }: InlineNameEditorProps) {
  const [draft, setDraft] = useState(value)
  const inputRef = useRef<HTMLInputElement>(null)
  const finishedRef = useRef(false)

  useEffect(() => inputRef.current?.select(), [])

  const commit = () => {
    if (finishedRef.current) return
    finishedRef.current = true
    const name = draft.trim()
    if (name && name !== value) onCommit(name)
    else onCancel()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    // 한글 조합 중 Enter 는 조합을 끝내는 키다. 여기서 확정하면 글자가 잘린다
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') commit()
    if (event.key === 'Escape') {
      finishedRef.current = true
      onCancel()
    }
  }

  return (
    <input
      ref={inputRef}
      className={styles.input}
      aria-label={label}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={commit}
    />
  )
}
