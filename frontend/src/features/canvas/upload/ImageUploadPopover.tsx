import { useEffect, useRef, useState, type DragEvent } from 'react'
import imageIcon from '../../../assets/icons/image-24.svg'
import styles from './ImageUploadPopover.module.css'

interface ImageUploadPopoverProps {
  onFiles(files: File[]): void
  onPickFile?(): void
  onClose(): void
}

/**
 * 이미지 툴을 누르면 툴바 바로 위에 뜨는 업로드 팝업 (PRD 4.9, Figma node 546:1778).
 * 끌어다 놓기 영역이 중심이고 "파일에서 선택"은 보조 버튼이다. 배경을 어둡게 하지 않는다.
 * Esc 나 팝업 바깥(툴바의 이미지 버튼 제외)을 누르면 닫힌다.
 */
export function ImageUploadPopover({ onFiles, onPickFile, onClose }: ImageUploadPopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [over, setOver] = useState(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null
      if (ref.current?.contains(target) || target?.closest('[data-upload-toggle]')) return
      onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes('Files')

  return (
    <div ref={ref} className={styles.popover} role="dialog" aria-label="참고 이미지 올리기">
      <div
        className={styles.dropzone}
        data-over={over || undefined}
        data-testid="image-upload-dropzone"
        data-upload-dropzone=""
        onDragOver={(event) => {
          if (!isFileDrag(event)) return
          // 캔버스 드롭(놓은 지점에 두기)으로 넘어가지 않게 여기서 받는다
          event.preventDefault()
          event.stopPropagation()
          event.dataTransfer.dropEffect = 'copy'
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          if (!isFileDrag(event)) return
          event.preventDefault()
          event.stopPropagation()
          setOver(false)
          onFiles([...event.dataTransfer.files])
        }}
      >
        <img src={imageIcon} alt="" width={24} height={24} />
        <p className={styles.title}>이미지를 여기로 끌어다 놓으세요</p>
        <p className={styles.hint}>PNG, JPG · 최대 20MB</p>
      </div>
      <div className={styles.footer}>
        <span className={styles.hint}>또는</span>
        <button type="button" className={styles.pick} onClick={onPickFile} disabled={!onPickFile}>
          파일에서 선택
        </button>
      </div>
    </div>
  )
}
