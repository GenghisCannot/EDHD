import { useEffect } from 'react'
import { RotateCcw, X } from 'lucide-react'
import { CardImage } from './CardImage'

export type ToastAction = {
  id: string
  message: string
  thumbnailUri?: string
  cardName?: string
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
    const timer = setTimeout(onDismiss, 5800)
    return () => clearTimeout(timer)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <div
      id="undo-receipt-toast"
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2"
    >
      <div className="relative drop-shadow-[0_6px_12px_rgba(36,28,20,0.34)]">
        {/* Jagged Torn Top Edge */}
        <svg
          aria-hidden="true"
          className="block h-[7px] w-full"
          viewBox="0 0 400 8"
          preserveAspectRatio="none"
        >
          <path
            d="M0,8 L0,5 L14,1 L28,6 L42,2 L58,6 L74,1 L90,5 L108,2 L124,6 L142,1 L160,5 L176,2 L194,6 L212,1 L230,5 L248,2 L266,6 L284,1 L302,5 L320,2 L338,6 L356,1 L374,5 L388,2 L400,5 L400,8 Z"
            fill="#F5EEDB"
          />
          <path
            d="M0,5 L14,1 L28,6 L42,2 L58,6 L74,1 L90,5 L108,2 L124,6 L142,1 L160,5 L176,2 L194,6 L212,1 L230,5 L248,2 L266,6 L284,1 L302,5 L320,2 L338,6 L356,1 L374,5 L388,2 L400,5"
            fill="none"
            stroke="#241C14"
            strokeWidth="1.2"
          />
        </svg>

        {/* Receipt Body */}
        <div className="flex items-center justify-between gap-3 border-x-[1.5px] border-[#241C14] bg-[#F5EEDB] px-3.5 py-2.5 text-[#241C14]">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {toast.thumbnailUri && (
              <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                <CardImage src={toast.thumbnailUri} alt={toast.cardName ?? ''} compact />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-typewriter line-clamp-2 text-xs font-bold leading-snug text-[#241C14]">
                {toast.message}
              </p>
              {toast.onUndo && (
                <p className="font-typewriter mt-0.5 text-[10px] uppercase tracking-wider text-[#6B5A48]">
                  Receipt Stub · Ctrl+Z to revert
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {toast.onUndo && (
              <button
                id="undo-toast-btn"
                type="button"
                onClick={() => {
                  toast.onUndo?.()
                }}
                className="paper-btn paper-btn-manila inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold text-[#9B2226]"
              >
                <RotateCcw className="h-3 w-3" />
                {toast.undoLabel ?? 'Undo'}
              </button>
            )}
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss receipt"
              className="rounded-[2px] p-1 text-[#6B5A48] transition-colors hover:bg-[#DFCFAF] hover:text-[#241C14]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Jagged Torn Bottom Edge */}
        <svg
          aria-hidden="true"
          className="block h-[7px] w-full"
          viewBox="0 0 400 8"
          preserveAspectRatio="none"
        >
          <path
            d="M0,0 L400,0 L400,3 L386,7 L370,2 L352,6 L336,2 L318,7 L300,3 L282,6 L264,2 L246,7 L228,3 L210,6 L192,2 L174,7 L156,3 L138,6 L120,2 L102,7 L84,3 L66,6 L48,2 L30,7 L14,3 L0,5 Z"
            fill="#F5EEDB"
          />
          <path
            d="M0,5 L14,3 L30,7 L48,2 L66,6 L84,3 L102,7 L120,2 L138,6 L156,3 L174,7 L192,2 L210,6 L228,3 L246,7 L264,2 L282,6 L300,3 L318,7 L336,2 L352,6 L370,2 L386,7 L400,3"
            fill="none"
            stroke="#241C14"
            strokeWidth="1.2"
          />
        </svg>
      </div>
    </div>
  )
}
