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
  const [hoveredCard, setHoveredCard] = useState<DeckCard | null>(null)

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

  const activeHoveredCard = useMemo(() => {
    if (viewMode !== 'list' || !hoveredCard) return null
    const current = filteredCards.find((c) => c.id === hoveredCard.id)
    if (!current) return null
    if (sortMode === 'type') {
      const groupKey: PrimaryType = deck.commanderIds.includes(current.id)
        ? 'Commander'
        : current.primaryType
      if (collapsedGroups.has(groupKey)) return null
    }
    return current
  }, [viewMode, hoveredCard, filteredCards, sortMode, deck.commanderIds, collapsedGroups])

  const renderListRows = (cards: DeckCard[]) => (
    <div
      className="divide-y divide-dashed divide-[#6B5A48]/35"
      onPointerLeave={() => setHoveredCard(null)}
    >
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
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') setHoveredCard(card)
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                setHoveredCard((cur) => (cur?.id === card.id ? null : cur))
              }
            }}
            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[#DFCFAF]/65"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                <CardImage src={card.imageUri} alt={card.name} compact />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-typewriter text-xs font-bold tabular-nums text-[#6B5A48]">
                    {card.quantity}×
                  </span>
                  {isCmdr && <Crown className="h-3.5 w-3.5 shrink-0 text-[#9B2226]" />}
                  <span className="truncate font-serif text-base font-semibold text-[#241C14]">
                    {card.name}
                  </span>
                  {card.backImageUri && (
                    <span
                      title="Double-faced card"
                      className="inline-flex shrink-0 items-center text-[#6B5A48]"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6B5A48]">
                  <span className="font-typewriter uppercase">
                    {card.setCode} #{card.collectorNumber}
                  </span>
                  {sharedIn.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#9B2226]/50 bg-[#DFCFAF]/90 px-1.5 py-0.5 font-typewriter text-[10px] font-bold text-[#9B2226]">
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
                className={`inline-flex items-center px-2 py-0.5 font-typewriter text-xs font-bold tabular-nums ${
                  isComplete
                    ? 'rubber-stamp-green text-[11px]'
                    : 'rounded-[2px] border border-[#6B5A48]/50 bg-[#E6DAC3] text-[#241C14]'
                }`}
              >
                {isComplete && card.quantity === 1
                  ? 'TALLIED ✓'
                  : `${card.checkedCount}/${card.quantity}`}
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
      ? 'grid grid-cols-2 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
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
              className="vellum-sheet group relative isolate z-0 flex flex-col overflow-hidden rounded-[3px] p-1.5 text-left transition-transform hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-[#9B2226]"
            >
              <div className="photo-mount-wrap relative aspect-[488/680] w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                <span className="photo-corner photo-corner-tl" />
                <span className="photo-corner photo-corner-tr" />
                <span className="photo-corner photo-corner-bl" />
                <span className="photo-corner photo-corner-br" />

                <CardImage
                  src={card.imageUri}
                  alt={card.name}
                  compact={false}
                  className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />

                {/* Top-left quantity / commander badge */}
                <div className="absolute left-1.5 top-1.5 z-10 flex items-center gap-1">
                  {card.quantity > 1 && (
                    <span className="rounded-[2px] border border-[#241C14] bg-[#F5EEDB] px-1.5 py-0.5 font-typewriter text-[11px] font-bold tabular-nums text-[#241C14] shadow-[1px_2px_0_#241C14]">
                      {card.quantity}×
                    </span>
                  )}
                  {isCmdr && (
                    <span
                      title="Commander"
                      className="wax-seal inline-flex items-center rounded-full p-1"
                    >
                      <Crown className="h-3 w-3 text-[#F5EEDB]" />
                    </span>
                  )}
                </div>

                {/* Top-right stocktake stamp pill */}
                <div className="absolute right-1.5 top-1.5 z-10">
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-[2px] px-1.5 py-0.5 font-typewriter text-[10px] font-bold tabular-nums ${
                      isComplete
                        ? 'border border-[#2D5A27] bg-[#2D5A27] text-[#F5EEDB]'
                        : 'border border-[#241C14] bg-[#F5EEDB]/95 text-[#241C14]'
                    }`}
                  >
                    {isComplete && card.quantity === 1 ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      `${card.checkedCount}/${card.quantity}`
                    )}
                  </span>
                </div>

                {/* Bottom shared slip */}
                {sharedIn.length > 0 && (
                  <div className="absolute inset-x-1.5 bottom-1.5 z-10">
                    <span className="inline-flex max-w-full items-center gap-1 truncate rounded-[2px] border border-[#241C14] bg-[#F5EEDB]/95 px-1.5 py-0.5 font-typewriter text-[10px] font-bold text-[#9B2226]">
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
                <div className="flex items-center justify-between gap-2 px-1 pt-2 pb-0.5">
                  <div className="min-w-0">
                    <p className="truncate font-serif text-sm font-semibold text-[#241C14]">
                      {card.name}
                    </p>
                    <p className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                      {card.setCode} #{card.collectorNumber}
                    </p>
                  </div>
                  {card.backImageUri && (
                    <RefreshCw
                      className="h-3.5 w-3.5 shrink-0 text-[#6B5A48]"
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
      {/* Ruled Ledger Search & Add Card */}
      <div className="vellum-sheet rounded-[3px] p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_240px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A48]" />
            <input
              id="scryfall-add-card-input"
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search Scryfall to paste card into folio..."
              className="ruled-input w-full py-2 pl-7 pr-8 text-xs placeholder-[#6B5A48]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setSearchResults([])
                }}
                aria-label="Clear Scryfall search"
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-[#6B5A48] hover:text-[#241C14]"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Scryfall Search Dropdown */}
            {(searching || searchResults.length > 0 || searchError) && (
              <div className="vellum-sheet absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-[3px] p-2">
                {searching && (
                  <div className="flex items-center gap-2 px-3 py-3 font-typewriter text-xs text-[#6B5A48]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9B2226]" />
                    Consulting Scryfall archives…
                  </div>
                )}
                {searchError && (
                  <p className="px-3 py-2 font-typewriter text-xs text-[#9B2226]">{searchError}</p>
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
                        className="flex w-full items-center gap-3 rounded-[2px] px-2.5 py-2 text-left transition-colors hover:bg-[#DFCFAF]/75"
                      >
                        <div className="h-11 w-8 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                          <CardImage src={card.imageUri} alt={card.name} compact />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-serif text-base font-semibold text-[#241C14]">
                              {card.name}
                            </span>
                            <span className="shrink-0 font-typewriter text-[10px] uppercase text-[#6B5A48]">
                              {card.setCode}
                            </span>
                          </div>
                          <p className="truncate font-serif text-xs italic text-[#6B5A48]">
                            {card.typeLine}
                          </p>
                          {otherDecks.length > 0 && (
                            <p className="mt-0.5 truncate font-typewriter text-[10px] font-bold text-[#9B2226]">
                              Already in {otherDecks.map((d) => d.deckName).join(', ')} — reuse
                              your copy!
                            </p>
                          )}
                        </div>
                        <span className="paper-btn inline-flex shrink-0 items-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-bold">
                          <Plus className="h-3 w-3" />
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
              placeholder="Filter this folio..."
              className="ruled-input w-full py-2 pl-1 pr-7 text-xs placeholder-[#6B5A48]"
            />
            {listFilter && (
              <button
                type="button"
                onClick={() => setListFilter('')}
                aria-label="Clear deck filter"
                className="absolute right-1 top-1/2 -translate-y-1/2 text-[#6B5A48] hover:text-[#241C14]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* View & Sort Toolbar */}
        {deck.cards.length > 0 && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-[#6B5A48]/45 pt-3">
            <span className="font-typewriter text-xs font-bold tabular-nums text-[#6B5A48]">
              SHOWING {filteredCards.reduce((s, c) => s + c.quantity, 0)} CARDS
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
      </div>

      {/* Card Display */}
      {deck.cards.length === 0 ? (
        <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center font-serif text-base text-[#6B5A48]">
          This folio is blank. Use the Scryfall line above or click{' '}
          <span className="font-semibold text-[#241C14]">Import List</span> to paste cards.
        </div>
      ) : filteredCards.length === 0 ? (
        <div className="manila-sheet rounded-[3px] px-6 py-8 text-center font-serif text-base text-[#6B5A48]">
          No entries match &ldquo;{listFilter}&rdquo;.
        </div>
      ) : sortMode === 'alpha' ? (
        viewMode === 'list' ? (
          <section className="vellum-sheet overflow-hidden rounded-[3px]">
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
                    ? 'vellum-sheet overflow-hidden rounded-[3px]'
                    : 'space-y-2.5'
                }
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(type)}
                  className={
                    viewMode === 'list'
                      ? 'flex w-full items-center justify-between border-b border-[#241C14]/35 bg-[#DFCFAF]/75 px-4 py-2 text-left transition-colors hover:bg-[#DFCFAF]'
                      : 'manila-sheet flex w-full items-center justify-between rounded-[2px] px-3.5 py-2 text-left transition-colors hover:bg-[#E7DAC0]'
                  }
                >
                  <span className="inline-flex items-center gap-2 font-typewriter text-xs font-bold uppercase tracking-[0.12em] text-[#241C14]">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-[#6B5A48]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#6B5A48]" />
                    )}
                    {type === 'Commander' && <Crown className="h-3.5 w-3.5 text-[#9B2226]" />}
                    {type}
                  </span>
                  <span className="font-typewriter text-xs font-bold tabular-nums text-[#6B5A48]">
                    {totalQty}
                  </span>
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

      {/* Taped Floating Card Preview on Hover (List view on desktop with fine hover pointer) */}
      {activeHoveredCard && (
        <div
          aria-hidden="true"
          className="desktop-hover-preview pointer-events-none fixed bottom-6 right-6 z-40 w-56"
        >
          <div className="vellum-sheet relative rotate-1 rounded-[3px] p-2">
            <div className="tape-strip absolute left-1/2 top-0 z-20 h-4 w-20 -translate-x-1/2 -translate-y-2 -rotate-2" />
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
    </div>
  )
}
