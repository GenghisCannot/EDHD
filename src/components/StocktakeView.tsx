import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  CheckCheck,
  CheckCircle2,
  Eye,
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
import { buildSharedLookupForDeck, getDeckCardCounts } from '../lib/sharedCards'
import { PRIMARY_TYPE_ORDER, type Deck, type DeckCard, type PrimaryType } from '../types/deck'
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
  onUpdateCardChecked: (cardId: string, nextChecked: number, previousChecked: number) => void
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

export function StocktakeView({
  deck,
  allDecks,
  viewMode,
  onChangeViewMode,
  sortMode,
  onChangeSortMode,
  onUpdateCardChecked,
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

  // Per-row timestamp lock prevents accidental double-tap bounce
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

  const sharedLookup = useMemo(
    () => buildSharedLookupForDeck(allDecks, deck.id),
    [allDecks, deck.id],
  )

  const counts = useMemo(() => getDeckCardCounts(deck), [deck])
  const pct = counts.total > 0 ? Math.round((counts.checked / counts.total) * 100) : 0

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

      // Brief visual confirmation before card clears out of "Remaining" filter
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

        if (filter === 'remaining' && isComplete && !recentlyCompletedIds.has(card.id)) {
          return false
        }
        if (filter === 'checked' && !isComplete) return false
        if (filter === 'shared' && !isShared) return false
        if (q && !card.name.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [deck.cards, filter, search, sharedLookup, recentlyCompletedIds])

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

  const renderStocktakeListRows = (cards: DeckCard[]) => (
    <div className="divide-y divide-white/[0.06]">
      {cards.map((card) => {
        const isComplete = card.checkedCount >= card.quantity
        const sharedIn = card.isBasicLand ? [] : (sharedLookup.get(card.oracleId) ?? [])
        const heldIn = sharedIn.find((o) => o.checkedCount > 0)

        return (
          <div
            key={card.id}
            className={`flex items-center justify-between gap-3 px-3 py-2.5 transition-colors sm:px-4 ${
              isComplete ? 'bg-emerald-500/[0.06]' : ''
            }`}
          >
            {/* Safe non-toggling left region: inspect card art without misclicking stocktake */}
            <button
              type="button"
              onClick={() => onSelectCard(card)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none"
            >
              <div className="h-11 w-8 shrink-0 overflow-hidden rounded bg-[#111214]">
                <CardImage src={card.imageUri} alt={card.name} compact />
              </div>
              <div className="min-w-0">
                <p
                  className={`truncate text-sm font-medium ${
                    isComplete
                      ? 'text-emerald-200 line-through decoration-emerald-500/50'
                      : 'text-[#ece9e2]'
                  }`}
                >
                  {card.name}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6c6962]">
                  <span className="font-mono uppercase">
                    {card.setCode} #{card.collectorNumber}
                  </span>
                  {heldIn && !isComplete && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-300">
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
                  className={`inline-flex min-h-[44px] min-w-[88px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-all active:scale-95 ${
                    isComplete
                      ? 'border border-emerald-500/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/25'
                      : 'border border-white/[0.14] bg-[#242830] text-[#ece9e2] hover:border-amber-500/50 hover:bg-[#2c313b]'
                  }`}
                >
                  <Check
                    className={`h-4 w-4 ${isComplete ? 'text-emerald-300' : 'text-[#9e9a90]'}`}
                  />
                  {isComplete ? 'Checked' : 'Check'}
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={card.checkedCount <= 0}
                    aria-label={`Decrease checked count for ${card.name}`}
                    onClick={() => triggerSafeTap(card, card.checkedCount - 1)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.12] bg-[#202329] text-[#ece9e2] transition-transform hover:bg-[#2a2e36] active:scale-95 disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <span className="min-w-[54px] text-center font-mono text-sm font-semibold tabular-nums text-[#ece9e2]">
                    {card.checkedCount}/{card.quantity}
                  </span>

                  <button
                    type="button"
                    disabled={card.checkedCount >= card.quantity}
                    aria-label={`Increase checked count for ${card.name}`}
                    onClick={() => triggerSafeTap(card, card.checkedCount + 1)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-200 transition-transform hover:bg-amber-500/25 active:scale-95 disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  {card.checkedCount < card.quantity && (
                    <button
                      type="button"
                      aria-label={`Mark all ${card.quantity} ${card.name} checked`}
                      onClick={() => triggerSafeTap(card, card.quantity)}
                      className="hidden h-11 items-center justify-center rounded-xl border border-white/[0.1] bg-[#202329] px-2.5 text-[11px] font-semibold text-[#c3bfb6] hover:bg-[#2a2e36] sm:inline-flex"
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
      ? 'grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-4'
      : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7'

    return (
      <div className={gridClass}>
        {cards.map((card) => {
          const isComplete = card.checkedCount >= card.quantity
          const sharedIn = card.isBasicLand ? [] : (sharedLookup.get(card.oracleId) ?? [])
          const heldIn = sharedIn.find((o) => o.checkedCount > 0)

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
              className={`group relative flex cursor-pointer select-none flex-col overflow-hidden rounded-xl border transition-all active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-amber-500/60 ${
                isComplete
                  ? 'border-emerald-500/70 bg-emerald-950/20 ring-1 ring-emerald-500/40'
                  : 'border-white/[0.1] bg-[#16181c] hover:border-amber-500/50'
              }`}
            >
              {/* Full Card Artwork */}
              <div className="relative aspect-[488/680] w-full overflow-hidden bg-[#111214]">
                <CardImage
                  src={card.imageUri}
                  alt={card.name}
                  compact={false}
                  className={`h-full w-full object-cover transition-all duration-200 ${
                    isComplete ? 'brightness-75 saturate-75' : 'group-hover:scale-[1.02]'
                  }`}
                />

                {/* Top-right Verified Check / Count Badge */}
                <div className="pointer-events-none absolute right-1.5 top-1.5 z-10">
                  {isComplete ? (
                    <span
                      className={`inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 font-mono font-bold text-white shadow-md ${
                        isLarge ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[10px]'
                      }`}
                    >
                      <Check className={isLarge ? 'h-3.5 w-3.5' : 'h-3 w-3'} />
                      {card.quantity > 1 && `${card.checkedCount}/${card.quantity}`}
                    </span>
                  ) : card.quantity > 1 ? (
                    <span
                      className={`inline-flex items-center rounded-lg border border-amber-500/40 bg-black/80 font-mono font-bold tabular-nums text-amber-200 backdrop-blur-sm ${
                        isLarge ? 'px-2 py-1 text-xs' : 'px-1.5 py-0.5 text-[10px]'
                      }`}
                    >
                      {card.checkedCount}/{card.quantity}
                    </span>
                  ) : null}
                </div>

                {/* Small Cards compact inspect icon at bottom-left (unobstructed title bar) */}
                {!isLarge && card.quantity === 1 && (
                  <button
                    type="button"
                    aria-label={`Inspect ${card.name}`}
                    title="Inspect art & details"
                    onClick={(e) => {
                      e.stopPropagation()
                      onSelectCard(card)
                    }}
                    className="absolute bottom-1.5 right-1.5 z-20 flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-black/80 text-[#ece9e2] backdrop-blur-sm transition-colors hover:bg-black"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* Bottom Overlay Controls (shared badge & multi-copy stepper) */}
                {(card.quantity > 1 || (heldIn && !isComplete)) && (
                  <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-2 pt-6">
                    {heldIn && !isComplete && (
                      <div className="mb-1.5">
                        <span className="inline-flex max-w-full items-center gap-1 truncate rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200 backdrop-blur-sm">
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
                          className={`flex items-center justify-center rounded-lg border border-white/20 bg-black/80 text-white backdrop-blur-sm transition-colors hover:bg-black disabled:opacity-35 ${
                            isLarge ? 'h-10 w-10' : 'h-8 w-8'
                          }`}
                        >
                          <Minus className={isLarge ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
                        </button>

                        <span
                          className={`rounded-md bg-black/75 px-2 py-1 font-mono font-bold tabular-nums text-[#ece9e2] ${
                            isLarge ? 'text-xs' : 'text-[11px]'
                          }`}
                        >
                          {card.checkedCount}/{card.quantity}
                        </span>

                        {isLarge && card.checkedCount < card.quantity ? (
                          <button
                            type="button"
                            aria-label={`Mark all ${card.quantity} ${card.name} checked`}
                            onClick={(e) => {
                              e.stopPropagation()
                              triggerSafeTap(card, card.quantity)
                            }}
                            className="flex h-10 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/25 px-2.5 text-xs font-semibold text-amber-100 backdrop-blur-sm hover:bg-amber-500/35"
                          >
                            All
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className={`flex items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/25 text-amber-200 ${
                              isComplete ? 'opacity-35' : ''
                            } ${isLarge ? 'h-10 w-10' : 'h-8 w-8'}`}
                          >
                            <Plus className={isLarge ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Large Cards clean footer bar with Inspect button (keeps card art title 100% unobstructed) */}
              {isLarge && (
                <div className="flex items-center justify-between gap-2 bg-[#16181c] px-2.5 py-2">
                  <div className="min-w-0">
                    <p
                      className={`truncate text-xs font-medium ${
                        isComplete
                          ? 'text-emerald-200 line-through decoration-emerald-400/60'
                          : 'text-[#ece9e2]'
                      }`}
                    >
                      {card.name}
                    </p>
                    <p className="font-mono text-[10px] uppercase text-[#6c6962]">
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
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.1] bg-[#202329] text-[#c3bfb6] transition-colors hover:bg-[#2a2e36] hover:text-white"
                  >
                    <Eye className="h-3.5 w-3.5" />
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
      {/* Sticky Stocktake Command Bar */}
      <div className="card-surface sticky top-[57px] z-20 rounded-2xl p-4 backdrop-blur-md sm:top-[61px]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2.5">
              <span
                id="stocktake-progress-count"
                className="font-mono text-2xl font-bold tracking-tight tabular-nums text-[#ece9e2]"
              >
                {counts.checked} / {counts.total}
              </span>
              <span className="text-xs font-medium text-[#9e9a90]">
                {counts.missing === 0 && counts.total > 0
                  ? 'All cards accounted for'
                  : `${counts.missing} remaining`}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {wakeLock.supported && (
              <button
                type="button"
                onClick={() => void wakeLock.toggle()}
                title="Keep screen awake while counting physical cards"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  wakeLock.active
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-white/[0.08] bg-[#202329] text-[#9e9a90] hover:text-[#ece9e2]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">
                  {wakeLock.active ? 'Screen Awake' : 'Keep Awake'}
                </span>
              </button>
            )}

            {confirmReset ? (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2 py-1">
                <span className="text-[11px] font-medium text-rose-200">Zero all?</span>
                <button
                  id="confirm-reset-stocktake-btn"
                  type="button"
                  onClick={() => {
                    setConfirmReset(false)
                    onResetAllCounts()
                  }}
                  className="rounded bg-rose-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-400"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded px-1.5 py-0.5 text-[11px] text-[#c3bfb6] hover:bg-white/10"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#202329] px-2.5 py-1.5 text-xs font-medium text-[#d4d0c7] transition-colors hover:bg-[#2a2e36] disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#9e9a90]" />
                Reset
              </button>
            )}

            {/* Subtle Overflow Menu next to Reset (80:20 tucked-away "Mark All as Stocktaked") */}
            <div className="relative">
              <button
                id="stocktake-overflow-btn"
                type="button"
                aria-haspopup="menu"
                aria-expanded={overflowOpen}
                aria-label="More stocktake actions"
                title="More stocktake actions"
                onClick={() => setOverflowOpen((o) => !o)}
                className="inline-flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-white/[0.08] bg-[#202329] text-[#9e9a90] transition-colors hover:bg-[#2a2e36] hover:text-[#ece9e2]"
              >
                <MoreVertical className="h-4 w-4" />
              </button>

              {overflowOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setOverflowOpen(false)}
                  />
                  <div
                    role="menu"
                    className="card-surface-raised absolute right-0 z-40 mt-1.5 w-52 rounded-xl p-1.5"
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
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[#ece9e2] transition-colors hover:bg-white/[0.07] disabled:opacity-40"
                    >
                      <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />
                      Mark All as Stocktaked
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              id="finish-stocktake-btn"
              type="button"
              onClick={onCompleteStocktake}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Save Stocktake
            </button>
          </div>
        </div>

        {/* Progress Track */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              counts.missing === 0 && counts.total > 0 ? 'bg-emerald-500' : 'bg-[#d99a3c]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Search + Filter Pills */}
        <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6c6962]" />
            <input
              ref={searchInputRef}
              id="stocktake-search-input"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Type card in hand to isolate & check…"
              className="w-full rounded-xl border border-white/[0.1] bg-[#131518] py-2 pl-9 pr-9 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  searchInputRef.current?.focus()
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#9e9a90] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/[0.08] bg-[#131518] p-1 sm:flex sm:items-center">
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
                className={`whitespace-nowrap rounded-md px-1.5 py-1.5 text-center text-[11px] font-medium tabular-nums transition-colors sm:px-2.5 sm:text-xs ${
                  filter === key
                    ? 'bg-[#262a31] text-[#ece9e2]'
                    : 'text-[#9e9a90] hover:text-[#ece9e2]'
                }`}
              >
                <span className="sm:hidden">{shortLabel}</span>
                <span className="hidden sm:inline">{fullLabel}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Display View + Sort Switcher Row */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
          <span className="text-[11px] text-[#6c6962]">
            {viewMode === 'list'
              ? 'Tap right-side button to check'
              : 'Tap card art to check · tap eye icon to inspect'}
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

      {/* Missing Cards Located in Other Decks Banner */}
      {missingPullable.length > 0 && (
        <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
              <ArrowLeftRight className="h-4 w-4 text-amber-400" />
              {missingPullable.length} missing card{missingPullable.length === 1 ? '' : 's'} found
              in your other decks
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {missingPullable.slice(0, 6).map((item) => (
              <div
                key={item.card.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#16181c] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#ece9e2]">{item.card.name}</p>
                  <p className="truncate text-[11px] text-[#9e9a90]">
                    In <span className="text-amber-300">{item.sourceDeckName}</span> (
                    {item.sourceStatus})
                  </p>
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
                  className="shrink-0 rounded-lg bg-[#d99a3c] px-2.5 py-1.5 text-[11px] font-semibold text-[#111214] hover:bg-[#eab762]"
                >
                  Pull Here
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Stocktake Content (List / Large Cards / Small Cards × By Type / A–Z) */}
      {visibleCards.length === 0 ? (
        <div className="card-surface rounded-2xl px-6 py-12 text-center">
          {counts.total > 0 && counts.missing === 0 && filter === 'remaining' && !search ? (
            <div className="space-y-2">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" />
              <h3 className="text-base font-semibold text-[#ece9e2]">Deck stocktake complete!</h3>
              <p className="text-sm text-[#9e9a90]">
                All {counts.total} physical cards are checked off.
              </p>
              <button
                type="button"
                onClick={onCompleteStocktake}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" />
                Record Stocktake Timestamp
              </button>
            </div>
          ) : (
            <p className="text-sm text-[#9e9a90]">
              {search ? `No cards matching “${search}” in this view.` : 'No cards in this filter.'}
            </p>
          )}
        </div>
      ) : sortMode === 'alpha' ? (
        viewMode === 'list' ? (
          <section className="card-surface overflow-hidden rounded-xl">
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
                  ? 'card-surface overflow-hidden rounded-xl'
                  : 'space-y-2.5'
              }
            >
              <div
                className={
                  viewMode === 'list'
                    ? 'flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-4 py-2'
                    : 'flex items-center justify-between rounded-xl border border-white/[0.07] bg-[#181a1e] px-3.5 py-2'
                }
              >
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9a90]">
                  {type}
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[#6c6962]">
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

      {/* Confirmation Dialog for "Mark All as Stocktaked" */}
      {confirmMarkAllOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm mark all as stocktaked"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setConfirmMarkAllOpen(false)}
        >
          <div
            className="card-surface-raised w-full max-w-sm rounded-2xl p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <CheckCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-[#ece9e2]">
                  Mark all {counts.total} cards as stocktaked?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#9e9a90]">
                  This sets every card in <strong className="text-[#ece9e2]">{deck.name}</strong>{' '}
                  to its full quantity, records the stocktake timestamp, and syncs to Firestore.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMarkAllOpen(false)}
                className="rounded-lg border border-white/[0.1] px-3.5 py-2 text-xs font-medium text-[#d4d0c7] hover:bg-white/[0.06]"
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark All Stocktaked
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
