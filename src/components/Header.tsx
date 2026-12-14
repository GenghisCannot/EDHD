import { useRef, useState } from 'react'
import {
  ArrowLeftRight,
  Cloud,
  CloudOff,
  Download,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Upload,
  AlertCircle,
  Check,
} from 'lucide-react'
import type { User } from 'firebase/auth'
import type { SyncStatus } from '../types/deck'

export type AppTab = 'decks' | 'shared'

type HeaderProps = {
  activeTab: AppTab
  onSelectTab: (tab: AppTab) => void
  sharedCount: number
  user: User | null
  authLoading: boolean
  signingIn: boolean
  onSignIn: () => void
  onSignOut: () => void
  syncStatus: SyncStatus
  onExportJson: () => void
  onImportJsonFile: (file: File) => void
}

function SyncBadge({ status, signedIn }: { status: SyncStatus; signedIn: boolean }) {
  if (!signedIn) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 py-1 text-xs font-medium text-[#9e9a90]"
        title="Stored locally in this browser. Sign in with Google to sync across devices."
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#9e9a90]" />
        Local only
      </span>
    )
  }

  switch (status) {
    case 'synced':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2.5 py-1 text-xs font-medium text-emerald-300"
          title="Synced with Cloud Firestore"
        >
          <Check className="h-3.5 w-3.5" />
          Synced
        </span>
      )
    case 'pending':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300"
          title="Debouncing rapid taps before syncing..."
        >
          <Cloud className="h-3.5 w-3.5 animate-pulse" />
          Saving…
        </span>
      )
    case 'syncing':
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 py-1 text-xs font-medium text-[#ece9e2]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Syncing
        </span>
      )
    case 'offline':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-1 text-xs font-medium text-amber-200"
          title="Offline — changes are cached locally and will sync automatically when reconnected."
        >
          <CloudOff className="h-3.5 w-3.5" />
          Offline
        </span>
      )
    case 'error':
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300"
          title="Cloud sync encountered an error. Local changes remain safe."
        >
          <AlertCircle className="h-3.5 w-3.5" />
          Sync issue
        </span>
      )
    default:
      return null
  }
}

export function Header({
  activeTab,
  onSelectTab,
  sharedCount,
  user,
  authLoading,
  signingIn,
  onSignIn,
  onSignOut,
  syncStatus,
  onExportJson,
  onImportJsonFile,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#111214]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        {/* Brand + Primary Tabs */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-6">
          <button
            id="brand-home-btn"
            type="button"
            onClick={() => onSelectTab('decks')}
            className="flex shrink-0 items-center gap-2 text-left focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-500/35 bg-[#1b1d22] text-amber-400">
              <Layers className="h-4 w-4" />
            </div>
            <div className="hidden leading-tight min-[430px]:block">
              <span className="block text-sm font-semibold tracking-tight text-[#ece9e2] sm:text-base">
                EDHD
              </span>
              <span className="hidden text-[11px] text-[#9e9a90] sm:block">
                Commander Stocktake
              </span>
            </div>
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.07] bg-[#181a1e] p-1 sm:gap-1"
          >
            <button
              id="nav-decks-tab"
              type="button"
              onClick={() => onSelectTab('decks')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                activeTab === 'decks'
                  ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
                  : 'text-[#9e9a90] hover:text-[#ece9e2]'
              }`}
            >
              <Layers className="hidden h-3.5 w-3.5 sm:inline-block" />
              <span>Decks</span>
            </button>
            <button
              id="nav-shared-tab"
              type="button"
              onClick={() => onSelectTab('shared')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:gap-1.5 sm:px-3 sm:text-sm ${
                activeTab === 'shared'
                  ? 'bg-[#262a31] text-[#ece9e2] shadow-sm'
                  : 'text-[#9e9a90] hover:text-[#ece9e2]'
              }`}
            >
              <ArrowLeftRight className="hidden h-3.5 w-3.5 sm:inline-block" />
              <span>Shared</span>
              {sharedCount > 0 && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[11px] font-semibold tabular-nums text-amber-300">
                  {sharedCount}
                </span>
              )}
            </button>
          </nav>
        </div>

        {/* Right Controls: Sync + Backup + Auth */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden md:block">
            <SyncBadge status={syncStatus} signedIn={Boolean(user)} />
          </div>

          <input
            ref={fileInputRef}
            id="backup-import-input"
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) {
                onImportJsonFile(file)
              }
              e.target.value = ''
            }}
          />

          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#181a1e]">
            <button
              id="export-json-btn"
              type="button"
              onClick={onExportJson}
              aria-label="Export JSON backup"
              title="Export all decks as JSON backup"
              className="inline-flex items-center gap-1.5 rounded-l-lg px-2 py-1.5 text-xs font-medium text-[#d4d0c7] transition-colors hover:bg-white/[0.06] hover:text-white sm:px-2.5"
            >
              <Download className="h-3.5 w-3.5 text-[#9e9a90]" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <div className="h-4 w-px bg-white/[0.08]" />
            <button
              id="import-json-btn"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Import JSON backup"
              title="Import decks from JSON backup"
              className="inline-flex items-center gap-1.5 rounded-r-lg px-2 py-1.5 text-xs font-medium text-[#d4d0c7] transition-colors hover:bg-white/[0.06] hover:text-white sm:px-2.5"
            >
              <Upload className="h-3.5 w-3.5 text-[#9e9a90]" />
              <span className="hidden sm:inline">Import</span>
            </button>
          </div>

          {authLoading ? (
            <div className="h-8 w-8 animate-pulse rounded-full bg-white/[0.08]" />
          ) : user ? (
            <div className="relative">
              <button
                id="user-menu-btn"
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-white/[0.09] bg-[#181a1e] px-2 py-1 text-xs font-medium text-[#ece9e2] transition-colors hover:bg-[#22252b]"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'User'}
                    className="h-6 w-6 rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500/20 text-xs font-semibold text-amber-300">
                    {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-[110px] truncate lg:inline">
                  {user.displayName ?? user.email}
                </span>
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMenuOpen(false)}
                  />
                  <div className="card-surface-raised absolute right-0 z-50 mt-2 w-56 rounded-xl p-2">
                    <div className="border-b border-white/[0.07] px-2.5 py-2">
                      <p className="truncate text-xs font-semibold text-[#ece9e2]">
                        {user.displayName ?? 'Signed in'}
                      </p>
                      <p className="truncate text-[11px] text-[#9e9a90]">{user.email}</p>
                      <div className="mt-2 md:hidden">
                        <SyncBadge status={syncStatus} signedIn />
                      </div>
                    </div>
                    <button
                      id="sign-out-btn"
                      type="button"
                      onClick={() => {
                        setMenuOpen(false)
                        onSignOut()
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-rose-300 transition-colors hover:bg-rose-500/12"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              id="google-sign-in-btn"
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#d99a3c] px-3 py-1.5 text-xs font-semibold text-[#111214] transition-colors hover:bg-[#eab762] disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogIn className="h-3.5 w-3.5" />
              )}
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>
    </header>
  )
}
