import { GIFT_OVERLAY_RULES } from '@shared/config';
import { resolveDanceStyleForGift } from '@shared/danceCatalog';
import type { GiftOverlaySfxKind } from '@shared/giftOverlaySfxSynth';
import type { DanceStyle, DrinkBarLiveState, GiftBurst } from '@shared/types';
import { resolveGiftAssetUrl } from '../engine/giftIconRain';
import { GIFT_CARD_LAYOUT, resolveGiftCardCenterY } from '../engine/giftOverlayLayout';
import { giftOverlayVfx } from '../engine/giftOverlayVfx';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { useGiftOverlayStore, type GiftAlertCard } from '../store/giftOverlayStore';
import { drinkBarAudio } from './audioManager';
import { hasLiveExternalStagePeer } from './coreReceiver';

/**
 * Turns gifts into the overlay: alert cards (max 2 on screen, the rest wait in line), combo counting,
 * per-gift particles, the dance ribbon + thank-you bubble when a gift dance starts, and the overlay sounds.
 * Fed by the synced live state (giftBursts, dance start), or directly by the test mode.
 */

/** One gift tick as the overlay sees it (`countDelta` gifts more from this viewer). */
export interface GiftOverlayTick {
  userId: string;
  nickname: string;
  avatarUrl?: string;
  giftName: string;
  countDelta: number;
  /** Price of one gift: picks the dance (and so the particle scene) of an unknown gift. */
  unitCoins: number;
  /** Stable per combo, so every stage picks the same fallback dance. */
  seed: string;
}

const RULES = GIFT_OVERLAY_RULES;
const CARD_HALF_W = GIFT_CARD_LAYOUT.WIDTH * 0.5;
const CARD_HALF_H = GIFT_CARD_LAYOUT.HEIGHT * 0.5;
/** Combo ting climbs one semitone per gift, up to an octave. */
const TING_MAX_SEMITONES = 12;

let cardSeq = 0;
let ribbonSeq = 0;
let cardTimer: number | null = null;
let ribbonTimer: number | null = null;
let thanksTimer: number | null = null;
const recentSfxAt: number[] = [];

function normalizeGiftKey(name: string): string {
  return name.trim().toLowerCase();
}

function playOverlaySfx(kind: GiftOverlaySfxKind, pitchScale = 1): void {
  const main = useDrinkBarStore.getState();
  // The Admin preview stays quiet while the real OBS stage is running (it plays the sounds)
  if (main.isMirrorPreview && hasLiveExternalStagePeer()) return;
  const nowMs = performance.now();
  while (recentSfxAt.length > 0 && nowMs - recentSfxAt[0] > RULES.SFX_WINDOW_MS) recentSfxAt.shift();
  if (recentSfxAt.length >= RULES.SFX_MAX_PER_WINDOW) return;
  recentSfxAt.push(nowMs);
  drinkBarAudio.playGiftOverlaySfx(kind, main.config.giftOverlaySfxVolume ?? RULES.SFX_DEFAULT_VOLUME, pitchScale);
}

function resolveTingPitch(count: number): number {
  return 2 ** (Math.min(count - 1, TING_MAX_SEMITONES) / 12);
}

/** Next combo milestone (10, 20, 30...) this count reached, or 0 below the first one. */
function resolveFireworkMilestone(count: number): number {
  if (count < RULES.COMBO_FIREWORK_MIN) return 0;
  return Math.floor(count / RULES.COMBO_FIREWORK_EVERY) * RULES.COMBO_FIREWORK_EVERY;
}

/** Sparkles around the card; returns the card with its fireworks milestone updated (fired when newly reached). */
function celebrateCombo(card: GiftAlertCard, slot: number): GiftAlertCard {
  giftOverlayVfx.emitCardSparkles(
    GIFT_CARD_LAYOUT.CENTER_X,
    resolveGiftCardCenterY(slot),
    CARD_HALF_W,
    CARD_HALF_H,
    card.count >= RULES.COMBO_GLOW_MIN
  );
  const milestone = resolveFireworkMilestone(card.count);
  if (milestone <= card.fireworkMilestone) return card;
  giftOverlayVfx.fireworksBothSides();
  playOverlaySfx('combo_confetti');
  return { ...card, fireworkMilestone: milestone };
}

/** A card takes a slot: its gift's particle scene starts and it pops in with a sound. */
function onCardShown(card: GiftAlertCard, slot: number): GiftAlertCard {
  giftOverlayVfx.playGiftScene(card.danceStyle);
  playOverlaySfx('card_pop');
  return celebrateCombo(card, slot);
}

function ensureCardTimer(): void {
  if (cardTimer !== null) return;
  cardTimer = window.setInterval(tickCards, RULES.CARD_TICK_MS);
}

function stopCardTimer(): void {
  if (cardTimer === null) return;
  window.clearInterval(cardTimer);
  cardTimer = null;
}

/** Ages the cards: start the exit after the hold time, drop finished exits, move waiting cards into free slots. */
function tickCards(): void {
  const now = Date.now();
  const { visibleCards, queuedCards } = useGiftOverlayStore.getState();
  const nextVisible: GiftAlertCard[] = [];
  let changed = false;
  for (const card of visibleCards) {
    if (card.leavingAt > 0 && now - card.leavingAt >= RULES.CARD_EXIT_MS) {
      changed = true;
      continue;
    }
    if (card.leavingAt === 0 && now - card.lastTickAt >= RULES.CARD_HOLD_MS) {
      nextVisible.push({ ...card, leavingAt: now });
      changed = true;
      continue;
    }
    nextVisible.push(card);
  }

  const nextQueue = [...queuedCards];
  while (nextVisible.length < RULES.MAX_VISIBLE_CARDS && nextQueue.length > 0) {
    const waiting = nextQueue.shift();
    changed = true;
    if (!waiting || now - waiting.lastTickAt > RULES.QUEUED_CARD_MAX_AGE_MS) continue;
    // The hold time starts when the card is actually on screen
    const shown = onCardShown({ ...waiting, lastTickAt: now }, nextVisible.length);
    nextVisible.push(shown);
  }

  if (changed) useGiftOverlayStore.setState({ visibleCards: nextVisible, queuedCards: nextQueue });
  if (nextVisible.length === 0 && nextQueue.length === 0) stopCardTimer();
}

function isMergeable(card: GiftAlertCard, mergeKey: string, now: number): boolean {
  return card.mergeKey === mergeKey && card.leavingAt === 0 && now - card.lastTickAt <= RULES.COMBO_MERGE_WINDOW_MS;
}

function createCard(tick: GiftOverlayTick, mergeKey: string, now: number): GiftAlertCard {
  cardSeq += 1;
  return {
    id: `gift_card_${cardSeq}`,
    mergeKey,
    userId: tick.userId,
    nickname: tick.nickname,
    ...(tick.avatarUrl ? { avatarUrl: tick.avatarUrl } : {}),
    giftName: tick.giftName,
    giftImageUrl: resolveGiftAssetUrl(tick.giftName, 1),
    danceStyle: resolveDanceStyleForGift(tick.giftName, tick.unitCoins, tick.seed),
    count: Math.max(1, tick.countDelta),
    fireworkMilestone: 0,
    createdAt: now,
    lastTickAt: now,
    leavingAt: 0,
  };
}

/** Adds gifts to the matching card on screen or in line, or makes a new card (shown now or queued). */
export function ingestGiftTick(tick: GiftOverlayTick, now = Date.now()): void {
  if (tick.countDelta <= 0) return;
  const mergeKey = `${tick.userId}|${normalizeGiftKey(tick.giftName)}`;
  const { visibleCards, queuedCards } = useGiftOverlayStore.getState();

  const visibleIndex = visibleCards.findIndex((card) => isMergeable(card, mergeKey, now));
  if (visibleIndex >= 0) {
    const current = visibleCards[visibleIndex];
    const bumped: GiftAlertCard = {
      ...current,
      count: current.count + tick.countDelta,
      lastTickAt: now,
      ...(tick.avatarUrl ? { avatarUrl: tick.avatarUrl } : {}),
    };
    const celebrated = celebrateCombo(bumped, visibleIndex);
    playOverlaySfx('combo_ting', resolveTingPitch(celebrated.count));
    const nextVisible = [...visibleCards];
    nextVisible[visibleIndex] = celebrated;
    useGiftOverlayStore.setState({ visibleCards: nextVisible });
    return;
  }

  const queuedIndex = queuedCards.findIndex((card) => isMergeable(card, mergeKey, now));
  if (queuedIndex >= 0) {
    const nextQueue = [...queuedCards];
    const current = nextQueue[queuedIndex];
    nextQueue[queuedIndex] = { ...current, count: current.count + tick.countDelta, lastTickAt: now };
    useGiftOverlayStore.setState({ queuedCards: nextQueue });
    return;
  }

  const card = createCard(tick, mergeKey, now);
  ensureCardTimer();
  if (visibleCards.length < RULES.MAX_VISIBLE_CARDS) {
    useGiftOverlayStore.setState({ visibleCards: [...visibleCards, onCardShown(card, visibleCards.length)] });
    return;
  }
  // Full: wait in line; a long line drops its oldest gift rather than piling up cards
  const nextQueue = [...queuedCards, card];
  while (nextQueue.length > RULES.MAX_QUEUED_CARDS) nextQueue.shift();
  useGiftOverlayStore.setState({ queuedCards: nextQueue });
}

function clearTimer(timer: number | null): null {
  if (timer !== null) window.clearTimeout(timer);
  return null;
}

/** A gift dance starts: "🎵 KÍCH HOẠT: <dance>" ribbon above the counter + thank-you bubble by the barista. */
export function announceGiftDance(danceStyle: DanceStyle, donorNickname: string | undefined): void {
  ribbonSeq += 1;
  const id = ribbonSeq;
  const nickname = donorNickname?.trim();
  useGiftOverlayStore.setState({
    ribbon: { id, danceStyle },
    thanks: nickname ? { id, nickname } : null,
  });
  ribbonTimer = clearTimer(ribbonTimer);
  thanksTimer = clearTimer(thanksTimer);
  ribbonTimer = window.setTimeout(() => {
    if (useGiftOverlayStore.getState().ribbon?.id === id) useGiftOverlayStore.setState({ ribbon: null });
  }, RULES.DANCE_RIBBON_MS);
  if (!nickname) return;
  thanksTimer = window.setTimeout(() => {
    if (useGiftOverlayStore.getState().thanks?.id === id) useGiftOverlayStore.setState({ thanks: null });
  }, RULES.THANKS_BUBBLE_MS);
}

function burstKey(burst: GiftBurst): string {
  return `${burst.userId}|${burst.startedAt}`;
}

function resolveBurstAvatar(burst: GiftBurst, state: DrinkBarLiveState): string | undefined {
  if (burst.avatarUrl) return burst.avatarUrl;
  const flash = state.lastGiftEvent;
  return flash && flash.userId === burst.userId ? flash.avatarUrl : undefined;
}

/**
 * Starts following the live state. Gifts already in the state when it starts (or first seen when stale,
 * e.g. inside a peer's snapshot) are not announced. Returns the stop function.
 */
export function startGiftOverlayDirector(): () => void {
  /** Gift count of each combo already turned into overlay ticks. */
  const seenCounts = new Map<string, number>();
  for (const burst of useDrinkBarStore.getState().giftBursts ?? []) seenCounts.set(burstKey(burst), burst.count);
  const overlay = useGiftOverlayStore.getState();
  if (overlay.visibleCards.length > 0 || overlay.queuedCards.length > 0) ensureCardTimer();

  const handleBursts = (state: DrinkBarLiveState): void => {
    const now = Date.now();
    const bursts = state.giftBursts ?? [];
    const liveKeys = new Set<string>();
    for (const burst of bursts) {
      const key = burstKey(burst);
      liveKeys.add(key);
      const seen = seenCounts.get(key);
      seenCounts.set(key, burst.count);
      if (seen === undefined && now - burst.lastTickAt > RULES.STALE_TICK_MS) continue;
      const countDelta = burst.count - (seen ?? 0);
      if (countDelta <= 0) continue;
      ingestGiftTick(
        {
          userId: burst.userId,
          nickname: burst.nickname,
          avatarUrl: resolveBurstAvatar(burst, state),
          giftName: burst.giftName,
          countDelta,
          unitCoins: burst.count > 0 ? burst.coins / burst.count : burst.coins,
          seed: `${burst.userId}_${burst.startedAt}`,
        },
        now
      );
    }
    for (const key of seenCounts.keys()) {
      if (!liveKeys.has(key)) seenCounts.delete(key);
    }
  };

  // A gift dance is announced once, when the barista really starts dancing: a gift first marks the dance
  // while she says thank-you (CHEERING), then starts it again for real once the thank-you line is spoken
  let lastAnnouncedDanceAt = useDrinkBarStore.getState().danceStartedAt;
  const handleDanceStart = (state: DrinkBarLiveState): void => {
    if (state.danceSource !== 'gift' || state.bartenderMood !== 'TIKTOK_DANCE') return;
    if (state.danceStartedAt <= 0 || state.danceStartedAt === lastAnnouncedDanceAt) return;
    lastAnnouncedDanceAt = state.danceStartedAt;
    if (Date.now() - state.danceStartedAt > RULES.STALE_TICK_MS) return;
    const speech = state.bartenderSpeech;
    announceGiftDance(state.danceStyle, speech?.isDonate ? speech.donorNickname : undefined);
  };

  const unsubscribe = useDrinkBarStore.subscribe((state, prev) => {
    if (state.giftBursts !== prev.giftBursts) handleBursts(state);
    if (state.danceStartedAt !== prev.danceStartedAt || state.bartenderMood !== prev.bartenderMood) {
      handleDanceStart(state);
    }
  });

  return () => {
    unsubscribe();
    stopCardTimer();
    ribbonTimer = clearTimer(ribbonTimer);
    thanksTimer = clearTimer(thanksTimer);
  };
}
