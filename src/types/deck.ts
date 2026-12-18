export type PrimaryType =
  | 'Commander'
  | 'Creature'
  | 'Instant'
  | 'Sorcery'
  | 'Artifact'
  | 'Enchantment'
  | 'Planeswalker'
  | 'Battle'
  | 'Land'

export const PRIMARY_TYPE_ORDER: readonly PrimaryType[] = [
  'Commander',
  'Creature',
  'Planeswalker',
  'Battle',
  'Instant',
  'Sorcery',
  'Artifact',
  'Enchantment',
  'Land',
] as const

export const STAPLE_BINDER_DECK_ID = 'edhd-staple-binder'

export type DeckCard = {
  id: string
  oracleId: string // matches shared cards across decks
  scryfallId: string // exact chosen printing
  name: string
  typeLine: string
  primaryType: PrimaryType
  isBasicLand: boolean
  quantity: number // e.g., 1 for singleton, 12 for Island
  checkedCount: number // 0..quantity for physical stocktaking
  imageUri: string
  backImageUri?: string
  setCode: string
  collectorNumber: string
  priceUsd?: number // cached from Scryfall prices.usd / usd_foil
}

export type DeckStatus = 'active' | 'inactive'

export type Deck = {
  id: string
  name: string
  status: DeckStatus
  commanderIds: string[] // 1-2 DeckCard ids (used for dashboard cover art)
  cards: DeckCard[]
  lastStocktakedAt: string | null
  updatedAt: string
  playTonight?: boolean // nominated for tonight's Game Night Bag
  sleeveColor?: string // optional physical sleeve color for direct-swap detection
  listEditedAt?: string | null // tracks list edits after lastStocktakedAt
  isBinder?: boolean // marks the virtual Staple Binder unassigned pool
}

export type RelatedTokenRef = {
  id: string
  name: string
  typeLine: string
}

export type ResolvedTokenCard = {
  scryfallId: string
  oracleId: string
  name: string
  typeLine: string
  imageUri: string
  backImageUri?: string
  power?: string
  toughness?: string
  colors: string[]
  oracleText?: string
  setCode: string
  collectorNumber: string
}

export type DeckTokenEntry = {
  token: ResolvedTokenCard
  createdBy: string[]
}

export type NormalizedScryfallCard = {
  oracleId: string
  scryfallId: string
  name: string
  typeLine: string
  primaryType: Exclude<PrimaryType, 'Commander'>
  isBasicLand: boolean
  imageUri: string
  backImageUri?: string
  setCode: string
  collectorNumber: string
  setName?: string
  priceUsd?: number
  tokens?: RelatedTokenRef[]
}

export type ParsedDeckLine = {
  quantity: number
  name: string
  setCode?: string
  collectorNumber?: string
  isCommander: boolean
  rawLine: string
}

export type BackupPayload = {
  version: 1
  exportedAt: string
  decks: Deck[]
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error'
