/**
 * Dynamic phrase composer + anti-repetition for everything the bar says aloud.
 *
 * A line = [opening] + core + [closing], each slot drawn from its own pool
 * (knowledge/dialogue). With 15–20 openings, 30–50 cores and 18 closings per intent,
 * every intent has thousands of combinations, and AntiRepetitionTracker keeps any of
 * them from coming back soon:
 * - every slot is a Fisher-Yates shuffle bag: no variant repeats inside a cycle, and a new
 *   cycle never starts with one of the last few of the previous cycle;
 * - variants used in the recent slot history are skipped while others remain;
 * - a finished line identical to one of the last 40, or sharing more than half its words
 *   with one of the last 5, is drawn again.
 *
 * Safety (TikTok LIVE): names go through sanitizeDisplayName, and the finished line must
 * pass validateTtsText or it is not spoken at all.
 *
 * Isomorphic (no Node/DOM imports): lives in apps/drink-bar/shared/dialogue and imported via `@dialogue`.
 */

import {
  AMBIENT_OPENINGS_ANYTIME,
  AMBIENT_OPENINGS_BY_TIME,
  CLOSINGS,
  DIALOGUE_PACKS,
  NAMED_OPENINGS,
  OPENING_STYLE,
  TIME_OF_DAY,
  type DialogueIntent,
  type DialoguePack,
  type TimeOfDay,
} from './packs/index.js';
import { TTS_SAFETY_LIMITS, sanitizeDisplayName, validateTtsText } from '../../../../server/src/moderation/ttsSafety/ttsSafetyFilter.js';

export { DIALOGUE_INTENT, type DialogueIntent } from './packs/index.js';

export const DIALOGUE_COMPOSER_LIMITS = {
  GLOBAL_HISTORY_SIZE: 40,
  SLOT_HISTORY_SIZE: 15,
  /** Slots smaller than this share of SLOT_HISTORY_SIZE use a proportionally shorter history. */
  SLOT_HISTORY_MAX_SHARE: 0.6,
  SIMILARITY_WINDOW: 5,
  MAX_WORD_OVERLAP: 0.5,
  CYCLE_BOUNDARY_GUARD: 3,
  OPENING_CHANCE: 0.6,
  CLOSING_CHANCE: 0.6,
  MAX_ATTEMPTS: 12,
  MAX_SPOKEN_CHARS: 240,
  MAX_BATCH_NAMES: 3,
} as const;

/** Spoken in place of a second {name} when the opening already said the name. */
const SECOND_MENTION = 'bạn';
const NAME_LIST_SEPARATOR = ', ';
const NAME_LIST_LAST_SEPARATOR = ' với ';
const PLACEHOLDER = /\{(\w+)\}/g;
const NAME_PLACEHOLDER = '{name}';
const WORD_SPLITTER = /[^\p{L}\p{N}]+/u;

/** [first hour, period]; a period lasts until the next one starts (khuya wraps past midnight). */
const TIME_OF_DAY_STARTS: ReadonlyArray<readonly [number, TimeOfDay]> = [
  [5, TIME_OF_DAY.MORNING],
  [11, TIME_OF_DAY.NOON],
  [13, TIME_OF_DAY.AFTERNOON],
  [18, TIME_OF_DAY.EVENING],
  [22, TIME_OF_DAY.LATE_NIGHT],
];

export const getTimeOfDay = (date: Date): TimeOfDay => {
  const hour = date.getHours();
  let period: TimeOfDay = TIME_OF_DAY.LATE_NIGHT;
  for (const [startHour, startPeriod] of TIME_OF_DAY_STARTS) {
    if (hour >= startHour) period = startPeriod;
  }
  return period;
};

/** "21 giờ 30" / "7 giờ đúng": the clock as TTS should say it (digits with a colon read badly). */
export const formatSpokenTime = (date: Date): string => {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  return minutes === 0 ? `${hours} giờ đúng` : `${hours} giờ ${minutes}`;
};

export type RandomSource = () => number;

/** In-place Fisher-Yates shuffle. */
export const shuffleInPlace = <T>(items: T[], random: RandomSource): T[] => {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
  }
  return items;
};

const toWordSet = (sentence: string): Set<string> =>
  new Set(sentence.toLowerCase().split(WORD_SPLITTER).filter((word) => word.length > 0));

/** Share of distinct words two lines have in common (Jaccard). */
export const wordOverlap = (first: string, second: string): number => {
  const firstWords = toWordSet(first);
  const secondWords = toWordSet(second);
  if (firstWords.size === 0 || secondWords.size === 0) return 0;
  let shared = 0;
  for (const word of firstWords) {
    if (secondWords.has(word)) shared += 1;
  }
  return shared / (firstWords.size + secondWords.size - shared);
};

const pushBounded = <T>(list: T[], item: T, maxSize: number): void => {
  list.push(item);
  if (list.length > maxSize) list.splice(0, list.length - maxSize);
};

/** Remembers what was said, per slot and room-wide, and hands out variants that were not used lately. */
export class AntiRepetitionTracker {
  private readonly bags = new Map<string, number[]>();
  private readonly slotHistory = new Map<string, number[]>();
  private readonly recentSentences: string[] = [];

  public constructor(private readonly random: RandomSource = Math.random) {}

  private historyWindow(poolSize: number): number {
    const proportional = Math.floor(poolSize * DIALOGUE_COMPOSER_LIMITS.SLOT_HISTORY_MAX_SHARE);
    return Math.min(DIALOGUE_COMPOSER_LIMITS.SLOT_HISTORY_SIZE, proportional);
  }

  /** New cycle: shuffle, then move the head away from the previous cycle's last few variants. */
  private refillBag(slotKey: string, poolSize: number): number[] {
    const bag = shuffleInPlace(Array.from({ length: poolSize }, (_unused, index) => index), this.random);
    const tail = (this.slotHistory.get(slotKey) ?? []).slice(-DIALOGUE_COMPOSER_LIMITS.CYCLE_BOUNDARY_GUARD);
    const headIndex = bag.findIndex((variant) => !tail.includes(variant));
    if (headIndex > 0) [bag[0], bag[headIndex]] = [bag[headIndex], bag[0]];
    this.bags.set(slotKey, bag);
    return bag;
  }

  /** Index of the next variant for a slot of `poolSize` variants. */
  public pick(slotKey: string, poolSize: number): number {
    const bag = this.bags.get(slotKey)?.length ? (this.bags.get(slotKey) as number[]) : this.refillBag(slotKey, poolSize);
    const recent = (this.slotHistory.get(slotKey) ?? []).slice(-this.historyWindow(poolSize));
    const freshIndex = bag.findIndex((variant) => !recent.includes(variant));
    const [variant] = bag.splice(Math.max(0, freshIndex), 1);
    const history = this.slotHistory.get(slotKey) ?? [];
    pushBounded(history, variant, DIALOGUE_COMPOSER_LIMITS.SLOT_HISTORY_SIZE);
    this.slotHistory.set(slotKey, history);
    return variant;
  }

  public isTooSimilar(sentence: string): boolean {
    if (this.recentSentences.includes(sentence)) return true;
    return this.recentSentences
      .slice(-DIALOGUE_COMPOSER_LIMITS.SIMILARITY_WINDOW)
      .some((recent) => wordOverlap(recent, sentence) > DIALOGUE_COMPOSER_LIMITS.MAX_WORD_OVERLAP);
  }

  public rememberSentence(sentence: string): void {
    pushBounded(this.recentSentences, sentence, DIALOGUE_COMPOSER_LIMITS.GLOBAL_HISTORY_SIZE);
  }
}

export interface DialogueParams {
  /** Raw viewer name; sanitized here. */
  name?: string;
  /** Raw viewer names for batch lines; sanitized, de-duplicated and capped here. */
  names?: readonly string[];
  item?: string;
  /** Pre-built order summary from already-safe names. */
  orders?: string;
  /** Defaults to the current time. */
  now?: Date;
}

/** "A", "A với B", "A, B với C". */
export const joinSpokenNames = (rawNames: readonly string[]): string => {
  const names = [...new Set(rawNames.map((name) => sanitizeDisplayName(name)))].slice(
    0,
    DIALOGUE_COMPOSER_LIMITS.MAX_BATCH_NAMES
  );
  if (names.length <= 1) return names[0] ?? TTS_SAFETY_LIMITS.NAME_FALLBACK;
  return `${names.slice(0, -1).join(NAME_LIST_SEPARATOR)}${NAME_LIST_LAST_SEPARATOR}${names[names.length - 1]}`;
};

const fillTemplate = (template: string, values: Readonly<Record<string, string | undefined>>): string | null => {
  let isComplete = true;
  const filled = template.replace(PLACEHOLDER, (placeholder, key: string) => {
    const value = values[key];
    if (value === undefined) isComplete = false;
    return value ?? placeholder;
  });
  return isComplete ? filled : null;
};

const usesName = (template: string): boolean => template.includes(NAME_PLACEHOLDER);

export interface DialogueComposerOptions {
  packs?: Readonly<Record<DialogueIntent, DialoguePack>>;
  random?: RandomSource;
  tracker?: AntiRepetitionTracker;
}

export class DialogueComposer {
  private readonly packs: Readonly<Record<DialogueIntent, DialoguePack>>;
  private readonly random: RandomSource;
  private readonly tracker: AntiRepetitionTracker;

  public constructor(options: DialogueComposerOptions = {}) {
    this.packs = options.packs ?? DIALOGUE_PACKS;
    this.random = options.random ?? Math.random;
    this.tracker = options.tracker ?? new AntiRepetitionTracker(this.random);
  }

  private openingPool(pack: DialoguePack, timeOfDay: TimeOfDay, hasName: boolean): readonly string[] {
    if (pack.openingStyle === OPENING_STYLE.NONE) return [];
    if (pack.openingStyle === OPENING_STYLE.AMBIENT) {
      return [...AMBIENT_OPENINGS_BY_TIME[timeOfDay], ...AMBIENT_OPENINGS_ANYTIME];
    }
    return hasName ? NAMED_OPENINGS : [];
  }

  private pickFrom(slotKey: string, pool: readonly string[], chance: number): string | null {
    if (pool.length === 0 || this.random() >= chance) return null;
    return pool[this.tracker.pick(slotKey, pool.length)];
  }

  private draft(pack: DialoguePack, values: Readonly<Record<string, string | undefined>>, timeOfDay: TimeOfDay): string | null {
    const hasName = values.name !== undefined;
    const opening = this.pickFrom(
      `${pack.intent}:opening:${pack.openingStyle}:${timeOfDay}`,
      this.openingPool(pack, timeOfDay, hasName),
      DIALOGUE_COMPOSER_LIMITS.OPENING_CHANCE
    );
    const core = pack.cores[this.tracker.pick(`${pack.intent}:core`, pack.cores.length)];
    const closingPool = pack.allowsClosing ? CLOSINGS.filter((line) => hasName || !usesName(line)) : [];
    const closing = this.pickFrom(`${pack.intent}:closing:${hasName}`, closingPool, DIALOGUE_COMPOSER_LIMITS.CLOSING_CHANCE);

    const coreValues = opening && usesName(opening) ? { ...values, name: SECOND_MENTION } : values;
    const parts = [
      opening && fillTemplate(opening, values),
      fillTemplate(core, coreValues),
      closing && fillTemplate(closing, values),
    ];
    if (parts[1] === null) return null; // the core needs a value the caller did not pass
    return parts.filter((part): part is string => Boolean(part)).join(' ');
  }

  /**
   * A fresh, policy-safe line for `intent`, or null when nothing safe could be built
   * (unknown intent, missing params, or every draft failed the TTS safety check).
   */
  public compose(intent: DialogueIntent, params: DialogueParams = {}): string | null {
    const pack = this.packs[intent];
    if (!pack) return null;
    const now = params.now ?? new Date();
    const timeOfDay = getTimeOfDay(now);
    const values: Record<string, string | undefined> = {
      name: params.name === undefined ? undefined : sanitizeDisplayName(params.name),
      names: params.names === undefined ? undefined : joinSpokenNames(params.names),
      item: params.item,
      orders: params.orders,
      time: formatSpokenTime(now),
      timeOfDay,
    };

    let fallback: string | null = null;
    for (let attempt = 0; attempt < DIALOGUE_COMPOSER_LIMITS.MAX_ATTEMPTS; attempt += 1) {
      const draft = this.draft(pack, values, timeOfDay);
      if (draft === null) return null;
      const verdict = validateTtsText(draft, { maxChars: DIALOGUE_COMPOSER_LIMITS.MAX_SPOKEN_CHARS });
      if (!verdict.allowed) continue;
      fallback = verdict.cleanedText;
      if (this.tracker.isTooSimilar(verdict.cleanedText)) continue;
      this.tracker.rememberSentence(verdict.cleanedText);
      return verdict.cleanedText;
    }
    if (fallback !== null) this.tracker.rememberSentence(fallback);
    return fallback;
  }
}

const sharedComposer = new DialogueComposer();

/** Compose a line with the room-wide composer (one shared history for everything the bar says). */
export const composeDialogue = (intent: DialogueIntent, params: DialogueParams = {}): string | null =>
  sharedComposer.compose(intent, params);
