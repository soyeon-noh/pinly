import styles from './CanvasDropzone.module.css'

interface CanvasDropzoneProps {
  /** 없으면 업로드할 수 없는 상태(읽기 전용)다 */
  onPick?(): void
  uploading: boolean
}

/** 원고가 없을 때 캔버스를 덮는 안내. 포인터가 스테이지로 가지 않게 막는다 */
export function CanvasDropzone({ onPick, uploading }: CanvasDropzoneProps) {
  return (
    <div className={styles.overlay} data-testid="canvas-dropzone">
      <button type="button" className={styles.box} disabled={!onPick || uploading} onClick={onPick}>
        {uploading
          ? '이미지를 올리는 중이에요'
          : onPick
            ? '피드백 받을 이미지를 끌어다 놓거나 클릭해 올려 주세요'
            : '아직 올린 이미지가 없어요'}
      </button>
    </div>
  )
}
