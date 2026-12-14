import type { ParsedDeckLine } from '../types/deck'

const IGNORED_SECTION_PATTERNS = [
  /^(?:\/\/\s*)?(?:sideboard|maybeboard|considering|tokens?)\b/i,
]

const COMMANDER_SECTION_PATTERNS = [
  /^(?:\/\/\s*)?commanders?\s*:?$/i,
]

const MAIN_SECTION_PATTERNS = [
  /^(?:\/\/\s*)?(?:deck|mainboard|main\s*deck|creatures?|instants?|sorceries|artifacts?|enchantments?|planeswalkers?|battles?|lands?)\s*:?$/i,
]

/**
 * Parses common MTG decklist text formats (Moxfield, Archidekt, EDHREC, MTGO, plain text).
 * Supported examples:
 *   1 Sol Ring (CMM) 410
 *   1x Rhystic Study (WOT) 25 *F*
 *   1 Atraxa, Praetors' Voice [2XM] 190 #Commander
 *   12 Island
 *   1 Bala Ged Recovery // Bala Ged Sanctuary (ZNR) 180
 */
export function parseDecklist(input: string): ParsedDeckLine[] {
  const lines = input.split(/\r?\n/)
  const results: ParsedDeckLine[] = []
  let inCommanderSection = false
  let inIgnoredSection = false

  for (const raw of lines) {
    const trimmed = raw.trim()
    if (!trimmed) {
      // Blank line resets commander section (common in MTGO/Moxfield exports)
      if (inCommanderSection) inCommanderSection = false
      continue
    }

    if (COMMANDER_SECTION_PATTERNS.some((re) => re.test(trimmed))) {
      inCommanderSection = true
      inIgnoredSection = false
      continue
    }

    if (IGNORED_SECTION_PATTERNS.some((re) => re.test(trimmed))) {
      inCommanderSection = false
      inIgnoredSection = true
      continue
    }

    if (MAIN_SECTION_PATTERNS.some((re) => re.test(trimmed))) {
      inCommanderSection = false
      inIgnoredSection = false
      continue
    }

    // Skip comments
    if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
      continue
    }

    if (inIgnoredSection) {
      continue
    }

    const parsed = parseSingleLine(trimmed, inCommanderSection)
    if (parsed) {
      results.push(parsed)
    }
  }

  return mergeDuplicateParsedLines(results)
}

function parseSingleLine(line: string, defaultCommander: boolean): ParsedDeckLine | null {
  let working = line

  // Check for inline commander tags (#Commander, *CMDR*, [Commander{top}])
  let isCommander = defaultCommander
  if (/(?:#\s*commander|\*cmdr\*|\[commander(?:\{[^}]*\})?\])/i.test(working)) {
    isCommander = true
    working = working.replace(/(?:#\s*commander|\*cmdr\*|\[commander(?:\{[^}]*\})?\])/gi, '').trim()
  }

  // Strip Archidekt / Moxfield trailing tags, foil markers, category brackets, e.g. *F*, *E*, [Ramp], ^Have,#37d67a^
  working = working
    .replace(/\s+\*[A-Za-z]+\*/g, '')
    .replace(/\s+\^[^^]+\^/g, '')
    .replace(/\s+#[^\s]+/g, '')
    .trim()

  // Extract leading quantity (optional, defaults to 1)
  let quantity = 1
  const qtyMatch = working.match(/^(\d+)\s*[xX×]?\s+(.+)$/)
  if (qtyMatch) {
    quantity = Math.max(1, parseInt(qtyMatch[1], 10))
    working = qtyMatch[2].trim()
  }

  // Extract optional set code and collector number: (SET) 123a or [SET] 123a or (SET)
  let setCode: string | undefined
  let collectorNumber: string | undefined

  const setCollectorMatch = working.match(
    /^(.+?)\s+[([]([A-Za-z0-9]{2,6})[)\]]\s*([A-Za-z0-9★†-]+)?(?:\s+\[[^\]]*\])*\s*$/,
  )
  if (setCollectorMatch) {
    working = setCollectorMatch[1].trim()
    setCode = setCollectorMatch[2].toLowerCase()
    if (setCollectorMatch[3]) {
      collectorNumber = setCollectorMatch[3]
    }
  } else {
    // Strip any trailing category brackets like [Ramp] or [Draw]
    working = working.replace(/\s+\[[^\]]+\]\s*$/, '').trim()
  }

  // Normalize single slash DFC names occasionally pasted as "Card A / Card B" -> keep as-is or normalize double slash
  const name = working.replace(/\s+/g, ' ').trim()
  if (!name) return null

  return {
    quantity,
    name,
    setCode,
    collectorNumber,
    isCommander,
    rawLine: line,
  }
}

function mergeDuplicateParsedLines(lines: ParsedDeckLine[]): ParsedDeckLine[] {
  const byKey = new Map<string, ParsedDeckLine>()
  for (const line of lines) {
    const key = [
      line.name.toLowerCase(),
      line.setCode?.toLowerCase() ?? '',
      line.collectorNumber?.toLowerCase() ?? '',
    ].join('|')
    const existing = byKey.get(key)
    if (existing) {
      existing.quantity += line.quantity
      existing.isCommander = existing.isCommander || line.isCommander
    } else {
      byKey.set(key, { ...line })
    }
  }
  return Array.from(byKey.values())
}
