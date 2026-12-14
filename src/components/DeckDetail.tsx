import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ClipboardCheck,
  FilePlus2,
  List,
  Pencil,
  Trash2,
} from 'lucide-react'
import { useDisplayPrefs } from '../hooks/useDisplayPrefs'
import { classifyPrimaryType } from '../lib/cardClassifier'
import { buildSharedLookupForDeck, getDeckCardCounts } from '../lib/sharedCards'
import type { Deck, DeckCard, NormalizedScryfallCard } from '../types/deck'
import { CardListView } from './CardListView'
import { CardPreviewModal } from './CardPreviewModal'
import { StocktakeView } from './StocktakeView'

export type DeckDetailMode = 'list' | 'stocktake'

type DeckDetailProps = {
  deck: Deck
  allDecks: Deck[]
  initialMode: DeckDetailMode
  onBack: () => void
  onSaveImmediate: (deck: Deck) => void
  onSaveDebounced: (deck: Deck) => void
  onDeleteDeck: (deckId: string) => void
  onOpenImportIntoDeck: () => void
  onTransferCopy: (params: {
    fromDeckId: string
    fromCardId: string
    toDeckId: string
    toCardId: string
  }) => boolean
  onShowToast: (message: string, onUndo?: () => void) => void
}

export function DeckDetail({
  deck,
  allDecks,
  initialMode,
  onBack,
  onSaveImmediate,
  onSaveDebounced,
  onDeleteDeck,
  onOpenImportIntoDeck,
  onTransferCopy,
  onShowToast,
}: DeckDetailProps) {
  const [mode, setMode] = useState<DeckDetailMode>(initialMode)
  const { viewMode, setViewMode, sortMode, setSortMode } = useDisplayPrefs()
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(deck.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)

  const counts = useMemo(() => getDeckCardCounts(deck), [deck])
  const sharedLookup = useMemo(
    () => buildSharedLookupForDeck(allDecks, deck.id),
    [allDecks, deck.id],
  )

  const selectedCard = useMemo(
    () => deck.cards.find((c) => c.id === selectedCardId) ?? null,
    [deck.cards, selectedCardId],
  )

  const handleRenameSubmit = () => {
    const trimmed = draftName.trim()
    setEditingName(false)
    if (!trimmed || trimmed === deck.name) {
      setDraftName(deck.name)
      return
    }
    onSaveImmediate({ ...deck, name: trimmed })
  }

  const handleToggleStatus = () => {
    onSaveImmediate({
      ...deck,
      status: deck.status === 'active' ? 'inactive' : 'active',
    })
  }

  const handleAddCard = (card: NormalizedScryfallCard) => {
    const existing = deck.cards.find((c) => c.oracleId === card.oracleId)
    if (existing) {
      const updatedCards = deck.cards.map((c) =>
        c.id === existing.id ? { ...c, quantity: c.quantity + 1 } : c,
      )
      onSaveImmediate({ ...deck, cards: updatedCards })
      onShowToast(`Increased ${card.name} to ${existing.quantity + 1}×`)
      return
    }

    const newCard: DeckCard = {
      id: crypto.randomUUID(),
      oracleId: card.oracleId,
      scryfallId: card.scryfallId,
      name: card.name,
      typeLine: card.typeLine,
      primaryType: card.primaryType,
      isBasicLand: card.isBasicLand,
      quantity: 1,
      checkedCount: 0,
      imageUri: card.imageUri,
      setCode: card.setCode,
      collectorNumber: card.collectorNumber,
    }
    if (card.backImageUri) newCard.backImageUri = card.backImageUri

    onSaveImmediate({
      ...deck,
      cards: [...deck.cards, newCard],
    })
    onShowToast(`Added ${card.name}`)
  }

  const handleToggleCommander = (cardId: string) => {
    const isCmdr = deck.commanderIds.includes(cardId)
    let nextCommanderIds: string[]
    if (isCmdr) {
      nextCommanderIds = deck.commanderIds.filter((id) => id !== cardId)
    } else {
      if (deck.commanderIds.length >= 2) return
      nextCommanderIds = [...deck.commanderIds, cardId]
    }

    const nextCards = deck.cards.map((c) => {
      if (c.id !== cardId) return c
      return {
        ...c,
        primaryType: nextCommanderIds.includes(c.id)
          ? ('Commander' as const)
          : classifyPrimaryType(c.typeLine),
      }
    })

    onSaveImmediate({
      ...deck,
      commanderIds: nextCommanderIds,
      cards: nextCards,
    })
  }

  const handleChangeQuantity = (cardId: string, nextQty: number) => {
    const clampedQty = Math.max(1, nextQty)
    const nextCards = deck.cards.map((c) =>
      c.id === cardId
        ? { ...c, quantity: clampedQty, checkedCount: Math.min(c.checkedCount, clampedQty) }
        : c,
    )
    onSaveImmediate({ ...deck, cards: nextCards })
  }

  const handleSelectPrinting = (cardId: string, printing: NormalizedScryfallCard) => {
    const nextCards = deck.cards.map((c) => {
      if (c.id !== cardId) return c
      const next: DeckCard = {
        ...c,
        scryfallId: printing.scryfallId,
        imageUri: printing.imageUri,
        setCode: printing.setCode,
        collectorNumber: printing.collectorNumber,
      }
      if (printing.backImageUri) {
        next.backImageUri = printing.backImageUri
      } else {
        delete next.backImageUri
      }
      return next
    })
    onSaveImmediate({ ...deck, cards: nextCards })
    onShowToast(`Updated printing to ${printing.setCode.toUpperCase()} #${printing.collectorNumber}`)
  }

  const handleRemoveCard = (cardId: string) => {
    const removed = deck.cards.find((c) => c.id === cardId)
    if (!removed) return
    const prevDeck = deck
    onSaveImmediate({
      ...deck,
      commanderIds: deck.commanderIds.filter((id) => id !== cardId),
      cards: deck.cards.filter((c) => c.id !== cardId),
    })
    onShowToast(`Removed ${removed.name}`, () => onSaveImmediate(prevDeck))
  }

  const handleUpdateCardChecked = (
    cardId: string,
    nextChecked: number,
    previousChecked: number,
  ) => {
    const target = deck.cards.find((c) => c.id === cardId)
    if (!target) return

    const nextCards = deck.cards.map((c) =>
      c.id === cardId ? { ...c, checkedCount: nextChecked } : c,
    )
    onSaveDebounced({ ...deck, cards: nextCards })

    const actionText =
      target.quantity === 1
        ? nextChecked === 1
          ? `Checked ${target.name}`
          : `Unchecked ${target.name}`
        : `${target.name}: ${nextChecked}/${target.quantity}`

    onShowToast(actionText, () => {
      onSaveDebounced({
        ...deck,
        cards: deck.cards.map((c) =>
          c.id === cardId ? { ...c, checkedCount: previousChecked } : c,
        ),
      })
    })
  }

  const handleResetAllCounts = () => {
    const prevDeck = deck
    onSaveImmediate({
      ...deck,
      cards: deck.cards.map((c) => ({ ...c, checkedCount: 0 })),
    })
    onShowToast('Reset all stocktake counts to 0', () => onSaveImmediate(prevDeck))
  }

  const handleMarkAllStocktaked = () => {
    const prevDeck = deck
    const nowIso = new Date().toISOString()
    onSaveImmediate({
      ...deck,
      cards: deck.cards.map((c) => ({ ...c, checkedCount: c.quantity })),
      lastStocktakedAt: nowIso,
    })
    onShowToast(`Marked all ${counts.total} cards as stocktaked`, () => onSaveImmediate(prevDeck))
  }

  const handleCompleteStocktake = () => {
    onSaveImmediate({
      ...deck,
      lastStocktakedAt: new Date().toISOString(),
    })
    onShowToast(
      counts.missing === 0
        ? `Stocktake saved — all ${counts.total} cards verified!`
        : `Stocktake saved (${counts.checked}/${counts.total} present, ${counts.missing} missing)`,
    )
  }

  return (
    <div className="space-y-5">
      {/* Top Deck Bar */}
      <div className="flex flex-col gap-4 border-b border-white/[0.08] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <button
            id="back-to-decks-btn"
            type="button"
            onClick={onBack}
            aria-label="Back to decks"
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-[#181a1e] text-[#c3bfb6] transition-colors hover:bg-[#22252b] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0">
            {editingName ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleRenameSubmit()
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  onBlur={handleRenameSubmit}
                  className="rounded-lg border border-amber-500/50 bg-[#14161a] px-2.5 py-1 text-lg font-semibold text-[#ece9e2] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-amber-500/20 p-1.5 text-amber-300"
                  aria-label="Save deck name"
                >
                  <Check className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="truncate font-serif text-2xl tracking-tight text-[#ece9e2] sm:text-3xl">
                  {deck.name}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(deck.name)
                    setEditingName(true)
                  }}
                  aria-label="Rename deck"
                  className="rounded p-1 text-[#6c6962] hover:bg-white/[0.06] hover:text-[#ece9e2]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#9e9a90]">
              <span className="font-mono tabular-nums text-[#d4d0c7]">
                {counts.total} cards
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                {counts.checked}/{counts.total} checked
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={handleToggleStatus}
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  deck.status === 'active'
                    ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-white/[0.07] text-[#9e9a90] hover:bg-white/[0.12]'
                }`}
              >
                {deck.status === 'active' ? 'Active' : 'Inactive'}
              </button>
            </div>
          </div>
        </div>

        {/* Mode Switcher & Deck Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-white/[0.09] bg-[#181a1e] p-1">
            <button
              id="mode-list-btn"
              type="button"
              onClick={() => setMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'list'
                  ? 'bg-[#282c34] text-[#ece9e2]'
                  : 'text-[#9e9a90] hover:text-[#ece9e2]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Deck List
            </button>
            <button
              id="mode-stocktake-btn"
              type="button"
              onClick={() => setMode('stocktake')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                mode === 'stocktake'
                  ? 'bg-[#d99a3c] text-[#111214]'
                  : 'text-[#9e9a90] hover:text-[#ece9e2]'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Stocktake
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenImportIntoDeck}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.09] bg-[#181a1e] px-3 py-2 text-xs font-medium text-[#d4d0c7] hover:bg-[#22252b]"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[#9e9a90]" />
            Import List
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 py-1.5 text-xs">
              <span className="text-rose-200">Delete deck?</span>
              <button
                id="confirm-delete-deck-btn"
                type="button"
                onClick={() => onDeleteDeck(deck.id)}
                className="rounded bg-rose-500 px-2 py-0.5 font-semibold text-white hover:bg-rose-400"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded px-1.5 py-0.5 text-[#c3bfb6] hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete deck"
              title="Delete deck"
              className="rounded-lg border border-white/[0.08] bg-[#181a1e] p-2 text-[#9e9a90] transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Active Mode Content */}
      {mode === 'stocktake' ? (
        <StocktakeView
          deck={deck}
          allDecks={allDecks}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          sortMode={sortMode}
          onChangeSortMode={setSortMode}
          onUpdateCardChecked={handleUpdateCardChecked}
          onResetAllCounts={handleResetAllCounts}
          onMarkAllStocktaked={handleMarkAllStocktaked}
          onCompleteStocktake={handleCompleteStocktake}
          onSelectCard={(card) => setSelectedCardId(card.id)}
          onPullFromOtherDeck={(fromDeckId, fromCardId, toCardId, cardName, fromDeckName) => {
            const ok = onTransferCopy({
              fromDeckId,
              fromCardId,
              toDeckId: deck.id,
              toCardId,
            })
            if (ok) {
              onShowToast(`Pulled ${cardName} from ${fromDeckName}`, () => {
                onTransferCopy({
                  fromDeckId: deck.id,
                  fromCardId: toCardId,
                  toDeckId: fromDeckId,
                  toCardId: fromCardId,
                })
              })
            }
          }}
        />
      ) : (
        <CardListView
          deck={deck}
          allDecks={allDecks}
          viewMode={viewMode}
          onChangeViewMode={setViewMode}
          sortMode={sortMode}
          onChangeSortMode={setSortMode}
          onAddCard={handleAddCard}
          onSelectCard={(card) => setSelectedCardId(card.id)}
        />
      )}

      {/* Card Preview & Printing Switcher Modal */}
      {selectedCard && (
        <CardPreviewModal
          deck={deck}
          card={selectedCard}
          otherDeckPlacements={
            selectedCard.isBasicLand ? [] : (sharedLookup.get(selectedCard.oracleId) ?? [])
          }
          onClose={() => setSelectedCardId(null)}
          onToggleCommander={handleToggleCommander}
          onChangeQuantity={handleChangeQuantity}
          onSelectPrinting={handleSelectPrinting}
          onRemoveCard={handleRemoveCard}
          onTransferFromOtherDeck={(fromDeckId, fromCardId) => {
            const ok = onTransferCopy({
              fromDeckId,
              fromCardId,
              toDeckId: deck.id,
              toCardId: selectedCard.id,
            })
            if (ok) {
              const sourceName = allDecks.find((d) => d.id === fromDeckId)?.name ?? 'other deck'
              onShowToast(`Moved ${selectedCard.name} from ${sourceName} → ${deck.name}`, () => {
                onTransferCopy({
                  fromDeckId: deck.id,
                  fromCardId: selectedCard.id,
                  toDeckId: fromDeckId,
                  toCardId: fromCardId,
                })
              })
            }
          }}
          onTransferToOtherDeck={(toDeckId, toCardId) => {
            const ok = onTransferCopy({
              fromDeckId: deck.id,
              fromCardId: selectedCard.id,
              toDeckId,
              toCardId,
            })
            if (ok) {
              const targetName = allDecks.find((d) => d.id === toDeckId)?.name ?? 'other deck'
              onShowToast(`Moved ${selectedCard.name} from ${deck.name} → ${targetName}`, () => {
                onTransferCopy({
                  fromDeckId: toDeckId,
                  fromCardId: toCardId,
                  toDeckId: deck.id,
                  toCardId: selectedCard.id,
                })
              })
            }
          }}
        />
      )}
    </div>
  )
}
