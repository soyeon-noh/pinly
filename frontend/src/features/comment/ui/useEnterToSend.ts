import { useState, type KeyboardEvent } from 'react'

/**
 * Enter 로 보내고 Shift+Enter 로 줄을 바꾸는 textarea 키 처리.
 * 한글 조합 중 Enter 는 글자를 확정하는 키라 보내지 않는다.
 */
export function useEnterToSend({ onSend, onEscape }: { onSend(): void; onEscape?(): void }) {
  const [composing, setComposing] = useState(false)
  return {
    onCompositionStart: () => setComposing(true),
    onCompositionEnd: () => setComposing(false),
    onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
      if (event.key === 'Escape' && onEscape) {
        event.preventDefault()
        event.stopPropagation()
        onEscape()
      } else if (event.key === 'Enter' && !event.shiftKey && !composing && !event.nativeEvent.isComposing) {
        event.preventDefault()
        onSend()
      }
    },
  }
}
