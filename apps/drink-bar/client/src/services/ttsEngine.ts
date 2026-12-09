import { formatHousePickLine, HOUSE_PICK_TTS } from '@shared/quickOrder';
import { DIALOGUE_RULES, GAMEPLAY_LIMITS } from '@shared/config';
import {
  formatMultiDrinkLabel,
  formatRegularCustomerOrderLine,
  formatTtsDonateMessage,
  formatTtsGiftSpectacleMessage,
  formatTtsGiftThanksMessage,
  formatTtsSocialThanksMessage,
  formatTtsFatigueMessage,
  ensureTtsMentionsCupLabel,
  formatDrinkOrderLabel,
  sanitizeTtsNickname,
  formatTtsFollowHintMessage,
  formatTtsFollowWelcomeMessage,
  formatTtsGenericOrderFallback,
  formatTtsGroupedOrderMessage,
  formatTtsLikeCheerMessage,
  formatTtsMishapMessage,
  formatTtsMultiDrinkOrderMessage,
  formatTtsOrdersPausedMessage,
  formatTtsOverLimitMessage,
  formatTtsBrewingActiveReminderMessage,
  formatTtsReadyMessage,
  formatTtsRecruitmentTeaseMessage,
  formatTtsRoomJoinGreeting,
  formatTtsChatReplyGreeting,
  formatTtsBatchGreeting,
  formatTtsAmbientChatter,
  formatTtsShortOrderWithNameFallback,
  formatTtsShortReadyWithNameFallback,
  formatTtsSleepyMessage,
  formatTtsStartBrewMessage,
  formatTtsSwitchFlavorMessage,
  formatTtsTop1ThroneChangedMessage,
  formatTtsTurboMessage,
  formatTtsWakeUpMessage,
  getMessages,
  getTtsDonateVariants,
  type GroupedOrderTtsEntry,
} from '@shared/i18n';
import { getRecipeLabel, MENU_RECIPE_LIST } from '@shared/recipes';
import type { OrderCupSummary } from '@shared/queue';
import { BARISTA_TTS_CLIENT, getBaristaPhrases } from '@shared/baristaVoice';
import type { TtsEmotion } from '@shared/tts/types';
import { sharedTtsPlayer, selectPreferredSpeechVoice } from '@shared/ttsPlayer';
import type {
  DanceStyle,
  DrinkBarSyncMessage,
  GiftSpectacleKind,
  IceLevel,
  Language,
  SocialActionKind,
  MishapKind,
  RecipeId,
  RushBanterKind,
  SugarLevel,
  ToppingId,
} from '@shared/types';
import { drinkBarAudio } from './audioManager';

export type TtsPriority = 1 | 2 | 3 | 4 | 5;
export type TtsSlotKind =
  | 'donate'
  | 'order'
  | 'start_brew'
  | 'ready'
  | 'switch'
  | 'banter'
  | 'join_greet'
  | 'idle'
  | 'wake'
  | 'manual';

interface TtsQueueItem {
  id: number;
  priority: TtsPriority;
  slotKind: TtsSlotKind;
  text: string;
  fallbackTexts?: readonly string[];
  language: Language;
  createdAt: number;
  donors?: string[];
  orderEntries?: GroupedOrderTtsEntry[];
  readyEntries?: { nickname: string; drinkLabel: string }[];
  danceStyle?: DanceStyle;
  isManual?: boolean;
  onDone?: () => void;
  /** Prosody preset for the voice engine (soft idle invitations, flustered mishaps, upbeat everything else). */
  emotion: TtsEmotion;
}

/** Kinds that must never be dropped when the queue is compressed (each is a viewer's own cup / gift). */
const UNCOMPRESSIBLE_SLOT_KINDS: ReadonlySet<TtsSlotKind> = new Set(['ready', 'donate', 'order']);

const PRIORITY_DONATE: TtsPriority = 1;
const PRIORITY_READY: TtsPriority = 2;
const PRIORITY_START_BREW: TtsPriority = 3;
const PRIORITY_ORDER_DELIVER: TtsPriority = 4;
const PRIORITY_IDLE: TtsPriority = 5;
const MAX_COALESCED_DONOR_NAMES = 3;
const MAX_COALESCED_ORDER_ENTRIES = 3;
const TTS_SAME_USER_COOLDOWN_MS = 2500;
const MAX_TRACKED_TTS_USERS = 200;
const COALESCED_PREWARM_DEBOUNCE_MS = 220;

function isQueueItemFresh(item: TtsQueueItem, now: number): boolean {
  if (item.priority === PRIORITY_DONATE) return true;
  if (item.slotKind === 'ready') {
    return now - item.createdAt < GAMEPLAY_LIMITS.TTS_READY_STALE_MS;
  }
  return now - item.createdAt < GAMEPLAY_LIMITS.TTS_STALE_ITEM_MS;
}

function randomBetween(minMs: number, maxMs: number): number {
  return Math.round(minMs + Math.random() * (maxMs - minMs));
}

export const selectPreferredTtsVoice = selectPreferredSpeechVoice;

interface ActiveUtteranceHandle {
  item: TtsQueueItem;
  relayed: boolean;
  finish: () => void;
  watchdog: ReturnType<typeof setTimeout> | null;
}

class DrinkBarTtsEngine {
  private enabled = true;
  private language: Language = 'VI';
  private volume = 0.85;
  private queue: TtsQueueItem[] = [];
  private nextItemId = 1;
  private isSpeaking = false;
  private activeUtteranceSeq = 0;
  private currentPriority: TtsPriority | null = null;
  private readonly activeUtterances = new Map<number, ActiveUtteranceHandle>();
  private isIdleState = false;
  private nextIdleSpeakAt = 0;
  private lastIdlePhraseIdx = -1;
  private lastLikeCheerAt = 0;
  private isOrderStormActive = false;
  private isBaristaDozing = false;
  private isTurboActive = false;
  /** Idle invitations stay quiet until this time (e.g. right after a mishap apology). */
  private idleQuietUntil = 0;
  private lastWakeUpTtsAt = 0;
  /** When the speech queue last ran dry (gates the sleepy line so it never follows another line back to back). */
  private lastSpeechEndedAt = 0;
  private coalescedPrewarmTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly lastOrderTtsAtByUser = new Map<string, number>();
  private readonly lastFollowHintAtByUser = new Map<string, number>();
  private readonly lastSwitchTtsAtByUser = new Map<string, number>();

  constructor() {
    this.prewarmCommonPhrases('VI');
    drinkBarAudio.subscribeUnlocked((unlocked) => {
      if (unlocked && this.isIdleState && !this.isSpeaking) {
        this.nextIdleSpeakAt = Date.now() + 180;
      }
    });
  }

  private prewarmCommonPhrases(language: Language): void {
    const msg = getMessages(language);
    const warmupList: string[] = [
      ...msg.ttsIdlePhrases.slice(0, 2),
      formatTtsDonateMessage('', 'heart_sway', language, true),
      formatTtsDonateMessage('', 'groove_wave', language, true),
      formatTtsDonateMessage('', 'party_hype', language, true),
    ];
    for (const recipe of MENU_RECIPE_LIST) {
      const label = getRecipeLabel(recipe.id, language, true);
      warmupList.push(this.buildGenericOrderFallback(label, language));
      warmupList.push(this.buildGenericReadyFallback(label, language));
    }
    sharedTtsPlayer.prewarmPhrases(warmupList, language);
  }

  private buildGenericOrderFallback(drinkLabel: string, language: Language): string {
    return language === 'EN'
      ? `Got a fresh ${drinkLabel} order right away!`
      : `Chốt đơn một ly ${drinkLabel} liền tay nè!`;
  }

  private buildGenericReadyFallback(drinkLabel: string, language: Language): string {
    return language === 'EN'
      ? `Your fresh ${drinkLabel} is ready!`
      : `Ly ${drinkLabel} xong rồi nè!`;
  }

  public triggerIdlePromptSoon(delayMs = 900): void {
    if (!this.isIdleState) return;
    this.nextIdleSpeakAt = Date.now() + Math.max(200, delayMs);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopAll();
    } else if (this.isIdleState) {
      this.nextIdleSpeakAt =
        Date.now() +
        randomBetween(
          GAMEPLAY_LIMITS.TTS_IDLE_INITIAL_MIN_MS,
          GAMEPLAY_LIMITS.TTS_IDLE_INITIAL_MAX_MS
        );
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setLanguage(language: Language): void {
    this.language = language;
    this.prewarmCommonPhrases(language);
  }

  public setMasterVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  /** Turbo brewing (like milestone): the barista also talks faster (TURBO_TTS_RATE). */
  public setTurboActive(active: boolean): void {
    this.isTurboActive = active;
  }

  public setOrderStormActive(active: boolean): void {
    if (this.isOrderStormActive === active) return;
    this.isOrderStormActive = active;
    if (!active) return;
    // During an order storm, drop queued order/start_brew/banter/idle chatter so only ready & donate speak
    this.queue = this.queue.filter(
      (q) =>
        q.priority === PRIORITY_DONATE ||
        q.slotKind === 'ready' ||
        q.slotKind === 'manual'
    );
  }

  private resolvePlaybackRate(): number {
    return this.isTurboActive ? GAMEPLAY_LIMITS.TURBO_TTS_RATE : GAMEPLAY_LIMITS.TTS_RATE;
  }

  private clearCoalescedPrewarmTimer(): void {
    if (this.coalescedPrewarmTimer) {
      clearTimeout(this.coalescedPrewarmTimer);
      this.coalescedPrewarmTimer = null;
    }
  }

  private scheduleCoalescedOrderPrewarm(texts: readonly string[], language: Language): void {
    this.clearCoalescedPrewarmTimer();
    const list = [...texts];
    this.coalescedPrewarmTimer = setTimeout(() => {
      this.coalescedPrewarmTimer = null;
      sharedTtsPlayer.prewarmPhrases(list, language);
    }, COALESCED_PREWARM_DEBOUNCE_MS);
  }

  public stopAll(): void {
    this.clearCoalescedPrewarmTimer();
    this.queue = [];
    this.cancelAllActiveUtterances();
    this.setDucking(false);
  }

  public interruptIdle(): void {
    this.queue = this.queue.filter((item) => item.priority !== PRIORITY_IDLE);
    if (this.activeUtterances.size === 0) return;
    const onlyIdleActive = Array.from(this.activeUtterances.values()).every(
      (handle) => handle.item.priority === PRIORITY_IDLE
    );
    if (onlyIdleActive) {
      this.cancelAllActiveUtterances();
      this.pumpNext();
    }
  }

  public setBaristaDozing(dozing: boolean): void {
    this.isBaristaDozing = dozing;
  }

  /** Sleepy line for the moment the idle barista nods off after yawning; skipped if anything else is talking. */
  public enqueueSleepyIdle(language: Language = this.language): void {
    if (!this.enabled || !this.isIdleState) return;
    if (this.isSpeaking || this.queue.length > 0) return;
    const now = Date.now();
    if (now < this.idleQuietUntil) return;
    if (now - this.lastSpeechEndedAt < GAMEPLAY_LIMITS.SLEEPY_TTS_MIN_SILENCE_MS) return;
    this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, now + GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS);
    this.enqueue({
      priority: PRIORITY_IDLE,
      slotKind: 'idle',
      text: formatTtsSleepyMessage(language),
      language,
      emotion: 'idle',
    });
  }

  public notifyRelayedSpeechDone(utteranceId?: number): void {
    if (this.activeUtterances.size === 0) return;
    if (utteranceId !== undefined) {
      const handle = this.activeUtterances.get(utteranceId);
      if (handle?.relayed) {
        handle.finish();
      }
      return;
    }
    for (const handle of Array.from(this.activeUtterances.values())) {
      if (handle.relayed) {
        handle.finish();
        return;
      }
    }
  }

  public isDonateSpeaking(): boolean {
    for (const handle of this.activeUtterances.values()) {
      if (handle.item.priority === PRIORITY_DONATE) return true;
    }
    return this.queue.some((q) => q.slotKind === 'donate');
  }

  public prewarmDonate(
    nickname: string,
    danceStyle: DanceStyle,
    language: Language = this.language,
    isManual = false
  ): void {
    if (!this.enabled) return;
    const variants = getTtsDonateVariants(nickname.trim(), danceStyle, language, isManual);
    sharedTtsPlayer.prewarmPhrases(variants, language);
  }

  public onDanceEnded(): void {
    // Allow any finishing donate thank-you words to complete naturally without cutting off mid-sentence
  }

  public enqueueDonate(
    nickname: string,
    danceStyle: DanceStyle,
    language: Language = this.language,
    isManual = false,
    onSpeechDone?: () => void
  ): void {
    if (!this.enabled) {
      onSpeechDone?.();
      return;
    }
    this.isBaristaDozing = false;
    const cleanName = nickname.trim();
    const genericDonateFallback = [formatTtsDonateMessage('', danceStyle, language, true)];

    // Each donate dance plays sequentially: announce the full thank-you + dance style for this donor
    const isAnotherDonateSpeaking =
      this.isSpeaking && this.currentPriority === PRIORITY_DONATE;
    const text = formatTtsDonateMessage(
      cleanName,
      danceStyle,
      language,
      isManual,
      false
    );
    const shouldPreempt = !isAnotherDonateSpeaking;
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'donate',
      text,
      fallbackTexts: genericDonateFallback,
      language,
      donors: cleanName ? [cleanName] : [],
      danceStyle,
      isManual,
      onDone: onSpeechDone,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueOrder(
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language,
    cups?: readonly OrderCupSummary[],
    totalUserCups: number = 1,
    sugarLevel?: SugarLevel,
    iceLevel?: IceLevel,
    isHot?: boolean,
    isSeparateIce?: boolean,
    isExtraBold?: boolean,
    isExtraCreamy?: boolean,
    hasChatSizeRequest?: boolean,
    hasChatToppingRequest?: boolean,
    toppings?: readonly ToppingId[],
    secretComboName?: string,
    lockedToppings?: readonly ToppingId[],
    isHousePick = false,
    isRegularCustomer = false,
    isSameRecipeAsLast = false
  ): void {
    const now = Date.now();
    if (isHousePick) {
      // The bar's pick replies to the viewer: hold the idle chatter back like any real interaction
      this.idleQuietUntil = now + GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS;
      this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, this.idleQuietUntil);
    }
    if (!this.enabled || this.isOrderStormActive) return;
    const userKey = nickname.trim().toLowerCase();
    if (userKey) {
      const prevAt = this.lastOrderTtsAtByUser.get(userKey) ?? 0;
      if (now - prevAt < TTS_SAME_USER_COOLDOWN_MS) {
        // The order line is skipped for a repeat orderer, but the Follow/Share topping line still answers them
        if (lockedToppings && lockedToppings.length > 0) {
          this.enqueueFollowHint(nickname, language, lockedToppings);
        }
        return;
      }
      if (this.lastOrderTtsAtByUser.size >= MAX_TRACKED_TTS_USERS) {
        const oldestKey = this.lastOrderTtsAtByUser.keys().next().value;
        if (oldestKey !== undefined) {
          this.lastOrderTtsAtByUser.delete(oldestKey);
        }
      }
      this.lastOrderTtsAtByUser.set(userKey, now);
    }

    this.isBaristaDozing = false;
    const firstLabel = this.formatDrinkLabelWithToppings(
      recipeId,
      language,
      toppings,
      secretComboName,
      Boolean(isHot),
      false
    );
    // Every cup keeps its own mix name / toppings / hot choice: "Matcha Dâu và Cacao Việt Quất"
    const otherCupLabels = (cups ?? [])
      .slice(1)
      .map((cup) =>
        this.formatDrinkLabelWithToppings(cup.recipeId, language, cup.toppings, cup.secretComboName, cup.isHot, false)
      );
    const drinkLabels = [firstLabel, ...otherCupLabels];
    const summaryLabel = formatMultiDrinkLabel(drinkLabels, language);
    const shortNameFallback = formatTtsShortOrderWithNameFallback(nickname, language);
    const singleFallback = this.buildGenericOrderFallback(drinkLabels[0], language);
    const multiFallback = formatTtsGenericOrderFallback(drinkLabels, language);
    const fallbackTexts =
      drinkLabels.length > 1
        ? [multiFallback, shortNameFallback, singleFallback]
        : [shortNameFallback, singleFallback];

    // If another order intro is already queued, coalesce them into a single batch speech to prevent flooding
    // (the bar's pick keeps its own line: it teaches the viewer how to order by name)
    const existingPendingOrder = isHousePick ? undefined : this.queue.find((q) => q.slotKind === 'order');
    if (existingPendingOrder) {
      const merged = [
        ...(existingPendingOrder.orderEntries ?? []),
        { nickname, drinkLabel: summaryLabel },
      ].slice(-MAX_COALESCED_ORDER_ENTRIES);
      const mergedText = formatTtsGroupedOrderMessage(merged, language);
      const mergedFallback = formatTtsGenericOrderFallback(
        merged.map((entry) => entry.drinkLabel),
        language
      );
      const mergedShortNameFallback = formatTtsShortOrderWithNameFallback(
        merged.map((entry) => entry.nickname).join(', '),
        language
      );
      existingPendingOrder.orderEntries = merged;
      existingPendingOrder.language = language;
      existingPendingOrder.text = mergedText;
      existingPendingOrder.fallbackTexts = [mergedFallback, mergedShortNameFallback, singleFallback];
      existingPendingOrder.createdAt = now;
      this.scheduleCoalescedOrderPrewarm([mergedText], language);
      if (lockedToppings && lockedToppings.length > 0) {
        this.enqueueFollowHint(nickname, language, lockedToppings);
      }
      return;
    }

    const text = formatTtsMultiDrinkOrderMessage(
      nickname,
      drinkLabels,
      language,
      totalUserCups,
      {
        recipeId,
        sugarLevel,
        iceLevel,
        isHot,
        isSeparateIce,
        isExtraBold,
        isExtraCreamy,
        hasChatSizeRequest,
        hasChatToppingRequest,
        batchCupsCount: drinkLabels.length,
      }
    );
    // A cup with toppings is always named in full ("Trà vải thêm trân châu đen"), whatever banter line was picked
    let namedText =
      drinkLabels.length === 1 && toppings && toppings.length > 0
        ? ensureTtsMentionsCupLabel(text, firstLabel, language)
        : text;
    if (isHousePick) {
      namedText = formatHousePickLine(HOUSE_PICK_TTS[language], sanitizeTtsNickname(nickname, language), firstLabel);
    } else if (isRegularCustomer && drinkLabels.length === 1) {
      namedText = formatRegularCustomerOrderLine(nickname, firstLabel, language, isSameRecipeAsLast);
    }
    // Locked viewer: the order line also says which toppings Follow/Share would add
    const spokenText =
      lockedToppings && lockedToppings.length > 0
        ? `${namedText} ${formatTtsFollowHintMessage(nickname, language, lockedToppings)}`
        : namedText;
    // Never interrupt an active order, ready, or donate speech mid-sentence!
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'order',
      text: spokenText,
      fallbackTexts,
      language,
      orderEntries: [{ nickname, drinkLabel: summaryLabel }],
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueStartBrew(
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language,
    secretComboName?: string,
    toppings?: readonly ToppingId[],
    isHot = false
  ): void {
    if (!this.enabled || this.isOrderStormActive) return;
    // When queue is busy or orders are pending, skip start_brew announcements so they do not crowd out order/ready speeches
    if (this.queue.some((q) => q.slotKind === 'order' || q.slotKind === 'ready' || q.slotKind === 'donate')) {
      return;
    }
    this.isBaristaDozing = false;
    const drinkLabel = formatDrinkOrderLabel(recipeId, toppings, language, secretComboName, isHot, true);
    const text = formatTtsStartBrewMessage(nickname, drinkLabel, language);
    const fallbackTexts = [this.buildGenericOrderFallback(drinkLabel, language)];
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_START_BREW,
      slotKind: 'start_brew',
      text,
      fallbackTexts,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  private formatDrinkLabelWithToppings(
    recipeId: RecipeId,
    language: Language,
    toppings?: readonly ToppingId[],
    secretComboName?: string,
    isHot = false,
    includeHotWord = false
  ): string {
    return formatDrinkOrderLabel(recipeId, toppings, language, secretComboName, isHot, includeHotWord);
  }

  public prewarmReady(
    orderId: string,
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language,
    isFinalBatchCup: boolean = true,
    batchCupsCount: number = 1,
    secretComboName?: string,
    toppings?: readonly ToppingId[],
    isHot = false
  ): void {
    if (!this.enabled) return;
    const effectiveLabel = this.formatDrinkLabelWithToppings(
      recipeId,
      language,
      toppings,
      secretComboName,
      isHot,
      true
    );
    const text = formatTtsReadyMessage(
      nickname,
      effectiveLabel,
      language,
      isFinalBatchCup,
      batchCupsCount,
      orderId
    );
    const shortNameFallback = formatTtsShortReadyWithNameFallback(nickname, language);
    sharedTtsPlayer.prewarmPhrases([text, shortNameFallback], language);
  }

  public enqueueReady(
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language,
    isFinalBatchCup: boolean = true,
    batchCupsCount: number = 1,
    orderId?: string,
    secretComboName?: string,
    toppings?: readonly ToppingId[],
    isHot = false
  ): void {
    if (!this.enabled) return;
    const effectiveLabel = this.formatDrinkLabelWithToppings(
      recipeId,
      language,
      toppings,
      secretComboName,
      isHot,
      true
    );
    const text = formatTtsReadyMessage(
      nickname,
      effectiveLabel,
      language,
      isFinalBatchCup,
      batchCupsCount,
      orderId
    );
    const shortNameFallback = formatTtsShortReadyWithNameFallback(nickname, language);
    const fallbackTexts = [shortNameFallback, this.buildGenericReadyFallback(effectiveLabel, language)];
    // Every completed cup queues its own ready speech sequentially; never merge or drop
    const shouldPreemptIdle = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_READY,
      slotKind: 'ready',
      text,
      fallbackTexts,
      language,
      readyEntries: [{ nickname, drinkLabel: effectiveLabel }],
      donors: [nickname],
      preemptCurrent: shouldPreemptIdle,
    });
  }

  public enqueueFollowHint(
    nickname: string,
    language: Language = this.language,
    lockedToppings: readonly ToppingId[] = []
  ): void {
    if (!this.enabled) return;
    const now = Date.now();
    const userKey = nickname.trim().toLowerCase();
    if (userKey) {
      const prevAt = this.lastFollowHintAtByUser.get(userKey) ?? 0;
      if (now - prevAt < GAMEPLAY_LIMITS.TTS_FOLLOW_HINT_COOLDOWN_MS) {
        return;
      }
      this.lastFollowHintAtByUser.set(userKey, now);
    }
    const text = formatTtsFollowHintMessage(nickname, language, lockedToppings);
    this.enqueue({
      // Naming the viewer's own toppings answers their chat, so it is not dropped like idle chatter
      priority: lockedToppings.length > 0 ? PRIORITY_START_BREW : PRIORITY_IDLE,
      slotKind: 'idle',
      text,
      language,
    });
  }

  public enqueueFollowWelcome(
    nickname: string,
    language: Language = this.language,
    alreadyUnlocked = false
  ): void {
    if (!this.enabled) return;
    const text = formatTtsFollowWelcomeMessage(nickname, language, alreadyUnlocked);
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'order',
      text,
      fallbackTexts: getBaristaPhrases(language, 'welcomeGeneric'),
      language,
    });
  }

  /** Returns true when TTS is busy or overloaded so optional room-join greetings should skip. */
  public isBusyForOptionalGreeting(): boolean {
    return this.isSpeaking || this.queue.length > 0 || this.isOrderStormActive;
  }

  private enqueueGreetingLine(text: string, language: Language, isReturningFollower: boolean): boolean {
    if (this.isBusyForOptionalGreeting()) {
      return false;
    }
    const now = Date.now();
    this.isBaristaDozing = false;
    this.idleQuietUntil = Math.max(this.idleQuietUntil, now + GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS);
    this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, this.idleQuietUntil);
    if (!this.enabled) {
      return true;
    }
    const fallbackGroup = isReturningFollower ? 'followerJoinWelcomeGeneric' : 'joinWelcomeGeneric';
    this.enqueue({
      priority: PRIORITY_IDLE,
      slotKind: 'join_greet',
      text,
      fallbackTexts: getBaristaPhrases(language, fallbackGroup),
      language,
      emotion: 'normal',
    });
    return true;
  }

  /**
   * Greets a newly joined viewer (or returning follower) when the bar has an opening; pushes back idle chatter.
   * `companions`: newcomers skipped a moment ago, greeted in the same line ("chào A, B với C").
   */
  public enqueueRoomJoinGreeting(
    nickname: string,
    language: Language = this.language,
    isReturningFollower = false,
    companions: readonly string[] = []
  ): boolean {
    if (this.isBusyForOptionalGreeting()) {
      return false;
    }
    const isBatch = companions.length > 0 && !isReturningFollower;
    const text = isBatch
      ? formatTtsBatchGreeting([...companions, nickname], language)
      : formatTtsRoomJoinGreeting(nickname, language, isReturningFollower);
    return this.enqueueGreetingLine(text, language, isReturningFollower);
  }

  /** Optional low-priority reply when a viewer says hi / "chào chị" in chat while the bar is idle. */
  public enqueueChatGreeting(
    nickname: string,
    language: Language = this.language,
    isSisterGreeting = false,
    isReturningFollower = false
  ): boolean {
    if (this.isBusyForOptionalGreeting()) {
      return false;
    }
    const text = formatTtsChatReplyGreeting(nickname, language, isSisterGreeting, isReturningFollower);
    return this.enqueueGreetingLine(text, language, isReturningFollower);
  }

  public enqueueLikeCheer(language: Language = this.language): void {
    if (!this.enabled) return;
    const now = Date.now();
    if (now - this.lastLikeCheerAt < GAMEPLAY_LIMITS.TTS_LIKE_COOLDOWN_MS) {
      return;
    }
    this.lastLikeCheerAt = now;
    this.isBaristaDozing = false;
    const text = formatTtsLikeCheerMessage(language);
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'idle',
      text,
      language,
    });
  }

  private canSpeakOptionalBanter(): boolean {
    if (this.queue.length >= 2) {
      return false;
    }
    if (this.queue.some((item) => item.priority <= PRIORITY_ORDER_DELIVER)) {
      return false;
    }
    if (this.isSpeaking && this.currentPriority !== null && this.currentPriority <= PRIORITY_ORDER_DELIVER) {
      return false;
    }
    return true;
  }

  public enqueueFatigue(
    language: Language = this.language,
    action: RushBanterKind = 'RECRUIT'
  ): void {
    if (!this.enabled || !this.canSpeakOptionalBanter()) return;
    this.isBaristaDozing = false;
    const text = formatTtsFatigueMessage(language, action);
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_IDLE,
      slotKind: 'banter',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueTurbo(language: Language = this.language): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    const text = formatTtsTurboMessage(language);
    const shouldPreempt =
      this.isSpeaking && this.currentPriority !== null && this.currentPriority >= PRIORITY_START_BREW;
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'idle',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueFlavorSwitch(
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language,
    switchCount = 1
  ): void {
    if (!this.enabled) return;
    const now = Date.now();
    const userKey = nickname.trim().toLowerCase();
    if (userKey) {
      const prevAt = this.lastSwitchTtsAtByUser.get(userKey) ?? 0;
      if (now - prevAt < 8000) {
        return;
      }
      if (this.lastSwitchTtsAtByUser.size >= MAX_TRACKED_TTS_USERS) {
        const oldestKey = this.lastSwitchTtsAtByUser.keys().next().value;
        if (oldestKey !== undefined) {
          this.lastSwitchTtsAtByUser.delete(oldestKey);
        }
      }
      this.lastSwitchTtsAtByUser.set(userKey, now);
    }

    const drinkLabel = getRecipeLabel(recipeId, language, true);
    const text = formatTtsSwitchFlavorMessage(nickname, drinkLabel, language, switchCount);
    const fallbackTexts = [this.buildGenericOrderFallback(drinkLabel, language)];
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'switch',
      text,
      fallbackTexts,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueOverLimit(
    nickname: string,
    maxAllowed: number,
    language: Language = this.language
  ): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    const text = formatTtsOverLimitMessage(nickname, maxAllowed, language);
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'switch',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueBrewingActiveReminder(
    nickname: string,
    recipeId: RecipeId,
    language: Language = this.language
  ): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    const text = formatTtsBrewingActiveReminderMessage(nickname, recipeId, language);
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'switch',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public enqueueRecruitmentTease(
    nickname: string,
    language: Language = this.language
  ): void {
    if (!this.enabled || !this.canSpeakOptionalBanter()) return;
    this.isBaristaDozing = false;
    const text = formatTtsRecruitmentTeaseMessage(nickname, language);
    const shouldPreempt = this.isSpeaking && this.currentPriority === PRIORITY_IDLE;
    this.enqueue({
      priority: PRIORITY_IDLE,
      slotKind: 'banter',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  /** Spoken thanks for a batch of follows / shares; skipped while an order storm keeps the barista busy. */
  public enqueueSocialThanks(
    kind: SocialActionKind,
    names: readonly string[],
    total: number,
    language: Language = this.language
  ): void {
    if (!this.enabled || this.isOrderStormActive) return;
    this.isBaristaDozing = false;
    this.interruptIdle();
    this.enqueue({
      priority: PRIORITY_ORDER_DELIVER,
      slotKind: 'order',
      text: formatTtsSocialThanksMessage(kind, names, total, language),
      language,
    });
  }

  /** Big-gift show announcement (golden hour, shop party, honorary owner); queued after the gift's thank-you. */
  public enqueueGiftSpectacle(
    kind: GiftSpectacleKind,
    nickname: string,
    language: Language = this.language
  ): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    this.interruptIdle();
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'donate',
      text: formatTtsGiftSpectacleMessage(kind, nickname, language),
      language,
      preemptCurrent: false,
    });
  }

  /** Thank-you without a dance: a finished gift combo, or a gift that arrived while the dance queue was full. */
  public enqueueGiftThanks(
    nickname: string,
    language: Language = this.language,
    giftName?: string,
    count?: number
  ): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    this.interruptIdle();
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'donate',
      text: formatTtsGiftThanksMessage(nickname, language, giftName, count),
      language,
      preemptCurrent: false,
    });
  }

  public enqueueTop1ThroneChanged(
    nickname: string,
    language: Language = this.language,
    onSpeechDone?: () => void
  ): void {
    if (!this.enabled) {
      onSpeechDone?.();
      return;
    }
    this.isBaristaDozing = false;
    this.interruptIdle();
    const text = formatTtsTop1ThroneChangedMessage(nickname, language);
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'donate',
      text,
      language,
      onDone: onSpeechDone,
      preemptCurrent: false,
    });
  }

  public enqueueOrdersPaused(
    isPaused: boolean,
    language: Language = this.language
  ): void {
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    this.interruptIdle();
    const text = formatTtsOrdersPausedMessage(isPaused, language);
    const shouldPreempt =
      this.isSpeaking && this.currentPriority !== null && this.currentPriority !== PRIORITY_DONATE;
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'banter',
      text,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  /** Apology / cover-up line for a brewing mishap; also restarts the idle-invitation timer. */
  public enqueueMishap(nickname: string, kind: MishapKind, language: Language = this.language): void {
    const now = Date.now();
    this.idleQuietUntil = now + GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS;
    this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, this.idleQuietUntil);
    if (!this.enabled) return;
    this.isBaristaDozing = false;
    this.enqueue({
      priority: PRIORITY_START_BREW,
      slotKind: 'banter',
      text: formatTtsMishapMessage(kind, nickname, language),
      language,
      donors: [nickname],
      emotion: 'mishap',
    });
  }

  public enqueueWakeUp(language: Language = this.language): void {
    if (!this.enabled) return;
    const now = Date.now();
    this.isBaristaDozing = false;
    if (now - this.lastWakeUpTtsAt < 1500) {
      return;
    }
    // Skip separate wake-up line if an order or donate speech was just queued or is already speaking
    if (this.isSpeaking || this.queue.some((q) => q.priority <= PRIORITY_ORDER_DELIVER)) {
      return;
    }
    this.lastWakeUpTtsAt = now;
    const text = formatTtsWakeUpMessage(language);
    this.interruptIdle();
    this.enqueue({
      priority: PRIORITY_DONATE,
      slotKind: 'wake',
      text,
      language,
    });
  }

  /** Speaks a host-typed manual reply/greeting at high priority without cutting off active donor thanks. */
  public enqueueCustomSpeech(rawText: string, language: Language = this.language): void {
    if (!this.enabled) return;
    const cleanText = rawText.trim().slice(0, GAMEPLAY_LIMITS.MANUAL_TTS_MAX_CHARS).trim();
    if (!cleanText) return;

    this.isBaristaDozing = false;
    const shouldPreempt =
      this.isSpeaking &&
      this.currentPriority !== null &&
      this.currentPriority >= PRIORITY_START_BREW;

    this.enqueue({
      priority: PRIORITY_READY,
      slotKind: 'manual',
      text: cleanText,
      language,
      preemptCurrent: shouldPreempt,
    });
  }

  public updateShopIdleState(isShopIdle: boolean, language: Language = this.language): void {
    this.language = language;
    const now = Date.now();

    if (!isShopIdle) {
      this.isIdleState = false;
      this.nextIdleSpeakAt = 0;
      this.interruptIdle();
      return;
    }

    if (!this.isIdleState) {
      this.isIdleState = true;
      this.nextIdleSpeakAt = Math.max(
        this.idleQuietUntil,
        now +
          randomBetween(
            GAMEPLAY_LIMITS.TTS_IDLE_INITIAL_MIN_MS,
            GAMEPLAY_LIMITS.TTS_IDLE_INITIAL_MAX_MS
          )
      );
      return;
    }

    // Stay quiet while the barista dozes; the next idle line waits a full gap after waking up
    if (this.isBaristaDozing) {
      this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, now + GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS);
      return;
    }

    if (!this.enabled) return;
    if (this.isSpeaking || this.queue.length > 0) {
      this.nextIdleSpeakAt = Math.max(this.nextIdleSpeakAt, now + 2500);
      return;
    }

    if (this.nextIdleSpeakAt > 0 && now >= this.nextIdleSpeakAt) {
      const phrases = getMessages(language).ttsIdlePhrases;
      if (!phrases.length) return;
      let idx = Math.floor(Math.random() * phrases.length);
      if (phrases.length > 1 && idx === this.lastIdlePhraseIdx) {
        idx = (idx + 1) % phrases.length;
      }
      this.lastIdlePhraseIdx = idx;
      this.nextIdleSpeakAt =
        now +
        randomBetween(
          GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS,
          GAMEPLAY_LIMITS.IDLE_TTS_MAX_MS
        );
      const ambientLine = DIALOGUE_RULES.IDLE_AMBIENT_ENABLED ? formatTtsAmbientChatter(language) : null;
      this.enqueue({
        priority: PRIORITY_IDLE,
        slotKind: 'idle',
        text: ambientLine ?? phrases[idx],
        language,
        emotion: 'idle',
      });
    }
  }

  private enqueue(opts: {
    priority: TtsPriority;
    slotKind: TtsSlotKind;
    text: string;
    fallbackTexts?: readonly string[];
    language: Language;
    donors?: string[];
    orderEntries?: GroupedOrderTtsEntry[];
    readyEntries?: { nickname: string; drinkLabel: string }[];
    danceStyle?: DanceStyle;
    isManual?: boolean;
    onDone?: () => void;
    preemptCurrent?: boolean;
    emotion?: TtsEmotion;
  }): void {
    const cleanText = opts.text.trim();
    const emotion: TtsEmotion = opts.emotion ?? 'normal';
    if (!this.enabled || !cleanText) {
      opts.onDone?.();
      return;
    }

    const now = Date.now();
    // Prune stale pending items (ready has tight TTL so past cups never announce over new ones)
    this.queue = this.queue.filter((q) => isQueueItemFresh(q, now));

    if (opts.priority < PRIORITY_IDLE) {
      this.interruptIdle();
      // Generic fallbacks are already warmed on boot; reserve look-ahead slots for the personalized line
      sharedTtsPlayer.prefetch(cleanText, opts.language, emotion);
    }

    const item: TtsQueueItem = {
      id: this.nextItemId++,
      priority: opts.priority,
      slotKind: opts.slotKind,
      text: cleanText,
      fallbackTexts: opts.fallbackTexts,
      language: opts.language,
      createdAt: now,
      donors: opts.donors,
      orderEntries: opts.orderEntries,
      readyEntries: opts.readyEntries,
      danceStyle: opts.danceStyle,
      isManual: opts.isManual,
      onDone: opts.onDone,
      emotion,
    };

    if (opts.preemptCurrent) {
      if (opts.priority === PRIORITY_DONATE) {
        // Keep pending donate, ready, and customer orders; only drop idle/start_brew clutter
        this.queue = this.queue.filter(
          (q) =>
            q.priority === PRIORITY_DONATE ||
            q.slotKind === 'ready' ||
            q.slotKind === 'order'
        );
        this.queue.unshift(item);
      } else {
        this.queue = this.queue.filter((q) => q.priority < PRIORITY_IDLE);
        const firstLowerIdx = this.queue.findIndex((q) => q.priority > item.priority);
        if (firstLowerIdx === -1) {
          this.queue.push(item);
        } else {
          this.queue.splice(firstLowerIdx, 0, item);
        }
      }
      // Only interrupt idle chatter; never cut off real customer/ready/donate sentences mid-word
      this.interruptIdle();
      this.pumpNext();
      return;
    }

    // Only keep the latest counter step / flavor-switch notice per slot; 'ready' and grouped 'order' stay ordered
    if (opts.slotKind === 'start_brew' || opts.slotKind === 'switch') {
      const existingIdx = this.queue.findIndex((q) => q.slotKind === opts.slotKind);
      if (existingIdx !== -1) {
        this.queue[existingIdx] = item;
        if (!this.isSpeaking) {
          this.pumpNext();
        }
        return;
      }
    }

    const firstLowerIdx = this.queue.findIndex((q) => q.priority > item.priority);
    if (firstLowerIdx === -1) {
      this.queue.push(item);
    } else {
      this.queue.splice(firstLowerIdx, 0, item);
    }

    this.compressQueue();

    if (this.queue.length > GAMEPLAY_LIMITS.TTS_MAX_QUEUE_ITEMS) {
      let dropIdx = -1;
      let lowestUrgencyPriority = -1;
      for (let i = this.queue.length - 1; i >= 0; i -= 1) {
        const p = this.queue[i].priority;
        if (p > PRIORITY_DONATE && p > lowestUrgencyPriority) {
          lowestUrgencyPriority = p;
          dropIdx = i;
        }
      }
      if (dropIdx !== -1) {
        this.queue.splice(dropIdx, 1);
      } else {
        this.queue.shift();
      }
    }

    this.pumpNext();
  }

  /**
   * Order storm: with QUEUE_COMPRESS_AT or more unspoken lines, drop the droppable ones in the middle (keep the next
   * line and the newest one) so the voice keeps pace with what the barista is doing on screen.
   */
  private compressQueue(): void {
    if (this.queue.length < BARISTA_TTS_CLIENT.QUEUE_COMPRESS_AT) return;
    const lastIndex = this.queue.length - 1;
    this.queue = this.queue.filter(
      (item, index) => index === 0 || index === lastIndex || UNCOMPRESSIBLE_SLOT_KINDS.has(item.slotKind)
    );
  }

  private syncActiveVoiceMeta(): void {
    this.isSpeaking = this.activeUtterances.size > 0;
    let highestUrgency: TtsPriority | null = null;
    for (const handle of this.activeUtterances.values()) {
      if (highestUrgency === null || handle.item.priority < highestUrgency) {
        highestUrgency = handle.item.priority;
      }
    }
    this.currentPriority = highestUrgency;
  }

  private pumpNext(): void {
    if (!this.enabled) {
      this.setDucking(false);
      return;
    }

    const now = Date.now();
    this.queue = this.queue.filter((q) => isQueueItemFresh(q, now));

    if (this.activeUtterances.size >= GAMEPLAY_LIMITS.TTS_MAX_CONCURRENT_VOICES) {
      return;
    }

    const next = this.queue.shift();
    if (!next) {
      this.syncActiveVoiceMeta();
      if (!this.isSpeaking) {
        this.setDucking(false);
        this.lastSpeechEndedAt = now;
        if (this.isIdleState) {
          this.nextIdleSpeakAt = Math.max(
            this.nextIdleSpeakAt,
            now +
              randomBetween(
                GAMEPLAY_LIMITS.IDLE_TTS_MIN_MS,
                GAMEPLAY_LIMITS.IDLE_TTS_MAX_MS
              )
          );
        }
      }
      return;
    }

    this.speakItem(next);
  }

  private speakItem(item: TtsQueueItem): void {
    const seq = this.activeUtteranceSeq;

    let finished = false;
    const handle: ActiveUtteranceHandle = {
      item,
      relayed: false,
      watchdog: null,
      finish: () => {},
    };

    const finishOnce = () => {
      if (finished) return;
      finished = true;
      if (handle.watchdog) {
        clearTimeout(handle.watchdog);
        handle.watchdog = null;
      }
      this.activeUtterances.delete(item.id);
      this.syncActiveVoiceMeta();
      if (seq === this.activeUtteranceSeq) {
        item.onDone?.();
        this.pumpNext();
      }
    };

    handle.finish = finishOnce;
    this.activeUtterances.set(item.id, handle);
    this.syncActiveVoiceMeta();

    const inIframe =
      typeof window !== 'undefined' && window.parent && window.parent !== window;

    const relayTimeoutMs = Math.min(10500, Math.max(4200, item.text.length * 85 + 3200));

    // When running inside Live Preview (?mirror=1) without iframe gesture unlock, relay directly to Admin
    if (inIframe && !drinkBarAudio.isUnlocked() && this.relaySpeakToParent(item)) {
      handle.relayed = true;
      handle.watchdog = setTimeout(finishOnce, relayTimeoutMs);
      return;
    }

    void sharedTtsPlayer.speak({
      text: item.text,
      fallbackTexts: item.fallbackTexts,
      language: item.language,
      emotion: item.emotion,
      onStart: () => {
        const upNext = this.queue[0];
        if (upNext) sharedTtsPlayer.prefetch(upNext.text, upNext.language, upNext.emotion);
      },
      rate: this.resolvePlaybackRate(),
      pitch: GAMEPLAY_LIMITS.TTS_PITCH,
      volume: this.volume,
      allowIframeRelay: inIframe,
      onFinish: finishOnce,
      onBlockedRelay: () => {
        if (seq !== this.activeUtteranceSeq || finished) return false;
        if (!this.relaySpeakToParent(item)) return false;
        handle.relayed = true;
        handle.watchdog = setTimeout(finishOnce, relayTimeoutMs);
        return true;
      },
    });
  }

  private cancelAllActiveUtterances(): void {
    this.activeUtteranceSeq += 1;
    let hadRelayed = false;
    for (const handle of this.activeUtterances.values()) {
      if (handle.watchdog) {
        clearTimeout(handle.watchdog);
        handle.watchdog = null;
      }
      if (handle.relayed) {
        hadRelayed = true;
      }
    }
    this.activeUtterances.clear();
    this.syncActiveVoiceMeta();
    if (hadRelayed) {
      this.relayCancelToParent();
    }
    sharedTtsPlayer.stopAll();
  }

  private setDucking(ducking: boolean): void {
    drinkBarAudio.setTtsDucking(ducking);
  }

  private relaySpeakToParent(item: TtsQueueItem): boolean {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) {
      return false;
    }
    const msg: DrinkBarSyncMessage = {
      type: 'RELAY_TTS',
      action: 'SPEAK',
      utteranceId: item.id,
      text: item.text,
      fallbackTexts: item.fallbackTexts,
      language: item.language,
      emotion: item.emotion,
      volume: Math.max(0.15, Math.min(1, this.volume)),
      rate: this.resolvePlaybackRate(),
      pitch: GAMEPLAY_LIMITS.TTS_PITCH,
      timestamp: Date.now(),
    };
    try {
      window.parent.postMessage(msg, '*');
      return true;
    } catch {
      return false;
    }
  }

  private relayCancelToParent(): void {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) {
      return;
    }
    const msg: DrinkBarSyncMessage = {
      type: 'RELAY_TTS',
      action: 'CANCEL',
      timestamp: Date.now(),
    };
    try {
      window.parent.postMessage(msg, '*');
    } catch {
      // Ignore cross-frame error
    }
  }
}

export const drinkBarTts = new DrinkBarTtsEngine();
