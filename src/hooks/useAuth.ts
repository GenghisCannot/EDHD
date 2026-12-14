import { useEffect, useState, useCallback } from 'react'
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { auth, googleProvider } from '../lib/firebase'

export type AuthState = {
  user: User | null
  loading: boolean
  signingIn: boolean
  error: string | null
  signInWithGoogle: () => Promise<void>
  signOutUser: () => Promise<void>
  clearError: () => void
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setLoading(false)
    })
    return unsubscribe
  }, [])

  const signInWithGoogle = useCallback(async () => {
    setError(null)
    setSigningIn(true)
    try {
      await signInWithPopup(auth, googleProvider)
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? ''
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // User intentionally dismissed popup; don't show alarming error
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site.')
      } else if (code === 'auth/unauthorized-domain') {
        setError('This domain is not authorized in Firebase Auth settings.')
      } else {
        setError(err instanceof Error ? err.message : 'Failed to sign in with Google.')
      }
    } finally {
      setSigningIn(false)
    }
  }, [])

  const signOutUser = useCallback(async () => {
    setError(null)
    try {
      await signOut(auth)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to sign out.')
    }
  }, [])

  const clearError = useCallback(() => setError(null), [])

  return {
    user,
    loading,
    signingIn,
    error,
    signInWithGoogle,
    signOutUser,
    clearError,
  }
}
