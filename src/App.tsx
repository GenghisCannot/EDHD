import { useCallback, useMemo, useState } from 'react'
import { AlertCircle, CloudUpload, X } from 'lucide-react'
import { DeckDetail, type DeckDetailMode } from './components/DeckDetail'
import { DeckGrid } from './components/DeckGrid'
import { Header, type AppTab } from './components/Header'
import { ImportBackupModal } from './components/ImportBackupModal'
import { ImportDeckModal } from './components/ImportDeckModal'
import { SharedCardsView } from './components/SharedCardsView'
import { UndoToast, type ToastAction } from './components/UndoToast'
import { useAuth } from './hooks/useAuth'
import { useDecks } from './hooks/useDecks'
import { parseBackupJson, triggerJsonDownload } from './lib/backup'
import { buildSharedCardGroups } from './lib/sharedCards'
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
    replaceAllDecks,
    mergeImportedDecks,
    flushPendingWrites,
  } = useDecks(auth.user)

  const [activeTab, setActiveTab] = useState<AppTab>('decks')
  const [openDeckId, setOpenDeckId] = useState<string | null>(null)
  const [openDeckMode, setOpenDeckMode] = useState<DeckDetailMode>('list')
  const [importModalTargetDeckId, setImportModalTargetDeckId] = useState<string | null | undefined>(
    undefined,
  )
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string
    decks: Deck[]
  } | null>(null)
  const [bannerError, setBannerError] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastAction | null>(null)

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    setToast({
      id: `${Date.now()}-${Math.random()}`,
      message,
      onUndo,
    })
  }, [])

  const openDeck = useMemo(
    () => (openDeckId ? decks.find((d) => d.id === openDeckId) ?? null : null),
    [decks, openDeckId],
  )

  const importModalTargetDeck = useMemo(() => {
    if (!importModalTargetDeckId) return null
    return decks.find((d) => d.id === importModalTargetDeckId) ?? null
  }, [decks, importModalTargetDeckId])

  const sharedCardCount = useMemo(() => buildSharedCardGroups(decks).length, [decks])

  const handleSelectTab = (tab: AppTab) => {
    void flushPendingWrites()
    setOpenDeckId(null)
    setActiveTab(tab)
  }

  const handleOpenDeck = (deckId: string, initialMode: DeckDetailMode = 'list') => {
    void flushPendingWrites()
    setOpenDeckMode(initialMode)
    setOpenDeckId(deckId)
    setActiveTab('decks')
  }

  const handleCreateEmptyDeck = () => {
    const now = new Date().toISOString()
    const newDeck: Deck = {
      id: crypto.randomUUID(),
      name: `New Commander Deck`,
      status: 'active',
      commanderIds: [],
      cards: [],
      lastStocktakedAt: null,
      updatedAt: now,
    }
    saveDeckImmediate(newDeck)
    setOpenDeckMode('list')
    setOpenDeckId(newDeck.id)
    showToast('Created blank deck — search Scryfall or paste a list to add cards')
  }

  const handleExportJson = () => {
    triggerJsonDownload(decks)
    showToast(`Exported ${decks.length} deck${decks.length === 1 ? '' : 's'} to JSON`)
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
    <div className="min-h-dvh bg-[#111214] text-[#ece9e2]">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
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

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
        {/* Error Banner */}
        {combinedError && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{combinedError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setBannerError(null)
                auth.clearError()
              }}
              aria-label="Dismiss error"
              className="rounded p-0.5 text-rose-300 hover:bg-rose-500/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Local-to-Cloud Merge Banner after Sign-In */}
        {auth.user && localOnlyDecks.length > 0 && (
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs">
              <CloudUpload className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <p className="font-semibold text-amber-100">
                  {localOnlyDecks.length} local deck{localOnlyDecks.length === 1 ? '' : 's'} not
                  yet in your cloud library
                </p>
                <p className="mt-0.5 text-amber-200/80">
                  Upload them to sync across all your devices, or dismiss to keep only cloud decks.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void uploadLocalDecksToCloud()}
                className="rounded-lg bg-[#d99a3c] px-3 py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#eab762]"
              >
                Upload to Cloud
              </button>
              <button
                type="button"
                onClick={dismissLocalMerge}
                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-[#ece9e2] hover:bg-white/10"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!hydrated ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="card-surface h-64 animate-pulse rounded-2xl bg-[#181a1e]"
              />
            ))}
          </div>
        ) : activeTab === 'shared' ? (
          <SharedCardsView
            decks={decks}
            onTransferCopy={transferCopy}
            onOpenDeck={(deckId) => handleOpenDeck(deckId, 'list')}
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
              showToast('Deleted deck')
            }}
            onOpenImportIntoDeck={() => setImportModalTargetDeckId(openDeck.id)}
            onTransferCopy={transferCopy}
            onShowToast={showToast}
          />
        ) : (
          <DeckGrid
            decks={decks}
            onOpenDeck={handleOpenDeck}
            onCreateEmptyDeck={handleCreateEmptyDeck}
            onOpenImportModal={() => setImportModalTargetDeckId(null)}
            onToggleDeckStatus={(deck) => {
              const nextStatus = deck.status === 'active' ? 'inactive' : 'active'
              saveDeckImmediate({ ...deck, status: nextStatus })
              showToast(
                `${deck.name} marked ${nextStatus}`,
                () => saveDeckImmediate(deck),
              )
            }}
            onOpenSharedTab={() => setActiveTab('shared')}
          />
        )}
      </main>

      {/* Bulk Decklist Paste Import Modal */}
      {importModalTargetDeckId !== undefined && (
        <ImportDeckModal
          existingDecks={decks}
          targetDeck={importModalTargetDeck}
          onClose={() => setImportModalTargetDeckId(undefined)}
          onCompleteImport={(importedDeck, duplicateCount) => {
            saveDeckImmediate(importedDeck)
            setOpenDeckMode('list')
            setOpenDeckId(importedDeck.id)
            const dupSuffix =
              duplicateCount > 0
                ? ` · ${duplicateCount} shared with other decks`
                : ''
            showToast(
              `Imported ${importedDeck.name} (${importedDeck.cards.reduce((s, c) => s + c.quantity, 0)} cards${dupSuffix})`,
            )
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
              showToast(`Merged ${incoming.length} deck${incoming.length === 1 ? '' : 's'} from backup`),
            )
          }}
          onReplace={() => {
            const incoming = pendingBackup.decks
            setPendingBackup(null)
            setOpenDeckId(null)
            void replaceAllDecks(incoming).then(() =>
              showToast(`Replaced library with ${incoming.length} deck${incoming.length === 1 ? '' : 's'}`),
            )
          }}
        />
      )}

      <UndoToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
