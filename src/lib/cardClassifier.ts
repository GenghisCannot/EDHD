import type { PrimaryType } from '../types/deck'

export type PrintedPrimaryType = Exclude<PrimaryType, 'Commander'>

/**
 * Derives the primary card type from a Scryfall type_line.
 * For double-faced / modal double-faced cards (e.g. "Sorcery // Land"),
 * classifies based on the front face so spells with land backs sort with spells.
 */
export function classifyPrimaryType(typeLine: string): PrintedPrimaryType {
  const frontFace = typeLine.split('//')[0] ?? typeLine
  const normalized = frontFace.toLowerCase()

  if (normalized.includes('creature')) return 'Creature'
  if (normalized.includes('planeswalker')) return 'Planeswalker'
  if (normalized.includes('battle')) return 'Battle'
  if (normalized.includes('instant')) return 'Instant'
  if (normalized.includes('sorcery')) return 'Sorcery'
  if (normalized.includes('artifact')) return 'Artifact'
  if (normalized.includes('enchantment')) return 'Enchantment'
  if (normalized.includes('land')) return 'Land'

  // Fallback for unusual types (Tribal/Kindred, Conspiracy, etc.)
  const full = typeLine.toLowerCase()
  if (full.includes('creature')) return 'Creature'
  if (full.includes('land')) return 'Land'
  return 'Artifact'
}

/**
 * Returns true for Basic Lands (including Snow Basic Lands and Wastes).
 */
export function isBasicLandTypeLine(typeLine: string): boolean {
  const frontFace = (typeLine.split('//')[0] ?? typeLine).toLowerCase()
  return frontFace.includes('basic') && frontFace.includes('land')
}
