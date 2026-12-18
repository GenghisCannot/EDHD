import { useEffect } from 'react'
import { ArrowLeftRight, CheckCircle2, Scissors, X } from 'lucide-react'
import { formatUsd, type MissingCardProvenance } from '../lib/sharedCards'
import { CardImage } from './CardImage'

type StocktakeTriageModalProps = {
  deckName: string
  checkedCount: number
  totalCount: number
  missingItems: MissingCardProvenance[]
  onPullCard: (item: MissingCardProvenance) => void
  onCutCard: (cardId: string, cardName: string) => void
  onStampAndClose: () => void
  onClose: () => void
}

export function StocktakeTriageModal({
  deckName,
  checkedCount,
  totalCount,
  missingItems,
  onPullCard,
  onCutCard,
  onStampAndClose,
  onClose,
}: StocktakeTriageModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Resolve missing cards before saving stocktake"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        id="stocktake-triage-modal"
        className="vellum-sheet relative flex max-h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-[3px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 h-4 w-24 -translate-x-1/2 -translate-y-2 rotate-1"
        />

        {/* Header */}
        <div className="border-b-2 border-dashed border-[#241C14]/55 bg-[#F5EEDB] px-5 pb-3.5 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-[#9B2226]">
                END-OF-TALLY RECONCILIATION · {checkedCount}/{totalCount} PRESENT
              </p>
              <h2 className="font-display mt-0.5 text-3xl leading-tight text-[#241C14]">
                Resolve {missingItems.length} Missing Entr
                {missingItems.length === 1 ? 'y' : 'ies'}
              </h2>
              <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                Before stamping <strong>{deckName}</strong>, pull cards held in other boxes, cut
                cards you already removed, or leave them flagged as missing.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close triage slip"
              className="paper-btn paper-btn-manila rounded-[2px] p-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Missing Cards List */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {missingItems.length === 0 ? (
            <div className="py-8 text-center">
              <span className="rubber-stamp-green inline-block px-4 py-1 text-xs">
                ALL CARDS RESOLVED ✓
              </span>
              <p className="mt-2 font-serif text-sm text-[#6B5A48]">
                This deck is now 100% tallied and play-ready.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-dashed divide-[#6B5A48]/45">
              {missingItems.map((item) => {
                const priceLabel = formatUsd(item.card.priceUsd)
                const src = item.bestSource
                return (
                  <div
                    key={item.card.id}
                    className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-11 w-8 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                        <CardImage src={item.card.imageUri} alt={item.card.name} compact />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-serif text-base font-semibold text-[#241C14]">
                            {item.card.name}
                          </span>
                          <span className="font-typewriter text-[11px] font-bold text-[#9B2226]">
                            ({item.card.checkedCount}/{item.card.quantity})
                          </span>
                          {priceLabel && (
                            <span className="rounded-[2px] border border-[#241C14]/35 bg-[#DFCFAF] px-1 py-0.2 font-typewriter text-[10px] font-bold text-[#241C14]">
                              {priceLabel}
                            </span>
                          )}
                        </div>
                        {src ? (
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-typewriter text-[10px] text-[#6B5A48]">
                            <span>
                              Found in{' '}
                              <strong className="text-[#9B2226]">{src.deckName}</strong> (
                              {src.isBinder ? 'Binder' : src.deckStatus})
                            </span>
                            {item.sleeveMatch.kind === 'same' && (
                              <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/10 px-1 font-bold text-[#2D5A27]">
                                SAME SLEEVE
                              </span>
                            )}
                            {item.sleeveMatch.kind === 'resleeve' && (
                              <span className="rounded-[2px] border border-[#6B5A48] bg-[#DFCFAF] px-1 font-bold text-[#241C14]">
                                {item.sleeveMatch.label}
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="font-typewriter text-[10px] text-[#6B5A48]">
                            Not checked in inside any other folio or binder
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {src && (
                        <button
                          type="button"
                          onClick={() => onPullCard(item)}
                          className="paper-btn paper-btn-crimson inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          Pull from {src.deckName}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onCutCard(item.card.id, item.card.name)}
                        className="paper-btn paper-btn-manila inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold text-[#6B5A48] hover:text-[#9B2226]"
                      >
                        <Scissors className="h-3 w-3" />
                        Cut from List
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#241C14]/55 bg-[#DFCFAF]/75 px-5 py-3.5">
          <span className="font-typewriter text-[11px] text-[#6B5A48]">
            Unresolved cards remain marked as missing.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="paper-btn rounded-[2px] px-3 py-2 text-xs font-bold"
            >
              Keep Counting
            </button>
            <button
              id="confirm-triage-stamp-btn"
              type="button"
              onClick={onStampAndClose}
              className="paper-btn paper-btn-botanical inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-bold"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Stamp Stocktake Date
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
