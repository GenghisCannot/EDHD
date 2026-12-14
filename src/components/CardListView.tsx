import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import type { CardSortMode, CardViewMode } from '../hooks/useDisplayPrefs'
import { scryfallClient } from '../lib/scryfall'
import {
  buildSharedLookupForDeck,
  findDecksContainingOracleId,
  type SharedCardPlacement,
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

type CardListViewProps = {
  deck: Deck
  allDecks: Deck[]
  viewMode: CardViewMode
  onChangeViewMode: (mode: CardViewMode) => void
  sortMode: CardSortMode
  onChangeSortMode: (mode: CardSortMode) => void
  onAddCard: (card: NormalizedScryfallCard) => void
  onSelectCard: (card: DeckCard) => void
}

export function CardListView({
  deck,
  allDecks,
  viewMode,
  onChangeViewMode,
  sortMode,
  onChangeSortMode,
  onAddCard,
  onSelectCard,
}: CardListViewProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<NormalizedScryfallCard[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<PrimaryType>>(new Set())
  const [listFilter, setListFilter] = useState('')

  const sharedLookup = useMemo(
    () => buildSharedLookupForDeck(allDecks, deck.id),
    [allDecks, deck.id],
  )

  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    if (value.trim().length < 2) {
      setSearchResults([])
      setSearching(false)
      setSearchError(null)
    }
  }

  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (trimmed.length < 2) return

    let cancelled = false
    const timer = setTimeout(async () => {
      setSearching(true)
      setSearchError(null)
      try {
        const results = await scryfallClient.searchCards(trimmed)
        if (!cancelled) {
          setSearchResults(results)
        }
      } catch (err) {
        if (!cancelled) {
          setSearchError(err instanceof Error ? err.message : 'Search failed.')
        }
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [searchQuery])

  const filteredCards = useMemo(() => {
    const q = listFilter.trim().toLowerCase()
    return deck.cards
      .filter((card) => {
        if (!q) return true
        return (
          card.name.toLowerCase().includes(q) || card.typeLine.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [deck.cards, listFilter])

  const groupedCards = useMemo(() => {
    const byType = new Map<PrimaryType, DeckCard[]>()

    for (const card of filteredCards) {
      const key: PrimaryType = deck.commanderIds.includes(card.id)
        ? 'Commander'
        : card.primaryType
      const bucket = byType.get(key) ?? []
      bucket.push(card)
      byType.set(key, bucket)
    }

    return PRIMARY_TYPE_ORDER.map((type) => {
      const cards = byType.get(type) ?? []
      const totalQty = cards.reduce((sum, c) => sum + c.quantity, 0)
      return { type, cards, totalQty }
    }).filter((g) => g.cards.length > 0)
  }, [filteredCards, deck.commanderIds])

  const toggleGroup = (type: PrimaryType) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev)
      if (next.has(type)) next.delete(type)
      else next.add(type)
      return next
    })
  }

  const renderListRows = (cards: DeckCard[]) => (
    <div className="divide-y divide-white/[0.06]">
      {cards.map((card) => {
        const sharedIn: SharedCardPlacement[] = card.isBasicLand
          ? []
          : (sharedLookup.get(card.oracleId) ?? [])
        const heldElsewhere = sharedIn.find((o) => o.checkedCount > 0)
        const isComplete = card.checkedCount >= card.quantity
        const isCmdr = deck.commanderIds.includes(card.id)

        return (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelectCard(card)}
            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-[#111214]">
                <CardImage src={card.imageUri} alt={card.name} compact />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#9e9a90]">
                    {card.quantity}×
                  </span>
                  {isCmdr && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                  <span className="truncate text-sm font-medium text-[#ece9e2]">
                    {card.name}
                  </span>
                  {card.backImageUri && (
                    <span
                      title="Double-faced card"
                      className="inline-flex shrink-0 items-center text-[#9e9a90]"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6c6962]">
                  <span className="font-mono uppercase">
                    {card.setCode} #{card.collectorNumber}
                  </span>
                  {sharedIn.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/12 px-1.5 py-0.5 font-medium text-amber-300">
                      <ArrowLeftRight className="h-2.5 w-2.5" />
                      {heldElsewhere && !isComplete
                        ? `In ${heldElsewhere.deckName}`
                        : `Shared (${sharedIn.length + 1})`}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="shrink-0">
              <span
                className={`inline-flex items-center rounded-md px-2 py-1 font-mono text-xs font-medium tabular-nums ${
                  isComplete
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'bg-white/[0.05] text-[#9e9a90]'
                }`}
              >
                {card.checkedCount}/{card.quantity}
              </span>
            </div>
          </button>
        )
      })}
    </div>
  )

  const renderCardGrid = (cards: DeckCard[], size: 'large' | 'small') => {
    const isLarge = size === 'large'
    const gridClass = isLarge
      ? 'grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 sm:gap-4'
      : 'grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7'

    return (
      <div className={gridClass}>
        {cards.map((card) => {
          const sharedIn: SharedCardPlacement[] = card.isBasicLand
            ? []
            : (sharedLookup.get(card.oracleId) ?? [])
          const heldElsewhere = sharedIn.find((o) => o.checkedCount > 0)
          const isComplete = card.checkedCount >= card.quantity
          const isCmdr = deck.commanderIds.includes(card.id)

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCard(card)}
              className="group relative flex flex-col overflow-hidden rounded-xl border border-white/[0.09] bg-[#16181c] text-left transition-all hover:border-amber-500/40 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            >
              <div className="relative aspect-[488/680] w-full overflow-hidden bg-[#111214]">
                <CardImage
                  src={card.imageUri}
                  alt={card.name}
                  compact={false}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />

                {/* Top-left quantity / commander badge */}
                <div className="absolute left-1.5 top-1.5 flex items-center gap-1">
                  {card.quantity > 1 && (
                    <span className="rounded-md bg-black/80 px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[#ece9e2] backdrop-blur-sm">
                      {card.quantity}×
                    </span>
                  )}
                  {isCmdr && (
                    <span
                      title="Commander"
                      className="inline-flex items-center rounded-md bg-amber-500/90 p-1 text-[#111214] shadow-sm"
                    >
                      <Crown className="h-3 w-3" />
                    </span>
                  )}
                </div>

                {/* Top-right stocktake status pill */}
                <div className="absolute right-1.5 top-1.5">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums backdrop-blur-sm ${
                      isComplete
                        ? 'bg-emerald-600/90 text-white'
                        : 'bg-black/75 text-[#d4d0c7]'
                    }`}
                  >
                    {isComplete && card.quantity === 1 ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      `${card.checkedCount}/${card.quantity}`
                    )}
                  </span>
                </div>

                {/* Bottom shared indicator overlay */}
                {sharedIn.length > 0 && (
                  <div className="absolute inset-x-1.5 bottom-1.5">
                    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-black/85 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 backdrop-blur-sm">
                      <ArrowLeftRight className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">
                        {heldElsewhere && !isComplete
                          ? `In ${heldElsewhere.deckName}`
                          : `Shared (${sharedIn.length + 1})`}
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {isLarge && (
                <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-[#ece9e2]">{card.name}</p>
                    <p className="font-mono text-[10px] uppercase text-[#6c6962]">
                      {card.setCode} #{card.collectorNumber}
                    </p>
                  </div>
                  {card.backImageUri && (
                    <RefreshCw
                      className="h-3.5 w-3.5 shrink-0 text-[#9e9a90]"
                      aria-label="Double-faced card"
                    />
                  )}
                </div>
              )}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Add Card via Scryfall + Filter Existing List */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_240px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9e9a90]" />
          <input
            id="scryfall-add-card-input"
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Add card from Scryfall (e.g., Rhystic Study, Sol Ring)…"
            className="w-full rounded-xl border border-white/[0.1] bg-[#181a1e] py-2.5 pl-10 pr-10 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setSearchResults([])
              }}
              aria-label="Clear Scryfall search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-[#9e9a90] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {/* Scryfall Search Dropdown */}
          {(searching || searchResults.length > 0 || searchError) && (
            <div className="card-surface-raised absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-xl p-2">
              {searching && (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-[#9e9a90]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  Searching Scryfall…
                </div>
              )}
              {searchError && (
                <p className="px-3 py-2 text-xs text-rose-300">{searchError}</p>
              )}
              {!searching &&
                searchResults.map((card) => {
                  const otherDecks = card.isBasicLand
                    ? []
                    : findDecksContainingOracleId(allDecks, card.oracleId, deck.id)
                  const alreadyInDeck = deck.cards.some((c) => c.oracleId === card.oracleId)

                  return (
                    <button
                      key={card.scryfallId}
                      type="button"
                      onClick={() => {
                        onAddCard(card)
                        setSearchQuery('')
                        setSearchResults([])
                      }}
                      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-white/[0.06]"
                    >
                      <div className="h-11 w-8 shrink-0 overflow-hidden rounded bg-[#111214]">
                        <CardImage src={card.imageUri} alt={card.name} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-[#ece9e2]">
                            {card.name}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] uppercase text-[#6c6962]">
                            {card.setCode}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#9e9a90]">{card.typeLine}</p>
                        {otherDecks.length > 0 && (
                          <p className="mt-0.5 truncate text-[11px] font-medium text-amber-300">
                            Already in {otherDecks.map((d) => d.deckName).join(', ')} — reuse your
                            copy!
                          </p>
                        )}
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white/[0.07] px-2.5 py-1 text-xs font-medium text-[#ece9e2]">
                        <Plus className="h-3.5 w-3.5" />
                        {alreadyInDeck ? '+1' : 'Add'}
                      </span>
                    </button>
                  )
                })}
            </div>
          )}
        </div>

        <div className="relative">
          <input
            id="deck-list-filter-input"
            type="text"
            value={listFilter}
            onChange={(e) => setListFilter(e.target.value)}
            placeholder="Filter this deck…"
            className="w-full rounded-xl border border-white/[0.08] bg-[#181a1e] px-3.5 py-2.5 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
          />
          {listFilter && (
            <button
              type="button"
              onClick={() => setListFilter('')}
              aria-label="Clear deck filter"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9e9a90] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* View & Sort Toolbar */}
      {deck.cards.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs tabular-nums text-[#9e9a90]">
            Showing {filteredCards.reduce((s, c) => s + c.quantity, 0)} cards
          </span>
          <ViewSortToolbar
            idPrefix="list"
            viewMode={viewMode}
            onChangeViewMode={onChangeViewMode}
            sortMode={sortMode}
            onChangeSortMode={onChangeSortMode}
          />
        </div>
      )}

      {/* Card Display */}
      {deck.cards.length === 0 ? (
        <div className="card-surface rounded-2xl px-6 py-12 text-center text-sm text-[#9e9a90]">
          This deck is empty. Use the Scryfall search bar above or click{' '}
          <span className="font-medium text-[#ece9e2]">Import List</span> to add cards.
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="card-surface rounded-xl px-6 py-8 text-center text-sm text-[#9e9a90]">
          No cards match “{listFilter}”.
        </div>
      ) : sortMode === 'alpha' ? (
        viewMode === 'list' ? (
          <section className="card-surface overflow-hidden rounded-xl">
            {renderListRows(filteredCards)}
          </section>
        ) : (
          renderCardGrid(filteredCards, viewMode)
        )
      ) : (
        <div className="space-y-4">
          {groupedCards.map(({ type, cards, totalQty }) => {
            const isCollapsed = collapsedGroups.has(type)
            return (
              <section
                key={type}
                className={
                  viewMode === 'list'
                    ? 'card-surface overflow-hidden rounded-xl'
                    : 'space-y-2.5'
                }
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(type)}
                  className={
                    viewMode === 'list'
                      ? 'flex w-full items-center justify-between bg-white/[0.02] px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04]'
                      : 'flex w-full items-center justify-between rounded-xl border border-white/[0.07] bg-[#181a1e] px-3.5 py-2 text-left transition-colors hover:bg-[#202329]'
                  }
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#c3bfb6]">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#6c6962]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#6c6962]" />
                    )}
                    {type === 'Commander' && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                    {type}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-[#9e9a90]">{totalQty}</span>
                </button>

                {!isCollapsed &&
                  (viewMode === 'list'
                    ? renderListRows(cards)
                    : renderCardGrid(cards, viewMode))}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
