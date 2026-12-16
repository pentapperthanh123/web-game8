import { pickByLanguage } from './i18n';
import { getSuggestedRecipeIdsForCategory, RECIPE_MAP } from './recipes';
import type { DrinkCategoryId, Language } from './types';

/**
 * Counter bulletin ("📢 BẢNG TIN") priority queue & rotating bilingual slides.
 * Keep every visible phrase free of restricted CTA words (no Follow / Theo dõi / Share / Chia sẻ / Donate / Tặng quà / Subscribe).
 */
export const COUNTER_BULLETIN_TIMING = {
  /** Each default rotating slide remains visible for this duration when no high-priority alert is active. */
  ROTATE_MS: 7000,
  /** High-priority alerts (topping unlock) stay visible for 4.5s before returning to the loop. */
  HIGH_PRIORITY_TTL_MS: 4500,
  /** Smooth diagonal slide + gloss sweep duration between bulletin messages. */
  TRANSITION_MS: 420,
  /** Vertical travel distance (px) during slide transition inside the clipped plaque text box. */
  SLIDE_OFFSET_PX: 12,
  /** Horizontal slide travel distance (px) creating a crisp card-slice transition. */
  SLIDE_OFFSET_X_PX: 24,
  /** Cap queued high-priority items so a burst of unlocks never stalls the bulletin minutes behind live chat. */
  MAX_PRIORITY_QUEUE: 5,
} as const;

export interface BulletinPair {
  vi: string;
  en: string;
}

export interface BulletinPriorityEntry {
  id: string;
  /** Deduplication key (e.g. `unlock_<userId>`). */
  dedupeKey?: string;
  kind: 'UNLOCK';
  pair: BulletinPair;
}

export interface ActiveBulletinState {
  id: string;
  dedupeKey?: string;
  kind: 'UNLOCK';
  pair: BulletinPair;
  expiresAt: number;
}

export const COUNTER_BULLETIN_LABEL: Readonly<Record<Language, string>> = {
  VI: '📢 BẢNG TIN',
  EN: '📢 NEWS',
};

const STATIC_DEFAULT_SLIDES: readonly BulletinPair[] = [
  {
    vi: '☕ Gõ tên món vào chat — ít đá, ít đường, không đá đều có nha!',
    en: 'Type a drink in chat — less ice, less sugar, no ice available!',
  },
  {
    vi: '🧋 Khách quen của quán luôn được mở khóa full topping miễn phí cho từng ly!',
    en: 'Regular guests unlock full free toppings on every cup they order!',
  },
];

export const COUNTER_BULLETIN_PAUSED_PAIR: BulletinPair = {
  vi: 'Quán ngưng nhận đơn mới — làm nốt ly đang chờ rồi nghỉ live!',
  en: 'Orders are closed for now — finishing the last cups!',
};

/** Fallback subtitle on EmptyLobbyCard / shared subline helpers. */
export const COUNTER_BULLETIN_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type drink in chat — less ice, less sugar, or toppings',
  EN: 'Gõ tên món vào chat — ít đá, ít đường hoặc topping',
};

export const COUNTER_BULLETIN_PAUSED_SUBLINE: Readonly<Record<Language, string>> = {
  VI: COUNTER_BULLETIN_PAUSED_PAIR.en,
  EN: COUNTER_BULLETIN_PAUSED_PAIR.vi,
};

export const LOBBY_IDLE_SUBLINE: Readonly<Record<Language, string>> = {
  VI: 'Type any drink name in chat to join the queue!',
  EN: 'Gõ tên món vào chat để xếp hàng nha!',
};

export function buildMenuCategoryBulletinPair(activeMenuCategory: DrinkCategoryId): BulletinPair {
  const suggestedIds = getSuggestedRecipeIdsForCategory(activeMenuCategory).slice(0, 2);
  const viNames = suggestedIds
    .map((id) => RECIPE_MAP[id]?.menuCommand ?? RECIPE_MAP[id]?.nameVi ?? id)
    .join(', ');
  const enNames = suggestedIds
    .map((id) => RECIPE_MAP[id]?.shortNameEn ?? RECIPE_MAP[id]?.nameEn ?? id)
    .join(', ');

  return {
    vi: `🍹 Đang pha ${viNames} — Gõ tên món để xếp hàng!`,
    en: `Serving ${enNames} — Type drink name to join!`,
  };
}

export function getDefaultBulletinSlides(activeMenuCategory: DrinkCategoryId): readonly BulletinPair[] {
  return [
    STATIC_DEFAULT_SLIDES[0],
    STATIC_DEFAULT_SLIDES[1],
    buildMenuCategoryBulletinPair(activeMenuCategory),
  ];
}

export function buildBulletinUnlockPair(nickname: string): BulletinPair {
  const cleanName = nickname.trim() || 'Bạn';
  return {
    vi: `🎉 Đã mở khóa full Topping cho ${cleanName}!`,
    en: `Unlocked full Toppings for ${cleanName}!`,
  };
}

/**
 * Selects primary (top) and secondary (bottom) lines from a bilingual pair.
 * Default VI streams show crisp Vietnamese on top and matching English subtitle below.
 */
export function resolveBulletinTextLines(
  pair: BulletinPair,
  language: Language
): { mainText: string; subText: string } {
  return pickByLanguage(language, {
    EN: { mainText: pair.en, subText: pair.vi },
    VI: { mainText: pair.vi, subText: pair.en },
  });
}

export interface BulletinQueueStepResult {
  active: ActiveBulletinState | null;
  queue: BulletinPriorityEntry[];
  changed: boolean;
}

/**
 * Advances active bulletin timer and promotes the next queued high-priority entry once expired.
 */
export function reconcileBulletinPriorityQueue(
  active: ActiveBulletinState | null,
  queue: readonly BulletinPriorityEntry[],
  now: number
): BulletinQueueStepResult {
  if (!active) {
    if (queue.length === 0) {
      return { active: null, queue: [], changed: false };
    }
    const [nextEntry, ...rest] = queue;
    return {
      active: {
        ...nextEntry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue: rest,
      changed: true,
    };
  }
  if (now < active.expiresAt) {
    return { active, queue: queue as BulletinPriorityEntry[], changed: false };
  }
  if (queue.length > 0) {
    const [nextEntry, ...rest] = queue;
    return {
      active: {
        ...nextEntry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue: rest,
      changed: true,
    };
  }
  return { active: null, queue: [], changed: true };
}

/**
 * Enqueues a high-priority bulletin entry (topping unlock) with dedupe and FIFO cap.
 * Orders / brewing / finished cups never go here: the bulletin is not an order log.
 */
export function enqueueBulletinPriorityItem(
  currentActive: ActiveBulletinState | null,
  currentQueue: readonly BulletinPriorityEntry[],
  entry: BulletinPriorityEntry,
  now: number
): { active: ActiveBulletinState; queue: BulletinPriorityEntry[] } {
  const reconciled = reconcileBulletinPriorityQueue(currentActive, currentQueue, now);
  const active = reconciled.active;
  const queue = reconciled.queue;

  if (entry.dedupeKey && active && active.dedupeKey === entry.dedupeKey) {
    return {
      active: {
        ...entry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue,
    };
  }

  if (!active) {
    return {
      active: {
        ...entry,
        expiresAt: now + COUNTER_BULLETIN_TIMING.HIGH_PRIORITY_TTL_MS,
      },
      queue,
    };
  }

  const nextQueue = entry.dedupeKey
    ? queue.filter((queued) => queued.dedupeKey !== entry.dedupeKey)
    : [...queue];
  nextQueue.push(entry);

  while (nextQueue.length > COUNTER_BULLETIN_TIMING.MAX_PRIORITY_QUEUE) {
    nextQueue.shift();
  }

  return { active, queue: nextQueue };
}
