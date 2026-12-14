import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  ClipboardCheck,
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
  onShelveDeck: (deck: Deck) => void
  onOpenCannibalize: (deck: Deck) => void
  onOpenSharedTab: () => void
}

function formatStampDate(iso: string): string {
  const date = new Date(iso)
  const day = date.getDate()
  const month = date.toLocaleString('en-US', { month: 'short' }).toUpperCase()
  const year = date.getFullYear()
  return `${day} ${month} ${year}`
}

export function DeckGrid({
  decks,
  onOpenDeck,
  onCreateEmptyDeck,
  onOpenImportModal,
  onShelveDeck,
  onOpenCannibalize,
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
      {/* Masthead Folio Title & Cut-Out Actions */}
      <div className="flex flex-col gap-4 border-b-2 border-[#241C14] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-typewriter text-[11px] uppercase tracking-[0.18em] text-[#6B5A48]">
            Registry of Physical Grimoires
          </p>
          <h1 className="font-display mt-0.5 text-4xl tracking-tight text-[#241C14] sm:text-5xl">
            Deck Folio
          </h1>
          <p className="mt-1 font-serif text-base text-[#6B5A48]">
            Tally sleeved lists without misclicks and cannibalize staples between decks without
            buying duplicates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            id="import-decklist-btn"
            type="button"
            onClick={onOpenImportModal}
            className="paper-btn paper-btn-crimson inline-flex items-center gap-2 rounded-[3px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            <FilePlus2 className="h-4 w-4" />
            Paste Decklist
          </button>
          <button
            id="new-empty-deck-btn"
            type="button"
            onClick={onCreateEmptyDeck}
            className="paper-btn inline-flex items-center gap-1.5 rounded-[3px] px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider"
          >
            <Plus className="h-4 w-4" />
            Blank Folio
          </button>
        </div>
      </div>

      {/* Filters & Ruled Search Line */}
      {decks.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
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
                className={`paper-btn rounded-[2px] px-3 py-1.5 text-xs font-bold ${
                  statusFilter === key
                    ? key === 'inactive'
                      ? 'bg-[#1D3E6E] text-[#F5EEDB] border-[#1D3E6E]'
                      : 'bg-[#241C14] text-[#F5EEDB]'
                    : 'paper-btn-manila text-[#241C14]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A48]" />
            <input
              id="deck-grid-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter decks or commanders..."
              className="ruled-input w-full py-1.5 pl-7 pr-2 text-xs placeholder-[#6B5A48]"
            />
          </div>
        </div>
      )}

      {/* Empty State */}
      {decks.length === 0 ? (
        <div className="vellum-sheet relative mx-auto max-w-xl rounded-[3px] px-6 py-14 text-center">
          <div
            aria-hidden="true"
            className="tape-strip absolute left-1/2 top-0 h-5 w-24 -translate-x-1/2 -translate-y-2.5 -rotate-1"
          />
          <div className="wax-seal mx-auto flex h-12 w-12 items-center justify-center rounded-full">
            <Sparkles className="h-5 w-5 text-[#F5EEDB]" />
          </div>
          <h2 className="font-display mt-4 text-3xl text-[#241C14]">Your Folio Is Blank</h2>
          <p className="mx-auto mt-2 max-w-md font-serif text-base text-[#6B5A48]">
            Paste a Commander list from Moxfield, Archidekt, or MTGO to fetch exact printings from
            Scryfall and open your physical deck ledger.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenImportModal}
              className="paper-btn paper-btn-crimson inline-flex items-center gap-2 rounded-[3px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
            >
              <FilePlus2 className="h-4 w-4" />
              Import Decklist
            </button>
            <button
              type="button"
              onClick={onCreateEmptyDeck}
              className="paper-btn inline-flex items-center gap-2 rounded-[3px] px-4 py-2.5 text-xs font-bold uppercase tracking-wider"
            >
              <Plus className="h-4 w-4" />
              Start Blank Folio
            </button>
          </div>
        </div>
      ) : filteredDecks.length === 0 ? (
        <div className="manila-sheet rounded-[3px] px-6 py-10 text-center font-serif text-base text-[#6B5A48]">
          No folios match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDecks.map((deck, idx) => {
            const isInactive = deck.status === 'inactive'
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

            const tapeAngle = idx % 2 === 0 ? '-rotate-2' : 'rotate-2'

            return (
              <article
                key={deck.id}
                className={`group relative flex flex-col rounded-[3px] pt-1 transition-transform ${
                  isInactive ? 'blueprint-card text-[#1D3E6E]' : 'vellum-sheet text-[#241C14]'
                }`}
              >
                {/* Masking Tape Holding Dossier Card to Parchment */}
                <div
                  aria-hidden="true"
                  className={`tape-strip pointer-events-none absolute left-1/2 top-0 z-20 h-4 w-20 -translate-x-1/2 -translate-y-2 ${tapeAngle}`}
                />

                {/* Top Status Stamp / Wax Seal */}
                {isInactive ? (
                  <div className="flex items-center justify-between border-b border-dashed border-[#1D3E6E]/40 px-4 py-2">
                    <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.14em] text-[#1D3E6E]">
                      BLUEPRINT INDEX · SHELVED
                    </span>
                    <span className="rubber-stamp-cobalt px-2 py-0.5 text-[10px]">INACTIVE</span>
                  </div>
                ) : (
                  <div
                    aria-label="Active deck"
                    className="wax-seal absolute -right-2.5 -top-2.5 z-20 flex h-12 w-12 flex-col items-center justify-center rounded-full text-[9px] leading-tight -rotate-6"
                  >
                    <span>ACTIVE</span>
                  </div>
                )}

                {/* Commander Cover Art Framed with Photo-Mount Corners */}
                <div className="px-4 pt-4">
                  <button
                    type="button"
                    onClick={() => onOpenDeck(deck.id, 'list')}
                    className="photo-mount-wrap block h-40 w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF] text-left focus:outline-none"
                  >
                    <span className="photo-corner photo-corner-tl" />
                    <span className="photo-corner photo-corner-tr" />
                    <span className="photo-corner photo-corner-bl" />
                    <span className="photo-corner photo-corner-br" />

                    {coverCards.length === 2 ? (
                      <div className="grid h-full w-full grid-cols-2">
                        {coverCards.map((c) => (
                          <CardImage
                            key={c.id}
                            src={c.imageUri}
                            alt={c.name}
                            className={`h-full w-full object-cover object-[50%_18%] transition-transform duration-300 group-hover:scale-[1.03] ${
                              isInactive ? 'sepia-[0.28] contrast-[0.95]' : ''
                            }`}
                          />
                        ))}
                      </div>
                    ) : coverCards[0] ? (
                      <CardImage
                        src={coverCards[0].imageUri}
                        alt={coverCards[0].name}
                        className={`h-full w-full object-cover object-[50%_18%] transition-transform duration-300 group-hover:scale-[1.03] ${
                          isInactive ? 'sepia-[0.28] contrast-[0.95]' : ''
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-typewriter text-xs text-[#6B5A48]">
                        No commander art yet
                      </div>
                    )}
                  </button>
                </div>

                {/* Dossier Title & Archival Metadata */}
                <div className="flex flex-1 flex-col justify-between gap-3.5 px-4 pb-4 pt-3">
                  <div className="space-y-3">
                    <div>
                      <button
                        type="button"
                        onClick={() => onOpenDeck(deck.id, 'list')}
                        className="block w-full text-left focus:outline-none"
                      >
                        <h2
                          className={`font-display truncate text-2xl leading-tight ${
                            isInactive ? 'text-[#1D3E6E]' : 'text-[#241C14]'
                          }`}
                        >
                          {deck.name}
                        </h2>
                      </button>
                      <p
                        className={`truncate font-serif text-sm italic ${
                          isInactive ? 'text-[#1D3E6E]/80' : 'text-[#6B5A48]'
                        }`}
                      >
                        {commanders.length > 0
                          ? commanders.map((c) => c.name).join(' // ')
                          : 'Unassigned Commander'}
                      </p>
                    </div>

                    {/* Tilted Rubber-Stamped Stocktake Status & Card Count */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-dashed border-[#6B5A48]/45 py-2">
                      <span
                        className={`inline-block px-2 py-0.5 text-[10px] ${
                          isComplete
                            ? 'rubber-stamp-green'
                            : isInactive
                              ? 'rubber-stamp-cobalt'
                              : 'rubber-stamp-brown'
                        }`}
                      >
                        {isComplete && deck.lastStocktakedAt
                          ? `TALLIED ${formatStampDate(deck.lastStocktakedAt)}`
                          : `${checked}/${total} TALLIED`}
                      </span>

                      <span
                        className={`font-typewriter text-xs font-bold tabular-nums ${
                          isInactive ? 'text-[#1D3E6E]' : 'text-[#241C14]'
                        }`}
                      >
                        {total} CARDS · {pct}%
                      </span>
                    </div>

                    {/* Segmented Ink Bar */}
                    <div
                      className={`h-2 w-full overflow-hidden border p-[1px] ${
                        isInactive
                          ? 'border-[#1D3E6E] bg-[#F5EEDB]'
                          : 'border-[#241C14] bg-[#E6DAC3]'
                      }`}
                    >
                      <div
                        className={`h-full transition-all duration-300 ${
                          isComplete
                            ? 'bg-[#2D5A27]'
                            : isInactive
                              ? 'bg-[#1D3E6E]'
                              : 'bg-[#9B2226]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Shared Cards Ledger Slip */}
                    {sharedCardCount > 0 && (
                      <button
                        type="button"
                        onClick={onOpenSharedTab}
                        className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 font-typewriter text-[11px] font-bold transition-colors ${
                          isInactive
                            ? 'border-[#1D3E6E]/50 bg-[#F5EEDB]/85 text-[#1D3E6E] hover:bg-[#F5EEDB]'
                            : 'border-[#6B5A48]/60 bg-[#DFCFAF]/75 text-[#241C14] hover:bg-[#DFCFAF]'
                        }`}
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        <span className="tabular-nums">
                          {sharedCardCount} shared
                          {pullableMissingCount > 0 ? ` · ${pullableMissingCount} pullable` : ''}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Cut-Out Action Footer */}
                  {isInactive ? (
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        data-testid={`activate-cannibalize-${deck.id}`}
                        onClick={() => onOpenCannibalize(deck)}
                        className="paper-btn paper-btn-cobalt w-full rounded-[2px] px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider"
                      >
                        [ ACTIVATE &amp; CANNIBALIZE ]
                      </button>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenDeck(deck.id, 'stocktake')}
                          className="paper-btn flex-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          Stocktake
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDeck(deck.id, 'list')}
                          className="paper-btn paper-btn-manila flex-1 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                        >
                          Inspect List
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenDeck(deck.id, 'stocktake')}
                        className="paper-btn paper-btn-ink inline-flex flex-1 items-center justify-center gap-1.5 rounded-[2px] px-3 py-2 text-xs font-bold"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Stocktake
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenDeck(deck.id, 'list')}
                        className="paper-btn rounded-[2px] px-3 py-2 text-xs font-bold"
                      >
                        List
                      </button>
                      <button
                        type="button"
                        onClick={() => onShelveDeck(deck)}
                        title="Shelve deck as Inactive"
                        className="paper-btn paper-btn-manila rounded-[2px] px-2.5 py-2 text-xs font-bold text-[#6B5A48]"
                      >
                        Shelve
                      </button>
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
