import type { Deck } from '../types/deck'

const DB_NAME = 'edhd_cache_db'
const DB_VERSION = 1
const SCRYFALL_STORE = 'scryfall_cache'
const APP_STORE = 'app_state'
const LOCAL_DECKS_KEY = 'local_decks_v1'
const LS_DECKS_KEY = 'edhd_local_decks_v1'
const LS_SCRYFALL_PREFIX = 'edhd_scry_v1:'

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000 // 24 hours

type CacheEnvelope<T> = {
  key: string
  value: T
  cachedAt: number
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null)
  }
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION)
        request.onupgradeneeded = () => {
          const db = request.result
          if (!db.objectStoreNames.contains(SCRYFALL_STORE)) {
            db.createObjectStore(SCRYFALL_STORE, { keyPath: 'key' })
          }
          if (!db.objectStoreNames.contains(APP_STORE)) {
            db.createObjectStore(APP_STORE, { keyPath: 'key' })
          }
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
  }
  return dbPromise
}

export async function getCachedValue<T>(
  key: string,
  ttlMs: number = CACHE_TTL_MS,
  now: number = Date.now(),
): Promise<T | null> {
  const db = await openDb()
  if (db) {
    try {
      const record = await new Promise<CacheEnvelope<T> | undefined>((resolve, reject) => {
        const tx = db.transaction(SCRYFALL_STORE, 'readonly')
        const req = tx.objectStore(SCRYFALL_STORE).get(key)
        req.onsuccess = () => resolve(req.result as CacheEnvelope<T> | undefined)
        req.onerror = () => reject(req.error)
      })
      if (record) {
        if (now - record.cachedAt <= ttlMs) {
          return record.value
        }
        return null
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    const raw = localStorage.getItem(LS_SCRYFALL_PREFIX + key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CacheEnvelope<T>
    if (now - parsed.cachedAt <= ttlMs) {
      return parsed.value
    }
    localStorage.removeItem(LS_SCRYFALL_PREFIX + key)
  } catch {
    // Ignore storage read errors
  }
  return null
}

export async function setCachedValue<T>(
  key: string,
  value: T,
  now: number = Date.now(),
): Promise<void> {
  const envelope: CacheEnvelope<T> = { key, value, cachedAt: now }
  const db = await openDb()
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(SCRYFALL_STORE, 'readwrite')
        tx.objectStore(SCRYFALL_STORE).put(envelope)
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
      return
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    localStorage.setItem(LS_SCRYFALL_PREFIX + key, JSON.stringify(envelope))
  } catch {
    // Quota exceeded or unavailable; ignore gracefully
  }
}

export async function loadLocalDecks(): Promise<Deck[]> {
  const db = await openDb()
  if (db) {
    try {
      const record = await new Promise<{ key: string; value: Deck[] } | undefined>(
        (resolve, reject) => {
          const tx = db.transaction(APP_STORE, 'readonly')
          const req = tx.objectStore(APP_STORE).get(LOCAL_DECKS_KEY)
          req.onsuccess = () => resolve(req.result as { key: string; value: Deck[] } | undefined)
          req.onerror = () => reject(req.error)
        },
      )
      if (record && Array.isArray(record.value)) {
        return record.value
      }
    } catch {
      // Fall back to localStorage
    }
  }

  try {
    const raw = localStorage.getItem(LS_DECKS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as Deck[]) : []
  } catch {
    return []
  }
}

export async function saveLocalDecks(decks: Deck[]): Promise<void> {
  const db = await openDb()
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(APP_STORE, 'readwrite')
        tx.objectStore(APP_STORE).put({ key: LOCAL_DECKS_KEY, value: decks })
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
    } catch {
      // Fall through to localStorage backup
    }
  }

  try {
    localStorage.setItem(LS_DECKS_KEY, JSON.stringify(decks))
  } catch {
    // Ignore storage quota errors
  }
}
