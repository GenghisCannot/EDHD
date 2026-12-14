import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, FilePlus2, Loader2, X } from 'lucide-react'
import { parseDecklist } from '../lib/decklistParser'
import { scryfallClient } from '../lib/scryfall'
import { findDecksContainingOracleId } from '../lib/sharedCards'
import type { Deck, DeckCard, DeckStatus, ParsedDeckLine } from '../types/deck'

type ImportDeckModalProps = {
  existingDecks: Deck[]
  targetDeck?: Deck | null
  onClose: () => void
  onCompleteImport: (deck: Deck, sharedDuplicateCount: number) => void
}

const SAMPLE_LIST = `// Commander
1 Atraxa, Praetors' Voice

// Deck
1 Sol Ring
1 Arcane Signet
1 Rhystic Study
1 Bala Ged Recovery // Bala Ged Sanctuary
1 Command Tower
4 Island
4 Forest`

export function ImportDeckModal({
  existingDecks,
  targetDeck,
  onClose,
  onCompleteImport,
}: ImportDeckModalProps) {
  const [deckName, setDeckName] = useState(targetDeck?.name ?? '')
  const [status, setStatus] = useState<DeckStatus>(targetDeck?.status ?? 'active')
  const [replaceExisting, setReplaceExisting] = useState(false)
  const [rawText, setRawText] = useState('')
  const [resolving, setResolving] = useState(false)
  const [progress, setProgress] = useState({ completed: 0, total: 0 })
  const [error, setError] = useState<string | null>(null)
  const [unmatchedLines, setUnmatchedLines] = useState<ParsedDeckLine[]>([])
  const [pendingDeck, setPendingDeck] = useState<{
    deck: Deck
    duplicateCount: number
  } | null>(null)

  const parsedLines = useMemo(() => parseDecklist(rawText), [rawText])
  const totalCardCount = useMemo(
    () => parsedLines.reduce((sum, l) => sum + l.quantity, 0),
    [parsedLines],
  )

  const handleResolveAndImport = async () => {
    setError(null)
    setUnmatchedLines([])
    setPendingDeck(null)

    if (parsedLines.length === 0) {
      setError('Paste at least one card line to import.')
      return
    }
    const finalName = deckName.trim() || targetDeck?.name || 'Untitled Commander Deck'

    setResolving(true)
    setProgress({ completed: 0, total: parsedLines.length })

    try {
      const { resolved, unmatched } = await scryfallClient.resolveDeckLines(
        parsedLines,
        (completed, total) => setProgress({ completed, total }),
      )

      if (resolved.length === 0) {
        setError('None of the pasted lines could be matched on Scryfall.')
        setUnmatchedLines(unmatched)
        setResolving(false)
        return
      }

      const nowIso = new Date().toISOString()
      const newCommanderIds: string[] = []
      const newCards: DeckCard[] = resolved.map(({ line, card }) => {
        const id = crypto.randomUUID()
        const isCmdr = line.isCommander && newCommanderIds.length < 2 && !card.isBasicLand
        if (isCmdr) newCommanderIds.push(id)

        const deckCard: DeckCard = {
          id,
          oracleId: card.oracleId,
          scryfallId: card.scryfallId,
          name: card.name,
          typeLine: card.typeLine,
          primaryType: isCmdr ? 'Commander' : card.primaryType,
          isBasicLand: card.isBasicLand,
          quantity: line.quantity,
          checkedCount: 0,
          imageUri: card.imageUri,
          setCode: card.setCode,
          collectorNumber: card.collectorNumber,
        }
        if (card.backImageUri) {
          deckCard.backImageUri = card.backImageUri
        }
        return deckCard
      })

      const duplicateOracles = new Set<string>()
      for (const card of newCards) {
        if (card.isBasicLand) continue
        const matches = findDecksContainingOracleId(existingDecks, card.oracleId, targetDeck?.id)
        if (matches.length > 0) duplicateOracles.add(card.oracleId)
      }

      let builtDeck: Deck
      if (targetDeck && !replaceExisting) {
        const existingCards = [...targetDeck.cards]
        const existingCommanderIds = [...targetDeck.commanderIds]

        for (const incoming of newCards) {
          const matchIdx = existingCards.findIndex((c) => c.oracleId === incoming.oracleId)
          if (matchIdx >= 0) {
            const cur = existingCards[matchIdx]
            existingCards[matchIdx] = {
              ...cur,
              quantity: cur.quantity + incoming.quantity,
            }
          } else {
            existingCards.push(incoming)
            if (newCommanderIds.includes(incoming.id) && existingCommanderIds.length < 2) {
              existingCommanderIds.push(incoming.id)
            }
          }
        }

        builtDeck = {
          ...targetDeck,
          name: finalName,
          status,
          commanderIds: existingCommanderIds,
          cards: existingCards,
          updatedAt: nowIso,
        }
      } else {
        builtDeck = {
          id: targetDeck?.id ?? crypto.randomUUID(),
          name: finalName,
          status,
          commanderIds: newCommanderIds,
          cards: newCards,
          lastStocktakedAt: targetDeck?.lastStocktakedAt ?? null,
          updatedAt: nowIso,
        }
      }

      if (unmatched.length > 0) {
        setUnmatchedLines(unmatched)
        setPendingDeck({ deck: builtDeck, duplicateCount: duplicateOracles.size })
      } else {
        onCompleteImport(builtDeck, duplicateOracles.size)
        onClose()
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch cards from Scryfall.')
    } finally {
      setResolving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={targetDeck ? `Import cards into ${targetDeck.name}` : 'Import decklist'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/60 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="vellum-sheet relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-[3px] p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-1/2 top-0 h-4 w-24 -translate-x-1/2 -translate-y-2 rotate-1"
        />

        <div className="flex items-start justify-between gap-4 border-b border-dashed border-[#6B5A48]/50 pb-3">
          <div>
            <h2 className="font-display text-3xl leading-tight text-[#241C14]">
              {targetDeck ? `Import into ${targetDeck.name}` : 'Import Decklist'}
            </h2>
            <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
              Paste from Moxfield, Archidekt, EDHREC, or MTGO. Resolved in batches of 75 via
              Scryfall.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="paper-btn paper-btn-manila rounded-[2px] p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {!targetDeck && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
              <div>
                <label
                  htmlFor="import-deck-name"
                  className="font-typewriter block text-[11px] font-bold uppercase tracking-wider text-[#6B5A48]"
                >
                  Folio Title
                </label>
                <input
                  id="import-deck-name"
                  type="text"
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  placeholder="e.g., Atraxa Superfriends"
                  className="ruled-input mt-1 w-full py-1.5 text-sm placeholder-[#6B5A48]/70"
                />
              </div>
              <div>
                <label
                  htmlFor="import-deck-status"
                  className="font-typewriter block text-[11px] font-bold uppercase tracking-wider text-[#6B5A48]"
                >
                  Status
                </label>
                <select
                  id="import-deck-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DeckStatus)}
                  className="mt-1 w-full rounded-[2px] border-[1.5px] border-[#241C14] bg-[#DFCFAF] px-2.5 py-1.5 font-typewriter text-xs font-bold text-[#241C14] focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          )}

          {targetDeck && (
            <label className="flex cursor-pointer items-center gap-2 font-typewriter text-xs font-bold text-[#241C14]">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="h-4 w-4 accent-[#9B2226]"
              />
              Replace existing cards instead of merging
            </label>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="import-decklist-textarea"
                className="font-typewriter text-[11px] font-bold uppercase tracking-wider text-[#6B5A48]"
              >
                Card List
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_LIST)
                  if (!deckName && !targetDeck) setDeckName("Atraxa, Praetors' Voice")
                }}
                className="font-typewriter text-[11px] font-bold text-[#9B2226] underline hover:text-[#241C14]"
              >
                Load sample list
              </button>
            </div>
            <textarea
              id="import-decklist-textarea"
              rows={9}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value)
                setPendingDeck(null)
                setUnmatchedLines([])
              }}
              placeholder={`// Commander\n1 Atraxa, Praetors' Voice (2XM) 190\n\n// Deck\n1 Sol Ring (CMM) 410\n1 Rhystic Study\n12 Island`}
              className="mt-1.5 w-full rounded-[2px] border-[1.5px] border-[#241C14] bg-[#E6DAC3]/55 p-3 font-typewriter text-xs leading-relaxed text-[#241C14] placeholder-[#6B5A48] focus:bg-[#FBF7EB] focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between font-typewriter text-[11px] tabular-nums text-[#6B5A48]">
              <span>
                {parsedLines.length} unique entries · {totalCardCount} total cards
              </span>
              <span>
                {parsedLines.filter((l) => l.isCommander).length > 0
                  ? `${parsedLines.filter((l) => l.isCommander).length} commander tagged`
                  : 'Tip: add // Commander above your commander'}
              </span>
            </div>
          </div>

          {resolving && (
            <div className="manila-sheet rounded-[2px] p-3.5">
              <div className="flex items-center justify-between font-typewriter text-xs text-[#241C14]">
                <span className="inline-flex items-center gap-2 font-bold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#9B2226]" />
                  Resolving printings via Scryfall…
                </span>
                <span className="font-bold tabular-nums text-[#6B5A48]">
                  {progress.completed} / {progress.total}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden border border-[#241C14] bg-[#F5EEDB] p-[1px]">
                <div
                  className="h-full bg-[#241C14] transition-all duration-200"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-[2px] border-[1.5px] border-[#9B2226] bg-[#9B2226]/10 p-3 font-typewriter text-xs font-bold text-[#9B2226]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {unmatchedLines.length > 0 && (
            <div className="rounded-[2px] border border-dashed border-[#9B2226] bg-[#DFCFAF] p-3.5 text-xs">
              <div className="flex items-center gap-2 font-typewriter font-bold text-[#9B2226]">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {unmatchedLines.length} line{unmatchedLines.length === 1 ? '' : 's'} couldn&apos;t
                be matched
              </div>
              <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto font-typewriter text-[11px] text-[#241C14]">
                {unmatchedLines.map((u, i) => (
                  <li key={i}>• {u.rawLine}</li>
                ))}
              </ul>
              {pendingDeck && (
                <div className="mt-3 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onCompleteImport(pendingDeck.deck, pendingDeck.duplicateCount)
                      onClose()
                    }}
                    className="paper-btn paper-btn-crimson inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-bold"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Import {pendingDeck.deck.cards.length} Matched Cards Anyway
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={resolving}
              onClick={onClose}
              className="paper-btn paper-btn-manila rounded-[2px] px-4 py-2 text-xs font-bold"
            >
              Cancel
            </button>
            <button
              id="confirm-import-deck-btn"
              type="button"
              disabled={resolving || parsedLines.length === 0}
              onClick={handleResolveAndImport}
              className="paper-btn paper-btn-crimson inline-flex items-center gap-1.5 rounded-[2px] px-4 py-2 text-xs font-bold"
            >
              {resolving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="h-3.5 w-3.5" />
              )}
              {resolving ? 'Resolving…' : `Import ${totalCardCount || ''} Cards`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
