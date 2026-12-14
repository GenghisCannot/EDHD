import { useRef, useState } from 'react'
import {
  AlertCircle,
  ArrowLeftRight,
  BookOpen,
  Check,
  Cloud,
  CloudOff,
  Download,
  Loader2,
  LogIn,
  LogOut,
  Upload,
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

function SyncStamp({ status, signedIn }: { status: SyncStatus; signedIn: boolean }) {
  if (!signedIn) {
    return (
      <span
        className="rubber-stamp-brown inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
        title="Stored locally in this browser. Sign in with Google to sync across devices."
      >
        LOCAL LEDGER
      </span>
    )
  }

  switch (status) {
    case 'synced':
      return (
        <span
          className="rubber-stamp-green inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
          title="Synced with Cloud Firestore"
        >
          <Check className="h-3 w-3" />
          SYNCED
        </span>
      )
    case 'pending':
      return (
        <span
          className="rubber-stamp-brown inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
          title="Debouncing rapid taps before syncing…"
        >
          <Cloud className="h-3 w-3 animate-pulse" />
          INKING…
        </span>
      )
    case 'syncing':
      return (
        <span className="rubber-stamp-brown inline-flex items-center gap-1 px-2 py-0.5 text-[10px]">
          <Loader2 className="h-3 w-3 animate-spin" />
          SYNCING
        </span>
      )
    case 'offline':
      return (
        <span
          className="rubber-stamp-cobalt inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
          title="Offline — changes are cached locally and will sync automatically when reconnected."
        >
          <CloudOff className="h-3 w-3" />
          OFFLINE
        </span>
      )
    case 'error':
      return (
        <span
          className="rubber-stamp-crimson inline-flex items-center gap-1 px-2 py-0.5 text-[10px]"
          title="Cloud sync encountered an error. Local changes remain safe."
        >
          <AlertCircle className="h-3 w-3" />
          SYNC ISSUE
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
    <header className="sticky top-0 z-30">
      <div className="relative bg-[#F5EEDB] text-[#241C14] border-b border-[#241C14]/25">
        {/* Subtle decorative tape on top-left corner on wide screens */}
        <div
          aria-hidden="true"
          className="tape-strip pointer-events-none absolute left-10 top-0 hidden h-3 w-16 -translate-y-1 -rotate-2 lg:block"
        />

        <div className="mx-auto max-w-6xl px-3 py-2.5 sm:px-6 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            {/* Brand + Desktop/Tablet Nav Tabs */}
            <div className="flex min-w-0 items-center gap-3 sm:gap-5">
              <button
                id="brand-home-btn"
                type="button"
                onClick={() => onSelectTab('decks')}
                className="flex shrink-0 items-center gap-2 text-left focus:outline-none"
              >
                <div className="wax-seal flex h-8 w-8 items-center justify-center rounded-full text-xs">
                  <BookOpen className="h-4 w-4 text-[#F5EEDB]" />
                </div>
                <div className="leading-none">
                  <span className="font-display block text-2xl tracking-wide text-[#241C14]">
                    EDHD
                  </span>
                  <span className="font-typewriter hidden text-[9px] uppercase tracking-[0.16em] text-[#6B5A48] md:block">
                    Archivist&apos;s Ledger
                  </span>
                </div>
              </button>

              {/* Single-row Nav Tabs on sm+ (tablet & desktop) */}
              <nav
                aria-label="Primary navigation"
                className="hidden shrink-0 items-center gap-1.5 sm:flex"
              >
                <button
                  id="nav-decks-tab"
                  type="button"
                  onClick={() => onSelectTab('decks')}
                  className={`paper-btn inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold tracking-wide ${
                    activeTab === 'decks'
                      ? 'bg-[#241C14] text-[#F5EEDB] shadow-[2px_3px_0_#9B2226]'
                      : 'paper-btn-manila text-[#241C14]'
                  }`}
                >
                  <span className="whitespace-nowrap">Deck Folio</span>
                </button>
                <button
                  id="nav-shared-tab"
                  type="button"
                  onClick={() => onSelectTab('shared')}
                  className={`paper-btn inline-flex items-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold tracking-wide ${
                    activeTab === 'shared'
                      ? 'bg-[#241C14] text-[#F5EEDB] shadow-[2px_3px_0_#9B2226]'
                      : 'paper-btn-manila text-[#241C14]'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Shared</span>
                  {sharedCount > 0 && (
                    <span
                      className={`rounded-sm px-1.5 py-0.2 font-typewriter text-[10px] font-bold ${
                        activeTab === 'shared'
                          ? 'bg-[#9B2226] text-[#F5EEDB]'
                          : 'border border-[#241C14] bg-[#F5EEDB] text-[#9B2226]'
                      }`}
                    >
                      {sharedCount}
                    </span>
                  )}
                </button>
              </nav>
            </div>

            {/* Right Controls: Sync Stamp + Quiet Paper-Slip Backup + Auth */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden lg:block">
                <SyncStamp status={syncStatus} signedIn={Boolean(user)} />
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

              {/* Quiet paper-slip Export / Import */}
              <div className="flex items-center gap-1">
                <button
                  id="export-json-btn"
                  type="button"
                  onClick={onExportJson}
                  aria-label="Export JSON backup"
                  title="Export all decks as JSON backup"
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#6B5A48]/60 bg-[#E6DAC3]/70 px-2 py-1.5 font-typewriter text-[11px] font-bold text-[#241C14] transition-colors hover:border-[#241C14] hover:bg-[#DFCFAF]"
                >
                  <Download className="h-3.5 w-3.5 text-[#6B5A48]" />
                  <span className="hidden md:inline">Export</span>
                </button>
                <button
                  id="import-json-btn"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Import JSON backup"
                  title="Import decks from JSON backup"
                  className="inline-flex items-center gap-1 rounded-[2px] border border-[#6B5A48]/60 bg-[#E6DAC3]/70 px-2 py-1.5 font-typewriter text-[11px] font-bold text-[#241C14] transition-colors hover:border-[#241C14] hover:bg-[#DFCFAF]"
                >
                  <Upload className="h-3.5 w-3.5 text-[#6B5A48]" />
                  <span className="hidden md:inline">Import</span>
                </button>
              </div>

              {authLoading ? (
                <div className="h-8 w-8 animate-pulse rounded-full border border-[#6B5A48]/40 bg-[#DFCFAF]" />
              ) : user ? (
                <div className="relative">
                  <button
                    id="user-menu-btn"
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="paper-btn flex items-center gap-2 rounded-[3px] px-2 py-1 text-xs font-bold"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName ?? 'User'}
                        className="h-5 w-5 rounded-full border border-[#241C14] object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#9B2226] text-[10px] font-bold text-[#F5EEDB]">
                        {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-[100px] truncate lg:inline">
                      {user.displayName ?? user.email}
                    </span>
                  </button>

                  {menuOpen && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                      <div className="vellum-sheet absolute right-0 z-50 mt-2 w-56 rounded-[3px] p-2.5">
                        <div className="border-b border-dashed border-[#6B5A48]/50 px-2 pb-2">
                          <p className="truncate font-serif text-sm font-semibold text-[#241C14]">
                            {user.displayName ?? 'Signed in'}
                          </p>
                          <p className="truncate font-typewriter text-[11px] text-[#6B5A48]">
                            {user.email}
                          </p>
                          <div className="mt-2 lg:hidden">
                            <SyncStamp status={syncStatus} signedIn />
                          </div>
                        </div>
                        <button
                          id="sign-out-btn"
                          type="button"
                          onClick={() => {
                            setMenuOpen(false)
                            onSignOut()
                          }}
                          className="mt-2 flex w-full items-center gap-2 rounded-[2px] px-2 py-1.5 text-left font-typewriter text-xs font-bold text-[#9B2226] transition-colors hover:bg-[#9B2226]/10"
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
                  className="paper-btn paper-btn-crimson inline-flex items-center gap-1.5 rounded-[3px] px-2.5 py-1.5 text-xs font-bold sm:px-3"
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

          {/* Mobile Second Row: Full-Width Cut-Out Navigation Tabs (Zero Overlap) */}
          <nav
            aria-label="Mobile navigation"
            className="mt-2 grid grid-cols-2 gap-2 border-t border-dashed border-[#6B5A48]/40 pt-2 sm:hidden"
          >
            <button
              id="nav-decks-tab-mobile"
              type="button"
              onClick={() => onSelectTab('decks')}
              className={`paper-btn flex items-center justify-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold tracking-wide ${
                activeTab === 'decks'
                  ? 'bg-[#241C14] text-[#F5EEDB] shadow-[2px_3px_0_#9B2226]'
                  : 'paper-btn-manila text-[#241C14]'
              }`}
            >
              <span>Deck Folio</span>
            </button>
            <button
              id="nav-shared-tab-mobile"
              type="button"
              onClick={() => onSelectTab('shared')}
              className={`paper-btn flex items-center justify-center gap-1.5 rounded-[3px] px-3 py-1.5 text-xs font-bold tracking-wide ${
                activeTab === 'shared'
                  ? 'bg-[#241C14] text-[#F5EEDB] shadow-[2px_3px_0_#9B2226]'
                  : 'paper-btn-manila text-[#241C14]'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span>Shared</span>
              {sharedCount > 0 && (
                <span
                  className={`rounded-sm px-1.5 py-0.2 font-typewriter text-[10px] font-bold ${
                    activeTab === 'shared'
                      ? 'bg-[#9B2226] text-[#F5EEDB]'
                      : 'border border-[#241C14] bg-[#F5EEDB] text-[#9B2226]'
                  }`}
                >
                  {sharedCount}
                </span>
              )}
            </button>
          </nav>
        </div>
      </div>

      {/* Subtle SVG Torn-Paper Deckle Edge at Bottom of Masthead */}
      <div aria-hidden="true" className="pointer-events-none h-[9px] w-full overflow-hidden">
        <svg
          className="h-full w-full"
          viewBox="0 0 1200 10"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M0,0 L1200,0 L1200,5 L1176,8 L1152,3 L1124,7 L1098,4 L1068,9 L1042,4 L1012,7 L985,3 L955,8 L928,4 L896,7 L866,3 L838,8 L810,4 L780,7 L752,3 L720,8 L692,4 L662,8 L634,3 L602,7 L574,4 L544,9 L514,4 L486,7 L454,3 L426,8 L398,4 L366,7 L336,3 L308,8 L280,4 L248,8 L220,3 L188,7 L160,4 L130,9 L102,4 L72,7 L44,3 L18,8 L0,5 Z"
            fill="#F5EEDB"
          />
          <path
            d="M0,5 L18,8 L44,3 L72,7 L102,4 L130,9 L160,4 L188,7 L220,3 L248,8 L280,4 L308,8 L336,3 L366,7 L398,4 L426,8 L454,3 L486,7 L514,4 L544,9 L574,4 L602,7 L634,3 L662,8 L692,4 L720,8 L752,3 L780,7 L810,4 L838,8 L866,3 L896,7 L928,4 L955,8 L985,3 L1012,7 L1042,4 L1068,9 L1098,4 L1124,7 L1152,3 L1176,8 L1200,5"
            fill="none"
            stroke="#241C14"
            strokeWidth="1.2"
            strokeOpacity="0.65"
          />
        </svg>
      </div>
    </header>
  )
}
