import {
  DEFAULT_GAMEPLAY_CONFIG,
  FLASH_KEYWORD_CONFIG,
  LIKE_BARRAGE_CONFIG,
} from '../../../shared/constants/clashConfig';
import type { TeamPresetConfig } from '../../../shared/types/clash';

/** Pure helpers for the Like Barrage and Flash Keyword mechanics (store side). */

export function clampLikeBarrageTarget(target: number): number {
  if (!Number.isFinite(target)) return DEFAULT_GAMEPLAY_CONFIG.likeBarrageTarget;
  return Math.max(
    LIKE_BARRAGE_CONFIG.MIN_TARGET,
    Math.min(LIKE_BARRAGE_CONFIG.MAX_TARGET, Math.round(target))
  );
}

/** Random push of one barrage orb (% of the bar). */
export function rollBarrageShotPush(): number {
  const min = LIKE_BARRAGE_CONFIG.SHOT_PUSH_MIN_PERCENT;
  return min + Math.random() * (LIKE_BARRAGE_CONFIG.SHOT_PUSH_MAX_PERCENT - min);
}

/** Result of advancing one team's barrage volley by one tick (reused object, no allocation). */
export interface BarrageStep {
  shotsLeft: number;
  timer: number;
  shotsFired: number;
}

export function createBarrageStep(): BarrageStep {
  return { shotsLeft: 0, timer: 0, shotsFired: 0 };
}

/** Fires every shot whose timer elapsed this tick (a long tick can fire more than one). */
export function stepBarrageShots(
  shotsLeft: number,
  timer: number,
  deltaSeconds: number,
  out: BarrageStep
): BarrageStep {
  out.shotsLeft = shotsLeft;
  out.timer = timer;
  out.shotsFired = 0;
  if (shotsLeft <= 0) return out;

  out.timer -= deltaSeconds;
  while (out.timer <= 0 && out.shotsLeft > 0) {
    out.shotsLeft -= 1;
    out.shotsFired += 1;
    out.timer += LIKE_BARRAGE_CONFIG.SHOT_INTERVAL_SEC;
  }
  if (out.shotsLeft === 0) out.timer = 0;
  return out;
}

/** A word that is not a team keyword of this preset and, when possible, not the previous one. */
export function pickFlashKeyword(preset: TeamPresetConfig, previous: string | null): string {
  const teamKeywords = new Set<string>([...preset.leftTeam.keywords, ...preset.rightTeam.keywords]);
  const usable = FLASH_KEYWORD_CONFIG.WORDS.filter(
    (word) => !teamKeywords.has(word.toLowerCase())
  );
  const pool = usable.length > 1 ? usable.filter((word) => word !== previous) : usable;
  const candidates = pool.length > 0 ? pool : FLASH_KEYWORD_CONFIG.WORDS;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function isFlashKeywordMatch(word: string | null, normalizedText: string): boolean {
  return word !== null && normalizedText === word.toLowerCase();
}
