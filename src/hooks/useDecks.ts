import { useCallback, useEffect, useRef, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from '../lib/firebase'
import { loadLocalDecks, saveLocalDecks } from '../lib/localCache'
import { sanitizeDeck } from '../lib/backup'
import {
  addCardsToBinder,
  executeActivationAndCannibalize,
  executeBatchTransfers,
  stowCardInBinder,
  transferPhysicalCopy,
  type ExecuteActivationParams,
  type TransferPhysicalCopyParams,
} from '../lib/sharedCards'
import type { Deck, DeckCard, SyncStatus } from '../types/deck'

export const STOCKTAKE_DEBOUNCE_MS = 1500

function sortDecks(decks: Deck[]): Deck[] {
  return [...decks].sort((a, b) => {
    if (Boolean(a.isBinder) !== Boolean(b.isBinder)) return a.isBinder ? 1 : -1
    if (Boolean(a.playTonight) !== Boolean(b.playTonight)) return a.playTonight ? -1 : 1
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1
    return b.updatedAt.localeCompare(a.updatedAt)
  })
}

export type UseDecksResult = {
  decks: Deck[]
  hydrated: boolean
  syncStatus: SyncStatus
  syncError: string | null
  localOnlyDecks: Deck[]
  uploadLocalDecksToCloud: () => Promise<void>
  dismissLocalMerge: () => void
  saveDeckImmediate: (deck: Deck) => void
  saveDeckDebounced: (deck: Deck) => void
  deleteDeck: (deckId: string) => void
  transferCopy: (params: TransferPhysicalCopyParams) => boolean
  executeTransfers: (
    transfers: Array<{
      fromDeckId: string
      fromCardId: string
      toDeckId: string
      toCardId: string
    }>,
  ) => number
  stowInBinder: (fromDeckId: string, fromCardId: string) => boolean
  stowCutCardsInBinder: (cards: DeckCard[]) => number
  activateAndCannibalize: (params: ExecuteActivationParams) => number
  replaceAllDecks: (nextDecks: Deck[]) => Promise<void>
  mergeImportedDecks: (incoming: Deck[]) => Promise<void>
  flushPendingWrites: () => Promise<void>
}

export function useDecks(user: User | null): UseDecksResult {
  const [decks, setDecks] = useState<Deck[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local')
  const [syncError, setSyncError] = useState<string | null>(null)
  const [localOnlyDecks, setLocalOnlyDecks] = useState<Deck[]>([])

  const decksRef = useRef<Deck[]>([])
  const userRef = useRef<User | null>(user)

  useEffect(() => {
    decksRef.current = decks
  }, [decks])

  useEffect(() => {
    userRef.current = user
  }, [user])

  // Tracks per-deck 1.5s debounce timers and queued deck snapshots for stocktaking
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())
  const pendingDecksRef = useRef<Map<string, Deck>>(new Map())

  // Load local decks immediately on mount (local-first)
  useEffect(() => {
    let active = true
    loadLocalDecks().then((loaded) => {
      if (!active) return
      const sorted = sortDecks(loaded.map(sanitizeDeck))
      setDecks(sorted)
      decksRef.current = sorted
      setHydrated(true)
    })
    return () => {
      active = false
    }
  }, [])

  // Online / offline status tracking
  useEffect(() => {
    const handleOffline = () => {
      if (userRef.current) setSyncStatus('offline')
    }
    const handleOnline = () => {
      if (userRef.current) {
        setSyncStatus(pendingDecksRef.current.size > 0 ? 'pending' : 'synced')
      }
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  const writeDeckToFirestore = useCallback(async (uid: string, deck: Deck) => {
    const ref = doc(db, 'users', uid, 'decks', deck.id)
    await setDoc(ref, sanitizeDeck(deck))
  }, [])

  const flushPendingWrites = useCallback(async () => {
    const uid = userRef.current?.uid
    const pendingEntries = Array.from(pendingDecksRef.current.entries())

    for (const timer of debounceTimersRef.current.values()) {
      clearTimeout(timer)
    }
    debounceTimersRef.current.clear()

    if (!uid || pendingEntries.length === 0) {
      pendingDecksRef.current.clear()
      return
    }

    setSyncStatus('syncing')
    setSyncError(null)
    try {
      const batch = writeBatch(db)
      for (const [deckId, deck] of pendingEntries) {
        const ref = doc(db, 'users', uid, 'decks', deckId)
        batch.set(ref, sanitizeDeck(deck))
        pendingDecksRef.current.delete(deckId)
      }
      await batch.commit()
      setSyncStatus(navigator.onLine ? 'synced' : 'offline')
    } catch (err) {
      setSyncStatus('error')
      setSyncError(err instanceof Error ? err.message : 'Failed to sync stocktake changes.')
    }
  }, [])

  // Flush debounced writes on backgrounding / unload so rapid taps are never lost
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingWrites()
      }
    }
    const handlePageHide = () => {
      void flushPendingWrites()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', handlePageHide)
    }
  }, [flushPendingWrites])

  // Subscribe to Firestore real-time updates when signed in
  useEffect(() => {
    if (!hydrated || !user) return

    let firstSnapshot = true
    const decksCol = collection(db, 'users', user.uid, 'decks')
    const unsubscribe = onSnapshot(
      decksCol,
      { includeMetadataChanges: false },
      (snapshot) => {
        const remoteMap = new Map<string, Deck>()
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Deck
          if (data && typeof data.id === 'string') {
            remoteMap.set(docSnap.id, sanitizeDeck(data))
          }
        })

        // Detect pre-sign-in local decks not yet in cloud on initial sync
        if (firstSnapshot) {
          firstSnapshot = false
          const unsyncedLocal = decksRef.current.filter((localDeck) => !remoteMap.has(localDeck.id))
          if (unsyncedLocal.length > 0) {
            setLocalOnlyDecks(unsyncedLocal)
          }
        }

        // Preserve any locally dirty (debounced) decks so snapshots don't overwrite active taps
        const mergedMap = new Map<string, Deck>(remoteMap)
        for (const [deckId, pendingDeck] of pendingDecksRef.current.entries()) {
          mergedMap.set(deckId, pendingDeck)
        }

        const nextDecks = sortDecks(Array.from(mergedMap.values()))
        setDecks(nextDecks)
        decksRef.current = nextDecks
        void saveLocalDecks(nextDecks)

        if (pendingDecksRef.current.size > 0) {
          setSyncStatus('pending')
        } else {
          setSyncStatus(navigator.onLine ? 'synced' : 'offline')
        }
      },
      (err) => {
        setSyncStatus('error')
        setSyncError(err.message || 'Realtime sync interrupted.')
      },
    )

    return () => {
      void flushPendingWrites()
      unsubscribe()
    }
  }, [user, hydrated, flushPendingWrites])

  const commitLocalState = useCallback((nextDecks: Deck[]) => {
    const sorted = sortDecks(nextDecks)
    setDecks(sorted)
    decksRef.current = sorted
    void saveLocalDecks(sorted)
  }, [])

  const saveDeckImmediate = useCallback(
    (rawDeck: Deck) => {
      const deck = sanitizeDeck({ ...rawDeck, updatedAt: new Date().toISOString() })

      // Cancel any pending debounced write for this deck
      const existingTimer = debounceTimersRef.current.get(deck.id)
      if (existingTimer) {
        clearTimeout(existingTimer)
        debounceTimersRef.current.delete(deck.id)
      }
      pendingDecksRef.current.delete(deck.id)

      const exists = decksRef.current.some((d) => d.id === deck.id)
      const nextDecks = exists
        ? decksRef.current.map((d) => (d.id === deck.id ? deck : d))
        : [deck, ...decksRef.current]
      commitLocalState(nextDecks)

      const uid = userRef.current?.uid
      if (!uid) return

      setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
      setSyncError(null)
      writeDeckToFirestore(uid, deck)
        .then(() => {
          if (pendingDecksRef.current.size === 0) {
            setSyncStatus(navigator.onLine ? 'synced' : 'offline')
          }
        })
        .catch((err) => {
          setSyncStatus('error')
          setSyncError(err instanceof Error ? err.message : 'Failed to save deck.')
        })
    },
    [commitLocalState, writeDeckToFirestore],
  )

  const saveDeckDebounced = useCallback(
    (rawDeck: Deck) => {
      const deck = sanitizeDeck({ ...rawDeck, updatedAt: new Date().toISOString() })

      const nextDecks = decksRef.current.map((d) => (d.id === deck.id ? deck : d))
      commitLocalState(nextDecks)

      const uid = userRef.current?.uid
      if (!uid) return

      pendingDecksRef.current.set(deck.id, deck)
      setSyncStatus('pending')

      const prevTimer = debounceTimersRef.current.get(deck.id)
      if (prevTimer) {
        clearTimeout(prevTimer)
      }

      const timer = setTimeout(() => {
        debounceTimersRef.current.delete(deck.id)
        const latest = pendingDecksRef.current.get(deck.id)
        const currentUid = userRef.current?.uid
        if (!latest || !currentUid) {
          pendingDecksRef.current.delete(deck.id)
          return
        }

        setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
        setSyncError(null)

        writeDeckToFirestore(currentUid, latest)
          .then(() => {
            // Only remove if no newer local write queued during the network roundtrip
            if (pendingDecksRef.current.get(deck.id) === latest) {
              pendingDecksRef.current.delete(deck.id)
            }
            if (pendingDecksRef.current.size === 0) {
              setSyncStatus(navigator.onLine ? 'synced' : 'offline')
            } else {
              setSyncStatus('pending')
            }
          })
          .catch((err) => {
            setSyncStatus('error')
            setSyncError(err instanceof Error ? err.message : 'Failed to sync stocktake.')
          })
      }, STOCKTAKE_DEBOUNCE_MS)

      debounceTimersRef.current.set(deck.id, timer)
    },
    [commitLocalState, writeDeckToFirestore],
  )

  const deleteDeck = useCallback(
    (deckId: string) => {
      const existingTimer = debounceTimersRef.current.get(deckId)
      if (existingTimer) {
        clearTimeout(existingTimer)
        debounceTimersRef.current.delete(deckId)
      }
      pendingDecksRef.current.delete(deckId)

      const nextDecks = decksRef.current.filter((d) => d.id !== deckId)
      commitLocalState(nextDecks)

      const uid = userRef.current?.uid
      if (!uid) return

      setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
      deleteDoc(doc(db, 'users', uid, 'decks', deckId))
        .then(() => {
          setSyncStatus(navigator.onLine ? 'synced' : 'offline')
        })
        .catch((err) => {
          setSyncStatus('error')
          setSyncError(err instanceof Error ? err.message : 'Failed to delete deck.')
        })
    },
    [commitLocalState],
  )

  const transferCopy = useCallback(
    (params: TransferPhysicalCopyParams): boolean => {
      const result = transferPhysicalCopy(decksRef.current, params)
      if (!result) return false

      commitLocalState(result.decks)

      const uid = userRef.current?.uid
      if (!uid) return true

      const [fromId, toId] = result.updatedDeckIds
      for (const id of [fromId, toId]) {
        const timer = debounceTimersRef.current.get(id)
        if (timer) {
          clearTimeout(timer)
          debounceTimersRef.current.delete(id)
        }
        pendingDecksRef.current.delete(id)
      }

      const fromDeck = result.decks.find((d) => d.id === fromId)
      const toDeck = result.decks.find((d) => d.id === toId)
      if (fromDeck && toDeck) {
        setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
        const batch = writeBatch(db)
        batch.set(doc(db, 'users', uid, 'decks', fromDeck.id), sanitizeDeck(fromDeck))
        batch.set(doc(db, 'users', uid, 'decks', toDeck.id), sanitizeDeck(toDeck))
        batch
          .commit()
          .then(() => {
            setSyncStatus(navigator.onLine ? 'synced' : 'offline')
          })
          .catch((err) => {
            setSyncStatus('error')
            setSyncError(err instanceof Error ? err.message : 'Failed to sync swap.')
          })
      }

      return true
    },
    [commitLocalState],
  )

  const uploadLocalDecksToCloud = useCallback(async () => {
    const uid = userRef.current?.uid
    if (!uid || localOnlyDecks.length === 0) return

    setSyncStatus('syncing')
    setSyncError(null)
    try {
      const batch = writeBatch(db)
      for (const deck of localOnlyDecks) {
        batch.set(doc(db, 'users', uid, 'decks', deck.id), sanitizeDeck(deck))
      }
      await batch.commit()
      setLocalOnlyDecks([])
      setSyncStatus(navigator.onLine ? 'synced' : 'offline')
    } catch (err) {
      setSyncStatus('error')
      setSyncError(err instanceof Error ? err.message : 'Failed to upload local decks.')
    }
  }, [localOnlyDecks])

  const dismissLocalMerge = useCallback(() => {
    setLocalOnlyDecks([])
  }, [])

  const mergeImportedDecks = useCallback(
    async (incoming: Deck[]) => {
      const sanitized = incoming.map(sanitizeDeck)
      const byId = new Map<string, Deck>()
      for (const deck of decksRef.current) byId.set(deck.id, deck)
      for (const deck of sanitized) byId.set(deck.id, deck)
      const merged = Array.from(byId.values())
      commitLocalState(merged)

      const uid = userRef.current?.uid
      if (!uid) return

      setSyncStatus('syncing')
      try {
        const batch = writeBatch(db)
        for (const deck of sanitized) {
          batch.set(doc(db, 'users', uid, 'decks', deck.id), deck)
        }
        await batch.commit()
        setSyncStatus(navigator.onLine ? 'synced' : 'offline')
      } catch (err) {
        setSyncStatus('error')
        setSyncError(err instanceof Error ? err.message : 'Failed to sync imported decks.')
      }
    },
    [commitLocalState],
  )

  const replaceAllDecks = useCallback(
    async (incoming: Deck[]) => {
      const sanitized = incoming.map(sanitizeDeck)
      const previousIds = decksRef.current.map((d) => d.id)
      const nextIds = new Set(sanitized.map((d) => d.id))
      commitLocalState(sanitized)

      const uid = userRef.current?.uid
      if (!uid) return

      setSyncStatus('syncing')
      try {
        const batch = writeBatch(db)
        for (const oldId of previousIds) {
          if (!nextIds.has(oldId)) {
            batch.delete(doc(db, 'users', uid, 'decks', oldId))
          }
        }
        for (const deck of sanitized) {
          batch.set(doc(db, 'users', uid, 'decks', deck.id), deck)
        }
        await batch.commit()
        setSyncStatus(navigator.onLine ? 'synced' : 'offline')
      } catch (err) {
        setSyncStatus('error')
        setSyncError(err instanceof Error ? err.message : 'Failed to replace cloud decks.')
      }
    },
    [commitLocalState],
  )

  const syncTouchedDecks = useCallback((nextDecks: Deck[], updatedDeckIds: string[], errLabel: string) => {
    const uid = userRef.current?.uid
    if (!uid || updatedDeckIds.length === 0) return

    for (const id of updatedDeckIds) {
      const timer = debounceTimersRef.current.get(id)
      if (timer) {
        clearTimeout(timer)
        debounceTimersRef.current.delete(id)
      }
      pendingDecksRef.current.delete(id)
    }

    setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
    const batch = writeBatch(db)
    for (const id of updatedDeckIds) {
      const updatedDeck = nextDecks.find((d) => d.id === id)
      if (updatedDeck) {
        batch.set(doc(db, 'users', uid, 'decks', id), sanitizeDeck(updatedDeck))
      }
    }
    batch
      .commit()
      .then(() => {
        setSyncStatus(navigator.onLine ? 'synced' : 'offline')
      })
      .catch((err) => {
        setSyncStatus('error')
        setSyncError(err instanceof Error ? err.message : errLabel)
      })
  }, [])

  const executeTransfers = useCallback(
    (
      transfers: Array<{
        fromDeckId: string
        fromCardId: string
        toDeckId: string
        toCardId: string
      }>,
    ): number => {
      const result = executeBatchTransfers(decksRef.current, transfers)
      if (result.transferredCount === 0) return 0
      commitLocalState(result.decks)
      syncTouchedDecks(result.decks, result.updatedDeckIds, 'Failed to sync batch transfers.')
      return result.transferredCount
    },
    [commitLocalState, syncTouchedDecks],
  )

  const stowInBinder = useCallback(
    (fromDeckId: string, fromCardId: string): boolean => {
      const result = stowCardInBinder(decksRef.current, { fromDeckId, fromCardId })
      if (!result) return false
      commitLocalState(result.decks)
      syncTouchedDecks(result.decks, result.updatedDeckIds, 'Failed to sync Staple Binder.')
      return true
    },
    [commitLocalState, syncTouchedDecks],
  )

  const stowCutCardsInBinder = useCallback(
    (cards: DeckCard[]): number => {
      const stowable = cards.filter((c) => !c.isBasicLand && c.checkedCount > 0)
      const result = addCardsToBinder(decksRef.current, stowable)
      if (!result) return 0
      commitLocalState(result.decks)
      syncTouchedDecks(result.decks, [result.binderId], 'Failed to sync Staple Binder.')
      return stowable.length
    },
    [commitLocalState, syncTouchedDecks],
  )

  const activateAndCannibalize = useCallback(
    (params: ExecuteActivationParams): number => {
      const result = executeActivationAndCannibalize(decksRef.current, params)
      if (!result) return 0

      commitLocalState(result.decks)
      syncTouchedDecks(result.decks, result.updatedDeckIds, 'Failed to sync manifest transfer.')
      return result.transferredCount
    },
    [commitLocalState, syncTouchedDecks],
  )

  return {
    decks,
    hydrated,
    syncStatus: user ? syncStatus : 'local',
    syncError: user ? syncError : null,
    localOnlyDecks: user ? localOnlyDecks : [],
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
  }
}
