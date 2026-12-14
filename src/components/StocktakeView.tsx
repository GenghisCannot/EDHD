import { useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Sun,
  X,
} from 'lucide-react'
import { useWakeLock } from '../hooks/useWakeLock'
import { buildSharedLookupForDeck, getDeckCardCounts } from '../lib/sharedCards'
import { PRIMARY_TYPE_ORDER, type Deck, type DeckCard, type PrimaryType } from '../types/deck'
import { CardImage } from './CardImage'

type StocktakeFilter = 'remaining' | 'all' | 'checked' | 'shared'

type StocktakeViewProps = {
  deck: Deck
  allDecks: Deck[]
  onUpdateCardChecked: (cardId: string, nextChecked: number, previousChecked: number) => void
  onResetAllCounts: () => void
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
  onUpdateCardChecked,
  onResetAllCounts,
  onCompleteStocktake,
  onSelectCard,
  onPullFromOtherDeck,
}: StocktakeViewProps) {
  const [filter, setFilter] = useState<StocktakeFilter>('remaining')
  const [search, setSearch] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const [recentlyCompletedIds, setRecentlyCompletedIds] = useState<Set<string>>(new Set())

  // Per-row timestamp lock prevents accidental double-tap bounce
  const lastTapByCardRef = useRef<Map<string, number>>(new Map())
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const wakeLock = useWakeLock()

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

  const triggerSafeTap = (card: DeckCard, nextChecked: number) => {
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

    // Brief visual confirmation before row disappears from "Remaining" filter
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
  }

  const groupedVisibleCards = useMemo(() => {
    const q = search.trim().toLowerCase()
    const byType = new Map<PrimaryType, DeckCard[]>()

    for (const card of deck.cards) {
      const isComplete = card.checkedCount >= card.quantity
      const isShared = !card.isBasicLand && (sharedLookup.get(card.oracleId)?.length ?? 0) > 0

      if (filter === 'remaining' && isComplete && !recentlyCompletedIds.has(card.id)) continue
      if (filter === 'checked' && !isComplete) continue
      if (filter === 'shared' && !isShared) continue

      if (q && !card.name.toLowerCase().includes(q)) continue

      const key: PrimaryType = deck.commanderIds.includes(card.id)
        ? 'Commander'
        : card.primaryType
      const bucket = byType.get(key) ?? []
      bucket.push(card)
      byType.set(key, bucket)
    }

    return PRIMARY_TYPE_ORDER.map((type) => ({
      type,
      cards: (byType.get(type) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
    })).filter((g) => g.cards.length > 0)
  }, [deck.cards, deck.commanderIds, filter, search, sharedLookup, recentlyCompletedIds])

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
        .sort((a, b) => (a.deckStatus === 'inactive' ? -1 : 1) - (b.deckStatus === 'inactive' ? -1 : 1))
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

  return (
    <div className="space-y-4">
      {/* Sticky Stocktake Command Bar */}
      <div className="card-surface sticky top-[61px] z-20 rounded-2xl p-4 backdrop-blur-md">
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
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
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
                ['remaining', `Left (${filterCounts.remaining})`, `Remaining (${filterCounts.remaining})`],
                ['all', `All (${filterCounts.all})`, `All (${filterCounts.all})`],
                ['checked', `Done (${filterCounts.checked})`, `Checked (${filterCounts.checked})`],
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

      {/* Anti-Misclick Stocktake Rows */}
      {groupedVisibleCards.length === 0 ? (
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
      ) : (
        <div className="space-y-3">
          {groupedVisibleCards.map(({ type, cards }) => (
            <section key={type} className="card-surface overflow-hidden rounded-xl">
              <div className="flex items-center justify-between border-b border-white/[0.06] bg-white/[0.02] px-4 py-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9e9a90]">
                  {type}
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-[#6c6962]">
                  {cards.reduce((sum, c) => sum + c.checkedCount, 0)} /{' '}
                  {cards.reduce((sum, c) => sum + c.quantity, 0)}
                </span>
              </div>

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
                              isComplete ? 'text-emerald-200 line-through decoration-emerald-500/50' : 'text-[#ece9e2]'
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
                            aria-label={
                              isComplete
                                ? `Uncheck ${card.name}`
                                : `Check off ${card.name}`
                            }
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
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
