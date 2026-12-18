import { useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  BookMarked,
  Check,
  X,
} from 'lucide-react'
import {
  buildGameNightPlan,
  formatUsd,
  getDeckReadiness,
} from '../lib/sharedCards'
import type { Deck } from '../types/deck'
import { CardImage } from './CardImage'

type GameNightDrawerProps = {
  decks: Deck[]
  onClose: () => void
  onTogglePlayTonight: (deck: Deck) => void
  onExecuteTransfers: (
    transfers: Array<{
      fromDeckId: string
      fromCardId: string
      toDeckId: string
      toCardId: string
    }>,
    label: string,
  ) => void
}

export function GameNightDrawer({
  decks,
  onClose,
  onTogglePlayTonight,
  onExecuteTransfers,
}: GameNightDrawerProps) {
  const plan = useMemo(() => buildGameNightPlan(decks), [decks])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const allTransfers = useMemo(
    () =>
      plan.pullsBySourceBox.flatMap((group) =>
        group.pulls.map((p) => ({
          fromDeckId: p.fromDeckId,
          fromCardId: p.fromCardId,
          toDeckId: p.toDeckId,
          toCardId: p.toCardId,
        })),
      ),
    [plan.pullsBySourceBox],
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Night Bag and Unified Pull Manifest"
      className="fixed inset-0 z-50 flex justify-end bg-[#241C14]/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        id="game-night-drawer"
        className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden border-l-2 border-[#241C14] bg-[#DFCFAF] text-[#241C14] shadow-[-8px_0_24px_rgba(36,28,20,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 z-20 h-4 w-28 -translate-x-1/2 -translate-y-1.5 -rotate-1"
        />

        {/* Header */}
        <div className="border-b-2 border-dashed border-[#241C14]/65 bg-[#F5EEDB] px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.18em] text-[#2D5A27]">
                GAME NIGHT DISPATCH · UNIFIED PULL MANIFEST
              </p>
              <h2 className="font-display mt-0.5 flex items-center gap-2 text-3xl leading-tight text-[#241C14]">
                <Backpack className="h-6 w-6 text-[#9B2226]" />
                Tonight&apos;s Bag ({plan.nominatedDecks.length})
              </h2>
              <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                Every deck not in Tonight&apos;s Bag becomes a safe donor box. Open each donor box
                once.
              </p>
            </div>
            <button
              id="close-game-night-drawer-btn"
              type="button"
              onClick={onClose}
              aria-label="Close Game Night Manifest"
              className="paper-btn rounded-[2px] p-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* 1. Tonight's Nominated Roster */}
          <section className="vellum-sheet rounded-[2px] p-4">
            <div className="flex items-center justify-between border-b border-dashed border-[#6B5A48]/50 pb-2">
              <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#241C14]">
                1. Nominated for Tonight ({plan.nominatedDecks.length})
              </h3>
              <span className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                Protected from raiding
              </span>
            </div>

            {plan.nominatedDecks.length === 0 ? (
              <p className="pt-3 font-serif text-sm italic text-[#6B5A48]">
                No decks nominated yet. Tap <strong>+ Game Night</strong> on any deck in your Deck
                Folio to pack tonight&apos;s bag.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {plan.nominatedDecks.map((deck) => {
                  const readiness = getDeckReadiness(deck, decks)
                  return (
                    <div
                      key={deck.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#241C14]/50 bg-[#E6DAC3]/55 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-serif text-base font-semibold text-[#241C14]">
                            {deck.name}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[9px] ${
                              readiness.isPlayReady
                                ? 'rubber-stamp-green'
                                : 'rubber-stamp-crimson'
                            }`}
                          >
                            {readiness.isPlayReady
                              ? 'PLAY READY ✓'
                              : `MISSING ${readiness.missing}`}
                          </span>
                        </div>
                        {deck.sleeveColor && (
                          <p className="font-typewriter text-[10px] text-[#6B5A48]">
                            Sleeves: {deck.sleeveColor}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onTogglePlayTonight(deck)}
                        className="paper-btn paper-btn-manila rounded-[2px] px-2.5 py-1 text-[10px] font-bold text-[#6B5A48]"
                      >
                        Bench Tonight
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* 2. Conflicts INSIDE Tonight's Bag */}
          {plan.conflicts.length > 0 && (
            <>
              <div className="border-t-2 border-dashed border-[#9B2226]/55" />
              <section className="rounded-[2px] border-[1.5px] border-[#9B2226] bg-[#F5EEDB] p-4 shadow-[2px_3px_0_#9B2226]">
                <div className="flex items-center justify-between border-b border-dashed border-[#9B2226]/40 pb-2">
                  <h3 className="flex items-center gap-1.5 font-typewriter text-xs font-bold uppercase tracking-wider text-[#9B2226]">
                    <AlertTriangle className="h-4 w-4" />
                    Roster Conflicts Inside Tonight&apos;s Bag ({plan.conflicts.length})
                  </h3>
                  <span className="font-typewriter text-[10px] text-[#6B5A48]">
                    Swap mid-night, proxy, or bench one
                  </span>
                </div>

                <div className="mt-2.5 divide-y divide-dashed divide-[#9B2226]/30">
                  {plan.conflicts.map((conflict) => {
                    const priceLabel = formatUsd(conflict.priceUsd)
                    return (
                      <div key={conflict.oracleId} className="py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                              <CardImage src={conflict.imageUri} alt={conflict.cardName} compact />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-serif text-sm font-semibold text-[#241C14]">
                                  {conflict.cardName}
                                </span>
                                {priceLabel && (
                                  <span className="rounded-[2px] border border-[#241C14]/40 bg-[#DFCFAF] px-1.5 py-0.2 font-typewriter text-[10px] font-bold text-[#241C14]">
                                    {priceLabel}
                                  </span>
                                )}
                              </div>
                              <p className="font-typewriter text-[11px] text-[#9B2226]">
                                Own {conflict.totalPhysicalOwned} physical ·{' '}
                                {conflict.totalNeededTonight} needed tonight across{' '}
                                {conflict.decksWanting.map((d) => d.deckName).join(' & ')}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5 pl-9">
                          {conflict.decksWanting.map((d) => {
                            const fullDeck = decks.find((x) => x.id === d.deckId)
                            if (!fullDeck) return null
                            return (
                              <button
                                key={d.deckId}
                                type="button"
                                onClick={() => onTogglePlayTonight(fullDeck)}
                                className="paper-btn paper-btn-manila rounded-[2px] px-2 py-0.5 text-[10px] font-bold"
                              >
                                Bench {d.deckName} ({d.checkedCount}/{d.quantity})
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            </>
          )}

          {/* 3. Unified Pull Manifest Grouped by Source Box */}
          <div className="border-t-2 border-dashed border-[#6B5A48]/60" />
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#241C14]">
                2. Unified Pull Manifest ({plan.totalPullCount} pulls across{' '}
                {plan.pullsBySourceBox.length} box{plan.pullsBySourceBox.length === 1 ? '' : 'es'})
              </h3>
            </div>

            {plan.pullsBySourceBox.length === 0 ? (
              <div className="vellum-sheet rounded-[2px] p-5 text-center">
                <span className="rubber-stamp-green inline-block px-3 py-1 text-xs">
                  NO DONOR PULLS NEEDED ✓
                </span>
                <p className="mt-2 font-serif text-sm text-[#6B5A48]">
                  Every pullable card from your benched decks and Staple Binder is already in
                  Tonight&apos;s Bag.
                </p>
              </div>
            ) : (
              plan.pullsBySourceBox.map((group) => (
                <div
                  key={group.sourceDeckId}
                  className={
                    group.isBinder
                      ? 'vellum-sheet overflow-hidden rounded-[2px] border-[#2D5A27]'
                      : group.sourceStatus === 'inactive'
                        ? 'blueprint-card overflow-hidden rounded-[2px]'
                        : 'vellum-sheet overflow-hidden rounded-[2px]'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#241C14]/45 bg-[#F5EEDB]/90 px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {group.isBinder && <BookMarked className="h-4 w-4 text-[#2D5A27]" />}
                      <span className="font-display text-xl text-[#241C14]">
                        Open {group.sourceDeckName}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[9px] ${
                          group.isBinder
                            ? 'rubber-stamp-green'
                            : group.sourceStatus === 'inactive'
                              ? 'rubber-stamp-cobalt'
                              : 'rubber-stamp-brown'
                        }`}
                      >
                        {group.isBinder
                          ? 'BINDER'
                          : group.sourceStatus === 'inactive'
                            ? 'SHELVED'
                            : 'RESERVE'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        onExecuteTransfers(
                          group.pulls.map((p) => ({
                            fromDeckId: p.fromDeckId,
                            fromCardId: p.fromCardId,
                            toDeckId: p.toDeckId,
                            toCardId: p.toCardId,
                          })),
                          `Pulled ${group.pulls.length} card${group.pulls.length === 1 ? '' : 's'} from ${group.sourceDeckName}`,
                        )
                      }
                      className="paper-btn paper-btn-crimson inline-flex items-center gap-1 rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
                    >
                      Pull All ({group.pulls.length})
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="divide-y divide-dashed divide-[#6B5A48]/40 bg-[#F5EEDB]/95">
                    {group.pulls.map((pull) => {
                      const priceLabel = formatUsd(pull.priceUsd)
                      return (
                        <div
                          key={`${pull.fromCardId}:${pull.toDeckId}:${pull.toCardId}`}
                          className="flex items-center justify-between gap-3 px-4 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                              <CardImage src={pull.imageUri} alt={pull.cardName} compact />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-serif text-sm font-semibold text-[#241C14]">
                                  {pull.cardName}
                                </span>
                                {priceLabel && (
                                  <span className="rounded-[2px] border border-[#241C14]/35 bg-[#DFCFAF] px-1 py-0.2 font-typewriter text-[10px] font-bold text-[#241C14]">
                                    {priceLabel}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-typewriter text-[10px] text-[#6B5A48]">
                                <span>
                                  → <strong className="text-[#241C14]">{pull.toDeckName}</strong>
                                </span>
                                <span>
                                  ({pull.fromSetCode.toUpperCase()} #{pull.fromCollectorNumber})
                                </span>
                                {pull.sleeveMatch.kind === 'same' && (
                                  <span className="rounded-[2px] border border-[#2D5A27] bg-[#2D5A27]/12 px-1.5 py-0.2 font-bold text-[#2D5A27]">
                                    {pull.sleeveMatch.label}
                                  </span>
                                )}
                                {pull.sleeveMatch.kind === 'resleeve' && (
                                  <span className="rounded-[2px] border border-[#6B5A48] bg-[#DFCFAF] px-1.5 py-0.2 font-bold text-[#241C14]">
                                    {pull.sleeveMatch.label}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              onExecuteTransfers(
                                [
                                  {
                                    fromDeckId: pull.fromDeckId,
                                    fromCardId: pull.fromCardId,
                                    toDeckId: pull.toDeckId,
                                    toCardId: pull.toCardId,
                                  },
                                ],
                                `Moved ${pull.cardName}: ${pull.fromDeckName} → ${pull.toDeckName}`,
                              )
                            }
                            className="paper-btn shrink-0 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold text-[#2D5A27]"
                          >
                            Pull
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>

        {/* Footer with Crimson Wax Seal Execute All */}
        <div className="border-t-2 border-dashed border-[#241C14]/70 bg-[#F5EEDB] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-typewriter text-xs text-[#6B5A48]">
              <span className="block font-bold text-[#241C14]">
                {plan.nominatedDecks.length} deck{plan.nominatedDecks.length === 1 ? '' : 's'} in
                Tonight&apos;s Bag
              </span>
              <span>
                {plan.conflicts.length > 0
                  ? `${plan.conflicts.length} roster conflict${plan.conflicts.length === 1 ? '' : 's'} flagged`
                  : 'Zero roster conflicts'}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="paper-btn paper-btn-manila rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                Close
              </button>
              {allTransfers.length > 0 && (
                <button
                  id="execute-all-game-night-pulls-btn"
                  type="button"
                  onClick={() =>
                    onExecuteTransfers(
                      allTransfers,
                      `Executed all ${allTransfers.length} Game Night pull${allTransfers.length === 1 ? '' : 's'}`,
                    )
                  }
                  className="wax-seal wax-seal-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs"
                >
                  <Check className="h-4 w-4" />
                  Execute All ({allTransfers.length})
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
