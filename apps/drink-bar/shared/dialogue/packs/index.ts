import type { DialogueIntent, DialoguePack } from './dialogueTypes.js';
import {
  GREETING_BATCH_PACK,
  GREETING_FOLLOWER_PACK,
  GREETING_SINGLE_PACK,
  TOPPING_UNLOCK_PACK,
} from './greetingLines.js';
import { IDLE_AMBIENT_PACK } from './idleLines.js';
import { ORDER_CONFIRM_BATCH_PACK, ORDER_CONFIRM_SINGLE_PACK } from './orderLines.js';

export * from './dialogueTypes.js';
export { AMBIENT_OPENINGS_ANYTIME, AMBIENT_OPENINGS_BY_TIME, CLOSINGS, NAMED_OPENINGS } from './phraseSlots.js';

/** Every spoken-dialogue pack, keyed by intent. */
export const DIALOGUE_PACKS: Readonly<Record<DialogueIntent, DialoguePack>> = {
  GREETING_SINGLE: GREETING_SINGLE_PACK,
  GREETING_BATCH: GREETING_BATCH_PACK,
  GREETING_FOLLOWER: GREETING_FOLLOWER_PACK,
  TOPPING_UNLOCK: TOPPING_UNLOCK_PACK,
  ORDER_CONFIRM_SINGLE: ORDER_CONFIRM_SINGLE_PACK,
  ORDER_CONFIRM_BATCH: ORDER_CONFIRM_BATCH_PACK,
  IDLE_AMBIENT: IDLE_AMBIENT_PACK,
};
