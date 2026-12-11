import errorDot from '../../assets/toast/error-dot.svg'
import spinner from '../../assets/toast/spinner.svg'
import { useToastStore } from './toastStore'
import styles from './Toasts.module.css'

interface ToastsProps {
  className?: string
}

/** 떠 있는 토스트들. 놓을 자리는 부모가 className 으로 정한다 (캔버스에서는 툴바 위) */
export function Toasts({ className }: ToastsProps) {
  const toasts = useToastStore((state) => state.toasts)
  const dismiss = useToastStore((state) => state.dismiss)
  if (toasts.length === 0) return null

  return (
    <div className={className ? `${styles.stack} ${className}` : styles.stack}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={styles.toast}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          data-kind={toast.kind}
        >
          {toast.kind === 'loading' && <img src={spinner} alt="" className={styles.spinner} />}
          {toast.kind === 'error' && <img src={errorDot} alt="" className={styles.dot} />}
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                toast.action?.onSelect()
                dismiss(toast.id)
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
