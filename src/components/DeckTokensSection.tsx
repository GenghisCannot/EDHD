import { useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react'
import { scryfallClient } from '../lib/scryfall'
import type { DeckCard, DeckTokenEntry } from '../types/deck'
import { CardImage } from './CardImage'

type DeckTokensSectionProps = {
  deckName: string
  cards: DeckCard[]
}

type TokenLoadState = {
  requestKey: string
  tokens: DeckTokenEntry[]
  error: string | null
}

const MAX_INLINE_CREATORS = 3

export function DeckTokensSection({ deckName, cards }: DeckTokensSectionProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [retryCount, setRetryCount] = useState(0)
  const [loadState, setLoadState] = useState<TokenLoadState | null>(null)
  const [inspectedToken, setInspectedToken] = useState<DeckTokenEntry | null>(null)
  const [showBackFace, setShowBackFace] = useState(false)

  // Stable signature of non-basic cards only: tapping stocktake counts never triggers a refetch.
  const cardsPayload = useMemo(() => {
    const unique = new Map<string, { scryfallId: string; name: string }>()
    for (const card of cards) {
      if (card.isBasicLand) continue
      const key = `${card.scryfallId}::${card.name.toLowerCase()}`
      if (!unique.has(key)) {
        unique.set(key, { scryfallId: card.scryfallId, name: card.name })
      }
    }
    return JSON.stringify(
      Array.from(unique.values()).sort((a, b) =>
        `${a.scryfallId}:${a.name}`.localeCompare(`${b.scryfallId}:${b.name}`),
      ),
    )
  }, [cards])

  const hasNonBasicCards = cardsPayload !== '[]'
  const requestKey = `${cardsPayload}#${retryCount}`

  useEffect(() => {
    if (!hasNonBasicCards) return

    let cancelled = false
    const parsedCards = JSON.parse(cardsPayload) as Array<{ scryfallId: string; name: string }>

    scryfallClient
      .resolveDeckTokens(parsedCards)
      .then((tokens) => {
        if (!cancelled) {
          setLoadState({ requestKey, tokens, error: null })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadState({
            requestKey,
            tokens: [],
            error:
              err instanceof Error
                ? err.message
                : 'Could not reach Scryfall to look up deck tokens.',
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [cardsPayload, hasNonBasicCards, requestKey])

  useEffect(() => {
    if (!inspectedToken) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedToken(null)
        setShowBackFace(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [inspectedToken])

  if (cards.length === 0) return null

  const isCurrent = loadState?.requestKey === requestKey
  const isLoading = hasNonBasicCards && !isCurrent
  const tokens = isCurrent ? loadState.tokens : []
  const error = isCurrent ? loadState.error : null

  return (
    <section
      id="deck-tokens-section"
      aria-label="Tokens created by this deck"
      className="manila-sheet relative mt-6 rounded-[3px] p-4 sm:p-5"
    >
      <div
        aria-hidden="true"
        className="tape-strip pointer-events-none absolute left-10 top-0 hidden h-3.5 w-20 -translate-y-1.5 -rotate-1 sm:block"
      />

      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          id="toggle-deck-tokens-btn"
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          className="flex items-center gap-2 text-left focus:outline-none"
        >
          {collapsed ? (
            <ChevronRight className="h-4 w-4 shrink-0 text-[#6B5A48]" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[#6B5A48]" />
          )}
          <Sparkles className="h-4 w-4 shrink-0 text-[#1D3E6E]" />
          <h2 className="font-display text-xl leading-tight text-[#241C14] sm:text-2xl">
            Tokens Created
          </h2>
          {!isLoading && !error && (
            <span className="rounded-[2px] border border-[#241C14]/45 bg-[#F5EEDB] px-2 py-0.5 font-typewriter text-[11px] font-bold tabular-nums text-[#241C14]">
              {tokens.length}
            </span>
          )}
        </button>

        <span
          className="rubber-stamp-cobalt inline-flex items-center px-2 py-0.5 text-[10px]"
          title="Reference list only — tokens are not counted in deck stocktake totals."
        >
          INFO ONLY · NOT STOCKTAKED
        </span>
      </div>

      {!collapsed && (
        <div className="mt-3.5 border-t border-dashed border-[#6B5A48]/45 pt-3.5">
          {isLoading ? (
            <div className="flex items-center gap-2.5 py-4 font-typewriter text-xs text-[#6B5A48]">
              <Loader2 className="h-4 w-4 animate-spin text-[#1D3E6E]" />
              <span>Consulting Scryfall for tokens created by cards in {deckName}…</span>
            </div>
          ) : error ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#9B2226]/45 bg-[#F5EEDB] px-3.5 py-3">
              <p className="font-serif text-sm text-[#241C14]">
                Could not load token info right now ({error}).
              </p>
              <button
                type="button"
                onClick={() => setRetryCount((n) => n + 1)}
                className="paper-btn paper-btn-manila inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : tokens.length === 0 ? (
            <p className="py-1 font-serif text-sm italic text-[#6B5A48]">
              None of the cards in this deck create tokens.
            </p>
          ) : (
            <>
              <p className="mb-3 font-serif text-sm text-[#6B5A48]">
                Tokens &amp; emblems generated by cards in this deck. Pack these alongside your
                deckbox — excluded from stocktake counts.
              </p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {tokens.map((entry) => {
                  const { token, createdBy } = entry
                  const hasPt = token.power !== undefined && token.toughness !== undefined
                  const visibleCreators = createdBy.slice(0, MAX_INLINE_CREATORS)
                  const hiddenCount = createdBy.length - visibleCreators.length

                  return (
                    <button
                      key={token.oracleId}
                      type="button"
                      onClick={() => {
                        setInspectedToken(entry)
                        setShowBackFace(false)
                      }}
                      className="vellum-sheet group relative isolate z-0 flex flex-col overflow-hidden rounded-[3px] p-1.5 text-left transition-transform hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-[#1D3E6E]"
                    >
                      <div className="photo-mount-wrap relative aspect-[488/680] w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                        <span className="photo-corner photo-corner-tl" />
                        <span className="photo-corner photo-corner-tr" />
                        <span className="photo-corner photo-corner-bl" />
                        <span className="photo-corner photo-corner-br" />

                        <CardImage
                          src={token.imageUri}
                          alt={`${token.name} token`}
                          compact={false}
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        />

                        {token.backImageUri && (
                          <span
                            title="Double-faced token"
                            className="absolute right-1.5 top-1.5 z-10 inline-flex items-center rounded-[2px] border border-[#241C14] bg-[#F5EEDB]/95 p-1 text-[#241C14]"
                          >
                            <RefreshCw className="h-2.5 w-2.5" />
                          </span>
                        )}

                        {hasPt && (
                          <span className="absolute bottom-1.5 right-1.5 z-10 rounded-[2px] border border-[#241C14] bg-[#F5EEDB]/95 px-1.5 py-0.5 font-typewriter text-[10px] font-bold tabular-nums text-[#241C14] shadow-[1px_2px_0_#241C14]">
                            {token.power}/{token.toughness}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between px-1 pb-0.5 pt-2">
                        <div>
                          <p className="truncate font-serif text-sm font-bold leading-snug text-[#241C14]">
                            {token.name}
                          </p>
                          <p className="truncate font-typewriter text-[10px] text-[#6B5A48]">
                            {token.typeLine}
                          </p>
                        </div>

                        <div className="mt-1.5 border-t border-dashed border-[#6B5A48]/35 pt-1.5">
                          <p className="font-typewriter text-[9px] font-bold uppercase tracking-wider text-[#6B5A48]">
                            Created by ({createdBy.length})
                          </p>
                          <p className="mt-0.5 line-clamp-2 font-serif text-xs leading-snug text-[#241C14]">
                            {visibleCreators.join(', ')}
                            {hiddenCount > 0 ? ` +${hiddenCount} more` : ''}
                          </p>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Read-Only Token Inspection Lightbox */}
      {inspectedToken && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectedToken.token.name} token details`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241C14]/65 p-4 backdrop-blur-[1px]"
          onClick={() => {
            setInspectedToken(null)
            setShowBackFace(false)
          }}
        >
          <div
            className="vellum-sheet relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[3px] p-4 sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="tape-strip pointer-events-none absolute left-1/2 top-0 h-4 w-24 -translate-x-1/2 -translate-y-2 rotate-1"
            />

            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rubber-stamp-cobalt inline-block px-2 py-0.5 text-[10px]">
                  INFO ONLY · NOT STOCKTAKED
                </span>
                <h3 className="mt-2 font-display text-2xl leading-tight text-[#241C14]">
                  {inspectedToken.token.name}
                  {inspectedToken.token.power !== undefined &&
                    inspectedToken.token.toughness !== undefined && (
                      <span className="ml-2 font-typewriter text-base font-bold text-[#6B5A48]">
                        ({inspectedToken.token.power}/{inspectedToken.token.toughness})
                      </span>
                    )}
                </h3>
                <p className="font-typewriter text-xs text-[#6B5A48]">
                  {inspectedToken.token.typeLine}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close token preview"
                onClick={() => {
                  setInspectedToken(null)
                  setShowBackFace(false)
                }}
                className="paper-btn paper-btn-manila rounded-[2px] p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[200px_1fr]">
              <div>
                <div className="photo-mount-wrap aspect-[488/680] w-full overflow-hidden border border-[#241C14] bg-[#DFCFAF]">
                  <span className="photo-corner photo-corner-tl" />
                  <span className="photo-corner photo-corner-tr" />
                  <span className="photo-corner photo-corner-bl" />
                  <span className="photo-corner photo-corner-br" />
                  <CardImage
                    src={
                      showBackFace && inspectedToken.token.backImageUri
                        ? inspectedToken.token.backImageUri
                        : inspectedToken.token.imageUri
                    }
                    alt={`${inspectedToken.token.name} token`}
                  />
                </div>

                {inspectedToken.token.backImageUri && (
                  <button
                    type="button"
                    onClick={() => setShowBackFace((b) => !b)}
                    className="paper-btn paper-btn-manila mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-[2px] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Flip Face
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {inspectedToken.token.oracleText && (
                  <div className="rounded-[2px] border border-[#241C14]/30 bg-[#E6DAC3]/60 p-3">
                    <p className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-[#6B5A48]">
                      Token Text
                    </p>
                    <p className="mt-1 whitespace-pre-line font-serif text-sm leading-relaxed text-[#241C14]">
                      {inspectedToken.token.oracleText}
                    </p>
                  </div>
                )}

                <div>
                  <p className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-[#6B5A48]">
                    Created by {inspectedToken.createdBy.length}{' '}
                    {inspectedToken.createdBy.length === 1 ? 'card' : 'cards'} in {deckName}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {inspectedToken.createdBy.map((cardName) => (
                      <li
                        key={cardName}
                        className="rounded-[2px] border border-[#241C14]/25 bg-[#DFCFAF]/55 px-2.5 py-1 font-serif text-sm font-semibold text-[#241C14]"
                      >
                        {cardName}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
