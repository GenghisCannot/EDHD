import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FilePlus2,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react'
import { buildSharedLookupForDeck, getDeckCardCounts } from '../lib/sharedCards'
import type { Deck, DeckStatus } from '../types/deck'
import { CardImage } from './CardImage'

type DeckGridProps = {
  decks: Deck[]
  onOpenDeck: (deckId: string, initialMode?: 'list' | 'stocktake') => void
  onCreateEmptyDeck: () => void
  onOpenImportModal: () => void
  onToggleDeckStatus: (deck: Deck) => void
  onOpenSharedTab: () => void
}

function formatRelativeDate(iso: string | null): string {
  if (!iso) return 'Never stocktaked'
  const date = new Date(iso)
  const diffMs = Date.now() - date.getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Stocktaked just now'
  if (mins < 60) return `Stocktaked ${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Stocktaked ${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `Stocktaked ${days}d ago`
  return `Stocktaked ${date.toLocaleDateString()}`
}

export function DeckGrid({
  decks,
  onOpenDeck,
  onCreateEmptyDeck,
  onOpenImportModal,
  onToggleDeckStatus,
  onOpenSharedTab,
}: DeckGridProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | DeckStatus>('all')
  const [search, setSearch] = useState('')

  const counts = useMemo(() => {
    const active = decks.filter((d) => d.status === 'active').length
    const inactive = decks.length - active
    return { all: decks.length, active, inactive }
  }, [decks])

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return decks.filter((deck) => {
      if (statusFilter !== 'all' && deck.status !== statusFilter) return false
      if (!q) return true
      if (deck.name.toLowerCase().includes(q)) return true
      const commanders = deck.cards.filter((c) => deck.commanderIds.includes(c.id))
      return commanders.some((c) => c.name.toLowerCase().includes(q))
    })
  }, [decks, statusFilter, search])

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl tracking-tight text-[#ece9e2] sm:text-4xl">
            Commander Decks
          </h1>
          <p className="mt-1 text-sm text-[#9e9a90]">
            Track physical lists, stocktake without misclicks, and move shared staples cleanly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            id="import-decklist-btn"
            type="button"
            onClick={onOpenImportModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#d99a3c] px-4 py-2.5 text-sm font-semibold text-[#111214] transition-colors hover:bg-[#eab762]"
          >
            <FilePlus2 className="h-4 w-4" />
            Paste Decklist
          </button>
          <button
            id="new-empty-deck-btn"
            type="button"
            onClick={onCreateEmptyDeck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#181a1e] px-3.5 py-2.5 text-sm font-medium text-[#ece9e2] transition-colors hover:bg-[#22252b]"
          >
            <Plus className="h-4 w-4 text-[#9e9a90]" />
            Blank Deck
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      {decks.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex w-fit items-center gap-1 rounded-lg border border-white/[0.08] bg-[#181a1e] p-1">
            {(
              [
                ['all', `All (${counts.all})`],
                ['active', `Active (${counts.active})`],
                ['inactive', `Inactive (${counts.inactive})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium tabular-nums transition-colors ${
                  statusFilter === key
                    ? 'bg-[#262a31] text-[#ece9e2]'
                    : 'text-[#9e9a90] hover:text-[#ece9e2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6c6962]" />
            <input
              id="deck-grid-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter decks or commanders…"
              className="w-full rounded-lg border border-white/[0.08] bg-[#181a1e] py-2 pl-9 pr-3 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* Empty State */}
      {decks.length === 0 ? (
        <div className="card-surface rounded-2xl px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-400">
            <Sparkles className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#ece9e2]">No decks yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#9e9a90]">
            Paste a Commander list from Moxfield, Archidekt, or MTGO to pull printings from
            Scryfall and start tracking physical copies across your decks.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenImportModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#d99a3c] px-4 py-2.5 text-sm font-semibold text-[#111214] transition-colors hover:bg-[#eab762]"
            >
              <FilePlus2 className="h-4 w-4" />
              Import Decklist
            </button>
            <button
              type="button"
              onClick={onCreateEmptyDeck}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.1] bg-[#202329] px-4 py-2.5 text-sm font-medium text-[#ece9e2] transition-colors hover:bg-[#272b33]"
            >
              <Plus className="h-4 w-4" />
              Start Blank Deck
            </button>
          </div>
        </div>
      ) : filteredDecks.length === 0 ? (
        <div className="card-surface rounded-xl px-6 py-10 text-center text-sm text-[#9e9a90]">
          No decks match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDecks.map((deck) => {
            const commanders = deck.cards.filter((c) => deck.commanderIds.includes(c.id))
            const coverCards =
              commanders.length > 0 ? commanders.slice(0, 2) : deck.cards.slice(0, 1)
            const { total, checked, missing } = getDeckCardCounts(deck)
            const pct = total > 0 ? Math.round((checked / total) * 100) : 0
            const isComplete = total > 0 && missing === 0

            const sharedLookup = buildSharedLookupForDeck(decks, deck.id)
            let sharedCardCount = 0
            let pullableMissingCount = 0
            for (const card of deck.cards) {
              if (card.isBasicLand) continue
              const others = sharedLookup.get(card.oracleId)
              if (others && others.length > 0) {
                sharedCardCount++
                if (card.checkedCount < card.quantity && others.some((o) => o.checkedCount > 0)) {
                  pullableMissingCount++
                }
              }
            }

            return (
              <article
                key={deck.id}
                className="card-surface group flex flex-col overflow-hidden rounded-2xl transition-colors hover:border-white/[0.16]"
              >
                {/* Commander Art Cover */}
                <button
                  type="button"
                  onClick={() => onOpenDeck(deck.id, 'list')}
                  className="relative h-40 w-full overflow-hidden bg-[#14161a] text-left focus:outline-none"
                >
                  {coverCards.length === 2 ? (
                    <div className="grid h-full w-full grid-cols-2">
                      {coverCards.map((c) => (
                        <CardImage
                          key={c.id}
                          src={c.imageUri}
                          alt={c.name}
                          className="h-full w-full object-cover object-[50%_18%] transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ))}
                    </div>
                  ) : coverCards[0] ? (
                    <CardImage
                      src={coverCards[0].imageUri}
                      alt={coverCards[0].name}
                      className="h-full w-full object-cover object-[50%_18%] transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[#6c6962]">
                      No commander art yet
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#181a1e] via-[#181a1e]/45 to-transparent" />

                  {/* Status Pill */}
                  <div className="absolute right-3 top-3 flex items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md ${
                        deck.status === 'active'
                          ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                          : 'bg-[#14161a]/85 text-[#9e9a90] border border-white/[0.12]'
                      }`}
                    >
                      {deck.status === 'active' ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {/* Title overlaid cleanly on dark gradient bottom */}
                  <div className="absolute inset-x-0 bottom-0 px-4 pb-3">
                    <h2 className="truncate text-lg font-semibold tracking-tight text-[#ece9e2]">
                      {deck.name}
                    </h2>
                    <p className="truncate text-xs text-[#c3bfb6]">
                      {commanders.length > 0
                        ? commanders.map((c) => c.name).join(' // ')
                        : 'No commander assigned'}
                    </p>
                  </div>
                </button>

                {/* Deck Metrics & Quick Actions */}
                <div className="flex flex-1 flex-col justify-between gap-3.5 px-4 pb-4 pt-3">
                  <div className="space-y-2.5">
                    {/* Stocktake Progress Bar */}
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-medium text-[#d4d0c7]">
                          {isComplete ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <ClipboardCheck className="h-3.5 w-3.5 text-amber-400" />
                          )}
                          <span className="tabular-nums">
                            {checked} / {total} checked
                          </span>
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-[#9e9a90]">
                          {pct}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isComplete ? 'bg-emerald-500' : 'bg-[#d99a3c]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    {/* Metadata Row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9e9a90]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 text-[#6c6962]" />
                        {formatRelativeDate(deck.lastStocktakedAt)}
                      </span>
                      {sharedCardCount > 0 && (
                        <button
                          type="button"
                          onClick={onOpenSharedTab}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-2 py-0.5 font-medium text-amber-300 transition-colors hover:bg-amber-500/20"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          <span className="tabular-nums">
                            {sharedCardCount} shared
                            {pullableMissingCount > 0 ? ` · ${pullableMissingCount} to pull` : ''}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="flex items-center gap-2 border-t border-white/[0.07] pt-3">
                    <button
                      type="button"
                      onClick={() => onOpenDeck(deck.id, 'stocktake')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#252930] px-3 py-2 text-xs font-semibold text-[#ece9e2] transition-colors hover:bg-[#2f343d]"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5 text-amber-400" />
                      Stocktake
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDeck(deck.id, 'list')}
                      className="rounded-lg border border-white/[0.08] px-3 py-2 text-xs font-medium text-[#d4d0c7] transition-colors hover:bg-white/[0.05] hover:text-white"
                    >
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleDeckStatus(deck)}
                      title={deck.status === 'active' ? 'Mark deck inactive' : 'Mark deck active'}
                      className="rounded-lg border border-white/[0.08] px-2.5 py-2 text-xs font-medium text-[#9e9a90] transition-colors hover:bg-white/[0.05] hover:text-[#ece9e2]"
                    >
                      {deck.status === 'active' ? 'Shelve' : 'Activate'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
