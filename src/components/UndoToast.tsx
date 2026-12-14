import { useEffect } from 'react'
import { RotateCcw, X } from 'lucide-react'

export type ToastAction = {
  id: string
  message: string
  undoLabel?: string
  onUndo?: () => void
}

type UndoToastProps = {
  toast: ToastAction | null
  onDismiss: () => void
}

export function UndoToast({ toast, onDismiss }: UndoToastProps) {
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(onDismiss, 5500)
    return () => clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2"
    >
      <div className="card-surface-raised flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm">
        <span className="min-w-0 flex-1 line-clamp-2 font-medium leading-snug text-[#ece9e2]">
          {toast.message}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          {toast.onUndo && (
            <button
              id="undo-toast-btn"
              type="button"
              onClick={() => {
                toast.onUndo?.()
                onDismiss()
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {toast.undoLabel ?? 'Undo'}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss notification"
            className="rounded-lg p-1.5 text-[#9e9a90] transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
