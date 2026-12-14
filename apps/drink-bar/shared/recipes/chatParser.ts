import { GAMEPLAY_LIMITS } from '../config';
import {
  ENGLISH_DRINK_ALIASES,
  ENGLISH_MODIFIER_ALIASES,
  ENGLISH_STANDALONE_DRINK_MESSAGES,
} from '../englishAliases';
import {
  canRecipeTakeFlavorShot,
  matchExplicitFlavorClause,
  matchFlavorOnlyClause,
  matchLeadingFlavorShot,
} from '../flavors';
import { applyToppingChatAliases, mergeUniqueToppings, parseToppingsFromSegment } from '../toppings';
import type {
  FlavorShotId,
  IceLevel,
  Language,
  RecipeId,
  SugarLevel,
  ToppingId,
} from '../types';
import { MENU_RECIPE_LIST, RECIPE_MAP } from './catalog';

export const ORDER_TRIGGER_KEYWORDS: readonly string[] = [
  'order',
  'dat mon',
  'đặt món',
  'dat nuoc',
  'đặt nước',
  'dat ly',
  'đặt ly',
  'cho 1 ly',
  'cho mot ly',
  'cho một ly',
  'cho 1 coc',
  'cho 1 cốc',
  'cho ly nuoc',
  'cho ly nước',
  'cho 1 mon',
  'cho 1 món',
  'lam 1 ly',
  'làm 1 ly',
  'pha 1 ly',
  'pha cho',
  'uong gi cung duoc',
  'uống gì cũng được',
  'mon gi cung duoc',
  'món gì cũng được',
  'random',
  'ngau nhien',
  'ngẫu nhiên',
  'tuy shop',
  'tùy shop',
  'tuy quan',
  'tùy quán',
  'drink',
];

const LESS_SUGAR_KEYWORDS: readonly string[] = [
  'it duong',
  'ít đường',
  'duong it',
  'đường ít',
  'it ngot',
  'ít ngọt',
  'ngot it',
  'ngọt ít',
  'bot duong',
  'bớt đường',
  'bot ngot',
  'bớt ngọt',
  'giam duong',
  'giảm đường',
  'giam ngot',
  'giảm ngọt',
  'less sugar',
  'khong duong',
  'không đường',
  'khong ngot',
  'không ngọt',
  'k duong',
  'ko duong',
  'kg duong',
  'k ngot',
  'ko ngot',
  'kg ngot',
  '0 duong',
  '0% duong',
  '0 ngot',
  '0% ngot',
  '30 duong',
  '30% duong',
  '50 duong',
  '50% duong',
  '70 duong',
  '70% duong',
  ...ENGLISH_MODIFIER_ALIASES.LESS_SUGAR,
];
const SWEET_SUGAR_KEYWORDS: readonly string[] = [
  'nhieu duong',
  'nhiều đường',
  'them duong',
  'thêm đường',
  '100 duong',
  '100% duong',
  'ngot',
  'ngọt',
  'extra sweet',
  ...ENGLISH_MODIFIER_ALIASES.SWEET_SUGAR,
];
const EXTRA_ICE_KEYWORDS: readonly string[] = [
  'nhieu da',
  'nhiều đá',
  'them da',
  'thêm đá',
  '100 da',
  '100% da',
  'extra ice',
  'full da',
  'full đá',
  ...ENGLISH_MODIFIER_ALIASES.EXTRA_ICE,
];
const LESS_ICE_KEYWORDS: readonly string[] = [
  'it da',
  'ít đá',
  'da it',
  'đá ít',
  'bot da',
  'bớt đá',
  'giam da',
  'giảm đá',
  '50 da',
  '50% da',
  '30 da',
  '30% da',
  'less ice',
  ...ENGLISH_MODIFIER_ALIASES.LESS_ICE,
];
const NO_ICE_KEYWORDS: readonly string[] = [
  'khong da',
  'không đá',
  'khong lay da',
  'không lấy đá',
  'ko lay da',
  'k lay da',
  'khong bo da',
  'không bỏ đá',
  'ko bo da',
  'k bo da',
  'k da',
  'ko da',
  'kg da',
  'no ice',
  '0 da',
  '0% da',
  ...ENGLISH_MODIFIER_ALIASES.NO_ICE,
];

const NORMAL_ICE_KEYWORDS: readonly string[] = [
  'da vua',
  'đá vừa',
  'da binh thuong',
  'đá bình thường',
  ...ENGLISH_MODIFIER_ALIASES.NORMAL_ICE,
];

const HOT_KEYWORDS: readonly string[] = [
  'nong',
  'nóng',
  'hot',
  'uong am',
  'uống ấm',
  'pha am',
  'pha ấm',
  'nuoc am',
  'nước ấm',
];

const SEPARATE_ICE_KEYWORDS: readonly string[] = [
  'da rieng',
  'đá riêng',
  'de da rieng',
  'để đá riêng',
  'cho da rieng',
  'cho đá riêng',
  'ly da rieng',
  'ly đá riêng',
  'bich da rieng',
  'bịch đá riêng',
  'mang ve',
  'mang về',
];

const EXTRA_BOLD_KEYWORDS: readonly string[] = [
  'dam dac',
  'đậm đặc',
  'dam vi',
  'đậm vị',
  'cho dam',
  'cho đậm',
  'pha dam',
  'pha đậm',
  'uong dam',
  'uống đậm',
  'dam cafe',
  'đậm cafe',
  'dam tra',
  'đậm trà',
  'nhieu cafe',
  'nhiều cafe',
  'nhieu cf',
  'nhiều cf',
  'them cafe',
  'thêm cafe',
  'them cf',
  'thêm cf',
  'extra shot',
  'double shot',
];

const EXTRA_CREAMY_KEYWORDS: readonly string[] = [
  'nhieu sua',
  'nhiều sữa',
  'beo ngay',
  'béo ngậy',
  'cho beo',
  'cho béo',
  'nhieu kem',
  'nhiều kem',
  'them sua',
  'thêm sữa',
  'them kem',
  'thêm kem',
  'extra milk',
  'extra cream',
];

const NORMAL_SUGAR_KEYWORDS: readonly string[] = [
  'ngot vua',
  'ngọt vừa',
  'vua duong',
  'vừa đường',
  'duong vua',
  'đường vừa',
  'vua uong',
  'vừa uống',
  'vua mieng',
  'vừa miệng',
  'normal sugar',
  ...ENGLISH_MODIFIER_ALIASES.NORMAL_SUGAR,
];

export function normalizeChatText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getRecipeLabel(
  recipeId: RecipeId,
  language: Language,
  short = false,
  isHot = false
): string {
  const recipe = RECIPE_MAP[recipeId];
  if (language === 'EN') {
    const label = short ? recipe.shortNameEn : recipe.nameEn;
    return isHot ? label.replace(/^iced\s+/i, '') : label;
  }
  const label = short ? recipe.shortNameVi : recipe.nameVi;
  return isHot ? label.replace(/\s+đá$/i, '') : label;
}

export function pickRandomRecipeId(): RecipeId {
  const index = Math.floor(Math.random() * MENU_RECIPE_LIST.length);
  return MENU_RECIPE_LIST[index].id;
}

const RECRUITMENT_CHAT_KEYWORDS: readonly string[] = [
  'ung tuyen',
  'ứng tuyển',
  'nop cv',
  'nộp cv',
  'nap cv',
  'nạp cv',
  'gui cv',
  'gửi cv',
  'cv',
  'nop ho so',
  'nộp hồ sơ',
  'nap ho so',
  'nạp hồ sơ',
  'tuyen nhan vien',
  'tuyển nhân viên',
  'tuyen nv',
  'tuyển nv',
  'tuyen pha che',
  'tuyển pha chế',
  'tuyen barista',
  'tuyển barista',
  'tuyen nguoi',
  'tuyển người',
  'tuyen phu',
  'tuyển phụ',
  'tuyen them',
  'tuyển thêm',
  'tuyen dung',
  'tuyển dụng',
  'xin lam',
  'xin làm',
  'xin viec',
  'xin việc',
  'xin phu',
  'xin phụ',
  'xin slot',
  'lam nhan vien',
  'làm nhân viên',
  'lam them',
  'làm thêm',
  'phu quan',
  'phụ quán',
  'ung vien',
  'ứng viên',
  'phong van',
  'phỏng vấn',
  'thu viec',
  'thử việc',
  'luong bao nhieu',
  'lương bao nhiêu',
  'tra luong',
  'trả lương',
  'tang luong',
  'tăng lương',
  'doi luong',
  'đòi lương',
  'thuong tet',
  'thưởng tết',
  'tet am no',
  'tết ấm no',
  'thuong nong',
  'thưởng nóng',
  'part time',
  'parttime',
  'full time',
  'hire me',
  'hiring',
  'apply',
  'resume',
  'submit cv',
  'barista job',
];

export interface ParsedDrinkOrderItem {
  recipeId: RecipeId;
  quantity: number;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  toppings: ToppingId[];
  flavorShot?: FlavorShotId;
  noBuiltInPearls?: boolean;
}

export interface ParsedDrinkChat {
  isOrderIntent: boolean;
  isRecruitmentChat?: boolean;
  items: ParsedDrinkOrderItem[];
  recipeId?: RecipeId;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  toppings: ToppingId[];
  flavorShot?: FlavorShotId;
  noBuiltInPearls?: boolean;
  hasFlavorModifier: boolean;
}

const MAX_QUANTITY_PER_ITEM = 10;

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledDrinkKeyword {
  normKw: string;
  recipeId: RecipeId;
}

const COMPILED_DRINK_KEYWORDS: readonly CompiledDrinkKeyword[] = (() => {
  const entries: CompiledDrinkKeyword[] = [];
  const seen = new Set<string>();
  const addKeyword = (kw: string, recipeId: RecipeId) => {
    const normKw = normalizeChatText(kw);
    if (!normKw || seen.has(normKw)) return;
    seen.add(normKw);
    entries.push({ normKw, recipeId });
  };
  // Every Vietnamese keyword first, then the English aliases (englishAliases.ts): English never steals a word
  for (const recipe of MENU_RECIPE_LIST) {
    for (const kw of recipe.keywords) addKeyword(kw, recipe.id);
  }
  for (const recipe of MENU_RECIPE_LIST) {
    for (const kw of ENGLISH_DRINK_ALIASES[recipe.id] ?? []) addKeyword(kw, recipe.id);
  }
  entries.sort((a, b) => b.normKw.length - a.normKw.length);
  return entries;
})();

const KEYWORD_TO_RECIPE_MAP: ReadonlyMap<string, RecipeId> = new Map(
  COMPILED_DRINK_KEYWORDS.map((entry) => [entry.normKw, entry.recipeId])
);

const DRINK_ALTERNATION = COMPILED_DRINK_KEYWORDS.map((e) => escapeRegexLiteral(e.normKw)).join('|');
const DRINK_SCAN_REGEX = new RegExp(`(^|[^a-z])(${DRINK_ALTERNATION})(?=[^a-z]|$)`, 'g');
const SEGMENT_SPLIT_REGEX = new RegExp(
  `[,;+&/\\n]+|\\s+(?:va|voi|cung)\\s+|\\s+(?=\\d{1,2}\\s*(?:ly|coc|tach|chai|phan|suat|cai)?\\s*(?:${DRINK_ALTERNATION})(?:[^a-z]|$))`,
  'gi'
);
const LEADING_QTY_REGEX = /(?:^|[^a-z0-9])(\d{1,2})\s*(?:ly|coc|tach|chai|phan|suat|cai)?\s*$/;
const TRAILING_QTY_REGEX =
  /^\s*(?:(?:x|\*)\s*(\d{1,2})|(\d{1,2})\s*(?:ly|coc|tach|chai|phan|suat|cai))(?=[^a-z0-9]|$)/;
const BOLD_COFFEE_MODIFIER_REGEX =
  /(^|[^a-z])(?:(?:nhieu|dam)\s+(?:cafe|ca phe|cf)|extra\s+shot|double\s+shot)(?=[^a-z]|$)/gi;
const TRAILING_THEM_REGEX = /(?:^|[^a-z])them\s*$/;
const TRAILING_SOT_REGEX = /(?:^|[^a-z])sot\s*$/;
const COFFEE_SHOT_ALIAS_KEYWORDS = new Set(['cafe', 'ca phe', 'caphe', 'cf', 'coffee']);

interface SegmentModifiers {
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot: boolean;
  isSeparateIce: boolean;
  isExtraBold: boolean;
  isExtraCreamy: boolean;
  hasChatSizeRequest: boolean;
  hasChatToppingRequest: boolean;
}

interface ScannedDrinkMatch {
  recipeId: RecipeId;
  matchedKw: string;
  kwStart: number;
  kwEnd: number;
  extraBoldFollowing: boolean;
}

function createEmptyModifiers(): SegmentModifiers {
  return {
    sugarLevel: undefined,
    iceLevel: undefined,
    isHot: false,
    isSeparateIce: false,
    isExtraBold: false,
    isExtraCreamy: false,
    hasChatSizeRequest: false,
    hasChatToppingRequest: false,
  };
}

function matchKeywordToken(normalized: string, rawLower: string, keyword: string): boolean {
  const cleanKw = normalizeChatText(keyword);
  const pattern = new RegExp(`(^|[^a-z])${escapeRegexLiteral(cleanKw)}([^a-z]|$)`, 'i');
  return pattern.test(normalized) || rawLower === keyword.toLowerCase();
}

function matchAnyKeyword(normalized: string, rawLower: string, keywords: readonly string[]): boolean {
  return keywords.some((kw) => matchKeywordToken(normalized, rawLower, kw));
}

function parseSegmentModifiers(segmentNorm: string): SegmentModifiers {
  let sugarLevel: SugarLevel | undefined;
  if (matchAnyKeyword(segmentNorm, segmentNorm, LESS_SUGAR_KEYWORDS)) {
    sugarLevel = 'LESS';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, SWEET_SUGAR_KEYWORDS)) {
    sugarLevel = 'SWEET';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NORMAL_SUGAR_KEYWORDS)) {
    sugarLevel = 'NORMAL';
  }

  let iceLevel: IceLevel | undefined;
  let isHot = false;

  let isSeparateIce = false;

  if (matchAnyKeyword(segmentNorm, segmentNorm, SEPARATE_ICE_KEYWORDS)) {
    iceLevel = 'NONE';
    isSeparateIce = true;
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, HOT_KEYWORDS)) {
    iceLevel = 'NONE';
    isHot = true;
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NO_ICE_KEYWORDS)) {
    iceLevel = 'NONE';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_ICE_KEYWORDS)) {
    iceLevel = 'EXTRA';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, LESS_ICE_KEYWORDS)) {
    iceLevel = 'LESS';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NORMAL_ICE_KEYWORDS)) {
    iceLevel = 'NORMAL';
  }

  const isExtraBold = matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_BOLD_KEYWORDS);
  const isExtraCreamy = matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_CREAMY_KEYWORDS);
  // Pending biến thể kích thích donate tăng size & topping theo yêu cầu
  const hasChatSizeRequest = false;
  const hasChatToppingRequest = false;

  return {
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    hasChatSizeRequest,
    hasChatToppingRequest,
  };
}

function mergeModifiersIntoTarget(
  target: Pick<
    ParsedDrinkOrderItem,
    'sugarLevel' | 'iceLevel' | 'isHot' | 'isSeparateIce' | 'isExtraBold' | 'isExtraCreamy'
  >,
  additions: SegmentModifiers
): void {
  if (!target.sugarLevel && additions.sugarLevel) {
    target.sugarLevel = additions.sugarLevel;
  }
  if (!target.iceLevel && additions.iceLevel) {
    target.iceLevel = additions.iceLevel;
  }
  if (!target.isHot && additions.isHot) {
    target.isHot = true;
    target.isSeparateIce = false;
    target.iceLevel = 'NONE';
  }
  if (!target.isSeparateIce && additions.isSeparateIce) {
    target.isSeparateIce = true;
    target.isHot = false;
    target.iceLevel = 'NONE';
  }
  if (additions.isExtraBold) {
    target.isExtraBold = true;
  }
  if (additions.isExtraCreamy) {
    target.isExtraCreamy = true;
  }
}

function mergeCappedChatToppings(
  existing: readonly ToppingId[],
  additions: readonly ToppingId[]
): ToppingId[] {
  return mergeUniqueToppings(existing, additions).slice(
    0,
    GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP
  );
}

function extractBoldCoffeeModifier(segment: string): {
  cleanedSegment: string;
  hasExtraBold: boolean;
} {
  BOLD_COFFEE_MODIFIER_REGEX.lastIndex = 0;
  if (!BOLD_COFFEE_MODIFIER_REGEX.test(segment)) {
    return { cleanedSegment: segment, hasExtraBold: false };
  }
  BOLD_COFFEE_MODIFIER_REGEX.lastIndex = 0;
  const cleanedSegment = segment
    .replace(BOLD_COFFEE_MODIFIER_REGEX, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
  return { cleanedSegment, hasExtraBold: true };
}

function scanDrinkMatchesInSegment(cleanedSegment: string): ScannedDrinkMatch[] {
  const matches: ScannedDrinkMatch[] = [];
  DRINK_SCAN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null = DRINK_SCAN_REGEX.exec(cleanedSegment);
  while (match !== null) {
    const matchedKw = match[2];
    const recipeId = KEYWORD_TO_RECIPE_MAP.get(matchedKw);
    if (recipeId) {
      const kwStart = match.index + match[1].length;
      const kwEnd = kwStart + matchedKw.length;
      const beforeMatch = cleanedSegment.slice(0, kwStart);

      // Protect chocolate/cacao sauce toppings ("sốt socola", "sốt choco", "sốt cacao") from spawning a Cacao drink
      if (recipeId === 'cacao' && TRAILING_SOT_REGEX.test(beforeMatch)) {
        match = DRINK_SCAN_REGEX.exec(cleanedSegment);
        continue;
      }

      const prevMatch = matches[matches.length - 1];
      const betweenPrev = prevMatch ? cleanedSegment.slice(prevMatch.kwEnd, kwStart) : '';

      const isExtraCoffeeShotModifier =
        Boolean(prevMatch) &&
        recipeId === 'coffee_milk' &&
        COFFEE_SHOT_ALIAS_KEYWORDS.has(matchedKw) &&
        TRAILING_THEM_REGEX.test(betweenPrev);

      if (isExtraCoffeeShotModifier && prevMatch) {
        prevMatch.extraBoldFollowing = true;
      } else {
        matches.push({
          recipeId,
          matchedKw,
          kwStart,
          kwEnd,
          extraBoldFollowing: false,
        });
      }
    }
    match = DRINK_SCAN_REGEX.exec(cleanedSegment);
  }

  return matches;
}

function extractQuantityAroundMatch(beforeText: string, afterText: string): {
  quantity: number;
  hasExplicitQty: boolean;
} {
  const leadMatch = LEADING_QTY_REGEX.exec(beforeText);
  if (leadMatch) {
    const num = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Number(leadMatch[1]) || 1));
    return { quantity: num, hasExplicitQty: true };
  }
  const trailMatch = TRAILING_QTY_REGEX.exec(afterText);
  if (trailMatch) {
    const trailDigits = trailMatch[1] ?? trailMatch[2];
    const num = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Number(trailDigits) || 1));
    return { quantity: num, hasExplicitQty: true };
  }
  return { quantity: 1, hasExplicitQty: false };
}

/** "Boba" alone means a boba milk tea (ENGLISH_STANDALONE_DRINK_MESSAGES), not a lone topping. */
function applyStandaloneDrinkMessages(normalizedText: string): string {
  const trimmed = normalizedText.trim().replace(/[!.?]+$/, '').trim();
  for (const { pattern, replacement } of ENGLISH_STANDALONE_DRINK_MESSAGES) {
    if (pattern.test(trimmed)) return replacement;
  }
  return normalizedText;
}

export function parseDrinkChat(text: string): ParsedDrinkChat {
  const rawLower = text.trim().toLowerCase();
  const normalized = applyToppingChatAliases(applyStandaloneDrinkMessages(normalizeChatText(text)));

  const segments = normalized
    .split(SEGMENT_SPLIT_REGEX)
    .map((part) => part.trim())
    .filter(Boolean);

  const items: ParsedDrinkOrderItem[] = [];
  let pendingLeadingModifiers = createEmptyModifiers();
  let pendingLeadingToppings: ToppingId[] = [];
  let pendingLeadingFlavor: FlavorShotId | undefined;
  let pendingLeadingNoPearls = false;

  for (const segment of segments) {
    const { cleanedSegment, hasExtraBold } = extractBoldCoffeeModifier(segment);

    // "vị việt quất" / "thêm dâu": a flavour request, even when the fruit word is also a drink keyword
    const explicitFlavor = matchExplicitFlavorClause(cleanedSegment, rawLower);
    if (explicitFlavor) {
      const lastCup = items[items.length - 1];
      if (lastCup) {
        if (canRecipeTakeFlavorShot(lastCup.recipeId)) lastCup.flavorShot = explicitFlavor;
      } else {
        pendingLeadingFlavor = explicitFlavor;
      }
      continue;
    }

    const matches = scanDrinkMatchesInSegment(cleanedSegment);

    if (matches.length === 0) {
      // Orphan modifier/topping segment (e.g. "+ kem cheese", ", ít đường") attaches to the previous drink only
      const segModifiers = parseSegmentModifiers(segment);
      if (hasExtraBold) {
        segModifiers.isExtraBold = true;
      }
      const segToppingScan = parseToppingsFromSegment(segment);
      const segToppings = segToppingScan.toppings;
      const segFlavor = matchFlavorOnlyClause(segment, rawLower) ?? matchLeadingFlavorShot(segment, rawLower);
      const segNoPearls = segToppingScan.negated.includes('boba_pearls');
      const previousItem = items[items.length - 1];
      if (previousItem) {
        mergeModifiersIntoTarget(previousItem, segModifiers);
        if (segToppings.length > 0) {
          previousItem.toppings = mergeCappedChatToppings(previousItem.toppings, segToppings);
        }
        if (segFlavor && canRecipeTakeFlavorShot(previousItem.recipeId)) {
          previousItem.flavorShot = segFlavor;
        }
        if (segNoPearls) previousItem.noBuiltInPearls = true;
      } else {
        mergeModifiersIntoTarget(pendingLeadingModifiers, segModifiers);
        if (segToppings.length > 0) {
          pendingLeadingToppings = mergeCappedChatToppings(pendingLeadingToppings, segToppings);
        }
        if (segFlavor) pendingLeadingFlavor = segFlavor;
        if (segNoPearls) pendingLeadingNoPearls = true;
      }
      continue;
    }

    // "matcha + việt quất": a clause that is only a flavour word flavours the previous cup (not a 2nd drink)
    const clauseFlavor = matchFlavorOnlyClause(cleanedSegment, rawLower);
    const previousCup = items[items.length - 1];
    if (clauseFlavor && matches.length === 1 && previousCup && canRecipeTakeFlavorShot(previousCup.recipeId)) {
      previousCup.flavorShot = clauseFlavor;
      continue;
    }

    const seenRecipeInSegment = new Set<RecipeId>();
    for (let i = 0; i < matches.length; i += 1) {
      const current = matches[i];
      // "matcha việt quất": a bare flavour word right after a mixable base flavours it instead of ordering a 2nd drink
      if (i > 0) {
        const lastItem = items[items.length - 1];
        const joined = cleanedSegment.slice(matches[i - 1].kwEnd, current.kwEnd);
        const inlineFlavor = matchFlavorOnlyClause(joined, rawLower);
        if (
          inlineFlavor &&
          lastItem &&
          lastItem.recipeId === matches[i - 1].recipeId &&
          canRecipeTakeFlavorShot(lastItem.recipeId)
        ) {
          lastItem.flavorShot = inlineFlavor;
          // "matcha việt quất trân châu trắng ít đá": what follows the flavour word still belongs to this cup
          const flavorTailEnd = i + 1 < matches.length ? matches[i + 1].kwStart : cleanedSegment.length;
          const flavorTail = cleanedSegment.slice(current.kwEnd, flavorTailEnd).replace(LEADING_QTY_REGEX, '');
          mergeModifiersIntoTarget(lastItem, parseSegmentModifiers(flavorTail));
          const tailToppingScan = parseToppingsFromSegment(flavorTail);
          if (tailToppingScan.toppings.length > 0) {
            lastItem.toppings = mergeCappedChatToppings(lastItem.toppings, tailToppingScan.toppings);
          }
          if (tailToppingScan.negated.includes('boba_pearls')) lastItem.noBuiltInPearls = true;
          continue;
        }
      }
      const spanStart = i === 0 ? 0 : matches[i - 1].kwEnd;
      const spanEnd = i + 1 < matches.length ? matches[i + 1].kwStart : cleanedSegment.length;
      const beforeText = cleanedSegment.slice(spanStart, current.kwStart);
      const rawAfterText = cleanedSegment.slice(current.kwEnd, spanEnd);
      const afterText =
        i + 1 < matches.length ? rawAfterText.replace(LEADING_QTY_REGEX, '') : rawAfterText;

      const { quantity, hasExplicitQty } = extractQuantityAroundMatch(beforeText, rawAfterText);
      const leadingClause = i === 0 ? `${beforeText} ` : '';
      const ownedModifierText = `${leadingClause}${current.matchedKw} ${afterText}`;
      // Exclude matchedKw from topping scanner so drink names ("cà phê kem muối", "trà đào", "trà sữa trân châu") never get eaten or mis-flagged as extra toppings
      const ownedToppingText = `${leadingClause}${afterText}`;

      const itemModifiers = parseSegmentModifiers(ownedModifierText);
      if (hasExtraBold || current.extraBoldFollowing) {
        itemModifiers.isExtraBold = true;
      }
      const itemToppingScan = parseToppingsFromSegment(ownedToppingText);
      const itemToppings = itemToppingScan.toppings;
      const itemFlavor = canRecipeTakeFlavorShot(current.recipeId)
        ? (matchLeadingFlavorShot(afterText, rawLower) ?? undefined)
        : undefined;
      const itemNoPearls = itemToppingScan.negated.includes('boba_pearls');

      // Collapse redundant alias in the same clause (e.g. "1 cf cà phê" -> 1 Coffee, not 2)
      if (!seenRecipeInSegment.has(current.recipeId) || hasExplicitQty) {
        seenRecipeInSegment.add(current.recipeId);
        const newItem: ParsedDrinkOrderItem = {
          recipeId: current.recipeId,
          quantity,
          sugarLevel: itemModifiers.sugarLevel,
          iceLevel: itemModifiers.iceLevel,
          isHot: itemModifiers.isHot,
          isSeparateIce: itemModifiers.isSeparateIce,
          isExtraBold: itemModifiers.isExtraBold,
          isExtraCreamy: itemModifiers.isExtraCreamy,
          hasChatSizeRequest: itemModifiers.hasChatSizeRequest,
          hasChatToppingRequest: itemModifiers.hasChatToppingRequest,
          toppings: [...itemToppings],
          ...(itemFlavor ? { flavorShot: itemFlavor } : {}),
          ...(itemNoPearls ? { noBuiltInPearls: true } : {}),
        };

        if (items.length === 0) {
          mergeModifiersIntoTarget(newItem, pendingLeadingModifiers);
          if (pendingLeadingToppings.length > 0) {
            newItem.toppings = mergeCappedChatToppings(pendingLeadingToppings, newItem.toppings);
          }
          if (!newItem.flavorShot && pendingLeadingFlavor && canRecipeTakeFlavorShot(newItem.recipeId)) {
            newItem.flavorShot = pendingLeadingFlavor;
          }
          if (pendingLeadingNoPearls) newItem.noBuiltInPearls = true;
          pendingLeadingModifiers = createEmptyModifiers();
          pendingLeadingToppings = [];
          pendingLeadingFlavor = undefined;
          pendingLeadingNoPearls = false;
        }

        items.push(newItem);
      } else {
        const previousItem = items[items.length - 1];
        if (previousItem && previousItem.recipeId === current.recipeId) {
          mergeModifiersIntoTarget(previousItem, itemModifiers);
          if (itemToppings.length > 0) {
            previousItem.toppings = mergeCappedChatToppings(previousItem.toppings, itemToppings);
          }
          if (itemFlavor) previousItem.flavorShot = itemFlavor;
          if (itemNoPearls) previousItem.noBuiltInPearls = true;
        }
      }
    }
  }

  const firstItem = items[0];
  const matchedRecipe = firstItem?.recipeId;
  const sugarLevel = firstItem ? firstItem.sugarLevel : pendingLeadingModifiers.sugarLevel;
  const iceLevel = firstItem ? firstItem.iceLevel : pendingLeadingModifiers.iceLevel;
  const isHot = firstItem ? Boolean(firstItem.isHot) : pendingLeadingModifiers.isHot;
  const isSeparateIce = firstItem
    ? Boolean(firstItem.isSeparateIce)
    : pendingLeadingModifiers.isSeparateIce;
  const isExtraBold = firstItem
    ? Boolean(firstItem.isExtraBold)
    : pendingLeadingModifiers.isExtraBold;
  const isExtraCreamy = firstItem
    ? Boolean(firstItem.isExtraCreamy)
    : pendingLeadingModifiers.isExtraCreamy;
  const hasChatSizeRequest = false;
  const hasChatToppingRequest = false;
  const toppings = firstItem ? [...firstItem.toppings] : [...pendingLeadingToppings];
  const flavorShot = firstItem ? firstItem.flavorShot : pendingLeadingFlavor;
  const noBuiltInPearls = firstItem ? Boolean(firstItem.noBuiltInPearls) : pendingLeadingNoPearls;

  const hasOrderWord = matchAnyKeyword(normalized, rawLower, ORDER_TRIGGER_KEYWORDS);
  const hasFlavorModifier = Boolean(
    matchedRecipe ||
    sugarLevel ||
    iceLevel ||
    isHot ||
    isSeparateIce ||
    isExtraBold ||
    isExtraCreamy ||
    toppings.length > 0 ||
    flavorShot ||
    noBuiltInPearls
  );
  const isRecruitmentChat =
    items.length === 0 && matchAnyKeyword(normalized, rawLower, RECRUITMENT_CHAT_KEYWORDS);
  const isOrderIntent = !isRecruitmentChat && (items.length > 0 || hasOrderWord);

  return {
    isOrderIntent,
    isRecruitmentChat,
    items,
    recipeId: matchedRecipe,
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    hasChatSizeRequest,
    hasChatToppingRequest,
    toppings,
    flavorShot,
    noBuiltInPearls,
    hasFlavorModifier,
  };
}
