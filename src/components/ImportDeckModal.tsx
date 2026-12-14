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

      // Count how many non-basic cards already exist in other decks
      const duplicateOracles = new Set<string>()
      for (const card of newCards) {
        if (card.isBasicLand) continue
        const matches = findDecksContainingOracleId(existingDecks, card.oracleId, targetDeck?.id)
        if (matches.length > 0) duplicateOracles.add(card.oracleId)
      }

      let builtDeck: Deck
      if (targetDeck && !replaceExisting) {
        // Merge into existing deck by oracleId (summing quantity for basics or matching cards)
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
            if (
              newCommanderIds.includes(incoming.id) &&
              existingCommanderIds.length < 2
            ) {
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="card-surface-raised relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#ece9e2]">
              {targetDeck ? `Import into ${targetDeck.name}` : 'Import Commander Decklist'}
            </h2>
            <p className="mt-0.5 text-xs text-[#9e9a90]">
              Paste from Moxfield, Archidekt, EDHREC, or MTGO. Resolved in batches of 75 via
              Scryfall.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-[#9e9a90] hover:bg-white/[0.08] hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {!targetDeck && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
              <div>
                <label
                  htmlFor="import-deck-name"
                  className="block text-xs font-medium text-[#c3bfb6]"
                >
                  Deck Name
                </label>
                <input
                  id="import-deck-name"
                  type="text"
                  value={deckName}
                  onChange={(e) => setDeckName(e.target.value)}
                  placeholder="e.g., Atraxa Superfriends"
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#14161a] px-3 py-2 text-sm text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="import-deck-status"
                  className="block text-xs font-medium text-[#c3bfb6]"
                >
                  Status
                </label>
                <select
                  id="import-deck-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as DeckStatus)}
                  className="mt-1 w-full rounded-lg border border-white/[0.1] bg-[#14161a] px-3 py-2 text-sm text-[#ece9e2] focus:border-amber-500/50 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
          )}

          {targetDeck && (
            <label className="flex items-center gap-2 text-xs text-[#c3bfb6]">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="h-4 w-4 rounded border-white/20 bg-[#14161a] accent-amber-500"
              />
              Replace existing cards instead of merging
            </label>
          )}

          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="import-decklist-textarea"
                className="text-xs font-medium text-[#c3bfb6]"
              >
                Decklist
              </label>
              <button
                type="button"
                onClick={() => {
                  setRawText(SAMPLE_LIST)
                  if (!deckName && !targetDeck) setDeckName("Atraxa, Praetors' Voice")
                }}
                className="text-[11px] font-medium text-amber-400 hover:text-amber-300"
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
              className="mt-1 w-full rounded-xl border border-white/[0.1] bg-[#14161a] p-3 font-mono text-xs leading-relaxed text-[#ece9e2] placeholder-[#6c6962] focus:border-amber-500/50 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#9e9a90] tabular-nums">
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
            <div className="rounded-xl border border-white/[0.08] bg-[#16181c] p-3.5">
              <div className="flex items-center justify-between text-xs text-[#ece9e2]">
                <span className="inline-flex items-center gap-2 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                  Resolving printings via Scryfall…
                </span>
                <span className="font-mono tabular-nums text-[#9e9a90]">
                  {progress.completed} / {progress.total}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#d99a3c] transition-all duration-200"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {unmatchedLines.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                {unmatchedLines.length} line{unmatchedLines.length === 1 ? '' : 's'} couldn’t be
                matched
              </div>
              <ul className="mt-2 max-h-28 space-y-1 overflow-y-auto font-mono text-[11px] text-amber-100/90">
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#d99a3c] px-3.5 py-2 text-xs font-semibold text-[#111214] hover:bg-[#eab762]"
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
              className="rounded-lg border border-white/[0.1] px-4 py-2 text-xs font-medium text-[#d4d0c7] hover:bg-white/[0.05]"
            >
              Cancel
            </button>
            <button
              id="confirm-import-deck-btn"
              type="button"
              disabled={resolving || parsedLines.length === 0}
              onClick={handleResolveAndImport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#d99a3c] px-4 py-2 text-xs font-semibold text-[#111214] transition-colors hover:bg-[#eab762] disabled:opacity-50"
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
