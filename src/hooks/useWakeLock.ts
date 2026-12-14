import { useCallback, useEffect, useRef, useState } from 'react'

type WakeLockSentinelLike = {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (type: string, listener: () => void) => void
}

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
}

export function useWakeLock() {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator
  const [active, setActive] = useState(false)
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null)
  const wantedRef = useRef(false)

  const acquire = useCallback(async () => {
    const nav = navigator as NavigatorWithWakeLock
    if (!nav.wakeLock) return
    try {
      const sentinel = await nav.wakeLock.request('screen')
      sentinelRef.current = sentinel
      setActive(true)
      sentinel.addEventListener?.('release', () => {
        setActive(false)
      })
    } catch {
      setActive(false)
    }
  }, [])

  const release = useCallback(async () => {
    wantedRef.current = false
    if (sentinelRef.current && !sentinelRef.current.released) {
      try {
        await sentinelRef.current.release()
      } catch {
        // ignore
      }
    }
    sentinelRef.current = null
    setActive(false)
  }, [])

  const toggle = useCallback(async () => {
    if (wantedRef.current) {
      await release()
    } else {
      wantedRef.current = true
      await acquire()
    }
  }, [acquire, release])

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wantedRef.current) {
        void acquire()
      }
    }
    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      void release()
    }
  }, [acquire, release])

  return { supported, active, toggle, release }
}
