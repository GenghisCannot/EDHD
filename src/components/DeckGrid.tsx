import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeftRight,
  Backpack,
  BookMarked,
  ClipboardCheck,
  FilePlus2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  buildGameNightPlan,
  getDeckReadiness,
} from '../lib/sharedCards'
import type { Deck, DeckStatus } from '../types/deck'
import { CardImage } from './CardImage'

type DeckGridFilter = 'all' | 'tonight' | DeckStatus

type DeckGridProps = {
  decks: Deck[]
  onOpenDeck: (deckId: string, initialMode?: 'list' | 'stocktake') => void
  onCreateEmptyDeck: () => void
  onOpenImportModal: () => void
  onShelveDeck: (deck: Deck) => void
  onOpenCannibalize: (deck: Deck) => void
  onTogglePlayTonight: (deck: Deck) => void
  onOpenGameNightDrawer: () => void
  onReclaimAllForDeck: (deck: Deck) => void
  onOpenSharedTab: (subTab?: 'prep' | 'all' | 'binder') => void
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
  onTogglePlayTonight,
  onOpenGameNightDrawer,
  onReclaimAllForDeck,
  onOpenSharedTab,
}: DeckGridProps) {
  const [statusFilter, setStatusFilter] = useState<DeckGridFilter>('all')
  const [search, setSearch] = useState('')

  const playableDecks = useMemo(() => decks.filter((d) => !d.isBinder), [decks])
  const binderDeck = useMemo(() => decks.find((d) => d.isBinder) ?? null, [decks])
  const binderCardCount = useMemo(
    () => (binderDeck ? binderDeck.cards.reduce((sum, c) => sum + c.checkedCount, 0) : 0),
    [binderDeck],
  )

  const gameNightPlan = useMemo(() => buildGameNightPlan(decks), [decks])

  const counts = useMemo(() => {
    const active = playableDecks.filter((d) => d.status === 'active').length
    const inactive = playableDecks.length - active
    const tonight = playableDecks.filter((d) => d.playTonight).length
    return { all: playableDecks.length, active, inactive, tonight }
  }, [playableDecks])

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return playableDecks.filter((deck) => {
      if (statusFilter === 'tonight' && !deck.playTonight) return false
      if ((statusFilter === 'active' || statusFilter === 'inactive') && deck.status !== statusFilter) {
        return false
      }
      if (!q) return true
      if (deck.name.toLowerCase().includes(q)) return true
      if (deck.sleeveColor?.toLowerCase().includes(q)) return true
      const commanders = deck.cards.filter((c) => deck.commanderIds.includes(c.id))
      return commanders.some((c) => c.name.toLowerCase().includes(q))
    })
  }, [playableDecks, statusFilter, search])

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
            Tally sleeved lists, nominate tonight&apos;s bag, and track borrowed staples so you
            never bring an incomplete deck.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="open-game-night-btn"
            type="button"
            onClick={onOpenGameNightDrawer}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[3px] px-3.5 py-2.5 text-xs font-bold uppercase tracking-wider ${
              counts.tonight > 0 ? 'paper-btn-botanical' : 'paper-btn-manila'
            }`}
          >
            <Backpack className="h-4 w-4" />
            <span>Game Night ({counts.tonight})</span>
            {gameNightPlan.conflicts.length > 0 && (
              <span className="rounded-[2px] bg-[#9B2226] px-1.5 py-0.2 text-[10px] text-[#F5EEDB]">
                {gameNightPlan.conflicts.length}!
              </span>
            )}
          </button>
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

      {/* Game Night Roster Summary Strip (when decks are nominated) */}
      {counts.tonight > 0 && (
        <div className="manila-sheet flex flex-col gap-3 rounded-[3px] border-dashed px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Backpack className="h-4 w-4 shrink-0 text-[#2D5A27]" />
            <span className="font-typewriter font-bold text-[#241C14]">
              TONIGHT&apos;S BAG: {counts.tonight} DECK{counts.tonight === 1 ? '' : 'S'}
            </span>
            {gameNightPlan.totalPullCount > 0 && (
              <span className="rounded-[2px] border border-[#241C14] bg-[#F5EEDB] px-2 py-0.5 font-typewriter text-[10px] font-bold text-[#241C14]">
                {gameNightPlan.totalPullCount} pull
                {gameNightPlan.totalPullCount === 1 ? '' : 's'} ready across{' '}
                {gameNightPlan.pullsBySourceBox.length} box
                {gameNightPlan.pullsBySourceBox.length === 1 ? '' : 'es'}
              </span>
            )}
            {gameNightPlan.conflicts.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[2px] border border-[#9B2226] bg-[#9B2226] px-2 py-0.5 font-typewriter text-[10px] font-bold text-[#F5EEDB]">
                <AlertTriangle className="h-3 w-3" />
                {gameNightPlan.conflicts.length} conflict
                {gameNightPlan.conflicts.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenGameNightDrawer}
            className="paper-btn paper-btn-crimson shrink-0 rounded-[2px] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
          >
            Open Pull Manifest
          </button>
        </div>
      )}

      {/* Filters, Binder Pill & Ruled Search Line */}
      {playableDecks.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', `All (${counts.all})`],
                ['tonight', `Game Night (${counts.tonight})`],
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
                      ? 'border-[#1D3E6E] bg-[#1D3E6E] text-[#F5EEDB]'
                      : key === 'tonight'
                        ? 'border-[#241C14] bg-[#2D5A27] text-[#F5EEDB]'
                        : 'bg-[#241C14] text-[#F5EEDB]'
                    : 'paper-btn-manila text-[#241C14]'
                }`}
              >
                {label}
              </button>
            ))}

            {binderCardCount > 0 && (
              <button
                type="button"
                onClick={() => onOpenSharedTab('binder')}
                className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] border-[#2D5A27] px-2.5 py-1.5 text-xs font-bold text-[#2D5A27]"
              >
                <BookMarked className="h-3.5 w-3.5" />
                Binder ({binderCardCount})
              </button>
            )}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-1 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B5A48]" />
            <input
              id="deck-grid-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter decks, commanders, sleeves..."
              className="ruled-input w-full py-1.5 pl-7 pr-2 text-xs placeholder-[#6B5A48]"
            />
          </div>
        </div>
      )}

      {/* Empty State */}
      {playableDecks.length === 0 ? (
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
            const isTonight = Boolean(deck.playTonight)
            const commanders = deck.cards.filter((c) => deck.commanderIds.includes(c.id))
            const coverCards =
              commanders.length > 0 ? commanders.slice(0, 2) : deck.cards.slice(0, 1)
            const readiness = getDeckReadiness(deck, decks)
            const { total, checked, missing, isPlayReady } = readiness
            const pct = total > 0 ? Math.round((checked / total) * 100) : 0
            const tapeAngle = idx % 2 === 0 ? '-rotate-2' : 'rotate-2'

            return (
              <article
                key={deck.id}
                data-deck-card={deck.id}
                className={`group relative flex flex-col rounded-[3px] pt-1 transition-transform ${
                  isInactive ? 'blueprint-card text-[#1D3E6E]' : 'vellum-sheet text-[#241C14]'
                } ${isTonight ? 'ring-2 ring-[#2D5A27]' : ''}`}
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
                      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                        <p
                          className={`truncate font-serif text-sm italic ${
                            isInactive ? 'text-[#1D3E6E]/80' : 'text-[#6B5A48]'
                          }`}
                        >
                          {commanders.length > 0
                            ? commanders.map((c) => c.name).join(' // ')
                            : 'Unassigned Commander'}
                        </p>
                        {deck.sleeveColor && (
                          <span className="rounded-[2px] border border-[#6B5A48]/45 bg-[#E6DAC3]/80 px-1.5 py-0.2 font-typewriter text-[9px] font-bold text-[#241C14]">
                            {deck.sleeveColor}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Play-Ready Gate Stamp vs NOT READY Crimson Stamp */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-y border-dashed border-[#6B5A48]/45 py-2">
                      {!isInactive ? (
                        isPlayReady ? (
                          <span className="rubber-stamp-green inline-block px-2 py-0.5 text-[10px]">
                            PLAY READY ✓
                            {deck.lastStocktakedAt
                              ? ` · ${formatStampDate(deck.lastStocktakedAt)}`
                              : ''}
                          </span>
                        ) : (
                          <span
                            data-testid={`not-ready-stamp-${deck.id}`}
                            className="rubber-stamp-crimson inline-block px-2 py-0.5 text-[10px]"
                          >
                            NOT READY · MISSING {missing}
                          </span>
                        )
                      ) : (
                        <span
                          className={`inline-block px-2 py-0.5 text-[10px] ${
                            isPlayReady ? 'rubber-stamp-green' : 'rubber-stamp-cobalt'
                          }`}
                        >
                          {isPlayReady && deck.lastStocktakedAt
                            ? `TALLIED ${formatStampDate(deck.lastStocktakedAt)}`
                            : `${checked}/${total} TALLIED`}
                        </span>
                      )}

                      <span
                        className={`font-typewriter text-xs font-bold tabular-nums ${
                          isInactive ? 'text-[#1D3E6E]' : 'text-[#241C14]'
                        }`}
                      >
                        {checked}/{total} · {pct}%
                      </span>
                    </div>

                    {/* Stale Tally Warning */}
                    {readiness.isListEditedSinceTally && (
                      <div className="rounded-[2px] border border-[#9B2226]/45 bg-[#DFCFAF]/75 px-2 py-1 font-typewriter text-[10px] font-bold uppercase text-[#9B2226]">
                        LIST EDITED SINCE LAST TALLY
                      </div>
                    )}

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
                          isPlayReady
                            ? 'bg-[#2D5A27]'
                            : isInactive
                              ? 'bg-[#1D3E6E]'
                              : 'bg-[#9B2226]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Loan Provenance Slip: Where missing cards currently live + 1-Click Reclaim */}
                    {readiness.reclaimableItems.length > 0 && (
                      <div className="rounded-[2px] border border-dashed border-[#9B2226]/65 bg-[#E6DAC3]/75 p-2.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-typewriter text-[10px] font-bold uppercase text-[#9B2226]">
                            Lent Out / Held Elsewhere
                          </span>
                          <button
                            type="button"
                            data-testid={`reclaim-all-${deck.id}`}
                            onClick={() => onReclaimAllForDeck(deck)}
                            className="paper-btn paper-btn-crimson inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-[10px] font-bold"
                          >
                            <RotateCcw className="h-2.5 w-2.5" />
                            Reclaim ({readiness.reclaimableItems.length})
                          </button>
                        </div>
                        <ul className="mt-1.5 space-y-0.5 font-serif text-xs text-[#241C14]">
                          {readiness.reclaimableItems.slice(0, 3).map((item) => (
                            <li key={item.card.id} className="truncate">
                              <strong>{item.card.name}</strong> → in{' '}
                              <span className="font-typewriter text-[10px] font-bold text-[#9B2226]">
                                {item.bestSource?.deckName}
                              </span>
                            </li>
                          ))}
                          {readiness.reclaimableItems.length > 3 && (
                            <li className="font-typewriter text-[10px] text-[#6B5A48]">
                              +{readiness.reclaimableItems.length - 3} more…
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Cut-Out Action Footer */}
                  <div className="space-y-2 pt-1">
                    {/* Game Night Bag Nomination Toggle */}
                    <button
                      type="button"
                      data-testid={`toggle-game-night-${deck.id}`}
                      onClick={() => onTogglePlayTonight(deck)}
                      className={`paper-btn inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider ${
                        isTonight ? 'paper-btn-botanical' : 'paper-btn-manila text-[#241C14]'
                      }`}
                    >
                      <Backpack className="h-3.5 w-3.5" />
                      {isTonight ? "In Tonight's Bag ✓" : '+ Nominate for Game Night'}
                    </button>

                    {isInactive ? (
                      <>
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
                      </>
                    ) : (
                      <div className="flex items-center gap-2">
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
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Quiet link to Shared / Binder when decks exist */}
      {playableDecks.length >= 2 && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => onOpenSharedTab('all')}
            className="inline-flex items-center gap-1.5 font-typewriter text-xs font-bold text-[#6B5A48] underline hover:text-[#241C14]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Inspect all shared staples &amp; savings across folios
          </button>
        </div>
      )}
    </div>
  )
}
