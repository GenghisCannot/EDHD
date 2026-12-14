import { AlertTriangle, Upload, X } from 'lucide-react'
import type { Deck } from '../types/deck'

type ImportBackupModalProps = {
  decks: Deck[]
  fileName: string
  onMerge: () => void
  onReplace: () => void
  onClose: () => void
}

export function ImportBackupModal({
  decks,
  fileName,
  onMerge,
  onReplace,
  onClose,
}: ImportBackupModalProps) {
  const totalCards = decks.reduce(
    (sum, d) => sum + d.cards.reduce((cs, c) => cs + c.quantity, 0),
    0,
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Import JSON backup"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card-surface-raised w-full max-w-md rounded-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#ece9e2]">Import JSON Backup</h2>
              <p className="truncate text-xs text-[#9e9a90]">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup import modal"
            className="rounded-lg p-1.5 text-[#9e9a90] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/[0.07] bg-[#14161a] p-3.5 text-sm">
          <p className="text-[#ece9e2]">
            Found <strong className="font-mono tabular-nums">{decks.length}</strong> deck
            {decks.length === 1 ? '' : 's'} ({totalCards.toLocaleString()} total cards).
          </p>
          <p className="mt-1 text-xs text-[#9e9a90]">
            Choose whether to merge into your current decks (matching IDs will update) or replace
            everything.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <button
            id="backup-merge-btn"
            type="button"
            onClick={onMerge}
            className="w-full rounded-xl bg-[#d99a3c] px-4 py-2.5 text-sm font-semibold text-[#111214] transition-colors hover:bg-[#eab762]"
          >
            Merge with Current Decks
          </button>
          <button
            id="backup-replace-btn"
            type="button"
            onClick={onReplace}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-500/20"
          >
            <AlertTriangle className="h-4 w-4 text-rose-400" />
            Replace All Decks
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl px-4 py-2 text-xs font-medium text-[#9e9a90] hover:text-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
