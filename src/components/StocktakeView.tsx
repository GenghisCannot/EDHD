import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Loader2,
  Minus,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react'
import type { CardSortMode, CardViewMode } from '../hooks/useDisplayPrefs'
import { useWakeLock } from '../hooks/useWakeLock'
import { scryfallClient } from '../lib/scryfall'
import {
  buildSharedLookupForDeck,
  formatUsd,
  getDeckCardCounts,
  getSleeveMatchStatus,
} from '../lib/sharedCards'
import {
  PRIMARY_TYPE_ORDER,
  type Deck,
  type DeckCard,
  type NormalizedScryfallCard,
  type PrimaryType,
} from '../types/deck'
import { CardImage } from './CardImage'
import { ViewSortToolbar } from './ViewSortToolbar'

type StocktakeFilter = 'remaining' | 'all' | 'checked' | 'shared'

type StocktakeViewProps = {
  deck: Deck
  allDecks: Deck[]
  viewMode: CardViewMode
  onChangeViewMode: (mode: CardViewMode) => void
  sortMode: CardSortMode
  onChangeSortMode: (mode: CardSortMode) => void
  highlightedCardId: string | null
  onUpdateCardChecked: (cardId: string, nextChecked: number, previousChecked: number) => void
  onAddFoundCard: (card: NormalizedScryfallCard) => void
  onResetAllCounts: () => void
  onMarkAllStocktaked: () => void
  onCompleteStocktake: () => void
  onSelectCard: (card: DeckCard) => void
  onPullFromOtherDeck: (
    fromDeckId: string,
    fromCardId: string,
    toCardId: string,
    cardName: string,
    fromDeckName: string,
  ) => void
}

const TAP_LOCK_MS = 280
const COMPLETE_GRACE_MS = 380
const PROGRESS_SEGMENTS = 20

export function StocktakeView({
  deck,
  allDecks,
  viewMode,
  onChangeViewMode,
  sortMode,
  onChangeSortMode,
  highlightedCardId,
  onUpdateCardChecked,
  onAddFoundCard,
  onResetAllCounts,
  onMarkAllStocktaked,
  onCompleteStocktake,
  onSelectCard,
  onPullFromOtherDeck,
}: StocktakeViewProps) {
  const [filter, setFilter] = useState<StocktakeFilter>('remaining')
  const [search, setSearch] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [overflowOpen, setOverflowOpen] = useState(false)
  const [confirmMarkAllOpen, setConfirmMarkAllOpen] = useState(false)
  const [recentlyCompletedIds, setRecentlyCompletedIds] = useState<Set<string>>(new Set())
  const [hoveredCard, setHoveredCard] = useState<DeckCard | null>(null)
  const [foundResults, setFoundResults] = useState<NormalizedScryfallCard[]>([])
  const [foundSearching, setFoundSearching] = useState(false)
  const [foundError, setFoundError] = useState<string | null>(null)

  const handleSearchFoundOnScryfall = async () => {
    const q = search.trim()
    if (q.length < 2) return
    setFoundSearching(true)
    setFoundError(null)
    try {
      const results = await scryfallClient.searchCards(q)
      setFoundResults(results.slice(0, 6))
      if (results.length === 0) {
        setFoundError(`No Scryfall matches found for "${q}".`)
      }
    } catch (err) {
      setFoundError(err instanceof Error ? err.message : 'Scryfall search failed.')
    } finally {
      setFoundSearching(false)
    }
  }

  const lastTapByCardRef = useRef<Map<string, number>>(new Map())
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const wakeLock = useWakeLock()

  useEffect(() => {
    if (!confirmMarkAllOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmMarkAllOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmMarkAllOpen])

  useEffect(() => {
    if (!hoveredCard) return
    const clearHover = () => setHoveredCard(null)
    window.addEventListener('scroll', clearHover, { passive: true })
    window.addEventListener('blur', clearHover)
    return () => {
      window.removeEventListener('scroll', clearHover)
      window.removeEventListener('blur', clearHover)
    }
  }, [hoveredCard])

  const sharedLookup = useMemo(
    () => buildSharedLookupForDeck(allDecks, deck.id),
    [allDecks, deck.id],
  )

  const counts = useMemo(() => getDeckCardCounts(deck), [deck])
  const filledSegments =
    counts.total > 0 ? Math.round((counts.checked / counts.total) * PROGRESS_SEGMENTS) : 0

  const filterCounts = useMemo(() => {
    let remaining = 0
    let checked = 0
    let shared = 0
    for (const c of deck.cards) {
      if (c.checkedCount < c.quantity) remaining++
      else checked++
      if (!c.isBasicLand && (sharedLookup.get(c.oracleId)?.length ?? 0) > 0) shared++
    }
    return { all: deck.cards.length, remaining, checked, shared }
  }, [deck.cards, sharedLookup])

  const triggerSafeTap = useCallback(
    (card: DeckCard, nextChecked: number) => {
      const now = Date.now()
      const prevTap = lastTapByCardRef.current.get(card.id) ?? 0
      if (now - prevTap < TAP_LOCK_MS) {
        return
      }
      lastTapByCardRef.current.set(card.id, now)

      const clamped = Math.min(card.quantity, Math.max(0, nextChecked))
      if (clamped === card.checkedCount) return

      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10)
        } catch {
          // Ignore vibration permission errors
        }
      }

      if (filter === 'remaining' && clamped >= card.quantity) {
        setRecentlyCompletedIds((prev) => {
          const next = new Set(prev)
          next.add(card.id)
          return next
        })
        setTimeout(() => {
          setRecentlyCompletedIds((prev) => {
            if (!prev.has(card.id)) return prev
            const next = new Set(prev)
            next.delete(card.id)
            return next
          })
        }, COMPLETE_GRACE_MS)
      }

      onUpdateCardChecked(card.id, clamped, card.checkedCount)
    },
    [filter, onUpdateCardChecked],
  )

  const visibleCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return deck.cards
      .filter((card) => {
        const isComplete = card.checkedCount >= card.quantity
        const isShared = !card.isBasicLand && (sharedLookup.get(card.oracleId)?.length ?? 0) > 0
        const isHighlighted = highlightedCardId === card.id

        if (!isHighlighted) {
          if (filter === 'remaining' && isComplete && !recentlyCompletedIds.has(card.id)) {
            return false
          }
          if (filter === 'checked' && !isComplete) return false
          if (filter === 'shared' && !isShared) return false
        }
        if (q && !card.name.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [deck.cards, filter, search, sharedLookup, recentlyCompletedIds, highlightedCardId])

  const groupedVisibleCards = useMemo(() => {
    const byType = new Map<PrimaryType, DeckCard[]>()

    for (const card of visibleCards) {
      const key: PrimaryType = deck.commanderIds.includes(card.id)
        ? 'Commander'
        : card.primaryType
      const bucket = byType.get(key) ?? []
      bucket.push(card)
      byType.set(key, bucket)
    }

    return PRIMARY_TYPE_ORDER.map((type) => ({
      type,
      cards: byType.get(type) ?? [],
    })).filter((g) => g.cards.length > 0)
  }, [visibleCards, deck.commanderIds])

  const missingPullable = useMemo(() => {
    const items: Array<{
      card: DeckCard
      sourceDeckId: string
      sourceDeckName: string
      sourceCardId: string
      sourceStatus: string
    }> = []

    for (const card of deck.cards) {
      if (card.isBasicLand || card.checkedCount >= card.quantity) continue
      const others = (sharedLookup.get(card.oracleId) ?? [])
        .filter((o) => o.checkedCount > 0)
        .sort(
          (a, b) =>
            (a.deckStatus === 'inactive' ? -1 : 1) - (b.deckStatus === 'inactive' ? -1 : 1),
        )
      if (others[0]) {
        items.push({
          card,
          sourceDeckId: others[0].deckId,
          sourceDeckName: others[0].deckName,
          sourceCardId: others[0].cardId,
          sourceStatus: others[0].deckStatus,
        })
      }
    }
    return items
  }, [deck.cards, sharedLookup])

  const activeHoveredCard = useMemo(() => {
    if (viewMode !== 'list' || !hoveredCard) return null
    return visibleCards.find((c) => c.id === hoveredCard.id) ?? null
  }, [viewMode, hoveredCard, visibleCards])

  const renderStocktakeListRows = (cards: DeckCard[]) => (
    <div
      className="divide-y divide-dashed divide-[#6B5A48]/35"
      onPointerLeave={() => setHoveredCard(null)}
    >
      {cards.map((card) => {
        const isComplete = card.checkedCount >= card.quantity
        const sharedIn = card.isBasicLand ? [] : (sharedLookup.get(card.oracleId) ?? [])
        const heldIn = sharedIn.find((o) => o.checkedCount > 0)
        const isPulsing = highlightedCardId === card.id

        return (
          <div
            key={card.id}
            data-card-id={card.id}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHoveredCard(card)
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setHoveredCard((cur) => (cur?.id === card.id ? null : cur))
              }
            }}
            className={`flex items-center justify-between gap-3 px-3 py-2.5 transition-colors sm:px-4 ${
              isComplete ? 'bg-[#2D5A27]/[0.06]' : 'hover:bg-[#DFCFAF]/45'
            } ${isPulsing ? 'animate-ledger-pulse' : ''}`}
          >
            {/* Safe non-toggling left region: inspect card art without misclicking stocktake */}
            <button
              type="button"
              onClick={() => onSelectCard(card)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
            >
              <div className="h-11 w-8 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                <CardImage src={card.imageUri} alt={card.name} compact />
              </div>
              <div className="min-w-0">
                <p
                  className={`truncate font-serif text-base font-semibold ${
                    isComplete
                      ? 'text-[#6B5A48] line-through decoration-[#2D5A27]/60'
                      : 'text-[#241C14]'
                  }`}
                >
                  {card.name}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6B5A48]">
                  <span className="font-typewriter uppercase">
                    {card.setCode} #{card.collectorNumber}
                  </span>
                  {heldIn && !isComplete && (
                    <span className="rounded-[2px] border border-[#9B2226]/55 bg-[#DFCFAF] px-1.5 py-0.5 font-typewriter text-[10px] font-bold text-[#9B2226]">
                      In {heldIn.deckName}
                    </span>
                  )}
                </div>
              </div>
            </button>

            {/* Dedicated Right-Side Anti-Misclick Tap Controls (>= 44px touch targets) */}
            <div className="flex shrink-0 items-center gap-1.5">
              {card.quantity === 1 ? (
                <button
                  type="button"
                  aria-pressed={isComplete}
                  aria-label={isComplete ? `Uncheck ${card.name}` : `Check off ${card.name}`}
                  onClick={() => triggerSafeTap(card, isComplete ? 0 : 1)}
                  className={
                    isComplete
                      ? 'rubber-stamp-green inline-flex min-h-[44px] min-w-[104px] items-center justify-center gap-1 px-3 text-[11px] transition-transform active:scale-95'
                      : 'paper-btn inline-flex min-h-[44px] min-w-[96px] items-center justify-center gap-1.5 rounded-[2px] px-3 text-xs font-bold'
                  }
                >
                  {isComplete ? (
                    <span>TALLIED ✓</span>
                  ) : (
                    <>
                      <Check className="h-4 w-4 text-[#6B5A48]" />
                      <span>Tally</span>
                    </>
                  )}
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={card.checkedCount <= 0}
                    aria-label={`Decrease checked count for ${card.name}`}
                    onClick={() => triggerSafeTap(card, card.checkedCount - 1)}
                    className="paper-btn paper-btn-manila flex h-11 w-11 items-center justify-center rounded-[2px]"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <span className="min-w-[58px] rounded-[2px] border border-[#241C14]/35 bg-[#E6DAC3] px-1.5 py-2 text-center font-typewriter text-sm font-bold tabular-nums text-[#241C14]">
                    {card.checkedCount} / {card.quantity}
                  </span>

                  <button
                    type="button"
                    disabled={card.checkedCount >= card.quantity}
                    aria-label={`Increase checked count for ${card.name}`}
                    onClick={() => triggerSafeTap(card, card.checkedCount + 1)}
                    className="paper-btn flex h-11 w-11 items-center justify-center rounded-[2px] text-[#2D5A27]"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  {card.checkedCount < card.quantity && (
                    <button
                      type="button"
                      aria-label={`Mark all ${card.quantity} ${card.name} checked`}
                      onClick={() => triggerSafeTap(card, card.quantity)}
                      className="paper-btn paper-btn-manila hidden h-11 items-center justify-center rounded-[2px] px-2.5 text-[11px] font-bold sm:inline-flex"
                    >
                      All
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )

  const renderStocktakeCardGrid = (cards: DeckCard[], size: 'large' | 'small') => {
    const isLarge = size === 'large'
    const gridClass = isLarge
      ? 'grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
      : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7'

    return (
      <div className={gridClass}>
        {cards.map((card) => {
          const isComplete = card.checkedCount >= card.quantity
          const sharedIn = card.isBasicLand ? [] : (sharedLookup.get(card.oracleId) ?? [])
          const heldIn = sharedIn.find((o) => o.checkedCount > 0)
          const isPulsing = highlightedCardId === card.id

          const handleCardTap = () => {
            if (card.quantity === 1) {
              triggerSafeTap(card, isComplete ? 0 : 1)
            } else if (card.checkedCount < card.quantity) {
              triggerSafeTap(card, card.checkedCount + 1)
            }
          }

          return (
            <div
              key={card.id}
              data-card-id={card.id}
              role="button"
              tabIndex={0}
              aria-pressed={isComplete}
              aria-label={
                card.quantity === 1
                  ? `${isComplete ? 'Uncheck' : 'Check off'} ${card.name}`
                  : `Increment ${card.name} (${card.checkedCount} of ${card.quantity})`
              }
              onClick={handleCardTap}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleCardTap()
                }
              }}
              className={`vellum-sheet group relative isolate z-0 flex cursor-pointer select-none flex-col overflow-hidden rounded-[3px] p-1.5 transition-all active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus:outline-none focus:ring-2 focus:ring-[#9B2226] ${
                isComplete ? 'border-[#2D5A27]' : ''
              } ${isPulsing ? 'animate-ledger-pulse' : ''}`}
            >
              {/* Photo-Mounted Full Card Artwork */}
              <div className="photo-mount-wrap relative aspect-[488/680] w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                <span className="photo-corner photo-corner-tl" />
                <span className="photo-corner photo-corner-tr" />
                <span className="photo-corner photo-corner-bl" />
                <span className="photo-corner photo-corner-br" />

                <CardImage
                  src={card.imageUri}
                  alt={card.name}
                  compact={false}
                  className={`h-full w-full object-cover transition-all duration-200 ${
                    isComplete ? 'sepia-[0.22] opacity-80' : 'group-hover:scale-[1.02]'
                  }`}
                />

                {/* Tilted Botanical-Green TALLIED ✓ Rubber Stamp for Completed Singletons */}
                {isComplete && card.quantity === 1 && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-2">
                    <span
                      className={`rubber-stamp-green text-center shadow-sm ${
                        isLarge ? 'px-3 py-1 text-xs' : 'px-1.5 py-0.5 text-[9px]'
                      }`}
                    >
                      TALLIED ✓
                    </span>
                  </div>
                )}

                {/* Top-right Typewriter Count Tag for Multi-Copy Cards */}
                {card.quantity > 1 && (
                  <div className="pointer-events-none absolute right-1.5 top-1.5 z-10">
                    <span
                      className={`inline-flex items-center rounded-[2px] font-typewriter font-bold tabular-nums shadow-[1px_2px_0_#241C14] ${
                        isComplete
                          ? 'border border-[#2D5A27] bg-[#2D5A27] text-[#F5EEDB]'
                          : 'border border-[#241C14] bg-[#F5EEDB] text-[#241C14]'
                      } ${isLarge ? 'px-2 py-0.5 text-xs' : 'px-1.5 py-0.5 text-[10px]'}`}
                    >
                      {card.checkedCount} / {card.quantity}
                    </span>
                  </div>
                )}

                {/* Unobtrusive Corner ART button (stopPropagation) for Small Cards */}
                {!isLarge && (
                  <button
                    type="button"
                    aria-label={`Inspect ${card.name}`}
                    title="Inspect art & details"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelectCard(card)
                    }}
                    className={`paper-btn absolute z-[16] rounded-[2px] px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                      card.quantity > 1 ? 'left-1.5 top-1.5' : 'bottom-1.5 right-1.5'
                    }`}
                  >
                    ART
                  </button>
                )}

                {/* Bottom Overlay Controls (shared badge & multi-copy stepper) */}
                {(card.quantity > 1 || (heldIn && !isComplete)) && (
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#241C14]/88 via-[#241C14]/55 to-transparent p-2 pt-6">
                    {heldIn && !isComplete && (
                      <div className="mb-1.5">
                        <span className="inline-flex max-w-full items-center gap-1 truncate rounded-[2px] border border-[#241C14] bg-[#F5EEDB] px-1.5 py-0.5 font-typewriter text-[10px] font-bold text-[#9B2226]">
                          <ArrowLeftRight className="h-2.5 w-2.5 shrink-0" />
                          <span className="truncate">In {heldIn.deckName}</span>
                        </span>
                      </div>
                    )}

                    {card.quantity > 1 && (
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          disabled={card.checkedCount <= 0}
                          aria-label={`Decrease checked count for ${card.name}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            triggerSafeTap(card, card.checkedCount - 1)
                          }}
                          className={`paper-btn paper-btn-manila flex items-center justify-center rounded-[2px] ${
                            isLarge ? 'h-9 w-9' : 'h-7 w-7'
                          }`}
                        >
                          <Minus className={isLarge ? 'h-4 w-4' : 'h-3 w-3'} />
                        </button>

                        <span
                          className={`rounded-[2px] border border-[#241C14] bg-[#F5EEDB] px-1.5 py-0.5 font-typewriter font-bold tabular-nums text-[#241C14] ${
                            isLarge ? 'text-xs' : 'text-[10px]'
                          }`}
                        >
                          {card.checkedCount} / {card.quantity}
                        </span>

                        {isLarge && card.checkedCount < card.quantity ? (
                          <button
                            type="button"
                            aria-label={`Mark all ${card.quantity} ${card.name} checked`}
                            onClick={(e) => {
                              e.stopPropagation()
                              triggerSafeTap(card, card.quantity)
                            }}
                            className="paper-btn paper-btn-botanical flex h-9 items-center justify-center rounded-[2px] px-2 text-[11px] font-bold"
                          >
                            All
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`flex items-center justify-center rounded-[2px] border border-[#241C14] bg-[#F5EEDB] text-[#2D5A27] ${
                              isComplete ? 'opacity-40' : ''
                            } ${isLarge ? 'h-9 w-9' : 'h-7 w-7'}`}
                          >
                            <Plus className={isLarge ? 'h-4 w-4' : 'h-3 w-3'} />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Large Cards footer bar with unobtrusive ART button (stopPropagation) */}
              {isLarge && (
                <div className="flex items-center justify-between gap-2 px-1 pb-0.5 pt-2">
                  <div className="min-w-0">
                    <p
                      className={`truncate font-serif text-sm font-semibold ${
                        isComplete
                          ? 'text-[#6B5A48] line-through decoration-[#2D5A27]/60'
                          : 'text-[#241C14]'
                      }`}
                    >
                      {card.name}
                    </p>
                    <p className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                      {card.setCode} #{card.collectorNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Inspect ${card.name}`}
                    title="Inspect art & details"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelectCard(card)
                    }}
                    className="paper-btn paper-btn-manila shrink-0 rounded-[2px] px-2 py-1 text-[10px] font-bold uppercase tracking-wider"
                  >
                    ART
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Hand-Ruled Ledger Header Bar */}
      <div className="vellum-sheet relative z-20 rounded-[3px] p-4 sm:sticky sm:top-[68px]">
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute right-8 top-0 hidden h-3.5 w-16 -translate-y-1.5 rotate-2 sm:block"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-baseline gap-3">
            <span
              id="stocktake-progress-count"
              className="font-typewriter text-2xl font-bold tracking-tight tabular-nums text-[#241C14] sm:text-3xl"
            >
              {counts.checked} / {counts.total}
            </span>
            <span className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#6B5A48]">
              {counts.missing === 0 && counts.total > 0
                ? 'ALL TALLIED'
                : `${counts.missing} REMAINING`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wakeLock.supported && (
              <button
                type="button"
                onClick={() => void wakeLock.toggle()}
                title="Keep screen awake while counting physical cards"
                className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold ${
                  wakeLock.active ? 'bg-[#241C14] text-[#F5EEDB]' : 'paper-btn-manila'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {wakeLock.active ? 'Awake On' : 'Keep Awake'}
                </span>
              </button>
            )}

            {confirmReset ? (
              <div className="flex items-center gap-1.5 rounded-[2px] border border-[#9B2226] bg-[#DFCFAF] px-2 py-1">
                <span className="font-typewriter text-[11px] font-bold text-[#9B2226]">
                  Zero all?
                </span>
                <button
                  id="confirm-reset-stocktake-btn"
                  type="button"
                  onClick={() => {
                    setConfirmReset(false)
                    onResetAllCounts()
                  }}
                  className="paper-btn paper-btn-crimson rounded-[2px] px-2 py-0.5 text-[11px] font-bold"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="paper-btn rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                id="reset-stocktake-btn"
                type="button"
                disabled={counts.checked === 0}
                onClick={() => setConfirmReset(true)}
                className="paper-btn paper-btn-manila inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#6B5A48]" />
                Reset
              </button>
            )}

            {/* Subtle Overflow Menu next to Reset ("Stamp All Stocktaked") */}
            <div className="relative">
              <button
                id="stocktake-overflow-btn"
                type="button"
                aria-haspopup="menu"
                aria-expanded={overflowOpen}
                aria-label="More stocktake actions"
                title="More stocktake actions"
                onClick={() => setOverflowOpen((o) => !o)}
                className="paper-btn paper-btn-manila relative z-40 inline-flex h-[32px] w-[32px] items-center justify-center rounded-[2px]"
              >
                <MoreVertical className="h-4 w-4 text-[#241C14]" />
              </button>

              {overflowOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setOverflowOpen(false)} />
                  <div
                    role="menu"
                    className="vellum-sheet absolute right-0 z-40 mt-2 w-56 rounded-[3px] p-1.5"
                  >
                    <button
                      id="stocktake-mark-all-menu-item"
                      role="menuitem"
                      type="button"
                      disabled={counts.total === 0 || counts.missing === 0}
                      onClick={() => {
                        setOverflowOpen(false)
                        setConfirmMarkAllOpen(true)
                      }}
                      className="flex w-full items-center gap-2 rounded-[2px] px-2.5 py-2 text-left font-typewriter text-xs font-bold text-[#2D5A27] transition-colors hover:bg-[#DFCFAF] disabled:opacity-40"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Stamp All Stocktaked
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              id="finish-stocktake-btn"
              type="button"
              onClick={onCompleteStocktake}
              className="paper-btn paper-btn-botanical inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Save Stocktake
            </button>
          </div>
        </div>

        {/* Segmented Ink Progress Bar */}
        <div
          aria-hidden="true"
          className="mt-3 grid grid-cols-20 gap-[2px] border border-[#241C14] bg-[#DFCFAF] p-[2px]"
        >
          {Array.from({ length: PROGRESS_SEGMENTS }, (_, idx) => {
            const filled = idx < filledSegments
            return (
              <div
                key={idx}
                className={`h-2 transition-colors duration-200 ${
                  filled
                    ? counts.missing === 0 && counts.total > 0
                      ? 'bg-[#2D5A27]'
                      : 'bg-[#241C14]'
                    : 'bg-[#F5EEDB]'
                }`}
              />
            )
          })}
        </div>

        {/* Ruled Typewriter Search Line + Filter Slips */}
        <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A48]" />
            <input
              ref={searchInputRef}
              id="stocktake-search-input"
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setFoundResults([])
                setFoundError(null)
              }}
              placeholder="Type card in hand..."
              className="ruled-input w-full py-1.5 pl-7 pr-8 text-xs placeholder-[#6B5A48]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setFoundResults([])
                  setFoundError(null)
                  searchInputRef.current?.focus()
                }}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B5A48] hover:text-[#241C14]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:flex sm:items-center">
            {(
              [
                [
                  'remaining',
                  `Left (${filterCounts.remaining})`,
                  `Remaining (${filterCounts.remaining})`,
                ],
                ['all', `All (${filterCounts.all})`, `All (${filterCounts.all})`],
                [
                  'checked',
                  `Done (${filterCounts.checked})`,
                  `Checked (${filterCounts.checked})`,
                ],
                ['shared', `Shared (${filterCounts.shared})`, `Shared (${filterCounts.shared})`],
              ] as const
            ).map(([key, shortLabel, fullLabel]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`paper-btn whitespace-nowrap rounded-[2px] px-1.5 py-1.5 text-center text-[11px] font-bold sm:px-2.5 ${
                  filter === key
                    ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
                    : 'paper-btn-manila text-[#241C14]'
                }`}
              >
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{fullLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Display View + Sort Switcher Row */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#6B5A48]/45 pt-2.5">
          <span className="font-typewriter text-[11px] text-[#6B5A48]">
            {viewMode === 'list'
              ? 'Tap right-side button to tally · Ctrl+Z undoes'
              : 'Tap card art to tally · ART inspects · Ctrl+Z undoes'}
          </span>
          <ViewSortToolbar
            idPrefix="stocktake"
            viewMode={viewMode}
            onChangeViewMode={onChangeViewMode}
            sortMode={sortMode}
            onChangeSortMode={onChangeSortMode}
          />
        </div>
      </div>

      {/* Missing Cards Located in Other Decks Slip */}
      {missingPullable.length > 0 && (
        <div className="manila-sheet rounded-[3px] border-dashed p-4">
          <div className="flex items-center gap-2 font-typewriter text-xs font-bold uppercase tracking-wider text-[#9B2226]">
            <ArrowLeftRight className="h-4 w-4" />
            {missingPullable.length} missing staple{missingPullable.length === 1 ? '' : 's'} held
            in other folios
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {missingPullable.slice(0, 6).map((item) => {
              const sourceDeck = allDecks.find((d) => d.id === item.sourceDeckId)
              const sleeveMatch = getSleeveMatchStatus(
                sourceDeck?.sleeveColor,
                deck.sleeveColor,
                sourceDeck?.isBinder,
              )
              return (
                <div
                  key={item.card.id}
                  className="flex items-center justify-between gap-2 rounded-[2px] border border-[#241C14]/50 bg-[#F5EEDB] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm font-semibold text-[#241C14]">
                      {item.card.name}
                    </p>
                    <p className="truncate font-typewriter text-[10px] text-[#6B5A48]">
                      In <span className="font-bold text-[#9B2226]">{item.sourceDeckName}</span> (
                      {sourceDeck?.isBinder ? 'Binder' : item.sourceStatus})
                    </p>
                    {sleeveMatch.kind !== 'unknown' && (
                      <span
                        className={`mt-0.5 inline-block rounded-[2px] px-1 font-typewriter text-[9px] font-bold ${
                          sleeveMatch.kind === 'same'
                            ? 'bg-[#2D5A27]/12 text-[#2D5A27]'
                            : 'bg-[#DFCFAF] text-[#241C14]'
                        }`}
                      >
                        {sleeveMatch.label}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onPullFromOtherDeck(
                        item.sourceDeckId,
                        item.sourceCardId,
                        item.card.id,
                        item.card.name,
                        item.sourceDeckName,
                      )
                    }
                    className="paper-btn paper-btn-crimson shrink-0 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    Pull Here
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Stocktake Content (List / Large Cards / Small Cards × By Type / A–Z) */}
      {visibleCards.length === 0 ? (
        <div className="vellum-sheet rounded-[3px] px-6 py-10 text-center">
          {counts.total > 0 && counts.missing === 0 && filter === 'remaining' && !search ? (
            <div className="space-y-3">
              <span className="rubber-stamp-green inline-block px-4 py-1 text-sm">
                ALL {counts.total} CARDS TALLIED ✓
              </span>
              <p className="font-serif text-base text-[#6B5A48]">
                Every physical card in this deck is accounted for.
              </p>
              <button
                type="button"
                onClick={onCompleteStocktake}
                className="paper-btn paper-btn-botanical inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-bold uppercase tracking-wider"
              >
                <CheckCircle2 className="h-4 w-4" />
                Stamp Stocktake Date
              </button>
            </div>
          ) : search.trim().length >= 2 ? (
            <div className="mx-auto max-w-lg space-y-3">
              <p className="font-serif text-base text-[#241C14]">
                No entry matching <strong>&ldquo;{search.trim()}&rdquo;</strong> in this view.
              </p>
              <p className="font-serif text-sm text-[#6B5A48]">
                Physically holding this card in your sleeves? Add it straight to the folio as
                already tallied:
              </p>
              <button
                id="stocktake-found-search-btn"
                type="button"
                disabled={foundSearching}
                onClick={() => void handleSearchFoundOnScryfall()}
                className="paper-btn paper-btn-crimson inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-bold"
              >
                {foundSearching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                Search Scryfall for &ldquo;{search.trim()}&rdquo; &amp; Add as Tallied
              </button>

              {foundError && (
                <p className="font-typewriter text-xs text-[#9B2226]">{foundError}</p>
              )}

              {foundResults.length > 0 && (
                <div className="mt-3 divide-y divide-dashed divide-[#6B5A48]/40 rounded-[2px] border border-[#241C14] bg-[#E6DAC3]/50 text-left">
                  {foundResults.map((card) => (
                    <div
                      key={card.scryfallId}
                      className="flex items-center justify-between gap-3 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                          <CardImage src={card.imageUri} alt={card.name} compact />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-serif text-sm font-semibold text-[#241C14]">
                              {card.name}
                            </span>
                            {formatUsd(card.priceUsd) && (
                              <span className="font-typewriter text-[10px] font-bold text-[#6B5A48]">
                                {formatUsd(card.priceUsd)}
                              </span>
                            )}
                          </div>
                          <p className="truncate font-typewriter text-[10px] uppercase text-[#6B5A48]">
                            {card.setCode} #{card.collectorNumber} · {card.typeLine}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onAddFoundCard(card)
                          setSearch('')
                          setFoundResults([])
                          searchInputRef.current?.focus()
                        }}
                        className="paper-btn paper-btn-botanical shrink-0 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                      >
                        + Add Tallied
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="font-serif text-base text-[#6B5A48]">No entries in this filter.</p>
          )}
        </div>
      ) : sortMode === 'alpha' ? (
        viewMode === 'list' ? (
          <section className="vellum-sheet overflow-hidden rounded-[3px]">
            {renderStocktakeListRows(visibleCards)}
          </section>
        ) : (
          renderStocktakeCardGrid(visibleCards, viewMode)
        )
      ) : (
        <div className="space-y-4">
          {groupedVisibleCards.map(({ type, cards }) => (
            <section
              key={type}
              className={
                viewMode === 'list'
                  ? 'vellum-sheet overflow-hidden rounded-[3px]'
                  : 'space-y-2.5'
              }
            >
              <div
                className={
                  viewMode === 'list'
                    ? 'flex items-center justify-between border-b border-[#241C14]/35 bg-[#DFCFAF]/75 px-4 py-2'
                    : 'manila-sheet flex items-center justify-between rounded-[2px] px-3.5 py-2'
                }
              >
                <h3 className="font-typewriter text-xs font-bold uppercase tracking-[0.12em] text-[#241C14]">
                  {type}
                </h3>
                <span className="font-typewriter text-xs font-bold tabular-nums text-[#6B5A48]">
                  {cards.reduce((sum, c) => sum + c.checkedCount, 0)} /{' '}
                  {cards.reduce((sum, c) => sum + c.quantity, 0)}
                </span>
              </div>

              {viewMode === 'list'
                ? renderStocktakeListRows(cards)
                : renderStocktakeCardGrid(cards, viewMode)}
            </section>
          ))}
        </div>
      )}

      {/* Taped Floating Card Preview on Hover (List view on desktop with fine hover pointer) */}
      {activeHoveredCard && (
        <div
          aria-hidden="true"
          className="desktop-hover-preview pointer-events-none fixed bottom-6 right-6 z-40 w-56"
        >
          <div className="vellum-sheet relative -rotate-1 rounded-[3px] p-2">
            <div className="tape-strip absolute left-1/2 top-0 z-20 h-4 w-20 -translate-x-1/2 -translate-y-2 rotate-2" />
            <div className="photo-mount-wrap aspect-[488/680] w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
              <span className="photo-corner photo-corner-tl" />
              <span className="photo-corner photo-corner-tr" />
              <span className="photo-corner photo-corner-bl" />
              <span className="photo-corner photo-corner-br" />
              <CardImage src={activeHoveredCard.imageUri} alt={activeHoveredCard.name} />
            </div>
            <p className="mt-1.5 truncate font-serif text-xs font-semibold text-[#241C14]">
              {activeHoveredCard.name}
            </p>
            <p className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
              {activeHoveredCard.setCode} #{activeHoveredCard.collectorNumber}
            </p>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for "Stamp All Stocktaked" */}
      {confirmMarkAllOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm stamp all stocktaked"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/60 p-4 backdrop-blur-[1px]"
          onClick={() => setConfirmMarkAllOpen(false)}
        >
          <div
            className="vellum-sheet relative w-full max-w-sm rounded-[3px] p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="tape-strip absolute left-1/2 top-0 h-4 w-20 -translate-x-1/2 -translate-y-2 -rotate-1"
            />
            <div className="flex items-start gap-3">
              <div className="rubber-stamp-green flex h-10 w-10 shrink-0 items-center justify-center">
                <CheckCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-2xl leading-tight text-[#241C14]">
                  Stamp all {counts.total} cards as stocktaked?
                </h2>
                <p className="mt-1.5 font-serif text-sm leading-relaxed text-[#6B5A48]">
                  This sets every card in{' '}
                  <strong className="text-[#241C14]">{deck.name}</strong> to its full quantity,
                  records today&apos;s stocktake stamp, and syncs to Firestore.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMarkAllOpen(false)}
                className="paper-btn paper-btn-manila rounded-[2px] px-3.5 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                id="confirm-mark-all-stocktaked-btn"
                type="button"
                onClick={() => {
                  setConfirmMarkAllOpen(false)
                  onMarkAllStocktaked()
                }}
                className="paper-btn paper-btn-botanical inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-bold"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Stamp All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
