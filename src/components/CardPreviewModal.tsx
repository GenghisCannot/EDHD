import { useEffect, useState } from 'react'
import {
  ArrowLeftRight,
  BookMarked,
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
import {
  formatUsd,
  getSleeveMatchStatus,
  type SharedCardPlacement,
} from '../lib/sharedCards'
import type { Deck, DeckCard, NormalizedScryfallCard } from '../types/deck'
import { CardImage } from './CardImage'

type CardPreviewModalProps = {
  deck: Deck
  card: DeckCard
  otherDeckPlacements: SharedCardPlacement[]
  onClose: () => void
  onToggleCommander: (cardId: string) => void
  onChangeQuantity: (cardId: string, nextQty: number) => void
  onSelectPrinting: (cardId: string, printing: NormalizedScryfallCard) => void
  onRemoveCard: (cardId: string) => void
  onStowInBinder: (cardId: string) => void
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
  onStowInBinder,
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
  const priceLabel = formatUsd(card.priceUsd)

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="vellum-sheet relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-[3px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 h-4 w-24 -translate-x-1/2 -translate-y-2 -rotate-1"
        />

        <button
          id="close-card-preview-btn"
          type="button"
          onClick={onClose}
          aria-label="Close card preview"
          className="paper-btn paper-btn-manila absolute right-4 top-4 rounded-[2px] p-1.5"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[240px_1fr]">
          {/* Photo-Mounted Card Image + Flip */}
          <div className="flex flex-col items-center gap-3">
            <div className="photo-mount-wrap aspect-[488/680] w-full max-w-[240px] overflow-hidden border-[1.5px] border-[#241C14] bg-[#DFCFAF] shadow-[3px_4px_0_rgba(36,28,20,0.4)]">
              <span className="photo-corner photo-corner-tl" />
              <span className="photo-corner photo-corner-tr" />
              <span className="photo-corner photo-corner-bl" />
              <span className="photo-corner photo-corner-br" />
              <CardImage src={activeImage} alt={card.name} />
            </div>

            {card.backImageUri && (
              <button
                id="flip-card-btn"
                type="button"
                onClick={() => setFlippedCardId((prev) => (prev === card.id ? null : card.id))}
                className="paper-btn paper-btn-manila inline-flex w-full max-w-[240px] items-center justify-center gap-2 rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {showingBack ? 'Show Front Face' : 'Flip to Back Face'}
              </button>
            )}
          </div>

          {/* Archivist Card Details & Controls */}
          <div className="flex min-w-0 flex-col gap-4 pr-8 sm:pr-0">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[2px] border border-[#241C14] bg-[#DFCFAF] px-2 py-0.5 font-typewriter text-[11px] font-bold uppercase text-[#241C14]">
                  {card.setCode || '???'} #{card.collectorNumber || '—'}
                </span>
                {priceLabel && (
                  <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/12 px-2 py-0.5 font-typewriter text-[11px] font-bold text-[#2D5A27]">
                    {priceLabel}
                  </span>
                )}
                <span className="rounded-[2px] border border-[#6B5A48]/60 bg-[#E6DAC3] px-2 py-0.5 font-typewriter text-[11px] text-[#6B5A48]">
                  {card.primaryType}
                </span>
                {card.isBasicLand && (
                  <span className="rubber-stamp-green px-2 py-0.5 text-[10px]">BASIC LAND</span>
                )}
              </div>
              <h2 className="font-display mt-2 text-3xl leading-tight text-[#241C14]">
                {card.name}
              </h2>
              <p className="mt-0.5 font-serif text-sm italic text-[#6B5A48]">{card.typeLine}</p>
            </div>

            {/* Quantity & Physical Status */}
            <div className="manila-sheet flex flex-wrap items-center gap-4 rounded-[2px] p-3">
              <div>
                <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48]">
                  Deck Quantity
                </span>
                <div className="mt-1 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={card.quantity <= 1}
                    onClick={() => onChangeQuantity(card.id, Math.max(1, card.quantity - 1))}
                    className="paper-btn flex h-8 w-8 items-center justify-center rounded-[2px]"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-7 text-center font-typewriter text-sm font-bold tabular-nums text-[#241C14]">
                    {card.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeQuantity(card.id, card.quantity + 1)}
                    className="paper-btn flex h-8 w-8 items-center justify-center rounded-[2px]"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="h-10 w-px bg-[#6B5A48]/40" />

              <div>
                <span className="font-typewriter block text-[10px] font-bold uppercase tracking-wider text-[#6B5A48]">
                  Stocktaked
                </span>
                <p className="mt-1.5 font-typewriter text-sm font-bold tabular-nums text-[#241C14]">
                  {card.checkedCount} / {card.quantity}{' '}
                  <span className="font-serif text-xs font-normal italic text-[#6B5A48]">
                    {card.checkedCount >= card.quantity ? 'present' : 'missing'}
                  </span>
                </p>
              </div>
            </div>

            {/* Quick Cut-Out Action Buttons */}
            <div className="flex flex-wrap gap-2">
              {!card.isBasicLand && (
                <button
                  type="button"
                  disabled={!canSetCommander}
                  onClick={() => onToggleCommander(card.id)}
                  className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold ${
                    isCommander ? 'paper-btn-crimson' : 'paper-btn-manila'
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
                className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                <Palette className="h-3.5 w-3.5 text-[#6B5A48]" />
                {showPrintings ? 'Hide Printings' : 'Change Printing'}
              </button>

              {!card.isBasicLand && !deck.isBinder && card.checkedCount > 0 && (
                <button
                  id="stow-in-binder-btn"
                  type="button"
                  onClick={() => onStowInBinder(card.id)}
                  className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] border-[#2D5A27] px-3 py-2 text-xs font-bold text-[#2D5A27]"
                >
                  <BookMarked className="h-3.5 w-3.5" />
                  Stow in Binder
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onRemoveCard(card.id)
                  onClose()
                }}
                className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold text-[#9B2226]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>

            {/* Shared Card Cross-Deck Section */}
            {!card.isBasicLand && otherDeckPlacements.length > 0 && (
              <div className="rounded-[2px] border border-dashed border-[#9B2226] bg-[#DFCFAF]/75 p-3.5">
                <div className="flex items-center gap-1.5 font-typewriter text-xs font-bold uppercase text-[#9B2226]">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Shared across {otherDeckPlacements.length + 1} folios / binder
                </div>
                <div className="mt-2.5 space-y-2">
                  {otherDeckPlacements.map((other) => {
                    const canPull =
                      other.checkedCount > 0 && card.checkedCount < card.quantity
                    const canSend =
                      card.checkedCount > 0 && other.checkedCount < other.quantity
                    const sleeveMatch = getSleeveMatchStatus(
                      other.sleeveColor,
                      deck.sleeveColor,
                      other.isBinder,
                    )
                    return (
                      <div
                        key={`${other.deckId}:${other.cardId}`}
                        className="flex items-center justify-between gap-2 rounded-[2px] border border-[#241C14]/40 bg-[#F5EEDB] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="block truncate font-serif text-sm font-semibold text-[#241C14]">
                            {other.deckName}
                          </span>
                          <span className="font-typewriter text-[10px] tabular-nums text-[#6B5A48]">
                            {other.checkedCount}/{other.quantity} tallied ·{' '}
                            {other.isBinder ? 'Binder' : other.deckStatus}
                          </span>
                          {sleeveMatch.kind !== 'unknown' && (
                            <span
                              className={`ml-1.5 inline-block rounded-[2px] px-1 font-typewriter text-[9px] font-bold ${
                                sleeveMatch.kind === 'same'
                                  ? 'bg-[#2D5A27]/12 text-[#2D5A27]'
                                  : 'bg-[#DFCFAF] text-[#241C14]'
                              }`}
                            >
                              {sleeveMatch.label}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {canPull && (
                            <button
                              type="button"
                              onClick={() => onTransferFromOtherDeck(other.deckId, other.cardId)}
                              className="paper-btn paper-btn-crimson rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
                            >
                              Pull here
                            </button>
                          )}
                          {canSend && (
                            <button
                              type="button"
                              onClick={() => onTransferToOtherDeck(other.deckId, other.cardId)}
                              className="paper-btn paper-btn-manila rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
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
          <div className="mt-5 border-t border-dashed border-[#6B5A48]/50 pt-4">
            <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#241C14]">
              Select Physical Printing
            </h3>
            {loadingPrintings ? (
              <div className="flex items-center gap-2 py-6 font-typewriter text-xs text-[#6B5A48]">
                <Loader2 className="h-4 w-4 animate-spin text-[#9B2226]" />
                Fetching printings from Scryfall…
              </div>
            ) : printingsError ? (
              <p className="py-4 font-typewriter text-xs text-[#9B2226]">{printingsError}</p>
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
                      className={`group relative overflow-hidden rounded-[2px] border text-left transition-all ${
                        isSelected
                          ? 'border-[#9B2226] ring-2 ring-[#9B2226]'
                          : 'border-[#241C14]/50 hover:border-[#241C14]'
                      }`}
                    >
                      <div className="aspect-[488/680] w-full bg-[#DFCFAF]">
                        <CardImage src={p.imageUri} alt={`${p.name} (${p.setCode})`} />
                      </div>
                      <div className="bg-[#F5EEDB] px-2 py-1.5">
                        <div className="flex items-center justify-between gap-1 font-typewriter text-[10px] font-bold uppercase text-[#241C14]">
                          <span>
                            {p.setCode} #{p.collectorNumber}
                          </span>
                          {isSelected && <Check className="h-3 w-3 text-[#2D5A27]" />}
                        </div>
                        {p.setName && (
                          <p className="truncate font-serif text-[11px] text-[#6B5A48]">
                            {p.setName}
                          </p>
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
