import type { FlavorShotId, Language, RecipeId } from './types';

/**
 * Fruit flavour shots that can be mixed into a milky base ("matcha dâu", "cacao + việt quất", "trà sữa vị đào").
 * Each one uses the matching syrup bottle already on the shelf and shows as a purée layer at the cup bottom.
 * Flavour shots are free (not gated like toppings).
 */
export interface FlavorShotSpec {
  id: FlavorShotId;
  nameVi: string;
  nameEn: string;
  /** Syrup bottle on the shelf (see SYRUP_INGREDIENTS). */
  syrupSlot: 1 | 2 | 5;
  pureeColor: string;
  /** Accent-stripped, lower-case words that mean this flavour. */
  keywords: readonly string[];
}

export const FLAVOR_SHOTS: readonly FlavorShotSpec[] = [
  {
    id: 'strawberry',
    nameVi: 'Dâu',
    nameEn: 'Strawberry',
    syrupSlot: 1,
    pureeColor: '#E04F6D',
    keywords: ['dau tay', 'strawberry', 'dau'],
  },
  {
    id: 'blueberry',
    nameVi: 'Việt Quất',
    nameEn: 'Blueberry',
    syrupSlot: 5,
    pureeColor: '#5B4BB5',
    keywords: ['viet quat', 'blueberry'],
  },
  {
    id: 'peach',
    nameVi: 'Đào',
    nameEn: 'Peach',
    syrupSlot: 2,
    pureeColor: '#F2A23C',
    keywords: ['dao', 'peach'],
  },
];

export const FLAVOR_SHOT_MAP: Readonly<Record<FlavorShotId, FlavorShotSpec>> = Object.fromEntries(
  FLAVOR_SHOTS.map((spec) => [spec.id, spec])
) as Record<FlavorShotId, FlavorShotSpec>;

/** Milky bases that take a fruit flavour shot, with the short base name used in the mix name. */
const FLAVOR_MIX_BASE_LABELS: Readonly<Partial<Record<RecipeId, { vi: string; en: string }>>> = {
  matcha: { vi: 'Matcha', en: 'Matcha' },
  cacao: { vi: 'Cacao', en: 'Cacao' },
  thai_tea: { vi: 'Trà Sữa', en: 'Milk Tea' },
  thai_red_tea: { vi: 'Trà Sữa Thái Đỏ', en: 'Thai Red Tea' },
  thai_green_tea: { vi: 'Trà Sữa Thái Xanh', en: 'Thai Green Tea' },
};

export function canRecipeTakeFlavorShot(recipeId: RecipeId): boolean {
  return Boolean(FLAVOR_MIX_BASE_LABELS[recipeId]);
}

/** "Matcha Dâu" / "Strawberry Matcha". */
export function formatFlavorMixName(recipeId: RecipeId, flavor: FlavorShotId, language: Language): string {
  const base = FLAVOR_MIX_BASE_LABELS[recipeId] ?? { vi: '', en: '' };
  const spec = FLAVOR_SHOT_MAP[flavor];
  return language === 'EN' ? `${spec.nameEn} ${base.en}`.trim() : `${base.vi} ${spec.nameVi}`.trim();
}

// Optional joiner words before the flavour: "vị dâu", "thêm dâu", "mix dâu", "kèm dâu"
const FLAVOR_LEAD_WORDS = '(?:(?:vi|them|mix|kem|voi|cho|them vi)\\s+)?';
const FLAVOR_ALTERNATION = FLAVOR_SHOTS.flatMap((spec) => spec.keywords)
  .sort((a, b) => b.length - a.length)
  .join('|');
/** Flavour word at the very start of a clause (right after the drink name, or a "+ dâu" segment). */
const LEADING_FLAVOR_REGEX = new RegExp(`^\\s*${FLAVOR_LEAD_WORDS}(${FLAVOR_ALTERNATION})(?=[^a-z]|$)`);
/** A clause that is nothing but a flavour ("dâu", "vị việt quất", "thêm đào nha"). */
const FLAVOR_ONLY_CLAUSE_REGEX = new RegExp(
  `^\\s*${FLAVOR_LEAD_WORDS}(${FLAVOR_ALTERNATION})(?:\\s+(?:nha|nhe|a|ah|di|nhaa))?\\s*$`
);

function flavorFromKeyword(keyword: string): FlavorShotId | null {
  return FLAVOR_SHOTS.find((spec) => spec.keywords.includes(keyword))?.id ?? null;
}

/**
 * "đâu" (where) and "dâu" (strawberry) are both "dau" once accents are stripped: a bare "dau" only counts as
 * strawberry when the raw chat does not say "đâu" without also saying "dâu".
 */
function isAmbiguousDau(keyword: string, rawLower: string): boolean {
  return keyword === 'dau' && rawLower.includes('đâu') && !rawLower.includes('dâu');
}

/** Flavour named right at the start of `normalizedClause` (accent-stripped), else null. */
export function matchLeadingFlavorShot(normalizedClause: string, rawLower: string): FlavorShotId | null {
  const match = LEADING_FLAVOR_REGEX.exec(normalizedClause);
  if (!match || isAmbiguousDau(match[1], rawLower)) return null;
  return flavorFromKeyword(match[1]);
}

/** "vị việt quất", "thêm dâu", "mix đào": a flavour request with a lead word (never a drink order on its own). */
const EXPLICIT_FLAVOR_CLAUSE_REGEX = new RegExp(
  `^\\s*(?:doi\\s+)?(?:them vi|vi|them|mix)\\s+(${FLAVOR_ALTERNATION})(?:\\s+(?:nha|nhe|a|ah|di|nhaa))?\\s*$`
);

export function matchExplicitFlavorClause(normalizedClause: string, rawLower: string): FlavorShotId | null {
  const match = EXPLICIT_FLAVOR_CLAUSE_REGEX.exec(normalizedClause);
  if (!match || isAmbiguousDau(match[1], rawLower)) return null;
  return flavorFromKeyword(match[1]);
}

/** Flavour when the whole clause is just a flavour (e.g. the "dâu" in "matcha + dâu"), else null. */
export function matchFlavorOnlyClause(normalizedClause: string, rawLower: string): FlavorShotId | null {
  const match = FLAVOR_ONLY_CLAUSE_REGEX.exec(normalizedClause);
  if (!match || isAmbiguousDau(match[1], rawLower)) return null;
  return flavorFromKeyword(match[1]);
}

export function getFlavorShotLabel(flavor: FlavorShotId, language: Language): string {
  const spec = FLAVOR_SHOT_MAP[flavor];
  return language === 'EN' ? spec.nameEn : spec.nameVi;
}
