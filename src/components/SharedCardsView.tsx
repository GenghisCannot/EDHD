import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  PackageCheck,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  buildPrepPullList,
  buildSharedCardGroups,
  type PrepPullItem,
  type SharedCardPlacement,
} from '../lib/sharedCards'
import type { Deck } from '../types/deck'
import { CardImage } from './CardImage'

type SharedCardsViewProps = {
  decks: Deck[]
  onTransferCopy: (params: {
    fromDeckId: string
    fromCardId: string
    toDeckId: string
    toCardId: string
  }) => boolean
  onOpenDeck: (deckId: string) => void
  onShowToast: (
    message: string,
    options?: { onUndo?: () => void; thumbnailUri?: string; cardName?: string },
  ) => void
}

type SharedSubTab = 'prep' | 'all'

export function SharedCardsView({
  decks,
  onTransferCopy,
  onOpenDeck,
  onShowToast,
}: SharedCardsViewProps) {
  const [subTab, setSubTab] = useState<SharedSubTab>('prep')
  const [activeOnly, setActiveOnly] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedTargetDeckId, setSelectedTargetDeckId] = useState<string>(
    () => decks.find((d) => d.status === 'active')?.id ?? decks[0]?.id ?? '',
  )

  const effectiveTargetDeckId = useMemo(() => {
    if (decks.some((d) => d.id === selectedTargetDeckId)) return selectedTargetDeckId
    return decks.find((d) => d.status === 'active')?.id ?? decks[0]?.id ?? ''
  }, [decks, selectedTargetDeckId])

  const targetDeck = useMemo(
    () => decks.find((d) => d.id === effectiveTargetDeckId) ?? null,
    [decks, effectiveTargetDeckId],
  )

  const sharedGroups = useMemo(() => {
    const groups = buildSharedCardGroups(decks, { activeOnly })
    const q = search.trim().toLowerCase()
    if (!q) return groups
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.placements.some((p) => p.deckName.toLowerCase().includes(q)),
    )
  }, [decks, activeOnly, search])

  const pullList = useMemo(() => {
    if (!effectiveTargetDeckId) return []
    return buildPrepPullList(decks, effectiveTargetDeckId)
  }, [decks, effectiveTargetDeckId])

  const pullBySourceDeck = useMemo(() => {
    const map = new Map<
      string,
      { sourceDeckId: string; sourceDeckName: string; sourceStatus: string; items: PrepPullItem[] }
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
          items: [item],
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => {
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
      <div className="flex flex-col gap-4 border-b-2 border-[#241C14] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-typewriter text-[11px] uppercase tracking-[0.18em] text-[#6B5A48]">
            Cross-Folio Staple Exchange
          </p>
          <h1 className="font-display mt-0.5 text-4xl tracking-tight text-[#241C14] sm:text-5xl">
            Shared Cards &amp; Swaps
          </h1>
          <p className="mt-1 font-serif text-base text-[#6B5A48]">
            Track physical staples across decks by Oracle ID so you never buy duplicate copies.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-1.5">
          <button
            id="shared-subtab-prep"
            type="button"
            onClick={() => setSubTab('prep')}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-bold ${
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
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-bold ${
              subTab === 'all'
                ? 'bg-[#241C14] text-[#F5EEDB]'
                : 'paper-btn-manila text-[#241C14]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            All Shared ({sharedGroups.length})
          </button>
        </div>
      </div>

      {decks.length < 2 ? (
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
                Deck to Prep for Game Night
              </label>
              <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                Pulls missing cards from your other folios (shelved inactive decks listed first).
              </p>
            </div>
            <select
              id="prep-target-deck-select"
              value={effectiveTargetDeckId}
              onChange={(e) => setSelectedTargetDeckId(e.target.value)}
              className="rounded-[2px] border-[1.5px] border-[#241C14] bg-[#DFCFAF] px-3 py-2 font-typewriter text-xs font-bold text-[#241C14] focus:outline-none sm:min-w-[260px]"
            >
              {decks.map((d) => (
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
                aren&apos;t checked in inside another deck yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pullBySourceDeck.map((group) => (
                <section
                  key={group.sourceDeckId}
                  className={
                    group.sourceStatus === 'inactive'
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
                          group.sourceStatus === 'inactive'
                            ? 'rubber-stamp-cobalt'
                            : 'rubber-stamp-crimson'
                        }`}
                      >
                        {group.sourceStatus}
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
                              <p className="truncate font-serif text-base font-semibold text-[#241C14]">
                                {item.cardName}
                              </p>
                              <p className="font-typewriter text-[11px] text-[#6B5A48]">
                                <span className="uppercase">
                                  {primarySource.setCode} #{primarySource.collectorNumber}
                                </span>{' '}
                                · {primarySource.availableCount} held in {primarySource.deckName}
                              </p>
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="relative w-full sm:w-80">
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

            <label className="inline-flex cursor-pointer items-center gap-2 font-typewriter text-xs font-bold text-[#241C14]">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="h-4 w-4 accent-[#9B2226]"
              />
              Active folios only
            </label>
          </div>

          {sharedGroups.length === 0 ? (
            <div className="vellum-sheet rounded-[3px] px-6 py-12 text-center font-serif text-base text-[#6B5A48]">
              No shared non-basic cards found across your folios.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {sharedGroups.map((group) => {
                const holders = group.placements.filter((p) => p.checkedCount > 0)
                const needers = group.placements.filter((p) => p.checkedCount < p.quantity)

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
                          <h3 className="truncate font-serif text-lg font-semibold text-[#241C14]">
                            {group.name}
                          </h3>
                          <span className="shrink-0 rounded-[2px] border border-[#241C14]/50 bg-[#DFCFAF] px-2 py-0.5 font-typewriter text-[11px] font-bold tabular-nums text-[#241C14]">
                            {group.totalCheckedIn}/{group.totalNeeded} copies
                          </span>
                        </div>
                        <p className="truncate font-serif text-xs italic text-[#6B5A48]">
                          {group.typeLine}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-dashed border-[#6B5A48]/40 pt-2.5">
                      {group.placements.map((placement) => {
                        const hasCopy = placement.checkedCount > 0
                        const needsCopy = placement.checkedCount < placement.quantity
                        const quickSource = needsCopy ? holders[0] : null

                        return (
                          <div
                            key={`${placement.deckId}:${placement.cardId}`}
                            className="flex items-center justify-between gap-2 rounded-[2px] border border-[#6B5A48]/35 bg-[#E6DAC3]/60 px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDeck(placement.deckId)}
                              className="min-w-0 text-left hover:underline"
                            >
                              <span className="block truncate font-serif text-sm font-semibold text-[#241C14]">
                                {placement.deckName}
                              </span>
                              <span className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                                {placement.deckStatus} · {placement.setCode}
                              </span>
                            </button>

                            <div className="flex shrink-0 items-center gap-2">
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
