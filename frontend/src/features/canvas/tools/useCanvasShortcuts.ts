import { useEffect, useLayoutEffect, useRef } from 'react'
import { useDocumentStore } from '../model/documentStore'
import { useSelectionStore } from '../model/selectionStore'
import { useViewportStore } from '../viewport/viewportStore'
import { isTypingTarget, resolveShortcut } from './shortcuts'
import { useToolStore } from './toolStore'
import type { Tool } from './types'

interface CanvasShortcutOptions {
  /** 이미지 단축키(I). 없으면 이미지를 올릴 수 없는 상태라 무시한다 */
  onImage?(): void
}

/**
 * 캔버스 단축키 — 툴 전환, 이미지 팝업, Space 임시 손 툴, 확대·축소, 되돌리기, 선택 삭제·해제.
 * 쓸 수 없는 툴은 tools 에 없으므로 그 단축키도 동작하지 않는다.
 */
export function useCanvasShortcuts(tools: Tool[], enabled: boolean, { onImage }: CanvasShortcutOptions = {}) {
  const toolsRef = useRef(tools)
  const onImageRef = useRef(onImage)
  useLayoutEffect(() => {
    toolsRef.current = tools
    onImageRef.current = onImage
  })

  useEffect(() => {
    if (!enabled) return
    const { setSpaceHeld, setActiveTool } = useToolStore.getState()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || isTypingTarget(event.target)) return

      if (event.code === 'Space') {
        // 페이지 스크롤·포커스된 버튼 누르기를 막는다
        event.preventDefault()
        if (!event.repeat) setSpaceHeld(true)
        return
      }

      const command = resolveShortcut(event, toolsRef.current)
      if (!command || (command.kind === 'image' && !onImageRef.current)) return
      event.preventDefault()

      const viewport = useViewportStore.getState()
      switch (command.kind) {
        case 'tool':
          setActiveTool(command.id)
          break
        case 'zoom-in':
          viewport.stepZoom(1)
          break
        case 'zoom-out':
          viewport.stepZoom(-1)
          break
        case 'zoom-fit':
          viewport.fit()
          break
        case 'zoom-100':
          viewport.zoomTo(1)
          break
        case 'undo':
          useDocumentStore.getState().undo()
          break
        case 'redo':
          useDocumentStore.getState().redo()
          break
        case 'delete': {
          const selection = useSelectionStore.getState()
          if (selection.selectedIds.length === 0) break
          useDocumentStore.getState().removeElements(selection.selectedIds)
          selection.clear()
          break
        }
        case 'deselect':
          useSelectionStore.getState().clear()
          break
        case 'image':
          onImageRef.current?.()
          break
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || isTypingTarget(event.target)) return
      event.preventDefault()
      setSpaceHeld(false)
    }

    // Space 를 누른 채 창을 벗어나면 keyup 이 오지 않는다
    const onBlur = () => setSpaceHeld(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      setSpaceHeld(false)
    }
  }, [enabled])
}
