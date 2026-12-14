/**
 * Shared shapes for the spoken-dialogue knowledge packs (isomorphic: no Node/DOM imports).
 *
 * Template placeholders, filled by utils/dialogueComposer.ts:
 * - {name}      one viewer (always passed through sanitizeDisplayName first)
 * - {names}     2–3 viewers joined naturally ("Minh Anh, Hoàng với bạn yêu")
 * - {item}      one drink / item label
 * - {orders}    a pre-built order summary ("trà đào của Lan, matcha của Huy")
 * - {time}      the real local time, spoken form ("21 giờ 30")
 * - {timeOfDay} "sáng" | "trưa" | "chiều" | "tối" | "khuya"
 */

export const DIALOGUE_INTENT = {
  GREETING_SINGLE: 'GREETING_SINGLE',
  GREETING_BATCH: 'GREETING_BATCH',
  GREETING_FOLLOWER: 'GREETING_FOLLOWER',
  TOPPING_UNLOCK: 'TOPPING_UNLOCK',
  ORDER_CONFIRM_SINGLE: 'ORDER_CONFIRM_SINGLE',
  ORDER_CONFIRM_BATCH: 'ORDER_CONFIRM_BATCH',
  IDLE_AMBIENT: 'IDLE_AMBIENT',
} as const;

export type DialogueIntent = (typeof DIALOGUE_INTENT)[keyof typeof DIALOGUE_INTENT];

export const TIME_OF_DAY = {
  MORNING: 'sáng',
  NOON: 'trưa',
  AFTERNOON: 'chiều',
  EVENING: 'tối',
  LATE_NIGHT: 'khuya',
} as const;

export type TimeOfDay = (typeof TIME_OF_DAY)[keyof typeof TIME_OF_DAY];

/** Which opening pool a pack uses: named hellos, name-free time-of-day remarks, or none. */
export const OPENING_STYLE = {
  NAMED: 'named',
  AMBIENT: 'ambient',
  NONE: 'none',
} as const;

export type OpeningStyle = (typeof OPENING_STYLE)[keyof typeof OPENING_STYLE];

export interface DialoguePack {
  intent: DialogueIntent;
  /** 30–50 ways to say the same thing (the "core" slot). */
  cores: readonly string[];
  openingStyle: OpeningStyle;
  /** Whether a closing line may follow (it then appears with the composer's closing chance). */
  allowsClosing: boolean;
}

export type TimeOfDayLines = Readonly<Record<TimeOfDay, readonly string[]>>;
