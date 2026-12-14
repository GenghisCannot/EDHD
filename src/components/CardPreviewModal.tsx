import { useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  Crown,
  Loader2,
  Minus,
  Palette,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { scryfallClient } from '../lib/scryfall'
import type { SharedCardPlacement } from '../lib/sharedCards'
import type { Deck, DeckCard, NormalizedScryfallCard } from '../types/deck'

type CardPreviewModalProps = {
  deck: Deck
  card: DeckCard
  otherDeckPlacements: SharedCardPlacement[]
  onClose: () => void
  onToggleCommander: (cardId: string) => void
  onChangeQuantity: (cardId: string, nextQty: number) => void
  onSelectPrinting: (cardId: string, printing: NormalizedScryfallCard) => void
  onRemoveCard: (cardId: string) => void
  onTransferFromOtherDeck: (fromDeckId: string, fromCardId: string) => void
  onTransferToOtherDeck: (toDeckId: string, toCardId: string) => void
}

export function CardPreviewModal({
  deck,
  card,
  otherDeckPlacements,
  onClose,
  onToggleCommander,
  onChangeQuantity,
  onSelectPrinting,
  onRemoveCard,
  onTransferFromOtherDeck,
  onTransferToOtherDeck,
}: CardPreviewModalProps) {
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null)
  const [showPrintings, setShowPrintings] = useState(false)
  const [printings, setPrintings] = useState<NormalizedScryfallCard[]>([])
  const [loadingPrintings, setLoadingPrintings] = useState(false)
  const [printingsError, setPrintingsError] = useState<string | null>(null)

  const showingBack = flippedCardId === card.id
  const isCommander = deck.commanderIds.includes(card.id)
  const canSetCommander = isCommander || deck.commanderIds.length < 2
  const activeImage = showingBack && card.backImageUri ? card.backImageUri : card.imageUri

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleOpenPrintings = async () => {
    if (showPrintings) {
      setShowPrintings(false)
      return
    }
    setShowPrintings(true)
    if (printings.length > 0) return

    setLoadingPrintings(true)
    setPrintingsError(null)
    try {
      const results = await scryfallClient.fetchPrintings(card.oracleId)
      setPrintings(results)
    } catch (err) {
      setPrintingsError(err instanceof Error ? err.message : 'Could not load printings.')
    } finally {
      setLoadingPrintings(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={card.name}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card-surface-raised relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          id="close-card-preview-btn"
          type="button"
          onClick={onClose}
          aria-label="Close card preview"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#9e9a90] transition-colors hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[240px_1fr]">
          {/* Card Image + Flip */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative aspect-[488/680] w-full max-w-[240px] overflow-hidden rounded-xl bg-[#111214] shadow-lg">
              {activeImage ? (
                <img
                  src={activeImage}
                  alt={card.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs text-[#6c6962]">
                  {card.name}
                </div>
              )}
            </div>

            {card.backImageUri && (
              <button
                id="flip-card-btn"
                type="button"
                onClick={() => setFlippedCardId((prev) => (prev === card.id ? null : card.id))}
                className="inline-flex w-full max-w-[240px] items-center justify-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/20"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {showingBack ? 'Show Front Face' : 'Flip to Back Face'}
              </button>
            )}
          </div>

          {/* Card Details & Controls */}
          <div className="flex min-w-0 flex-col gap-4 pr-6 sm:pr-0">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-white/[0.07] px-2 py-0.5 font-mono text-[11px] uppercase text-[#c3bfb6]">
                  {card.setCode || '???'} #{card.collectorNumber || '—'}
                </span>
                <span className="rounded bg-white/[0.05] px-2 py-0.5 text-[11px] text-[#9e9a90]">
                  {card.primaryType}
                </span>
                {card.isBasicLand && (
                  <span className="rounded bg-emerald-500/12 px-2 py-0.5 text-[11px] text-emerald-300">
                    Basic Land
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-xl font-semibold tracking-tight text-[#ece9e2]">
                {card.name}
              </h2>
              <p className="mt-0.5 text-xs text-[#9e9a90]">{card.typeLine}</p>
            </div>

            {/* Quantity & Physical Status */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-[#16181c] p-3">
              <div>
                <span className="block text-[11px] uppercase tracking-wider text-[#6c6962]">
                  Deck Quantity
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={card.quantity <= 1}
                    onClick={() => onChangeQuantity(card.id, Math.max(1, card.quantity - 1))}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-[#202329] text-[#ece9e2] hover:bg-[#2a2e36] disabled:opacity-40"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">
                    {card.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeQuantity(card.id, card.quantity + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.1] bg-[#202329] text-[#ece9e2] hover:bg-[#2a2e36]"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-10 w-px bg-white/[0.08]" />

              <div>
                <span className="block text-[11px] uppercase tracking-wider text-[#6c6962]">
                  Stocktaked
                </span>
                <p className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-[#ece9e2]">
                  {card.checkedCount} / {card.quantity}{' '}
                  <span className="font-sans text-xs font-normal text-[#9e9a90]">
                    {card.checkedCount >= card.quantity ? 'present' : 'missing'}
                  </span>
                </p>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {!card.isBasicLand && (
                <button
                  type="button"
                  disabled={!canSetCommander}
                  onClick={() => onToggleCommander(card.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    isCommander
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                      : 'border border-white/[0.1] bg-[#202329] text-[#d4d0c7] hover:bg-[#2a2e36]'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  {isCommander ? 'Commander (Remove)' : 'Set as Commander'}
                </button>
              )}

              <button
                id="change-printing-btn"
                type="button"
                onClick={handleOpenPrintings}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#202329] px-3 py-2 text-xs font-medium text-[#d4d0c7] transition-colors hover:bg-[#2a2e36]"
              >
                <Palette className="h-3.5 w-3.5 text-[#9e9a90]" />
                {showPrintings ? 'Hide Printings' : 'Change Printing'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onRemoveCard(card.id)
                  onClose()
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/20"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>

            {/* Shared Card Cross-Deck Section */}
            {!card.isBasicLand && otherDeckPlacements.length > 0 && (
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Shared across {otherDeckPlacements.length + 1} decks
                </div>
                <div className="mt-2.5 space-y-2">
                  {otherDeckPlacements.map((other) => {
                    const canPull =
                      other.checkedCount > 0 && card.checkedCount < card.quantity
                    const canSend =
                      card.checkedCount > 0 && other.checkedCount < other.quantity
                    return (
                      <div
                        key={`${other.deckId}:${other.cardId}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[#16181c] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-medium text-[#ece9e2]">
                            {other.deckName}
                          </span>
                          <span className="text-[11px] text-[#9e9a90] tabular-nums">
                            {other.checkedCount}/{other.quantity} checked · {other.deckStatus}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {canPull && (
                            <button
                              type="button"
                              onClick={() => onTransferFromOtherDeck(other.deckId, other.cardId)}
                              className="rounded-md bg-[#d99a3c] px-2.5 py-1 text-[11px] font-semibold text-[#111214] hover:bg-[#eab762]"
                            >
                              Pull here
                            </button>
                          )}
                          {canSend && (
                            <button
                              type="button"
                              onClick={() => onTransferToOtherDeck(other.deckId, other.cardId)}
                              className="rounded-md border border-white/[0.12] bg-[#202329] px-2.5 py-1 text-[11px] font-medium text-[#d4d0c7] hover:bg-[#2a2e36]"
                            >
                              Send there
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Printing Picker Drawer */}
        {showPrintings && (
          <div className="mt-5 border-t border-white/[0.08] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9e9a90]">
              Select Physical Printing
            </h3>
            {loadingPrintings ? (
              <div className="flex items-center gap-2 py-6 text-xs text-[#9e9a90]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading printings from Scryfall…
              </div>
            ) : printingsError ? (
              <p className="py-4 text-xs text-rose-300">{printingsError}</p>
            ) : (
              <div className="mt-3 grid max-h-64 grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
                {printings.map((p) => {
                  const isSelected = p.scryfallId === card.scryfallId
                  return (
                    <button
                      key={p.scryfallId}
                      type="button"
                      onClick={() => {
                        onSelectPrinting(card.id, p)
                        setShowPrintings(false)
                      }}
                      className={`group relative overflow-hidden rounded-lg border text-left transition-all ${
                        isSelected
                          ? 'border-amber-400 ring-1 ring-amber-400'
                          : 'border-white/[0.08] hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-[488/680] w-full bg-[#111214]">
                        {p.imageUri && (
                          <img
                            src={p.imageUri}
                            alt={`${p.name} (${p.setCode})`}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="bg-[#16181c] px-2 py-1.5">
                        <div className="flex items-center justify-between gap-1 font-mono text-[10px] uppercase text-[#ece9e2]">
                          <span>
                            {p.setCode} #{p.collectorNumber}
                          </span>
                          {isSelected && <Check className="h-3 w-3 text-amber-400" />}
                        </div>
                        {p.setName && (
                          <p className="truncate text-[10px] text-[#9e9a90]">{p.setName}</p>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
