import { ENGLISH_TOPPING_ALIASES } from './englishAliases';
import { FLAN_FETCH, GAMEPLAY_LIMITS, GIFT_TIER_THRESHOLDS } from './config';
import type { ActiveDrink, GiftTier, Language, RecipeId, RecipePipelineType, ToppingId } from './types';

export interface ToppingSpec {
  id: ToppingId;
  nameEn: string;
  nameVi: string;
  badgeColor: string;
  layer: 'bottom';
  keywords: readonly string[];
}

export const TOPPING_LIST: readonly ToppingSpec[] = [
  {
    id: 'boba_pearls',
    nameEn: 'Black Pearls',
    nameVi: 'Trân Châu Đen',
    badgeColor: '#EBD6C0',
    layer: 'bottom',
    keywords: [
      'tran chau den',
      'trân châu đen',
      'tran chau duong den',
      'trân châu đường đen',
      'tc duong den',
      'tran chau deo',
      'trân châu dẻo',
      'tran chau thuong',
      'trân châu thường',
      'tran chau mat ong',
      'trân châu mật ong',
      'hat tran chau',
      'hạt trân châu',
      'tc den',
      'tcd',
      'black pearl',
      'tran chau',
      'trân châu',
      'boba',
      'tc',
    ],
  },
  {
    id: 'white_pearls',
    nameEn: 'White Pearls',
    nameVi: 'Trân Châu Trắng',
    badgeColor: '#F1F5F9',
    layer: 'bottom',
    keywords: [
      'tran chau trang',
      'trân châu trắng',
      'tran chau 3q',
      'trân châu 3q',
      'tran chau gion',
      'trân châu giòn',
      'tran chau ngoc trai',
      'trân châu ngọc trai',
      'tran chau tuyet',
      'trân châu tuyết',
      'tran chau trong',
      'trân châu trong',
      'tc trang',
      'tc 3q',
      'tc gion',
      'thach 3q',
      'thạch 3q',
      'ngoc trai',
      'ngọc trai',
      'tct',
      '3q',
      'white pearl',
    ],
  },
  {
    id: 'golden_pearls',
    nameEn: 'Golden Pearls',
    nameVi: 'Trân Châu Hoàng Kim',
    badgeColor: '#FCE397',
    layer: 'bottom',
    keywords: [
      'tran chau hoang kim',
      'trân châu hoàng kim',
      'tran chau vang',
      'trân châu vàng',
      'tran chau caramel',
      'trân châu caramel',
      'tc hoang kim',
      'tc vang',
      'tchk',
      'hoang kim',
      'hoàng kim',
      'golden pearl',
    ],
  },
  {
    id: 'pudding_jelly',
    nameEn: 'Pudding Jelly',
    nameVi: 'Thạch Pudding',
    badgeColor: '#FFF1C2',
    layer: 'bottom',
    keywords: [
      'thach pudding',
      'thạch pudding',
      'pudding trung',
      'pudding trứng',
      'thach trung',
      'thạch trứng',
      'thach dua',
      'thạch dừa',
      'thach gion',
      'thạch giòn',
      'thach rau cau',
      'thạch rau câu',
      'thach pho mai',
      'thạch phô mai',
      'thach sua',
      'thạch sữa',
      'thach trai cay',
      'thạch trái cây',
      'rau cau',
      'rau câu',
      'nha dam',
      'nha đam',
      'suong sao',
      'sương sáo',
      'cu nang',
      'củ năng',
      'hat no',
      'hạt nổ',
      'pudding',
      'puding',
      'pu ding',
      'pudin',
      'thach',
      'thạch',
    ],
  },
  {
    id: 'coffee_jelly',
    nameEn: 'Coffee Jelly',
    nameVi: 'Thạch Cà Phê',
    badgeColor: '#E8D2C0',
    layer: 'bottom',
    // 'thachcafe' is the alias token below: one word, so no drink keyword ("ca phe", "coffee") can grab it
    keywords: [
      'thachcafe',
      'thach ca phe',
      'thạch cà phê',
      'thach cafe',
      'thach cf',
      'thach cfe',
      'thach cp',
      'thach coffee',
      'thach den',
      'thạch đen',
      'rau cau ca phe',
      'rau câu cà phê',
      'rau cau cafe',
      'rau cau cf',
      'jelly cafe',
      'jelly ca phe',
    ],
  },
  {
    id: 'egg_pudding',
    nameEn: 'Flan',
    nameVi: 'Bánh Plan',
    badgeColor: '#FCE8B8',
    layer: 'bottom',
    keywords: [
      'banh plan',
      'bánh plan',
      'banh flan',
      'bánh flan',
      'banh lang',
      'bánh lăng',
      'banh flang',
      'bánh flang',
      'banh plang',
      'bánh plang',
      'banh caramen',
      'bánh caramen',
      'banh caramel',
      'bánh caramel',
      'banh trung',
      'bánh trứng',
      'flan trung',
      'flan trứng',
      'plan trung',
      'plan trứng',
      'kem flan',
      'kem plan',
      'flan',
      'plan',
      'flang',
      'plang',
      'caramen',
      'caramel',
    ],
  },
] as const;

export const TOPPING_MAP: Record<ToppingId, ToppingSpec> = {
  boba_pearls: TOPPING_LIST[0],
  white_pearls: TOPPING_LIST[1],
  golden_pearls: TOPPING_LIST[2],
  pudding_jelly: TOPPING_LIST[3],
  coffee_jelly: TOPPING_LIST[4],
  egg_pudding: TOPPING_LIST[5],
};

/** Jelly toppings that settle to the bottom layer alongside pearls. */
export const SINKING_JELLY_TOPPINGS: readonly ToppingId[] = ['pudding_jelly', 'coffee_jelly'];

/** Toppings that sit at the bottom layer of the cup (pearls + sinking jellies). */
export const BOTTOM_LAYER_TOPPINGS: readonly ToppingId[] = [
  'boba_pearls',
  'white_pearls',
  'golden_pearls',
  'pudding_jelly',
  'coffee_jelly',
];

/** Toppings that float/rest gently on top of the liquid surface (spooned/placed after pour, before the lid). */
export const TOP_LAYER_TOPPINGS: readonly ToppingId[] = ['egg_pudding'];

/** True while the brew holds for the flan trip to the fridge (time-free, like the mishap hold). */
export function isFlanFetching(drink: ActiveDrink | null): boolean {
  return Boolean(
    drink &&
      drink.flanFetch &&
      drink.phase === 'BREWING' &&
      drink.progress <= FLAN_FETCH.AT_PROGRESS + 0.001
  );
}

/** 0..1 through the flan trip at `now` (epoch ms); -1 when not fetching. */
export function resolveFlanFetchT(drink: ActiveDrink | null, now: number): number {
  if (!drink?.flanFetch || !isFlanFetching(drink)) return -1;
  const t = (now - drink.flanFetch.startedAt) / drink.flanFetch.durationMs;
  return Math.max(0, Math.min(1, t));
}

/** Pearl toppings: a boba milk tea uses the chosen pearls instead of its built-in black ones. */
export const PEARL_TOPPINGS: readonly ToppingId[] = ['boba_pearls', 'white_pearls', 'golden_pearls'];

/** Pearls shown in a cup: the ordered pearl toppings, else black pearls for boba recipes. */
export function resolveCupPearls(hasBuiltInBoba: boolean, toppings: readonly ToppingId[]): ToppingId[] {
  const chosen = PEARL_TOPPINGS.filter((id) => toppings.includes(id));
  if (chosen.length > 0) return chosen;
  return hasBuiltInBoba ? ['boba_pearls'] : [];
}

/** Sinking jellies ordered for the bottom layer of the cup. */
export function resolveCupSinkingJellies(toppings: readonly ToppingId[]): ToppingId[] {
  return SINKING_JELLY_TOPPINGS.filter((id) => toppings.includes(id));
}

/** Ordered bottom-layer toppings (pearls first, then sinking jellies) that drop sequentially to the cup floor. */
export function resolveCupBottomToppings(hasBuiltInBoba: boolean, toppings: readonly ToppingId[]): ToppingId[] {
  const pearls = resolveCupPearls(hasBuiltInBoba, toppings);
  const jellies = resolveCupSinkingJellies(toppings);
  return [...pearls, ...jellies];
}

/**
 * Pearl choice on a drink that already comes with pearls (trà sữa trân châu...): picking white / golden pearls
 * swaps the built-in black ones instead of adding a topping, so it is free (no Follow/Share gate).
 * Returns the requested toppings that stay free: the black pearls the cup has anyway plus one other pearl kind.
 */
export function resolveFreePearlChoice(hasBuiltInBoba: boolean, requested: readonly ToppingId[]): ToppingId[] {
  if (!hasBuiltInBoba) return [];
  const swapPearl = requested.find((id) => id !== 'boba_pearls' && PEARL_TOPPINGS.includes(id));
  return requested.filter((id) => id === 'boba_pearls' || id === swapPearl);
}

/** Shared topping colors for every renderer (cup canvas, mini cup, icons, mishap scoop). */
export const TOPPING_SWATCH: Readonly<Record<ToppingId, { fill: string; shade: string }>> = {
  boba_pearls: { fill: '#3A2216', shade: '#24140E' },
  white_pearls: { fill: '#EEF3F7', shade: '#BFCBD6' },
  golden_pearls: { fill: '#E8A93A', shade: '#B7791F' },
  pudding_jelly: { fill: '#FFE08A', shade: '#F2C14E' },
  coffee_jelly: { fill: '#7A4A2E', shade: '#4A2A18' },
  egg_pudding: { fill: '#FFE08A', shade: '#A8561E' },
};

export interface SecretComboDefinition {
  id: string;
  recipeId: RecipeId;
  requiredToppings: readonly ToppingId[];
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
}

export const SECRET_COMBOS: readonly SecretComboDefinition[] = [
  {
    id: 'thai_tea_full_topping',
    recipeId: 'thai_tea',
    requiredToppings: ['boba_pearls', 'egg_pudding'],
    nameVi: 'Trà Sữa Full Topping',
    nameEn: 'Deluxe Milk Tea',
    descVi: 'Trà sữa truyền thống kèm trân châu đen và bánh plan',
    descEn: 'Classic milk tea with chewy black pearls & silky flan',
  },
  {
    id: 'thai_tea_golden_pudding',
    recipeId: 'thai_tea',
    requiredToppings: ['golden_pearls', 'pudding_jelly'],
    nameVi: 'Trà Sữa Hoàng Kim',
    nameEn: 'Golden Pudding Milk Tea',
    descVi: 'Trà sữa với trân châu hoàng kim và thạch pudding mềm mịn',
    descEn: 'Milk tea with golden pearls & soft pudding jelly',
  },
  {
    id: 'matcha_white_pearl',
    recipeId: 'matcha',
    requiredToppings: ['white_pearls'],
    nameVi: 'Matcha Trân Châu Trắng',
    nameEn: 'Matcha White Pearl Latte',
    descVi: 'Matcha latte thơm bùi với trân châu trắng giòn dai',
    descEn: 'Matcha latte with chewy white pearls',
  },
  {
    id: 'coffee_jelly_milk_tea',
    recipeId: 'thai_tea',
    requiredToppings: ['coffee_jelly'],
    nameVi: 'Trà Sữa Thạch Cà Phê',
    nameEn: 'Coffee Jelly Milk Tea',
    descVi: 'Trà sữa béo thơm kèm thạch cà phê đậm vị',
    descEn: 'Creamy milk tea with bold coffee jelly',
  },
  {
    id: 'taro_pudding',
    recipeId: 'taro_milk_tea',
    requiredToppings: ['pudding_jelly'],
    nameVi: 'Khoai Môn Pudding',
    nameEn: 'Taro Pudding Milk Tea',
    descVi: 'Trà sữa khoai môn béo bùi kèm thạch pudding',
    descEn: 'Creamy taro milk tea with pudding jelly',
  },
];

export function resolveSecretCombo(
  recipeId: RecipeId,
  toppings: readonly ToppingId[]
): SecretComboDefinition | null {
  for (const combo of SECRET_COMBOS) {
    if (combo.recipeId !== recipeId) continue;
    const hasAll = combo.requiredToppings.every((req) => toppings.includes(req));
    if (hasAll) {
      return combo;
    }
  }
  return null;
}

export function resolveSecretComboName(
  recipeId: RecipeId,
  toppings: readonly ToppingId[],
  language: Language
): string | null {
  const combo = resolveSecretCombo(recipeId, toppings);
  if (!combo) return null;
  return language === 'EN' ? combo.nameEn : combo.nameVi;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd');
}

interface CompiledToppingKeyword {
  normKw: string;
  toppingId: ToppingId;
}

const TOPPING_NEGATION_PREFIX =
  '(?:khong|ko|k|kg|no|without)(?:\\s+(?:lay|them|bo|cho|can))?';

const COMPILED_TOPPING_KEYWORDS: readonly CompiledToppingKeyword[] = (() => {
  const list: CompiledToppingKeyword[] = [];
  const seen = new Set<string>();
  for (const spec of TOPPING_LIST) {
    for (const kw of [...spec.keywords, ...ENGLISH_TOPPING_ALIASES[spec.id]]) {
      const normKw = stripAccents(kw.toLowerCase().trim()).replace(/\s+/g, ' ');
      if (!normKw || seen.has(normKw)) continue;
      seen.add(normKw);
      list.push({ normKw, toppingId: spec.id });
    }
  }
  // Sort longest keyword first to match compound phrases before substrings
  list.sort((a, b) => b.normKw.length - a.normKw.length);
  return list;
})();

export function parseToppingsFromSegment(normalizedText: string): {
  toppings: ToppingId[];
  /** Toppings the viewer explicitly refused ("không trân châu"). */
  negated: ToppingId[];
  strippedText: string;
} {
  const found: ToppingId[] = [];
  const negated: ToppingId[] = [];
  let workingText = normalizedText;

  for (const item of COMPILED_TOPPING_KEYWORDS) {
    const escapedKw = escapeRegex(item.normKw);
    const negatedPattern = new RegExp(
      `(^|[^a-z])${TOPPING_NEGATION_PREFIX}\\s+${escapedKw}(?=[^a-z]|$)`,
      'gi'
    );
    if (negatedPattern.test(workingText)) {
      if (!negated.includes(item.toppingId)) negated.push(item.toppingId);
      workingText = workingText.replace(negatedPattern, '$1 ').replace(/\s+/g, ' ');
    }

    const positivePattern = new RegExp(`(^|[^a-z])${escapedKw}(?=[^a-z]|$)`, 'gi');
    if (positivePattern.test(workingText)) {
      if (
        found.length < GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP &&
        !found.includes(item.toppingId)
      ) {
        found.push(item.toppingId);
      }
      // Always strip matched topping keywords (even beyond max cap) so leftover tokens never trigger false drinks
      workingText = workingText.replace(positivePattern, '$1 ').replace(/\s+/g, ' ');
    }
  }

  const genericNegatedToppingPattern = new RegExp(
    `(^|[^a-z])${TOPPING_NEGATION_PREFIX}\\s+(?:topping|toping|tp)(?=[^a-z]|$)`,
    'gi'
  );
  let hasNegatedGenericTopping = false;
  if (genericNegatedToppingPattern.test(workingText)) {
    hasNegatedGenericTopping = true;
    workingText = workingText.replace(genericNegatedToppingPattern, '$1 ').replace(/\s+/g, ' ');
  }

  const genericAddToppingPattern =
    /(^|[^a-z])(?:(?:them|cho|nhieu|extra|add|mix|co|\+)\s+)?(?:topping|toping|tp)(?=[^a-z]|$)/gi;
  if (genericAddToppingPattern.test(workingText)) {
    if (found.length === 0 && !hasNegatedGenericTopping && negated.length === 0) {
      found.push('boba_pearls');
    }
    workingText = workingText.replace(genericAddToppingPattern, '$1 ').replace(/\s+/g, ' ');
  }

  return {
    toppings: found,
    negated,
    strippedText: workingText.trim(),
  };
}

/**
 * Drink names like "tra sua tran chau" would swallow "tran chau" before toppings are read, leaving the variant
 * word ("trang", "hoang kim", "den") orphaned. Rewrite pearl variants to unambiguous topping keywords first.
 * Input is accent-stripped, lower-cased chat text.
 */
const TOPPING_CHAT_ALIASES: readonly (readonly [RegExp, string])[] = [
  // Common typos / shorthand first: "tran chan", "tran trau", "tranchau", "chan chau" -> "tran chau"; "t/c" -> "tc"
  [/\b(?:tran chan|tran trau|tranchau|chan chau|chan trau|chanchau)\b/g, 'tran chau'],
  [/\bt\/c\b/g, 'tc'],
  [/\b(?:tran chau|tc) (?:trang|3q|gion|ngoc trai|tuyet|trong)\b/g, 'white pearl'],
  [/\b(?:tran chau|tc) (?:hoang kim|vang|caramel)\b/g, 'golden pearl'],
  [/\b(?:tran chau|tc) (?:den|deo|thuong|mat ong)\b/g, 'black pearl'],
  // "thach ca phe" / "rau cau ca phe" / "coffee jelly" must stay a topping, not start a coffee order
  [/\b(?:(?:thach|rau cau|jelly) (?:ca phe|cafe|cf|cfe|cp|coffee)|coffee jelly)\b/g, 'thachcafe'],
  // "full topping" / "combo topping" = black pearls + flan (the max 2 per cup; milk tea gets its "Full Topping" combo name)
  [/\b(?:full|day du|du|all|combo|tat ca) (?:topping|toping|top|tp)\b/g, 'black pearl flan'],
];

export function applyToppingChatAliases(normalizedText: string): string {
  let text = normalizedText;
  for (const [pattern, replacement] of TOPPING_CHAT_ALIASES) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

export const BASIC_TOPPING_ROTATION: readonly ToppingId[] = [
  'boba_pearls',
  'golden_pearls',
  'pudding_jelly',
  'coffee_jelly',
  'egg_pudding',
];

export const MATCHA_TOPPING_ROTATION: readonly ToppingId[] = [
  'white_pearls',
  'coffee_jelly',
  'pudding_jelly',
  'egg_pudding',
  'golden_pearls',
];

/** Medium gift upgrade pack. */
export const GLOW_LAYER_TOPPINGS: readonly ToppingId[] = ['golden_pearls', 'pudding_jelly'];

/** Large / super gift Signature pack. */
export const SIGNATURE_TOPPINGS: readonly ToppingId[] = ['golden_pearls', 'pudding_jelly', 'egg_pudding'];

export const CITRUS_TOPPING_ROTATION: readonly ToppingId[] = [
  'white_pearls',
  'pudding_jelly',
];

export function resolveGiftTier(coins: number): GiftTier {
  if (coins >= GIFT_TIER_THRESHOLDS.SUPER_MIN) {
    return 'SUPER';
  }
  if (coins >= GIFT_TIER_THRESHOLDS.LARGE_MIN) {
    return 'LARGE';
  }
  if (coins >= GIFT_TIER_THRESHOLDS.MEDIUM_MIN) {
    return 'MEDIUM';
  }
  return 'SMALL';
}

export function getToppingLabel(toppingId: ToppingId, language: Language): string {
  const spec = TOPPING_MAP[toppingId];
  return language === 'EN' ? spec.nameEn : spec.nameVi;
}

export function mergeUniqueToppings(
  current: readonly ToppingId[],
  additions: readonly ToppingId[]
): ToppingId[] {
  const seen = new Set<ToppingId>(current);
  for (const item of additions) {
    seen.add(item);
  }
  return Array.from(seen);
}

const RECIPE_PIPELINE_MAP: Record<RecipeId, RecipePipelineType> = {
  coffee_black: 'coffee',
  coffee_milk: 'coffee',
  bac_xiu: 'coffee',
  coffee_salt: 'coffee',
  cacao: 'cacao',
  coconut_coffee: 'coffee',
  thai_tea: 'milktea_boba',
  thai_red_tea: 'milktea_boba',
  matcha: 'matcha',
  thai_green_tea: 'milktea_boba',
  taro_milk_tea: 'milktea_boba',
  brown_sugar_milk: 'milktea_boba',
  strawberry_milk_tea: 'milktea_boba',
  peach_tea: 'fruit_tea',
  lime_tea: 'fruit_tea',
  strawberry_tea: 'fruit_tea',
  lychee_tea: 'fruit_tea',
  berry_soda: 'soda',
  passion_soda: 'soda',
  blue_citrus: 'juice_smoothie',
  watermelon_juice: 'juice_smoothie',
  avocado_smoothie: 'juice_smoothie',
  strawberry_smoothie: 'juice_smoothie',
  mango_smoothie: 'juice_smoothie',
  guava_juice: 'juice_smoothie',
  guava_tea: 'fruit_tea',
  custard_apple_tea: 'fruit_tea',
  mint_soda: 'soda',
  mulberry_soda: 'soda',
  peach_soda: 'soda',
  kiwi_soda: 'soda',
  custard_apple_smoothie: 'juice_smoothie',
  blueberry_smoothie: 'juice_smoothie',
  sapodilla_smoothie: 'juice_smoothie',
  pineapple_juice: 'juice_smoothie',
  apple_juice: 'juice_smoothie',
  carrot_juice: 'juice_smoothie',
};

const PIPELINE_TOPPING_POOL_MAP: Record<RecipePipelineType, readonly ToppingId[]> = {
  matcha: MATCHA_TOPPING_ROTATION,
  milktea_boba: BASIC_TOPPING_ROTATION,
  fruit_tea: CITRUS_TOPPING_ROTATION,
  coffee: MATCHA_TOPPING_ROTATION,
  cacao: MATCHA_TOPPING_ROTATION,
  soda: CITRUS_TOPPING_ROTATION,
  juice_smoothie: CITRUS_TOPPING_ROTATION,
};

export function pickNextMissingTopping(
  current: readonly ToppingId[],
  pool: readonly ToppingId[] = BASIC_TOPPING_ROTATION,
  recipeId?: RecipeId
): ToppingId {
  const pipeline = recipeId ? RECIPE_PIPELINE_MAP[recipeId] : undefined;
  const activePool = (pipeline && PIPELINE_TOPPING_POOL_MAP[pipeline]) || pool;
  for (const candidate of activePool) {
    if (!current.includes(candidate)) {
      return candidate;
    }
  }
  // Family pool used up: any other topping the cup does not have yet (black pearls stay a milk-tea pick)
  const anyMissing = TOPPING_LIST.find((spec) => spec.id !== 'boba_pearls' && !current.includes(spec.id));
  return anyMissing ? anyMissing.id : activePool[current.length % activePool.length];
}
