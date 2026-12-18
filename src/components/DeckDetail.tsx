import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Backpack,
  Check,
  ClipboardCheck,
  Copy,
  FilePlus2,
  List,
  Pencil,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react'
import { useDisplayPrefs } from '../hooks/useDisplayPrefs'
import { classifyPrimaryType } from '../lib/cardClassifier'
import { formatDecklistForExport } from '../lib/decklistExporter'
import {
  buildSharedLookupForDeck,
  getDeckReadiness,
} from '../lib/sharedCards'
import type { Deck, DeckCard, NormalizedScryfallCard } from '../types/deck'
import { CardListView } from './CardListView'
import { CardPreviewModal } from './CardPreviewModal'
import { DeckTokensSection } from './DeckTokensSection'
import { StocktakeTriageModal } from './StocktakeTriageModal'
import { StocktakeView } from './StocktakeView'
import type { ToastAction } from './UndoToast'

export type DeckDetailMode = 'list' | 'stocktake'

type StocktakeUndoEntry = {
  cardId: string
  cardName: string
  imageUri: string
  quantity: number
  previousChecked: number
  nextChecked: number
}

type ShowToastFn = (
  message: string,
  options?: {
    onUndo?: () => void
    thumbnailUri?: string
    cardName?: string
  },
) => void

type DeckDetailProps = {
  deck: Deck
  allDecks: Deck[]
  initialMode: DeckDetailMode
  onBack: () => void
  onSaveImmediate: (deck: Deck) => void
  onSaveDebounced: (deck: Deck) => void
  onDeleteDeck: (deckId: string) => void
  onOpenImportIntoDeck: () => void
  onOpenCannibalize: (deck: Deck) => void
  onTogglePlayTonight: (deck: Deck) => void
  onReclaimAllForDeck: (deck: Deck) => void
  onStowInBinder: (fromDeckId: string, fromCardId: string, cardName: string) => void
  onTransferCopy: (params: {
    fromDeckId: string
    fromCardId: string
    toDeckId: string
    toCardId: string
  }) => boolean
  onShowToast: ShowToastFn
}

export type { ToastAction }

const SLEEVE_PRESETS = [
  'Matte Black',
  'Matte Ivory',
  'Matte Petrol',
  'Matte Crimson',
  'Matte Emerald',
  'Matte Slate',
]

export function DeckDetail({
  deck,
  allDecks,
  initialMode,
  onBack,
  onSaveImmediate,
  onSaveDebounced,
  onDeleteDeck,
  onOpenImportIntoDeck,
  onOpenCannibalize,
  onTogglePlayTonight,
  onReclaimAllForDeck,
  onStowInBinder,
  onTransferCopy,
  onShowToast,
}: DeckDetailProps) {
  const [mode, setMode] = useState<DeckDetailMode>(initialMode)
  const { viewMode, setViewMode, sortMode, setSortMode } = useDisplayPrefs()
  const [editingName, setEditingName] = useState(false)
  const [draftName, setDraftName] = useState(deck.name)
  const [editingSleeve, setEditingSleeve] = useState(false)
  const [draftSleeve, setDraftSleeve] = useState(deck.sleeveColor ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null)
  const [highlightedCardId, setHighlightedCardId] = useState<string | null>(null)
  const [triageOpen, setTriageOpen] = useState(false)

  const undoStackRef = useRef<StocktakeUndoEntry[]>([])
  const deckRef = useRef<Deck>(deck)
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    deckRef.current = deck
  }, [deck])

  const readiness = useMemo(() => getDeckReadiness(deck, allDecks), [deck, allDecks])
  const sharedLookup = useMemo(
    () => buildSharedLookupForDeck(allDecks, deck.id),
    [allDecks, deck.id],
  )

  const selectedCard = useMemo(
    () => deck.cards.find((c) => c.id === selectedCardId) ?? null,
    [deck.cards, selectedCardId],
  )

  const focusAndPulseCard = useCallback((cardId: string) => {
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current)
    }
    setHighlightedCardId(cardId)
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`)
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    })
    highlightTimerRef.current = setTimeout(() => {
      setHighlightedCardId((cur) => (cur === cardId ? null : cur))
    }, 2800)
  }, [])

  const applyUndoEntry = useCallback(
    (entry: StocktakeUndoEntry) => {
      const currentDeck = deckRef.current
      const nextCards = currentDeck.cards.map((c) =>
        c.id === entry.cardId ? { ...c, checkedCount: entry.previousChecked } : c,
      )
      onSaveDebounced({ ...currentDeck, cards: nextCards })
      focusAndPulseCard(entry.cardId)

      const deltaText = `Undid: ${entry.cardName} ${entry.nextChecked}/${entry.quantity} → ${entry.previousChecked}/${entry.quantity}`
      onShowToast(deltaText, {
        thumbnailUri: entry.imageUri,
        cardName: entry.cardName,
      })
    },
    [focusAndPulseCard, onSaveDebounced, onShowToast],
  )

  useEffect(() => {
    if (mode !== 'stocktake') return
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        const target = e.target as HTMLElement | null
        const tag = target?.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          return
        }
        const entry = undoStackRef.current.pop()
        if (!entry) return
        e.preventDefault()
        applyUndoEntry(entry)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode, applyUndoEntry])

  const handleRenameSubmit = () => {
    const trimmed = draftName.trim()
    setEditingName(false)
    if (!trimmed || trimmed === deck.name) {
      setDraftName(deck.name)
      return
    }
    onSaveImmediate({ ...deck, name: trimmed })
  }

  const handleSleeveSave = (value: string) => {
    const trimmed = value.trim()
    setEditingSleeve(false)
    setDraftSleeve(trimmed)
    const nextDeck: Deck = { ...deck }
    if (trimmed) {
      nextDeck.sleeveColor = trimmed
    } else {
      delete nextDeck.sleeveColor
    }
    onSaveImmediate(nextDeck)
    onShowToast(trimmed ? `Sleeves set to "${trimmed}"` : 'Cleared sleeve color')
  }

  const handleCopyMoxfield = async () => {
    const text = formatDecklistForExport(deck)
    try {
      await navigator.clipboard.writeText(text)
      onShowToast(`Copied ${readiness.total}-card list in Moxfield format`)
    } catch {
      onShowToast('Clipboard unavailable — use Export JSON in the header')
    }
  }

  const handleStatusClick = () => {
    if (deck.status === 'inactive') {
      onOpenCannibalize(deck)
    } else {
      onSaveImmediate({ ...deck, status: 'inactive', playTonight: false })
      onShowToast(`Shelved ${deck.name} as Inactive`, {
        onUndo: () => onSaveImmediate(deck),
      })
    }
  }

  const handleAddCardInternal = (card: NormalizedScryfallCard, checkedByDefault: boolean) => {
    const nowIso = new Date().toISOString()
    const existing = deck.cards.find((c) => c.oracleId === card.oracleId)
    if (existing) {
      const updatedCards = deck.cards.map((c) =>
        c.id === existing.id
          ? {
              ...c,
              quantity: c.quantity + 1,
              checkedCount: checkedByDefault
                ? Math.min(c.quantity + 1, c.checkedCount + 1)
                : c.checkedCount,
              ...(card.priceUsd !== undefined ? { priceUsd: card.priceUsd } : {}),
            }
          : c,
      )
      onSaveImmediate({ ...deck, cards: updatedCards, listEditedAt: nowIso })
      onShowToast(
        checkedByDefault
          ? `Added & tallied ${card.name} (${existing.quantity + 1}×)`
          : `Increased ${card.name} to ${existing.quantity + 1}×`,
        {
          thumbnailUri: card.imageUri,
          cardName: card.name,
        },
      )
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
      checkedCount: checkedByDefault ? 1 : 0,
      imageUri: card.imageUri,
      setCode: card.setCode,
      collectorNumber: card.collectorNumber,
    }
    if (card.backImageUri) newCard.backImageUri = card.backImageUri
    if (card.priceUsd !== undefined) newCard.priceUsd = card.priceUsd

    onSaveImmediate({
      ...deck,
      cards: [...deck.cards, newCard],
      listEditedAt: nowIso,
    })
    onShowToast(
      checkedByDefault ? `Added & tallied ${card.name}` : `Added ${card.name}`,
      {
        thumbnailUri: card.imageUri,
        cardName: card.name,
      },
    )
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
    onSaveImmediate({
      ...deck,
      cards: nextCards,
      listEditedAt: new Date().toISOString(),
    })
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
      if (printing.priceUsd !== undefined) {
        next.priceUsd = printing.priceUsd
      }
      return next
    })
    onSaveImmediate({ ...deck, cards: nextCards })
    onShowToast(
      `Updated printing to ${printing.setCode.toUpperCase()} #${printing.collectorNumber}`,
      { thumbnailUri: printing.imageUri, cardName: printing.name },
    )
  }

  const handleRemoveCard = (cardId: string) => {
    const removed = deck.cards.find((c) => c.id === cardId)
    if (!removed) return
    const prevDeck = deck
    onSaveImmediate({
      ...deck,
      commanderIds: deck.commanderIds.filter((id) => id !== cardId),
      cards: deck.cards.filter((c) => c.id !== cardId),
      listEditedAt: new Date().toISOString(),
    })
    onShowToast(`Cut ${removed.name} from list`, {
      thumbnailUri: removed.imageUri,
      cardName: removed.name,
      onUndo: () => onSaveImmediate(prevDeck),
    })
  }

  const handleUpdateCardChecked = (
    cardId: string,
    nextChecked: number,
    previousChecked: number,
  ) => {
    const target = deck.cards.find((c) => c.id === cardId)
    if (!target) return

    const entry: StocktakeUndoEntry = {
      cardId,
      cardName: target.name,
      imageUri: target.imageUri,
      quantity: target.quantity,
      previousChecked,
      nextChecked,
    }
    undoStackRef.current.push(entry)
    if (undoStackRef.current.length > 50) {
      undoStackRef.current.shift()
    }

    const nextCards = deck.cards.map((c) =>
      c.id === cardId ? { ...c, checkedCount: nextChecked } : c,
    )
    onSaveDebounced({ ...deck, cards: nextCards })

    const actionText = `${target.name} ${previousChecked}/${target.quantity} → ${nextChecked}/${target.quantity}`
    onShowToast(actionText, {
      thumbnailUri: target.imageUri,
      cardName: target.name,
      onUndo: () => {
        const idx = undoStackRef.current.lastIndexOf(entry)
        if (idx >= 0) undoStackRef.current.splice(idx, 1)
        applyUndoEntry(entry)
      },
    })
  }

  const handleResetAllCounts = () => {
    const prevDeck = deck
    undoStackRef.current = []
    onSaveImmediate({
      ...deck,
      cards: deck.cards.map((c) => ({ ...c, checkedCount: 0 })),
    })
    onShowToast('Reset all stocktake counts to 0', {
      onUndo: () => onSaveImmediate(prevDeck),
    })
  }

  const handleMarkAllStocktaked = () => {
    const prevDeck = deck
    const nowIso = new Date().toISOString()
    onSaveImmediate({
      ...deck,
      cards: deck.cards.map((c) => ({ ...c, checkedCount: c.quantity })),
      lastStocktakedAt: nowIso,
    })
    onShowToast(`Stamped all ${readiness.total} cards as stocktaked`, {
      onUndo: () => onSaveImmediate(prevDeck),
    })
  }

  const commitStocktakeStamp = () => {
    onSaveImmediate({
      ...deck,
      lastStocktakedAt: new Date().toISOString(),
    })
    onShowToast(
      readiness.missing === 0
        ? `Stocktake stamped — all ${readiness.total} cards verified!`
        : `Stocktake stamped (${readiness.checked}/${readiness.total} tallied, ${readiness.missing} missing)`,
    )
  }

  const handleSaveStocktakeClick = () => {
    if (readiness.missing > 0) {
      setTriageOpen(true)
    } else {
      commitStocktakeStamp()
    }
  }

  const isInactive = deck.status === 'inactive'

  return (
    <div className="space-y-5">
      {/* Archivist Deck Folio Header */}
      <div className="flex flex-col gap-3 border-b-2 border-[#241C14] pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <button
            id="back-to-decks-btn"
            type="button"
            onClick={onBack}
            aria-label="Back to Deck Folio"
            className="paper-btn paper-btn-manila mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px]"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 space-y-1.5">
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
                  className="ruled-input font-display text-2xl text-[#241C14]"
                />
                <button
                  type="submit"
                  className="paper-btn paper-btn-botanical rounded-[2px] p-1.5"
                  aria-label="Save deck name"
                >
                  <Check className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="font-display truncate text-3xl tracking-tight text-[#241C14] sm:text-4xl">
                  {deck.name}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(deck.name)
                    setEditingName(true)
                  }}
                  aria-label="Rename deck"
                  className="rounded p-1 text-[#6B5A48] hover:bg-[#DFCFAF] hover:text-[#241C14]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Status, Readiness, Stale & Sleeve Color Metadata Row */}
            <div className="flex flex-wrap items-center gap-2 font-typewriter text-xs text-[#6B5A48]">
              <span className="font-bold tabular-nums text-[#241C14]">
                {readiness.total} CARDS
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {readiness.checked}/{readiness.total} TALLIED
              </span>
              <span>·</span>
              <button
                type="button"
                onClick={handleStatusClick}
                className={`px-2 py-0.5 text-[10px] font-bold transition-transform hover:scale-[1.03] ${
                  isInactive ? 'rubber-stamp-cobalt' : 'rubber-stamp-crimson'
                }`}
              >
                {isInactive ? 'INACTIVE · ACTIVATE' : 'ACTIVE'}
              </button>

              {!isInactive && (
                <span
                  className={`px-2 py-0.5 text-[10px] ${
                    readiness.isPlayReady ? 'rubber-stamp-green' : 'rubber-stamp-crimson'
                  }`}
                >
                  {readiness.isPlayReady
                    ? 'PLAY READY ✓'
                    : `NOT READY · MISSING ${readiness.missing}`}
                </span>
              )}

              {readiness.isListEditedSinceTally && (
                <span className="rounded-[2px] border border-[#9B2226]/50 bg-[#DFCFAF] px-1.5 py-0.5 text-[10px] font-bold text-[#9B2226]">
                  LIST EDITED SINCE TALLY
                </span>
              )}
            </div>

            {/* Inline Sleeve Color Tag & Quick Reclaim */}
            <div className="flex flex-wrap items-center gap-2">
              {editingSleeve ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleSleeveSave(draftSleeve)
                  }}
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <input
                    id="sleeve-color-input"
                    type="text"
                    autoFocus
                    value={draftSleeve}
                    onChange={(e) => setDraftSleeve(e.target.value)}
                    placeholder="e.g. Matte Petrol"
                    className="ruled-input w-40 py-0.5 text-xs"
                  />
                  <button
                    id="save-sleeve-color-btn"
                    type="submit"
                    className="paper-btn paper-btn-botanical rounded-[2px] px-2 py-0.5 text-[10px] font-bold"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSleeve(false)}
                    className="paper-btn paper-btn-manila rounded-[2px] px-2 py-0.5 text-[10px] font-bold"
                  >
                    Cancel
                  </button>
                  <div className="flex w-full flex-wrap gap-1 pt-1">
                    {SLEEVE_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handleSleeveSave(preset)}
                        className="rounded-[2px] border border-[#6B5A48]/50 bg-[#F5EEDB] px-1.5 py-0.5 font-typewriter text-[10px] text-[#241C14] hover:bg-[#DFCFAF]"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </form>
              ) : (
                <button
                  id="edit-sleeve-color-btn"
                  type="button"
                  onClick={() => {
                    setDraftSleeve(deck.sleeveColor ?? '')
                    setEditingSleeve(true)
                  }}
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#6B5A48]/50 bg-[#F5EEDB]/85 px-2 py-0.5 font-typewriter text-[11px] font-bold text-[#6B5A48] hover:border-[#241C14] hover:text-[#241C14]"
                >
                  <Tag className="h-3 w-3" />
                  {deck.sleeveColor ? `Sleeves: ${deck.sleeveColor}` : '+ Set Sleeve Color'}
                </button>
              )}

              {readiness.reclaimableItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => onReclaimAllForDeck(deck)}
                  className="paper-btn paper-btn-crimson inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 text-[10px] font-bold"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reclaim {readiness.reclaimableItems.length} Borrowed
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mode Switcher & Deck Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1">
            <button
              id="mode-list-btn"
              type="button"
              onClick={() => setMode('list')}
              className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-bold ${
                mode === 'list'
                  ? 'bg-[#241C14] text-[#F5EEDB] shadow-[2px_3px_0_#9B2226]'
                  : 'paper-btn-manila text-[#241C14]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Deck List
            </button>
            <button
              id="mode-stocktake-btn"
              type="button"
              onClick={() => setMode('stocktake')}
              className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-bold ${
                mode === 'stocktake'
                  ? 'paper-btn-crimson'
                  : 'paper-btn-manila text-[#241C14]'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Stocktake
            </button>
          </div>

          <button
            type="button"
            onClick={() => onTogglePlayTonight(deck)}
            className={`paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-xs font-bold ${
              deck.playTonight ? 'paper-btn-botanical' : 'paper-btn-manila'
            }`}
          >
            <Backpack className="h-3.5 w-3.5" />
            {deck.playTonight ? "Tonight's Bag ✓" : 'Game Night'}
          </button>

          <button
            id="copy-moxfield-list-btn"
            type="button"
            onClick={() => void handleCopyMoxfield()}
            title="Copy physical decklist in Moxfield/Archidekt text format"
            className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-xs font-bold"
          >
            <Copy className="h-3.5 w-3.5 text-[#6B5A48]" />
            Copy List
          </button>

          <button
            id="import-into-deck-btn"
            type="button"
            onClick={onOpenImportIntoDeck}
            className="paper-btn inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-xs font-bold"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[#6B5A48]" />
            Diff / Import
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5 rounded-[2px] border border-[#9B2226] bg-[#DFCFAF] px-2.5 py-1 text-xs">
              <span className="font-typewriter font-bold text-[#9B2226]">Discard?</span>
              <button
                id="confirm-delete-deck-btn"
                type="button"
                onClick={() => onDeleteDeck(deck.id)}
                className="paper-btn paper-btn-crimson rounded-[2px] px-2 py-0.5 text-[11px] font-bold"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="paper-btn rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete deck"
              title="Delete deck"
              className="paper-btn paper-btn-manila rounded-[2px] p-2 text-[#6B5A48] hover:text-[#9B2226]"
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
          highlightedCardId={highlightedCardId}
          onUpdateCardChecked={handleUpdateCardChecked}
          onAddFoundCard={(card) => handleAddCardInternal(card, true)}
          onResetAllCounts={handleResetAllCounts}
          onMarkAllStocktaked={handleMarkAllStocktaked}
          onCompleteStocktake={handleSaveStocktakeClick}
          onSelectCard={(card) => setSelectedCardId(card.id)}
          onPullFromOtherDeck={(fromDeckId, fromCardId, toCardId, cardName, fromDeckName) => {
            const ok = onTransferCopy({
              fromDeckId,
              fromCardId,
              toDeckId: deck.id,
              toCardId,
            })
            if (ok) {
              const targetCard = deck.cards.find((c) => c.id === toCardId)
              onShowToast(`Pulled ${cardName} from ${fromDeckName}`, {
                thumbnailUri: targetCard?.imageUri,
                cardName,
                onUndo: () => {
                  onTransferCopy({
                    fromDeckId: deck.id,
                    fromCardId: toCardId,
                    toDeckId: fromDeckId,
                    toCardId: fromCardId,
                  })
                },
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
          onAddCard={(card) => handleAddCardInternal(card, false)}
          onSelectCard={(card) => setSelectedCardId(card.id)}
        />
      )}

      {/* Informational Tokens Reference at the very bottom of created decks (not stocktaked) */}
      {!deck.isBinder && deck.cards.length > 0 && (
        <DeckTokensSection deckName={deck.name} cards={deck.cards} />
      )}

      {/* End-of-Stocktake Missing Cards Triage Slip */}
      {triageOpen && (
        <StocktakeTriageModal
          deckName={deck.name}
          checkedCount={readiness.checked}
          totalCount={readiness.total}
          missingItems={readiness.missingItems}
          onPullCard={(item) => {
            if (!item.bestSource) return
            const ok = onTransferCopy({
              fromDeckId: item.bestSource.deckId,
              fromCardId: item.bestSource.cardId,
              toDeckId: deck.id,
              toCardId: item.card.id,
            })
            if (ok) {
              onShowToast(`Pulled ${item.card.name} from ${item.bestSource.deckName}`, {
                thumbnailUri: item.card.imageUri,
                cardName: item.card.name,
              })
            }
          }}
          onCutCard={(cardId) => handleRemoveCard(cardId)}
          onStampAndClose={() => {
            setTriageOpen(false)
            commitStocktakeStamp()
          }}
          onClose={() => setTriageOpen(false)}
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
          onStowInBinder={(cardId) => {
            onStowInBinder(deck.id, cardId, selectedCard.name)
          }}
          onTransferFromOtherDeck={(fromDeckId, fromCardId) => {
            const ok = onTransferCopy({
              fromDeckId,
              fromCardId,
              toDeckId: deck.id,
              toCardId: selectedCard.id,
            })
            if (ok) {
              const sourceName = allDecks.find((d) => d.id === fromDeckId)?.name ?? 'other deck'
              onShowToast(`Moved ${selectedCard.name}: ${sourceName} → ${deck.name}`, {
                thumbnailUri: selectedCard.imageUri,
                cardName: selectedCard.name,
                onUndo: () => {
                  onTransferCopy({
                    fromDeckId: deck.id,
                    fromCardId: selectedCard.id,
                    toDeckId: fromDeckId,
                    toCardId: fromCardId,
                  })
                },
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
              onShowToast(`Moved ${selectedCard.name}: ${deck.name} → ${targetName}`, {
                thumbnailUri: selectedCard.imageUri,
                cardName: selectedCard.name,
                onUndo: () => {
                  onTransferCopy({
                    fromDeckId: toDeckId,
                    fromCardId: toCardId,
                    toDeckId: deck.id,
                    toCardId: selectedCard.id,
                  })
                },
              })
            }
          }}
        />
      )}
    </div>
  )
}
