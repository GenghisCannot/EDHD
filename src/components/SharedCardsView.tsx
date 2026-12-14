import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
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
  onShowToast: (message: string, onUndo?: () => void) => void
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

  // Group pull-list items by primary recommended source deck (inactive decks first)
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
  ) => {
    const ok = onTransferCopy({
      fromDeckId: from.deckId,
      fromCardId: from.cardId,
      toDeckId: to.deckId,
      toCardId: to.cardId,
    })
    if (ok) {
      onShowToast(`Moved ${cardName}: ${from.deckName} → ${to.deckName}`, () => {
        onTransferCopy({
          fromDeckId: to.deckId,
          fromCardId: to.cardId,
          toDeckId: from.deckId,
          toCardId: from.cardId,
        })
      })
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-[#ece9e2] sm:text-4xl">
            Shared Cards &amp; Swaps
          </h1>
          <p className="mt-1 text-sm text-[#9e9a90]">
            Track physical staples across decks by Oracle ID so you stop buying duplicates.
          </p>
        </div>

        <div className="inline-flex w-fit rounded-xl border border-white/[0.09] bg-[#181a1e] p-1">
          <button
            id="shared-subtab-prep"
            type="button"
            onClick={() => setSubTab('prep')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'prep'
                ? 'bg-[#d99a3c] text-[#111214]'
                : 'text-[#9e9a90] hover:text-[#ece9e2]'
            }`}
          >
            <PackageCheck className="h-3.5 w-3.5" />
            Prep Deck
          </button>
          <button
            id="shared-subtab-all"
            type="button"
            onClick={() => setSubTab('all')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'all'
                ? 'bg-[#282c34] text-[#ece9e2]'
                : 'text-[#9e9a90] hover:text-[#ece9e2]'
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            All Shared ({sharedGroups.length})
          </button>
        </div>
      </div>

      {decks.length < 2 ? (
        <div className="card-surface rounded-2xl px-6 py-12 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-amber-400" />
          <h2 className="mt-3 text-base font-semibold text-[#ece9e2]">
            Add at least two decks to track shared staples
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#9e9a90]">
            Once two or more decks share non-basic cards, EDHD automatically tracks which deck box
            physically holds each copy and generates game-night pull lists.
          </p>
        </div>
      ) : subTab === 'prep' ? (
        /* PREP DECK PULL-LIST VIEW */
        <div className="space-y-4">
          <div className="card-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <label
                htmlFor="prep-target-deck-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#9e9a90]"
              >
                Deck to Prep for Game Night
              </label>
              <p className="mt-0.5 text-xs text-[#6c6962]">
                Pulls missing cards from your other decks (inactive decks listed first).
              </p>
            </div>
            <select
              id="prep-target-deck-select"
              value={effectiveTargetDeckId}
              onChange={(e) => setSelectedTargetDeckId(e.target.value)}
              className="rounded-xl border border-white/[0.12] bg-[#131518] px-3.5 py-2.5 text-sm font-medium text-[#ece9e2] focus:border-amber-500/50 focus:outline-none sm:min-w-[260px]"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.status})
                </option>
              ))}
            </select>
          </div>

          {pullBySourceDeck.length === 0 ? (
            <div className="card-surface rounded-2xl px-6 py-12 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
              <h3 className="mt-3 text-base font-semibold text-[#ece9e2]">
                No swaps needed for {targetDeck?.name}
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#9e9a90]">
                Either every shared card is already checked into this deck, or the missing copies
                aren’t currently checked in inside another deck yet.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {pullBySourceDeck.map((group) => (
                <section
                  key={group.sourceDeckId}
                  className="card-surface overflow-hidden rounded-2xl"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[#ece9e2]">
                        Pull from {group.sourceDeckName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          group.sourceStatus === 'inactive'
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#d99a3c] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab762]"
                    >
                      Move All ({group.items.length})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="divide-y divide-white/[0.06]">
                    {group.items.map((item) => {
                      const primarySource = item.sources[0]
                      if (!primarySource || !targetDeck) return null
                      return (
                        <div
                          key={item.targetCardId}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="h-11 w-8 shrink-0 overflow-hidden rounded bg-[#111214]">
                              <CardImage src={item.imageUri} alt={item.cardName} compact />
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#ece9e2]">
                                {item.cardName}
                              </p>
                              <p className="text-[11px] text-[#9e9a90]">
                                <span className="font-mono uppercase">
                                  {primarySource.setCode} #{primarySource.collectorNumber}
                                </span>{' '}
                                · {primarySource.availableCount} available in{' '}
                                {primarySource.deckName}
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
                              )
                            }
                            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/22"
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6c6962]" />
              <input
                id="shared-cards-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shared card or deck name…"
                className="w-full rounded-xl border border-white/[0.09] bg-[#181a1e] py-2 pl-9 pr-3 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#c3bfb6]">
              <input
                type="checkbox"
                checked={activeOnly}
                onChange={(e) => setActiveOnly(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-[#14161a] accent-amber-500"
              />
              Active decks only
            </label>
          </div>

          {sharedGroups.length === 0 ? (
            <div className="card-surface rounded-2xl px-6 py-12 text-center text-sm text-[#9e9a90]">
              No shared non-basic cards found across your decks.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {sharedGroups.map((group) => {
                const holders = group.placements.filter((p) => p.checkedCount > 0)
                const needers = group.placements.filter((p) => p.checkedCount < p.quantity)

                return (
                  <article
                    key={group.oracleId}
                    className="card-surface flex flex-col justify-between gap-3 rounded-2xl p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg bg-[#111214]">
                        <CardImage src={group.imageUri} alt={group.name} compact />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="truncate text-sm font-semibold text-[#ece9e2]">
                            {group.name}
                          </h3>
                          <span className="shrink-0 rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#c3bfb6]">
                            {group.totalCheckedIn}/{group.totalNeeded} copies
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#9e9a90]">{group.typeLine}</p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {group.placements.map((placement) => {
                        const hasCopy = placement.checkedCount > 0
                        const needsCopy = placement.checkedCount < placement.quantity
                        const quickSource = needsCopy ? holders[0] : null

                        return (
                          <div
                            key={`${placement.deckId}:${placement.cardId}`}
                            className="flex items-center justify-between gap-2 rounded-xl bg-[#14161a] px-3 py-2 text-xs"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenDeck(placement.deckId)}
                              className="min-w-0 text-left hover:underline"
                            >
                              <span className="block truncate font-medium text-[#ece9e2]">
                                {placement.deckName}
                              </span>
                              <span className="text-[11px] text-[#6c6962]">
                                {placement.deckStatus} ·{' '}
                                <span className="font-mono uppercase">{placement.setCode}</span>
                              </span>
                            </button>

                            <div className="flex shrink-0 items-center gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  hasCopy
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-white/[0.06] text-[#9e9a90]'
                                }`}
                              >
                                {placement.checkedCount}/{placement.quantity}
                              </span>

                              {quickSource && quickSource.deckId !== placement.deckId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransfer(quickSource, placement, group.name)
                                  }
                                  className="rounded-lg bg-[#d99a3c] px-2.5 py-1 text-[11px] font-semibold text-[#111214] hover:bg-[#eab762]"
                                >
                                  Move from {quickSource.deckName}
                                </button>
                              )}

                              {!quickSource && hasCopy && needers.length === 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleTransfer(placement, needers[0], group.name)
                                  }
                                  className="rounded-lg border border-white/[0.12] bg-[#202329] px-2.5 py-1 text-[11px] font-medium text-[#d4d0c7] hover:bg-[#2a2e36]"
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
