import { useCallback, useState } from 'react'

export type CardViewMode = 'large' | 'small' | 'list'
export type CardSortMode = 'type' | 'alpha'

const VIEW_MODE_KEY = 'edhd_pref_view_mode_v1'
const SORT_MODE_KEY = 'edhd_pref_sort_mode_v1'

function readViewMode(): CardViewMode {
  try {
    const stored = localStorage.getItem(VIEW_MODE_KEY)
    if (stored === 'large' || stored === 'small' || stored === 'list') {
      return stored
    }
  } catch {
    // Ignore storage errors (private mode / unavailable)
  }
  return 'list'
}

function readSortMode(): CardSortMode {
  try {
    const stored = localStorage.getItem(SORT_MODE_KEY)
    if (stored === 'type' || stored === 'alpha') {
      return stored
    }
  } catch {
    // Ignore storage errors
  }
  return 'type'
}

export function useDisplayPrefs() {
  const [viewMode, setViewModeState] = useState<CardViewMode>(readViewMode)
  const [sortMode, setSortModeState] = useState<CardSortMode>(readSortMode)

  const setViewMode = useCallback((next: CardViewMode) => {
    setViewModeState(next)
    try {
      localStorage.setItem(VIEW_MODE_KEY, next)
    } catch {
      // Ignore storage quota errors
    }
  }, [])

  const setSortMode = useCallback((next: CardSortMode) => {
    setSortModeState(next)
    try {
      localStorage.setItem(SORT_MODE_KEY, next)
    } catch {
      // Ignore storage quota errors
    }
  }, [])

  return { viewMode, setViewMode, sortMode, setSortMode }
}
