import { useCallback, useMemo, useState } from 'react'
import { AlertCircle, CloudUpload, X } from 'lucide-react'
import { CannibalizeDrawer } from './components/CannibalizeDrawer'
import { DeckDetail, type DeckDetailMode } from './components/DeckDetail'
import { DeckGrid } from './components/DeckGrid'
import { GameNightDrawer } from './components/GameNightDrawer'
import { Header, type AppTab } from './components/Header'
import { ImportBackupModal } from './components/ImportBackupModal'
import { ImportDeckModal } from './components/ImportDeckModal'
import { SharedCardsView, type SharedSubTab } from './components/SharedCardsView'
import { UndoToast, type ToastAction } from './components/UndoToast'
import { useAuth } from './hooks/useAuth'
import { useDecks } from './hooks/useDecks'
import { parseBackupJson, triggerJsonDownload } from './lib/backup'
import { buildSharedCardGroups, getDeckReadiness } from './lib/sharedCards'
import type { Deck } from './types/deck'

export default function App() {
  const auth = useAuth()
  const {
    decks,
    hydrated,
    syncStatus,
    syncError,
    localOnlyDecks,
    uploadLocalDecksToCloud,
    dismissLocalMerge,
    saveDeckImmediate,
    saveDeckDebounced,
    deleteDeck,
    transferCopy,
    executeTransfers,
    stowInBinder,
    stowCutCardsInBinder,
    activateAndCannibalize,
    replaceAllDecks,
    mergeImportedDecks,
    flushPendingWrites,
  } = useDecks(auth.user)

  const [activeTab, setActiveTab] = useState<AppTab>('decks')
  const [sharedInitialSubTab, setSharedInitialSubTab] = useState<SharedSubTab>('prep')
  const [openDeckId, setOpenDeckId] = useState<string | null>(null)
  const [openDeckMode, setOpenDeckMode] = useState<DeckDetailMode>('list')
  const [cannibalizeDeckId, setCannibalizeDeckId] = useState<string | null>(null)
  const [gameNightOpen, setGameNightOpen] = useState(false)
  const [importModalTargetDeckId, setImportModalTargetDeckId] = useState<string | null | undefined>(
    undefined,
  )
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string
    decks: Deck[]
  } | null>(null)
  const [bannerError, setBannerError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastAction | null>(null)

  const showToast = useCallback(
    (
      message: string,
      options?: { onUndo?: () => void; thumbnailUri?: string; cardName?: string },
    ) => {
      setToast({
        id: `${Date.now()}-${Math.random()}`,
        message,
        onUndo: options?.onUndo,
        thumbnailUri: options?.thumbnailUri,
        cardName: options?.cardName,
      })
    },
    [],
  )

  const openDeck = useMemo(
    () => (openDeckId ? decks.find((d) => d.id === openDeckId) ?? null : null),
    [decks, openDeckId],
  )

  const cannibalizeDeck = useMemo(
    () => (cannibalizeDeckId ? decks.find((d) => d.id === cannibalizeDeckId) ?? null : null),
    [decks, cannibalizeDeckId],
  )

  const importModalTargetDeck = useMemo(() => {
    if (!importModalTargetDeckId) return null
    return decks.find((d) => d.id === importModalTargetDeckId) ?? null
  }, [decks, importModalTargetDeckId])

  const sharedCardCount = useMemo(() => buildSharedCardGroups(decks).length, [decks])

  const handleSelectTab = (tab: AppTab, subTab?: SharedSubTab) => {
    void flushPendingWrites()
    setOpenDeckId(null)
    if (subTab) setSharedInitialSubTab(subTab)
    setActiveTab(tab)
  }

  const handleOpenDeck = (deckId: string, initialMode: DeckDetailMode = 'list') => {
    void flushPendingWrites()
    setOpenDeckMode(initialMode)
    setOpenDeckId(deckId)
    setActiveTab('decks')
  }

  const handleTogglePlayTonight = useCallback(
    (deck: Deck) => {
      const nextTonight = !deck.playTonight
      saveDeckImmediate({
        ...deck,
        playTonight: nextTonight,
        // Nominating an inactive deck for tonight promotes it to active? No — keep status intact so user stays in control!
      })
      showToast(
        nextTonight
          ? `Packed ${deck.name} into Tonight's Bag`
          : `Benched ${deck.name} for tonight`,
        { onUndo: () => saveDeckImmediate(deck) },
      )
    },
    [saveDeckImmediate, showToast],
  )

  const handleReclaimAllForDeck = useCallback(
    (deck: Deck) => {
      const readiness = getDeckReadiness(deck, decks)
      const transfers = readiness.reclaimableItems
        .filter((item) => item.bestSource !== null)
        .map((item) => ({
          fromDeckId: item.bestSource!.deckId,
          fromCardId: item.bestSource!.cardId,
          toDeckId: deck.id,
          toCardId: item.card.id,
        }))

      if (transfers.length === 0) return
      const moved = executeTransfers(transfers)
      if (moved > 0) {
        showToast(
          `Reclaimed ${moved} borrowed staple${moved === 1 ? '' : 's'} back into ${deck.name}`,
        )
      }
    },
    [decks, executeTransfers, showToast],
  )

  const handleCreateEmptyDeck = () => {
    const now = new Date().toISOString()
    const newDeck: Deck = {
      id: crypto.randomUUID(),
      name: 'New Commander Folio',
      status: 'active',
      commanderIds: [],
      cards: [],
      lastStocktakedAt: null,
      updatedAt: now,
    }
    saveDeckImmediate(newDeck)
    setOpenDeckMode('list')
    setOpenDeckId(newDeck.id)
    showToast('Created blank folio — search Scryfall or paste a list to add cards')
  }

  const handleExportJson = () => {
    triggerJsonDownload(decks)
    showToast(`Exported ${decks.length} folio${decks.length === 1 ? '' : 's'} to JSON`)
  }

  const handleImportJsonFile = async (file: File) => {
    setBannerError(null)
    try {
      const text = await file.text()
      const parsed = parseBackupJson(text)
      setPendingBackup({ fileName: file.name, decks: parsed })
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not parse JSON backup file.')
    }
  }

  const combinedError = bannerError ?? auth.error ?? syncError

  return (
    <div className="relative min-h-dvh bg-[#E6DAC3] text-[#241C14]">
      {/* Fixed SVG feTurbulence Paper-Fiber Grain Overlay */}
      <svg aria-hidden="true" className="paper-grain-overlay h-full w-full">
        <filter id="edhd-paper-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#edhd-paper-grain)" />
      </svg>

      <Header
        activeTab={activeTab}
        onSelectTab={(tab) => handleSelectTab(tab)}
        sharedCount={sharedCardCount}
        user={auth.user}
        authLoading={auth.loading}
        signingIn={auth.signingIn}
        onSignIn={() => void auth.signInWithGoogle()}
        onSignOut={() => {
          void flushPendingWrites().then(() => auth.signOutUser())
        }}
        syncStatus={syncStatus}
        onExportJson={handleExportJson}
        onImportJsonFile={(file) => void handleImportJsonFile(file)}
      />

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 sm:px-6">
        {/* Error Slip */}
        {combinedError && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-[3px] border-[1.5px] border-[#9B2226] bg-[#F5EEDB] px-4 py-3 font-typewriter text-xs font-bold text-[#9B2226] shadow-[2px_3px_0_#9B2226]">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{combinedError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setBannerError(null)
                auth.clearError()
              }}
              aria-label="Dismiss error"
              className="rounded p-0.5 hover:bg-[#9B2226]/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Local-to-Cloud Merge Banner after Sign-In */}
        {auth.user && localOnlyDecks.length > 0 && (
          <div className="manila-sheet mb-5 flex flex-col gap-3 rounded-[3px] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs">
              <CloudUpload className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2226]" />
              <div>
                <p className="font-typewriter font-bold text-[#241C14]">
                  {localOnlyDecks.length} local folio{localOnlyDecks.length === 1 ? '' : 's'} not
                  yet archived in cloud
                </p>
                <p className="mt-0.5 font-serif text-sm text-[#6B5A48]">
                  Upload them to sync across all your devices, or dismiss to keep only cloud
                  folios.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void uploadLocalDecksToCloud()}
                className="paper-btn paper-btn-crimson rounded-[2px] px-3 py-1.5 text-xs font-bold"
              >
                Upload to Cloud
              </button>
              <button
                type="button"
                onClick={dismissLocalMerge}
                className="paper-btn rounded-[2px] px-3 py-1.5 text-xs font-bold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!hydrated ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="vellum-sheet h-64 animate-pulse rounded-[3px] bg-[#DFCFAF]/70"
              />
            ))}
          </div>
        ) : activeTab === 'shared' ? (
          <SharedCardsView
            key={sharedInitialSubTab}
            decks={decks}
            initialSubTab={sharedInitialSubTab}
            onTransferCopy={transferCopy}
            onRemoveFromBinder={(binderDeck, cardId, cardName) => {
              const prevBinder = binderDeck
              saveDeckImmediate({
                ...binderDeck,
                cards: binderDeck.cards.filter((c) => c.id !== cardId),
              })
              showToast(`Removed ${cardName} from Staple Binder`, {
                onUndo: () => saveDeckImmediate(prevBinder),
              })
            }}
            onOpenDeck={(deckId) => handleOpenDeck(deckId, 'list')}
            onOpenGameNightDrawer={() => setGameNightOpen(true)}
            onShowToast={showToast}
          />
        ) : openDeck ? (
          <DeckDetail
            key={`${openDeck.id}:${openDeckMode}`}
            deck={openDeck}
            allDecks={decks}
            initialMode={openDeckMode}
            onBack={() => {
              void flushPendingWrites()
              setOpenDeckId(null)
            }}
            onSaveImmediate={saveDeckImmediate}
            onSaveDebounced={saveDeckDebounced}
            onDeleteDeck={(deckId) => {
              deleteDeck(deckId)
              setOpenDeckId(null)
              showToast('Discarded folio')
            }}
            onOpenImportIntoDeck={() => setImportModalTargetDeckId(openDeck.id)}
            onOpenCannibalize={(deck) => setCannibalizeDeckId(deck.id)}
            onTogglePlayTonight={handleTogglePlayTonight}
            onReclaimAllForDeck={handleReclaimAllForDeck}
            onStowInBinder={(fromDeckId, fromCardId, cardName) => {
              const ok = stowInBinder(fromDeckId, fromCardId)
              if (ok) {
                showToast(`Stowed ${cardName} in Staple Binder`)
              }
            }}
            onTransferCopy={transferCopy}
            onShowToast={showToast}
          />
        ) : (
          <DeckGrid
            decks={decks}
            onOpenDeck={handleOpenDeck}
            onCreateEmptyDeck={handleCreateEmptyDeck}
            onOpenImportModal={() => setImportModalTargetDeckId(null)}
            onShelveDeck={(deck) => {
              saveDeckImmediate({ ...deck, status: 'inactive', playTonight: false })
              showToast(`Shelved ${deck.name} as Inactive`, {
                onUndo: () => saveDeckImmediate(deck),
              })
            }}
            onOpenCannibalize={(deck) => setCannibalizeDeckId(deck.id)}
            onTogglePlayTonight={handleTogglePlayTonight}
            onOpenGameNightDrawer={() => setGameNightOpen(true)}
            onReclaimAllForDeck={handleReclaimAllForDeck}
            onOpenSharedTab={(subTab) => handleSelectTab('shared', subTab ?? 'all')}
          />
        )}
      </main>

      {/* Game Night Bag & Unified Pull Manifest Drawer */}
      {gameNightOpen && (
        <GameNightDrawer
          decks={decks}
          onClose={() => setGameNightOpen(false)}
          onTogglePlayTonight={handleTogglePlayTonight}
          onExecuteTransfers={(transfers, label) => {
            const count = executeTransfers(transfers)
            if (count > 0) {
              showToast(label)
            }
          }}
        />
      )}

      {/* Perforated Manila Transfer Manifest Drawer (Activate & Cannibalize) */}
      {cannibalizeDeck && (
        <CannibalizeDrawer
          key={cannibalizeDeck.id}
          targetDeck={cannibalizeDeck}
          allDecks={decks}
          onClose={() => setCannibalizeDeckId(null)}
          onConfirmActivate={({ targetDeckId, transfers, shelveDonorDeckIds }) => {
            const targetName = cannibalizeDeck.name
            const movedCount = activateAndCannibalize({
              targetDeckId,
              transfers,
              shelveDonorDeckIds,
            })
            setCannibalizeDeckId(null)
            showToast(
              movedCount > 0
                ? `Activated ${targetName} & pulled ${movedCount} staple${movedCount === 1 ? '' : 's'}`
                : `Activated ${targetName}`,
            )
          }}
        />
      )}

      {/* Bulk Decklist Paste / Smart Diff Import Modal */}
      {importModalTargetDeckId !== undefined && (
        <ImportDeckModal
          existingDecks={decks}
          targetDeck={importModalTargetDeck}
          onClose={() => setImportModalTargetDeckId(undefined)}
          onCompleteImport={(importedDeck, duplicateCount, cutCardsToStow) => {
            saveDeckImmediate(importedDeck)
            let stowed = 0
            if (cutCardsToStow && cutCardsToStow.length > 0) {
              stowed = stowCutCardsInBinder(cutCardsToStow)
            }
            setOpenDeckMode('list')
            setOpenDeckId(importedDeck.id)
            const parts: string[] = [
              `${importedDeck.cards.reduce((s, c) => s + c.quantity, 0)} cards`,
            ]
            if (duplicateCount > 0) parts.push(`${duplicateCount} shared`)
            if (stowed > 0) parts.push(`${stowed} cut stowed in Binder`)
            showToast(`Updated ${importedDeck.name} (${parts.join(' · ')})`)
          }}
        />
      )}

      {/* JSON Backup Import Modal */}
      {pendingBackup && (
        <ImportBackupModal
          decks={pendingBackup.decks}
          fileName={pendingBackup.fileName}
          onClose={() => setPendingBackup(null)}
          onMerge={() => {
            const incoming = pendingBackup.decks
            setPendingBackup(null)
            void mergeImportedDecks(incoming).then(() =>
              showToast(
                `Merged ${incoming.length} folio${incoming.length === 1 ? '' : 's'} from archive`,
              ),
            )
          }}
          onReplace={() => {
            const incoming = pendingBackup.decks
            setPendingBackup(null)
            setOpenDeckId(null)
            void replaceAllDecks(incoming).then(() =>
              showToast(
                `Replaced ledger with ${incoming.length} folio${incoming.length === 1 ? '' : 's'}`,
              ),
            )
          }}
        />
      )}

      <UndoToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
