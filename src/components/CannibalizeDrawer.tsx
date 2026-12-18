import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Check, CheckSquare, Square, X } from 'lucide-react'
import {
  buildCannibalizePlan,
  formatUsd,
  type ActivationTransferItem,
  type CannibalizeSource,
} from '../lib/sharedCards'
import type { Deck } from '../types/deck'
import { CardImage } from './CardImage'

type CannibalizeDrawerProps = {
  targetDeck: Deck
  allDecks: Deck[]
  onClose: () => void
  onConfirmActivate: (params: {
    targetDeckId: string
    transfers: ActivationTransferItem[]
    shelveDonorDeckIds: string[]
  }) => void
}

export function CannibalizeDrawer({
  targetDeck,
  allDecks,
  onClose,
  onConfirmActivate,
}: CannibalizeDrawerProps) {
  const plan = useMemo(
    () => buildCannibalizePlan(allDecks, targetDeck.id),
    [allDecks, targetDeck.id],
  )

  // Default: pre-check the BEST MATCH active donor (if one exists)
  const [selectedDonorIds, setSelectedDonorIds] = useState<Set<string>>(() => {
    const best = plan.activeDonors.find((d) => d.isBestMatch)
    return best ? new Set([best.deckId]) : new Set()
  })

  // Per-card explicit donor override when multiple selected active donors hold the same card
  const [donorOverrideByCardId, setDonorOverrideByCardId] = useState<Record<string, string>>({})
  const [shelveSelectedDonors, setShelveSelectedDonors] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const toggleDonor = (deckId: string) => {
    setSelectedDonorIds((prev) => {
      const next = new Set(prev)
      if (next.has(deckId)) next.delete(deckId)
      else next.add(deckId)
      return next
    })
  }

  // Partition cardSlots into:
  // 1) scheduledTransfers: held by >=1 selected Active donor
  // 2) stillHeldElsewhere: NOT held by any selected Active donor, but held by unselected Active or Inactive deck
  const { scheduledTransfers, stillHeldElsewhere } = useMemo(() => {
    const scheduled: Array<{
      targetCardId: string
      cardName: string
      imageUri: string
      priceUsd?: number
      eligibleSources: CannibalizeSource[]
      chosenSource: CannibalizeSource
    }> = []

    const elsewhere: Array<{
      targetCardId: string
      cardName: string
      imageUri: string
      priceUsd?: number
      sources: CannibalizeSource[]
    }> = []

    const donorOrder = new Map(plan.activeDonors.map((d, i) => [d.deckId, i]))

    for (const slot of plan.cardSlots) {
      const eligible = slot.activeSources
        .filter((s) => selectedDonorIds.has(s.deckId))
        .sort((a, b) => (donorOrder.get(a.deckId) ?? 99) - (donorOrder.get(b.deckId) ?? 99))

      if (eligible.length > 0) {
        const preferredDeckId = donorOverrideByCardId[slot.targetCardId]
        const chosen =
          eligible.find((s) => s.deckId === preferredDeckId) ?? eligible[0]
        scheduled.push({
          targetCardId: slot.targetCardId,
          cardName: slot.cardName,
          imageUri: slot.imageUri,
          priceUsd: slot.priceUsd,
          eligibleSources: eligible,
          chosenSource: chosen,
        })
      } else {
        const remainingSources = [...slot.activeSources, ...slot.inactiveSources]
        if (remainingSources.length > 0) {
          elsewhere.push({
            targetCardId: slot.targetCardId,
            cardName: slot.cardName,
            imageUri: slot.imageUri,
            priceUsd: slot.priceUsd,
            sources: remainingSources,
          })
        }
      }
    }

    return { scheduledTransfers: scheduled, stillHeldElsewhere: elsewhere }
  }, [plan, selectedDonorIds, donorOverrideByCardId])

  const handleConfirm = () => {
    const transfers: ActivationTransferItem[] = scheduledTransfers.map((item) => ({
      fromDeckId: item.chosenSource.deckId,
      fromCardId: item.chosenSource.cardId,
      toCardId: item.targetCardId,
    }))

    const donorIdsUsed = Array.from(new Set(transfers.map((t) => t.fromDeckId)))
    onConfirmActivate({
      targetDeckId: targetDeck.id,
      transfers,
      shelveDonorDeckIds: shelveSelectedDonors ? donorIdsUsed : [],
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Activate and cannibalize for ${targetDeck.name}`}
      className="fixed inset-0 z-50 flex justify-end bg-[#241C14]/55 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        id="cannibalize-manifest-drawer"
        className="relative flex h-full w-full max-w-xl flex-col overflow-hidden border-l-2 border-[#241C14] bg-[#DFCFAF] text-[#241C14] shadow-[-8px_0_24px_rgba(36,28,20,0.38)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Masking Tape Accent at Top of Slip */}
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 z-20 h-4 w-28 -translate-x-1/2 -translate-y-1.5 rotate-1"
        />

        {/* Manifest Slip Header */}
        <div className="border-b-2 border-dashed border-[#241C14]/65 bg-[#F5EEDB] px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.18em] text-[#9B2226]">
                PERFORATED TRANSFER MANIFEST · FORM EDH-7
              </p>
              <h2 className="font-display mt-0.5 text-3xl leading-tight text-[#241C14]">
                Activate {targetDeck.name}
              </h2>
              <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                Select overlapping Active decks to cannibalize physical staples into this folio.
              </p>
            </div>
            <button
              id="close-cannibalize-drawer-btn"
              type="button"
              onClick={onClose}
              aria-label="Close transfer manifest"
              className="paper-btn rounded-[2px] p-1.5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Perforated Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Section 1: Overlapping Active Decks Checkboxes */}
          <section className="vellum-sheet rounded-[2px] p-4">
            <div className="flex items-center justify-between border-b border-dashed border-[#6B5A48]/50 pb-2">
              <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#241C14]">
                1. Overlapping Active Decks
              </h3>
              <span className="font-typewriter text-[11px] text-[#6B5A48]">
                {plan.activeDonors.length} donor{plan.activeDonors.length === 1 ? '' : 's'}
              </span>
            </div>

            {plan.activeDonors.length === 0 ? (
              <p className="pt-3 font-serif text-sm italic text-[#6B5A48]">
                No overlapping physical staples are currently checked into your other Active decks.
                You can activate this deck straight away.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {plan.activeDonors.map((donor) => {
                  const checked = selectedDonorIds.has(donor.deckId)
                  return (
                    <button
                      key={donor.deckId}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      data-donor-checkbox={donor.deckId}
                      onClick={() => toggleDonor(donor.deckId)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[2px] border px-3 py-2.5 text-left transition-colors ${
                        checked
                          ? 'border-[#241C14] bg-[#DFCFAF]/70'
                          : 'border-[#6B5A48]/40 bg-[#F5EEDB] hover:bg-[#E6DAC3]/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-[#9B2226]" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[#6B5A48]" />
                        )}
                        <div className="min-w-0">
                          <span className="block truncate font-serif text-base font-semibold text-[#241C14]">
                            {donor.deckName}
                          </span>
                          <span className="font-typewriter text-[11px] text-[#6B5A48]">
                            {donor.overlapCount} overlapping staple
                            {donor.overlapCount === 1 ? '' : 's'} available
                          </span>
                        </div>
                      </div>

                      {donor.isBestMatch && (
                        <span className="rubber-stamp-crimson shrink-0 px-2 py-0.5 text-[10px]">
                          BEST MATCH
                        </span>
                      )}
                    </button>
                  )
                })}

                <label className="mt-2 flex cursor-pointer items-center gap-2 pt-1 font-typewriter text-[11px] text-[#6B5A48]">
                  <input
                    type="checkbox"
                    checked={shelveSelectedDonors}
                    onChange={(e) => setShelveSelectedDonors(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#9B2226]"
                  />
                  Shelve stripped donor decks as Inactive after transfer
                </label>
              </div>
            )}
          </section>

          {/* Dashed Tear Perforation Divider */}
          <div className="border-t-2 border-dashed border-[#6B5A48]/60" />

          {/* Section 2: Scheduled Transfers with 1-Click Donor-Switch Pills */}
          <section className="vellum-sheet rounded-[2px] p-4">
            <div className="flex items-center justify-between border-b border-dashed border-[#6B5A48]/50 pb-2">
              <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#241C14]">
                2. Scheduled Pulls ({scheduledTransfers.length})
              </h3>
              <span className="font-typewriter text-[10px] uppercase text-[#2D5A27]">
                Prints sync automatically
              </span>
            </div>

            {scheduledTransfers.length === 0 ? (
              <p className="pt-3 font-serif text-sm italic text-[#6B5A48]">
                No active-deck pulls selected. Check an Active donor above to schedule card
                transfers.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-dashed divide-[#6B5A48]/40">
                {scheduledTransfers.map((item) => {
                  const hasDuplicateOverlap = item.eligibleSources.length > 1
                  const priceLabel = formatUsd(item.priceUsd)
                  const sleeveMatch = item.chosenSource.sleeveMatch
                  return (
                    <div key={item.targetCardId} className="py-2.5">
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="h-10 w-7 shrink-0 overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                            <CardImage src={item.imageUri} alt={item.cardName} compact />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate font-serif text-sm font-semibold text-[#241C14]">
                                {item.cardName}
                              </p>
                              {priceLabel && (
                                <span className="rounded-[2px] border border-[#241C14]/35 bg-[#DFCFAF] px-1 py-0.2 font-typewriter text-[10px] font-bold text-[#241C14]">
                                  {priceLabel}
                                </span>
                              )}
                            </div>
                            <p className="font-typewriter text-[11px] text-[#6B5A48]">
                              Pull from{' '}
                              <span className="font-bold text-[#9B2226]">
                                {item.chosenSource.deckName}
                              </span>{' '}
                              ({item.chosenSource.setCode.toUpperCase()} #
                              {item.chosenSource.collectorNumber})
                            </p>
                            {sleeveMatch.kind !== 'unknown' && (
                              <span
                                className={`mt-0.5 inline-block rounded-[2px] px-1.5 py-0.2 font-typewriter text-[9px] font-bold ${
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
                        <ArrowRight className="h-4 w-4 shrink-0 text-[#2D5A27]" />
                      </div>

                      {/* 1-Click Donor-Switch Pills for Duplicate Overlaps */}
                      {hasDuplicateOverlap && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-9">
                          <span className="font-typewriter text-[10px] uppercase text-[#6B5A48]">
                            Donor:
                          </span>
                          {item.eligibleSources.map((src) => {
                            const active = src.deckId === item.chosenSource.deckId
                            return (
                              <button
                                key={src.deckId}
                                type="button"
                                onClick={() =>
                                  setDonorOverrideByCardId((prev) => ({
                                    ...prev,
                                    [item.targetCardId]: src.deckId,
                                  }))
                                }
                                className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 font-typewriter text-[10px] font-bold transition-colors ${
                                  active
                                    ? 'border-[#241C14] bg-[#241C14] text-[#F5EEDB]'
                                    : 'border-[#6B5A48] bg-[#E6DAC3] text-[#241C14] hover:bg-[#DFCFAF]'
                                }`}
                              >
                                {active && <Check className="h-2.5 w-2.5" />}
                                {src.deckName} ({src.setCode.toUpperCase()})
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* Section 3: Still Held Elsewhere Ledger */}
          {stillHeldElsewhere.length > 0 && (
            <>
              <div className="border-t-2 border-dashed border-[#6B5A48]/60" />
              <section className="rounded-[2px] border border-dashed border-[#1D3E6E] bg-[#F5EEDB]/85 p-4">
                <div className="flex items-center justify-between border-b border-dashed border-[#1D3E6E]/40 pb-2">
                  <h3 className="font-typewriter text-xs font-bold uppercase tracking-wider text-[#1D3E6E]">
                    Still Held Elsewhere ({stillHeldElsewhere.length})
                  </h3>
                  <span className="font-typewriter text-[10px] text-[#6B5A48]">
                    Unselected / Inactive boxes
                  </span>
                </div>

                <ul className="mt-2 divide-y divide-dashed divide-[#1D3E6E]/25">
                  {stillHeldElsewhere.map((item) => (
                    <li
                      key={item.targetCardId}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <span className="truncate font-serif text-sm font-medium text-[#241C14]">
                        {item.cardName}
                      </span>
                      <span className="shrink-0 font-typewriter text-[11px] text-[#1D3E6E]">
                        {item.sources
                          .map((s) => `${s.deckName} (${s.deckStatus})`)
                          .join(', ')}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </div>

        {/* Perforated Footer with Crimson Wax-Seal Confirm */}
        <div className="border-t-2 border-dashed border-[#241C14]/70 bg-[#F5EEDB] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="font-typewriter text-xs text-[#6B5A48]">
              <span className="block font-bold text-[#241C14]">
                {scheduledTransfers.length} physical transfer
                {scheduledTransfers.length === 1 ? '' : 's'} queued
              </span>
              <span>Sets {targetDeck.name} → ACTIVE</span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="paper-btn paper-btn-manila rounded-[2px] px-3 py-2 text-xs font-bold"
              >
                Cancel
              </button>
              <button
                id="confirm-cannibalize-seal-btn"
                type="button"
                onClick={handleConfirm}
                className="wax-seal wax-seal-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs"
              >
                <Check className="h-4 w-4" />
                Seal &amp; Activate
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
