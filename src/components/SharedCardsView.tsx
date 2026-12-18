import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Backpack,
  BookMarked,
  DollarSign,
  PackageCheck,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  buildPrepPullList,
  buildSharedCardGroups,
  computeSharingSavings,
  formatUsd,
  getSleeveMatchStatus,
  type PrepPullItem,
  type SharedCardPlacement,
} from '../lib/sharedCards'
import type { Deck } from '../types/deck'
import { CardImage } from './CardImage'

export type SharedSubTab = 'prep' | 'all' | 'binder'
type SharedSortKey = 'price' | 'decks' | 'alpha'

type SharedCardsViewProps = {
  decks: Deck[]
  initialSubTab?: SharedSubTab
  onTransferCopy: (params: {
    fromDeckId: string
    fromCardId: string
    toDeckId: string
    toCardId: string
  }) => boolean
  onRemoveFromBinder: (binderDeck: Deck, cardId: string, cardName: string) => void
  onOpenDeck: (deckId: string) => void
  onOpenGameNightDrawer: () => void
  onShowToast: (
    message: string,
    options?: { onUndo?: () => void; thumbnailUri?: string; cardName?: string },
  ) => void
}

export function SharedCardsView({
  decks,
  initialSubTab = 'prep',
  onTransferCopy,
  onRemoveFromBinder,
  onOpenDeck,
  onOpenGameNightDrawer,
  onShowToast,
}: SharedCardsViewProps) {
  const [subTab, setSubTab] = useState<SharedSubTab>(initialSubTab)
  const [activeOnly, setActiveOnly] = useState(false)
  const [sortBy, setSortBy] = useState<SharedSortKey>('price')
  const [search, setSearch] = useState('')

  const playableDecks = useMemo(() => decks.filter((d) => !d.isBinder), [decks])
  const binderDeck = useMemo(() => decks.find((d) => d.isBinder) ?? null, [decks])
  const binderCount = useMemo(
    () => (binderDeck ? binderDeck.cards.reduce((s, c) => s + c.checkedCount, 0) : 0),
    [binderDeck],
  )
  const tonightCount = useMemo(
    () => playableDecks.filter((d) => d.playTonight).length,
    [playableDecks],
  )

  const [selectedTargetDeckId, setSelectedTargetDeckId] = useState<string>(
    () => playableDecks.find((d) => d.status === 'active')?.id ?? playableDecks[0]?.id ?? '',
  )

  const effectiveTargetDeckId = useMemo(() => {
    if (playableDecks.some((d) => d.id === selectedTargetDeckId)) return selectedTargetDeckId
    return playableDecks.find((d) => d.status === 'active')?.id ?? playableDecks[0]?.id ?? ''
  }, [playableDecks, selectedTargetDeckId])

  const targetDeck = useMemo(
    () => playableDecks.find((d) => d.id === effectiveTargetDeckId) ?? null,
    [playableDecks, effectiveTargetDeckId],
  )

  const allSharedRaw = useMemo(
    () => buildSharedCardGroups(decks, { activeOnly }),
    [decks, activeOnly],
  )

  const savings = useMemo(() => computeSharingSavings(allSharedRaw), [allSharedRaw])

  const sharedGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? allSharedRaw.filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            g.placements.some((p) => p.deckName.toLowerCase().includes(q)),
        )
      : allSharedRaw

    return [...filtered].sort((a, b) => {
      if (sortBy === 'price') {
        const diff = (b.priceUsd ?? -1) - (a.priceUsd ?? -1)
        if (diff !== 0) return diff
        return b.placements.length - a.placements.length || a.name.localeCompare(b.name)
      }
      if (sortBy === 'decks') {
        if (b.placements.length !== a.placements.length) {
          return b.placements.length - a.placements.length
        }
        return (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })
  }, [allSharedRaw, search, sortBy])

  const pullList = useMemo(() => {
    if (!effectiveTargetDeckId) return []
    return buildPrepPullList(decks, effectiveTargetDeckId)
  }, [decks, effectiveTargetDeckId])

  const pullBySourceDeck = useMemo(() => {
    const map = new Map<
      string,
      {
        sourceDeckId: string
        sourceDeckName: string
        sourceStatus: string
        isBinder: boolean
        items: PrepPullItem[]
      }
    >()
    for (const item of pullList) {
      const primary = item.sources[0]
      if (!primary) continue
      const existing = map.get(primary.deckId)
      if (existing) {
        existing.items.push(item)
      } else {
        map.set(primary.deckId, {
          sourceDeckId: primary.deckId,
          sourceDeckName: primary.deckName,
          sourceStatus: primary.deckStatus,
          isBinder: primary.isBinder,
          items: [item],
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.isBinder !== b.isBinder) return a.isBinder ? -1 : 1
      if (a.sourceStatus !== b.sourceStatus) return a.sourceStatus === 'inactive' ? -1 : 1
      return b.items.length - a.items.length
    })
  }, [pullList])

  const handleTransfer = (
    from: Pick<SharedCardPlacement, 'deckId' | 'deckName' | 'cardId'>,
    to: Pick<SharedCardPlacement, 'deckId' | 'deckName' | 'cardId'>,
    cardName: string,
    imageUri?: string,
  ) => {
    const ok = onTransferCopy({
      fromDeckId: from.deckId,
      fromCardId: from.cardId,
      toDeckId: to.deckId,
      toCardId: to.cardId,
    })
    if (ok) {
      onShowToast(`Moved ${cardName}: ${from.deckName} → ${to.deckName}`, {
        thumbnailUri: imageUri,
        cardName,
        onUndo: () => {
          onTransferCopy({
            fromDeckId: to.deckId,
            fromCardId: to.cardId,
            toDeckId: from.deckId,
            toCardId: from.cardId,
          })
        },
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b-2 border-[#241C14] pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="font-typewriter text-[11px] uppercase tracking-[0.18em] text-[#6B5A48]">
            Cross-Folio Staple Exchange &amp; Binder
          </p>
          <h1 className="font-display mt-0.5 text-4xl tracking-tight text-[#241C14] sm:text-5xl">
            Shared Cards &amp; Swaps
          </h1>
          <p className="mt-1 font-serif text-base text-[#6B5A48]">
            Sort shared staples by value, check sleeve matches, and pull loose cards from your
            Staple Binder.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            id="shared-subtab-prep"
            type="button"
            onClick={() => setSubTab('prep')}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold ${
              subTab === 'prep' ? 'paper-btn-crimson' : 'paper-btn-manila text-[#241C14]'
            }`}
          >
            <PackageCheck className="h-3.5 w-3.5" />
            Prep Deck
          </button>
          <button
            id="shared-subtab-all"
            type="button"
            onClick={() => setSubTab('all')}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold ${
              subTab === 'all'
                ? 'bg-[#241C14] text-[#F5EEDB]'
                : 'paper-btn-manila text-[#241C14]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            All Shared ({allSharedRaw.length})
          </button>
          <button
            id="shared-subtab-binder"
            type="button"
            onClick={() => setSubTab('binder')}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold ${
              subTab === 'binder'
                ? 'paper-btn-botanical'
                : 'paper-btn-manila text-[#241C14]'
            }`}
          >
            <BookMarked className="h-3.5 w-3.5" />
            Staple Binder ({binderCount})
          </button>
          <button
            type="button"
            onClick={onOpenGameNightDrawer}
            className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold text-[#2D5A27]"
          >
            <Backpack className="h-3.5 w-3.5" />
            Game Night ({tonightCount})
          </button>
        </div>
      </div>

      {/* STAPLE BINDER TAB */}
      {subTab === 'binder' ? (
        <div className="space-y-4">
          <div className="vellum-sheet rounded-[3px] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl text-[#241C14]">Virtual Staple Binder</h2>
                <p className="font-serif text-sm text-[#6B5A48]">
                  Unassigned physical staples stowed here stay accounted for and appear first in
                  every Game Night and Prep pull list. Use <strong>Stow in Binder</strong> on any
                  card preview or cut them during Smart Diff.
                </p>
              </div>
              <span className="rubber-stamp-green px-3 py-1 text-xs">
                {binderCount} LOOSE STAPLE{binderCount === 1 ? '' : 'S'}
              </span>
            </div>
          </div>

          {!binderDeck || binderDeck.cards.length === 0 ? (
            <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center">
              <BookMarked className="mx-auto h-8 w-8 text-[#2D5A27]" />
              <h3 className="font-display mt-3 text-2xl text-[#241C14]">
                Your Staple Binder Is Empty
              </h3>
              <p className="mx-auto mt-1 max-w-md font-serif text-base text-[#6B5A48]">
                Open any card in a deck and tap <strong>Stow in Binder</strong> when pulling an
                expensive card out of a dismantled deck before picking its next home.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {[...binderDeck.cards]
                .sort(
                  (a, b) =>
                    (b.priceUsd ?? -1) - (a.priceUsd ?? -1) || a.name.localeCompare(b.name),
                )
                .map((card) => {
                  const priceLabel = formatUsd(card.priceUsd)
                  const needingDecks = playableDecks
                    .map((d) => {
                      const match = d.cards.find(
                        (c) => c.oracleId === card.oracleId && c.checkedCount < c.quantity,
                      )
                      return match ? { deck: d, card: match } : null
                    })
                    .filter((x): x is { deck: Deck; card: Deck['cards'][number] } => x !== null)

                  return (
                    <article
                      key={card.id}
                      className="vellum-sheet flex flex-col justify-between gap-3 rounded-[3px] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="h-14 w-10 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                            <CardImage src={card.imageUri} alt={card.name} compact />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate font-serif text-lg font-semibold text-[#241C14]">
                                {card.name}
                              </h3>
                              {priceLabel && (
                                <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/12 px-1.5 py-0.2 font-typewriter text-[10px] font-bold text-[#2D5A27]">
                                  {priceLabel}
                                </span>
                              )}
                            </div>
                            <p className="font-typewriter text-[11px] uppercase text-[#6B5A48]">
                              {card.checkedCount}× in binder · {card.setCode} #{card.collectorNumber}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveFromBinder(binderDeck, card.id, card.name)}
                          title="Remove from Staple Binder"
                          className="paper-btn paper-btn-manila rounded-[2px] p-1.5 text-[#6B5A48] hover:text-[#9B2226]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {needingDecks.length > 0 ? (
                        <div className="space-y-1.5 border-t border-dashed border-[#6B5A48]/40 pt-2.5">
                          <span className="font-typewriter text-[10px] font-bold uppercase text-[#6B5A48]">
                            Needed by:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {needingDecks.map(({ deck: dest, card: destCard }) => (
                              <button
                                key={`${dest.id}:${destCard.id}`}
                                type="button"
                                onClick={() =>
                                  handleTransfer(
                                    {
                                      deckId: binderDeck.id,
                                      deckName: binderDeck.name,
                                      cardId: card.id,
                                    },
                                    {
                                      deckId: dest.id,
                                      deckName: dest.name,
                                      cardId: destCard.id,
                                    },
                                    card.name,
                                    card.imageUri,
                                  )
                                }
                                className="paper-btn paper-btn-crimson rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
                              >
                                Move → {dest.name}
                                {dest.sleeveColor ? ` (${dest.sleeveColor})` : ''}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="border-t border-dashed border-[#6B5A48]/35 pt-2 font-serif text-xs italic text-[#6B5A48]">
                          Not currently missing from any folio — safely archived in binder.
                        </p>
                      )}
                    </article>
                  )
                })}
            </div>
          )}
        </div>
      ) : playableDecks.length < 2 && binderCount === 0 ? (
        <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#9B2226]" />
          <h2 className="font-display mt-3 text-2xl text-[#241C14]">
            Add at least two decks to track shared staples
          </h2>
          <p className="mx-auto mt-1 max-w-md font-serif text-base text-[#6B5A48]">
            Once two or more folios share non-basic cards, EDHD automatically tracks which deck box
            physically holds each copy and generates game-night pull slips.
          </p>
        </div>
      ) : subTab === 'prep' ? (
        /* PREP DECK PULL-LIST VIEW */
        <div className="space-y-4">
          <div className="vellum-sheet flex flex-col gap-3 rounded-[3px] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label
                htmlFor="prep-target-deck-select"
                className="font-typewriter block text-xs font-bold uppercase tracking-wider text-[#241C14]"
              >
                Single Deck Pull Slip
              </label>
              <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                Pulls missing cards from Staple Binder first, then shelved decks, then active
                decks.
              </p>
            </div>
            <select
              id="prep-target-deck-select"
              value={effectiveTargetDeckId}
              onChange={(e) => setSelectedTargetDeckId(e.target.value)}
              className="rounded-[2px] border-[1.5px] border-[#241C14] bg-[#DFCFAF] px-3 py-2 font-typewriter text-xs font-bold text-[#241C14] focus:outline-none sm:min-w-[260px]"
            >
              {playableDecks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.status})
                </option>
              ))}
            </select>
          </div>

          {pullBySourceDeck.length === 0 ? (
            <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center">
              <span className="rubber-stamp-green inline-block px-3 py-1 text-xs">
                NO SWAPS REQUIRED ✓
              </span>
              <h3 className="font-display mt-3 text-2xl text-[#241C14]">
                {targetDeck?.name} is ready
              </h3>
              <p className="mx-auto mt-1 max-w-md font-serif text-base text-[#6B5A48]">
                Either every shared staple is already tallied inside this folio, or missing copies
                aren&apos;t checked in inside another deck or binder yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pullBySourceDeck.map((group) => (
                <section
                  key={group.sourceDeckId}
                  className={
                    group.isBinder
                      ? 'vellum-sheet overflow-hidden rounded-[3px] border-[#2D5A27]'
                      : group.sourceStatus === 'inactive'
                        ? 'blueprint-card overflow-hidden rounded-[3px]'
                        : 'vellum-sheet overflow-hidden rounded-[3px]'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#241C14]/45 bg-[#F5EEDB]/85 px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="font-display text-xl text-[#241C14]">
                        Pull from {group.sourceDeckName}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] ${
                          group.isBinder
                            ? 'rubber-stamp-green'
                            : group.sourceStatus === 'inactive'
                              ? 'rubber-stamp-cobalt'
                              : 'rubber-stamp-crimson'
                        }`}
                      >
                        {group.isBinder ? 'BINDER' : group.sourceStatus}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!targetDeck) return
                        let moved = 0
                        for (const item of group.items) {
                          const src = item.sources[0]
                          if (!src) continue
                          const ok = onTransferCopy({
                            fromDeckId: src.deckId,
                            fromCardId: src.cardId,
                            toDeckId: targetDeck.id,
                            toCardId: item.targetCardId,
                          })
                          if (ok) moved++
                        }
                        if (moved > 0) {
                          onShowToast(
                            `Moved ${moved} card${moved === 1 ? '' : 's'} from ${group.sourceDeckName} → ${targetDeck.name}`,
                          )
                        }
                      }}
                      className="paper-btn paper-btn-crimson inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-bold"
                    >
                      Move All ({group.items.length})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-dashed divide-[#6B5A48]/40 bg-[#F5EEDB]/92">
                    {group.items.map((item) => {
                      const primarySource = item.sources[0]
                      if (!primarySource || !targetDeck) return null
                      const priceLabel = formatUsd(item.priceUsd)
                      const sleeveMatch = primarySource.sleeveMatch

                      return (
                        <div
                          key={item.targetCardId}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="h-11 w-8 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                              <CardImage src={item.imageUri} alt={item.cardName} compact />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="truncate font-serif text-base font-semibold text-[#241C14]">
                                  {item.cardName}
                                </p>
                                {priceLabel && (
                                  <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/12 px-1.5 py-0.2 font-typewriter text-[10px] font-bold text-[#2D5A27]">
                                    {priceLabel}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 font-typewriter text-[10px] text-[#6B5A48]">
                                <span className="uppercase">
                                  {primarySource.setCode} #{primarySource.collectorNumber}
                                </span>
                                <span>
                                  · {primarySource.availableCount} held in {primarySource.deckName}
                                </span>
                                {sleeveMatch.kind !== 'unknown' && (
                                  <span
                                    className={`rounded-[2px] px-1 font-bold ${
                                      sleeveMatch.kind === 'same'
                                        ? 'border border-[#2D5A27] bg-[#2D5A27]/12 text-[#2D5A27]'
                                        : 'border border-[#6B5A48] bg-[#DFCFAF] text-[#241C14]'
                                    }`}
                                  >
                                    {sleeveMatch.label}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleTransfer(
                                {
                                  deckId: primarySource.deckId,
                                  deckName: primarySource.deckName,
                                  cardId: primarySource.cardId,
                                },
                                {
                                  deckId: targetDeck.id,
                                  deckName: targetDeck.name,
                                  cardId: item.targetCardId,
                                },
                                item.cardName,
                                item.imageUri,
                              )
                            }
                            className="paper-btn inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold text-[#9B2226]"
                          >
                            Move to {targetDeck.name}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ALL SHARED CARDS MATRIX VIEW */
        <div className="space-y-4">
          {/* Estimated Savings Ledger Slip */}
          {savings.sharedDuplicateSlots > 0 && (
            <div className="manila-sheet flex flex-wrap items-center justify-between gap-2 rounded-[3px] border-dashed px-4 py-3">
              <div className="flex items-center gap-2 font-typewriter text-xs font-bold text-[#2D5A27]">
                <DollarSign className="h-4 w-4" />
                {savings.savedUsd > 0 ? (
                  <span>
                    EST. ${savings.savedUsd.toFixed(2)} SAVED BY SHARING ·{' '}
                    {savings.sharedDuplicateSlots} DUPLICATE COP
                    {savings.sharedDuplicateSlots === 1 ? 'Y' : 'IES'} AVOIDED
                  </span>
                ) : (
                  <span>
                    {savings.sharedDuplicateSlots} DUPLICATE SLOT
                    {savings.sharedDuplicateSlots === 1 ? '' : 'S'} SHARED ACROSS FOLIOS
                  </span>
                )}
              </div>
              <span className="font-serif text-xs italic text-[#6B5A48]">
                Based on cached Scryfall USD prices
              </span>
            </div>
          )}

          {/* Search, Price Sort Switcher & Active Only */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="relative w-full lg:w-72">
              <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A48]" />
              <input
                id="shared-cards-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shared card or deck name..."
                className="ruled-input w-full py-1.5 pl-7 pr-2 text-xs placeholder-[#6B5A48]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1">
                {(
                  [
                    ['price', 'Highest Value ($)'],
                    ['decks', 'Most Decks'],
                    ['alpha', 'A–Z'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    id={`shared-sort-${key}`}
                    type="button"
                    aria-pressed={sortBy === key}
                    onClick={() => setSortBy(key)}
                    className={`paper-btn rounded-[2px] px-2.5 py-1 text-[11px] font-bold ${
                      sortBy === key
                        ? 'bg-[#241C14] text-[#F5EEDB] shadow-[1px_2px_0_#9B2226]'
                        : 'paper-btn-manila text-[#241C14]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 font-typewriter text-xs font-bold text-[#241C14]">
                <input
                  type="checkbox"
                  checked={activeOnly}
                  onChange={(e) => setActiveOnly(e.target.checked)}
                  className="h-4 w-4 accent-[#9B2226]"
                />
                Active only
              </label>
            </div>
          </div>

          {sharedGroups.length === 0 ? (
            <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center font-serif text-base text-[#6B5A48]">
              No shared non-basic cards found across your folios.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {sharedGroups.map((group) => {
                const holders = group.placements.filter((p) => p.checkedCount > 0)
                const needers = group.placements.filter(
                  (p) => !p.isBinder && p.checkedCount < p.quantity,
                )
                const priceLabel = formatUsd(group.priceUsd)

                return (
                  <article
                    key={group.oracleId}
                    className="vellum-sheet flex flex-col justify-between gap-3 rounded-[3px] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-12 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                        <CardImage src={group.imageUri} alt={group.name} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate font-serif text-lg font-semibold text-[#241C14]">
                                {group.name}
                              </h3>
                              {priceLabel && (
                                <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/12 px-1.5 py-0.2 font-typewriter text-[10px] font-bold text-[#2D5A27]">
                                  {priceLabel}
                                </span>
                              )}
                            </div>
                            <p className="truncate font-serif text-xs italic text-[#6B5A48]">
                              {group.typeLine}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-[2px] border border-[#241C14]/50 bg-[#DFCFAF] px-2 py-0.5 font-typewriter text-[11px] font-bold tabular-nums text-[#241C14]">
                            {group.totalCheckedIn}/{group.totalNeeded} copies
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-dashed border-[#6B5A48]/40 pt-2.5">
                      {group.placements.map((placement) => {
                        const hasCopy = placement.checkedCount > 0
                        const needsCopy = !placement.isBinder && placement.checkedCount < placement.quantity
                        const quickSource = needsCopy ? holders[0] : null
                        const sleeveMatch =
                          quickSource && quickSource.deckId !== placement.deckId
                            ? getSleeveMatchStatus(
                                quickSource.sleeveColor,
                                placement.sleeveColor,
                                quickSource.isBinder,
                              )
                            : { kind: 'unknown' as const, label: '' }

                        return (
                          <div
                            key={`${placement.deckId}:${placement.cardId}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#6B5A48]/35 bg-[#E6DAC3]/60 px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!placement.isBinder) onOpenDeck(placement.deckId)
                              }}
                              className="min-w-0 text-left hover:underline"
                            >
                              <span className="block truncate font-serif text-sm font-semibold text-[#241C14]">
                                {placement.deckName}
                              </span>
                              <span className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                                {placement.isBinder ? 'Binder' : placement.deckStatus} ·{' '}
                                {placement.setCode}
                                {placement.sleeveColor ? ` · ${placement.sleeveColor}` : ''}
                              </span>
                            </button>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                              {sleeveMatch.kind === 'same' && (
                                <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/10 px-1 font-typewriter text-[9px] font-bold text-[#2D5A27]">
                                  SAME SLEEVE
                                </span>
                              )}
                              <span
                                className={`rounded-[2px] px-2 py-0.5 font-typewriter text-[11px] font-bold tabular-nums ${
                                  hasCopy
                                    ? 'border border-[#2D5A27] bg-[#2D5A27] text-[#F5EEDB]'
                                    : 'border border-[#6B5A48]/50 bg-[#F5EEDB] text-[#6B5A48]'
                                }`}
                              >
                                {placement.checkedCount}/{placement.quantity}
                              </span>

                              {quickSource && quickSource.deckId !== placement.deckId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransfer(
                                      quickSource,
                                      placement,
                                      group.name,
                                      group.imageUri,
                                    )
                                  }
                                  className="paper-btn paper-btn-crimson rounded-[2px] px-2.5 py-1 text-[10px] font-bold"
                                >
                                  Move from {quickSource.deckName}
                                </button>
                              )}

                              {!quickSource && hasCopy && needers.length === 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransfer(
                                      placement,
                                      needers[0],
                                      group.name,
                                      group.imageUri,
                                    )
                                  }
                                  className="paper-btn rounded-[2px] px-2.5 py-1 text-[10px] font-bold"
                                >
                                  Send → {needers[0].deckName}
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
