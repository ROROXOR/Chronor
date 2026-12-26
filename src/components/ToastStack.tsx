import type { ToastNotice } from '../types'

interface ToastStackProps {
  toasts: ToastNotice[]
}

export function ToastStack({ toasts }: ToastStackProps) {
  if (toasts.length === 0) return null
  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast-item ${toast.tone}`}>
          <span className="toast-title">{toast.title}</span>
          {toast.detail && <span className="toast-detail">{toast.detail}</span>}
        </div>
      ))}
    </div>
  )
}
