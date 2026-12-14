import { sanitizeDisplayName } from '@tts-safety/ttsSafetyFilter';
import type { DanceStyle, Language } from '../types';
import { getDanceDisplayName, getMessages } from './uiLabels';

/** Speech banner shown when a 500 / 1,000 heart milestone triggers any random dance style. */
export function formatLikeMilestoneDanceSpeech(
  threshold: number,
  style: DanceStyle,
  language: Language
): string {
  const danceName = getDanceDisplayName(style, language);
  const heartsLabel = threshold.toLocaleString(language === 'EN' ? 'en-US' : 'vi-VN');
  if (language === 'EN') {
    return `🎉 ${heartsLabel} hearts! ${danceName} dance for everyone!`;
  }
  return `🎉 Đạt ${heartsLabel} Tim! Tặng cả nhà ${danceName}!`;
}

/** Bubble for a dance a viewer started with a free chat keyword; a long nickname is shortened to fit. */
export function formatChatKeywordDanceSpeech(
  nickname: string,
  style: DanceStyle,
  language: Language,
  maxChars: number
): string {
  const template = getMessages(language).chatKeywordDanceSpeech.replace('{dance}', getDanceDisplayName(style, language));
  const name = nickname.trim() || 'Ninja';
  const room = Math.max(4, maxChars - (template.length - '{name}'.length));
  const shortName = name.length > room ? `${name.slice(0, room - 1)}…` : name;
  return template.replace('{name}', shortName);
}

const lastVariantIndexBySlot = new Map<string, number>();

export function pickRandomVariant(variants: readonly string[]): string {
  return variants[Math.floor(Math.random() * variants.length)];
}

export function pickNonRepeatingVariant(variants: readonly string[], slotKey: string): string {
  if (variants.length <= 1) {
    return variants[0] ?? '';
  }
  const prevIdx = lastVariantIndexBySlot.get(slotKey) ?? -1;
  let nextIdx = Math.floor(Math.random() * variants.length);
  if (nextIdx === prevIdx) {
    nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (variants.length - 1))) % variants.length;
  }
  lastVariantIndexBySlot.set(slotKey, nextIdx);
  return variants[nextIdx];
}

/** Choices made per seed (order id), so the prewarmed line and the spoken line stay the same sentence. */
const stableVariantBySeed = new Map<string, number>();
const STABLE_VARIANT_MEMORY = 128;

/**
 * Same sentence every time for one seed (prewarm and speak agree), but a new seed never repeats the sentence
 * picked just before it in the same slot.
 */
export function pickStableNonRepeatingVariant(variants: readonly string[], slotKey: string, seedKey?: string): string {
  if (!seedKey) return pickNonRepeatingVariant(variants, slotKey);
  const key = `${slotKey}|${seedKey}`;
  const known = stableVariantBySeed.get(key);
  if (known !== undefined && known < variants.length) return variants[known];
  const picked = pickNonRepeatingVariant(variants, slotKey);
  stableVariantBySeed.set(key, variants.indexOf(picked));
  if (stableVariantBySeed.size > STABLE_VARIANT_MEMORY) {
    const oldestKey = stableVariantBySeed.keys().next().value;
    if (oldestKey !== undefined) stableVariantBySeed.delete(oldestKey);
  }
  return picked;
}

/**
 * Digit runs up to this length are spelled one digit at a time ("user12345" → "user 1 2 3 4 5");
 * longer runs (e.g. "user1312321321312") are dropped because they take seconds to read aloud.
 */
const TTS_MAX_SPELLED_DIGIT_RUN = 5;
const TTS_LONG_DIGIT_RUN_PATTERN = new RegExp(`\\p{N}{${TTS_MAX_SPELLED_DIGIT_RUN + 1},}`, 'gu');
// Separators glued to the digits ("User_9") are swallowed so they are not left dangling
const TTS_DIGIT_RUN_PATTERN = /[._-]*(\p{N}+)[._-]*/gu;

function spellDigitRuns(text: string): string {
  return text.replace(TTS_DIGIT_RUN_PATTERN, (_match, run: string) => ` ${Array.from(run).join(' ')} `);
}

export function sanitizeTtsNickname(nickname: string, language: Language): string {
  const fallback = language === 'EN' ? 'friend' : 'bạn yêu';
  if (!nickname || typeof nickname !== 'string') return fallback;

  // Handle coalesced comma-separated names e.g. "User1, User2"
  if (nickname.includes(',')) {
    const parts = nickname.split(',').map((p) => sanitizeTtsNickname(p.trim(), language));
    const unique: string[] = [];
    for (const part of parts) {
      if (!unique.includes(part)) {
        unique.push(part);
      }
    }
    return unique.join(', ') || fallback;
  }

  // Offensive, off-platform, phone-number or unreadable names are never read aloud (shared
  // TikTok LIVE policy filter); clean ones come back without emoji, at most a few words.
  const safeName = sanitizeDisplayName(nickname, fallback);
  if (safeName === fallback) return fallback;

  const clean = safeName.replace(TTS_LONG_DIGIT_RUN_PATTERN, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return fallback;
  // Spell after truncation so the added spaces never push letters past the length cap
  return spellDigitRuns(clean).replace(/\s+/g, ' ').trim();
}
