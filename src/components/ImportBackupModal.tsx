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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="vellum-sheet relative w-full max-w-md rounded-[3px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 h-4 w-20 -translate-x-1/2 -translate-y-2 -rotate-1"
        />

        <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#6B5A48]/50 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#241C14] bg-[#DFCFAF] text-[#9B2226]">
              <Upload className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-2xl leading-tight text-[#241C14]">
                Import Archive Backup
              </h2>
              <p className="truncate font-typewriter text-[11px] text-[#6B5A48]">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backup import modal"
            className="paper-btn paper-btn-manila rounded-[2px] p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="manila-sheet mt-4 rounded-[2px] p-3.5 text-sm">
          <p className="font-serif text-base text-[#241C14]">
            Found <strong className="font-typewriter tabular-nums">{decks.length}</strong> folio
            {decks.length === 1 ? '' : 's'} ({totalCards.toLocaleString()} total cards).
          </p>
          <p className="mt-1 font-serif text-sm text-[#6B5A48]">
            Choose whether to merge into your current folios (matching IDs will update) or replace
            the entire ledger.
          </p>
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          <button
            id="backup-merge-btn"
            type="button"
            onClick={onMerge}
            className="paper-btn paper-btn-botanical w-full rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            Merge with Current Folios
          </button>
          <button
            id="backup-replace-btn"
            type="button"
            onClick={onReplace}
            className="paper-btn paper-btn-crimson inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            <AlertTriangle className="h-4 w-4" />
            Replace Entire Ledger
          </button>
          <button
            type="button"
            onClick={onClose}
            className="paper-btn paper-btn-manila w-full rounded-[2px] px-4 py-2 text-xs font-bold"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
