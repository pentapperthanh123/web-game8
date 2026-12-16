import type { TechnicianClipName } from '@shared/constants/scene';
import { NAIL_SHOWCASE_CATEGORIES } from '@shared/constants/services';
import { ENGINE_TIMING, QUEUE_LIMITS } from '@shared/constants/stage';
import { resolveAmbiance, AMBIANCE_LIGHTING } from '@shared/constants/themes';
import { translate } from '../i18n';
import { asmrAudio } from './asmrAudioEngine';
import { matchServiceFromComment } from '@shared/core/commentParser';
import { getService, getSessionProgress, resolveStep } from '@shared/core/serviceProgress';
import { loadNailShelf, loadServedCount, loadSettings, saveNailShelf, saveServedCount, saveSettings } from '@shared/core/settingsStorage';
import { SpaChatbot } from './spaChatbot';
import type {
  ActiveSession,
  CommentLogEntry,
  CompletedCard,
  Customer,
  LeavingGuest,
  SpaSettings,
  SpaSnapshot,
  SpeechBubble,
  SpeechKind,
  Viewer,
} from '@shared/core/types';
import { createVirtualViewer, isVirtualViewerId, pickRandomService } from '@shared/core/virtualGuests';

type SnapshotListener = (snapshot: SpaSnapshot) => void;

const JOIN_GREETING_GAP_MS = 5000;
const PAUSED_NOTICE_GAP_MS = 8000;
const HAPPY_HOUR_STEP_PERCENT = 25;
const HAPPY_HOUR_DURATION_MS = 15000;
const OPENING_ACTIVE_OFFSET_MS = 8000;

let idCounter = 0;
function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

/**
 * Owns the spa's live state: the customer queue, the session being served, the finished
 * shelf, speech bubbles and settings. Runs only in the "host" window (the admin, or a
 * standalone mirror); followers receive its snapshots over the sync bus.
 */
export class QueueEngine {
  private snapshot: SpaSnapshot;
  private listeners = new Set<SnapshotListener>();
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private chatbot = new SpaChatbot();
  private greetedViewerIds = new Set<string>();
  private viewerOrderCounts = new Map<string, number>();
  private lastActivityAt = Date.now();
  private nextStartAllowedAt = 0;
  private lastJoinGreetingAt = 0;
  private lastPausedNoticeAt = 0;
  private isAudioOwner = false;

  constructor() {
    const settings = loadSettings();
    this.snapshot = {
      queue: [],
      active: null,
      completed: [],
      leavingQueue: [],
      nailShelf: loadNailShelf(),
      servedCount: loadServedCount(),
      happyHourProgress: 0,
      happyHourEndsAt: 0,
      speech: null,
      commentLog: [],
      chatbotLog: [],
      celebrationSeq: 0,
      clipTest: null,
      settings,
      updatedAt: Date.now(),
    };
    this.seedOpeningCast();
  }

  public getSnapshot(): SpaSnapshot {
    return this.snapshot;
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  /** Starts the tick loop. The audio owner is the only window that plays ASMR sounds. */
  public start(isAudioOwner: boolean): void {
    this.isAudioOwner = isAudioOwner;
    this.applyAudioSettings();
    if (this.tickTimer) return;
    this.tickTimer = setInterval(() => this.tick(), ENGINE_TIMING.TICK_MS);
  }

  /** Continues from another window's state when this window takes over as host. */
  public adoptSnapshot(snapshot: SpaSnapshot): void {
    this.lastActivityAt = Date.now();
    this.commit({ ...snapshot, speech: null, clipTest: null });
    this.applyAudioSettings();
  }

  public stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
    if (this.isAudioOwner) {
      asmrAudio.setRainLoop(false);
      asmrAudio.stopAll();
    }
  }

  // ---- Inputs -------------------------------------------------------------

  public handleComment(viewer: Viewer, rawText: string): void {
    const text = rawText.trim().slice(0, QUEUE_LIMITS.MAX_COMMENT_LENGTH);
    if (!text) return;
    const now = Date.now();
    const service = matchServiceFromComment(text);
    this.pushCommentLog({ id: createId('c'), nickname: viewer.nickname, text, matchedServiceId: service?.id ?? null, createdAt: now });
    this.greetIfNew(viewer);

    if (service) {
      this.requestService(viewer, service.id);
      return;
    }
    this.replyWithChatbot(viewer, text, now);
  }

  public handleViewerJoin(viewer: Viewer): void {
    const { settings } = this.snapshot;
    const now = Date.now();
    if (!settings.isGreetingEnabled || now - this.lastJoinGreetingAt < JOIN_GREETING_GAP_MS) return;
    this.lastJoinGreetingAt = now;
    this.greetedViewerIds.add(viewer.id);
    const text = translate(settings.language, 'speech.joinGreeting', 'Chào {{name}} ghé tiệm nha 🌸', { name: viewer.nickname });
    this.say('greeting', text);
  }

  /** One-click test order from the Auto-Bot grid (skips the comment parser). */
  public enqueueTestOrder(serviceId: string, viewer: Viewer = createVirtualViewer()): void {
    this.requestService(viewer, serviceId);
  }

  /** Pushes multiple virtual guests at once so the 6-seat waiting lounge fills immediately for testing. */
  public enqueueBulkTestOrders(count = 4): void {
    for (let index = 0; index < count; index += 1) {
      this.enqueueTestOrder(pickRandomService().id);
    }
  }

  public completeNow(): void {
    if (!this.snapshot.active) return;
    this.finishActive(Date.now());
  }

  /** Skips the current customer (not counted as served) and calls the next one immediately. */
  public nextCustomer(): void {
    this.nextStartAllowedAt = 0;
    this.commit({ active: null });
    this.startNextIfReady(Date.now());
  }

  /** Admin quick-test: the technician plays one clip in place for a few seconds. */
  public testTechnicianClip(clip: TechnicianClipName): void {
    this.commit({ clipTest: { clip, startedAt: Date.now() } });
  }

  /** "Xóa hàng chờ": drops every waiting guest; the guest in the chair keeps her service. */
  public clearQueue(): void {
    this.commit({ queue: [] });
  }

  public resetEmpty(): void {
    this.greetedViewerIds.clear();
    this.commit({ queue: [], active: null, leavingQueue: [], speech: null });
  }

  /** The guest walked to her station and sat down: her service starts now. */
  public markGuestSeated(ticketId: string): void {
    const { active } = this.snapshot;
    const now = Date.now();
    if (!active || active.customer.ticketId !== ticketId || active.startedAt <= now) return;
    this.commit({ active: { ...active, startedAt: now } });
  }

  public markGuestLeft(ticketId: string): void {
    const nextLeaving = this.snapshot.leavingQueue.filter((item) => item.ticketId !== ticketId);
    if (nextLeaving.length === this.snapshot.leavingQueue.length) return;
    this.commit({ leavingQueue: nextLeaving });
  }

  public updateSettings(patch: Partial<SpaSettings>): void {
    const settings = { ...this.snapshot.settings, ...patch };
    saveSettings(settings);
    this.commit({ settings });
    this.applyAudioSettings();
  }

  // ---- Queue logic --------------------------------------------------------

  private seedOpeningCast(): void {
    const now = Date.now();
    const openingService = getService('nailPink');
    const guestActive: Customer = {
      ticketId: createId('t'),
      viewer: createVirtualViewer(),
      serviceId: openingService.id,
      isVirtual: true,
      queuedAt: now - OPENING_ACTIVE_OFFSET_MS,
    };
    const waitingOne: Customer = {
      ticketId: createId('t'),
      viewer: createVirtualViewer(),
      serviceId: 'herbalBoKet',
      isVirtual: true,
      queuedAt: now - 3000,
    };
    const waitingTwo: Customer = {
      ticketId: createId('t'),
      viewer: createVirtualViewer(),
      serviceId: 'facialGold',
      isVirtual: true,
      queuedAt: now - 1500,
    };
    this.snapshot = {
      ...this.snapshot,
      active: {
        customer: guestActive,
        startedAt: now - OPENING_ACTIVE_OFFSET_MS,
        durationMs: openingService.durationMs,
      },
      queue: [waitingOne, waitingTwo],
    };
  }

  private requestService(viewer: Viewer, serviceId: string): void {
    const { settings, queue, active } = this.snapshot;
    if (settings.isOrdersPaused) {
      this.notifyPaused();
      return;
    }
    if (queue.length >= QUEUE_LIMITS.MAX_QUEUE) return;
    const ticketsHeld = queue.filter((c) => c.viewer.id === viewer.id).length + (active?.customer.viewer.id === viewer.id ? 1 : 0);
    if (ticketsHeld >= QUEUE_LIMITS.MAX_TICKETS_PER_VIEWER) return;

    const orderCount = (this.viewerOrderCounts.get(viewer.id) ?? 0) + 1;
    this.viewerOrderCounts.set(viewer.id, orderCount);

    const now = Date.now();
    const customer: Customer = {
      ticketId: createId('t'),
      viewer,
      serviceId,
      isVirtual: isVirtualViewerId(viewer.id),
      isVip: orderCount >= 2,
      queuedAt: now,
    };
    this.lastActivityAt = now;
    this.commit({ queue: [...queue, customer] });
    const serviceName = translate(settings.language, `services.${serviceId}`, serviceId);
    const orderText = translate(settings.language, 'speech.orderReceived', '{{name}} đặt {{service}} ✨', { name: viewer.nickname, service: serviceName });
    this.say('order', orderText);
    this.startNextIfReady(now);
  }

  private startNextIfReady(now: number): void {
    const { active, queue } = this.snapshot;
    if (active || queue.length === 0 || now < this.nextStartAllowedAt) return;
    const [customer, ...rest] = queue;
    const service = getService(customer.serviceId);
    // The clock starts when she sits down at the station (markGuestSeated), not while she is still walking
    const session: ActiveSession = { customer, startedAt: now + ENGINE_TIMING.WALK_IN_MAX_MS, durationMs: service.durationMs };
    this.commit({ queue: rest, active: session });
    if (this.isAudioOwner) asmrAudio.playNewCustomer();
  }

  private finishActive(now: number): void {
    const { active, completed, leavingQueue, servedCount, settings } = this.snapshot;
    if (!active) return;
    const service = getService(active.customer.serviceId);
    const card = {
      ticketId: active.customer.ticketId,
      nickname: active.customer.viewer.nickname,
      avatarUrl: active.customer.viewer.avatarUrl,
      serviceId: active.customer.serviceId,
      finishedAt: now,
    };
    const leaving: LeavingGuest = {
      ticketId: active.customer.ticketId,
      viewer: active.customer.viewer,
      serviceId: active.customer.serviceId,
      station: service.station,
      finishedAt: now,
    };
    const nextServed = servedCount + 1;
    saveServedCount(nextServed);
    const nextProgress = this.snapshot.happyHourProgress + HAPPY_HOUR_STEP_PERCENT;
    const triggeredHappyHour = nextProgress >= 100;
    const happyHourProgress = triggeredHappyHour ? 0 : nextProgress;
    const happyHourEndsAt = triggeredHappyHour ? now + HAPPY_HOUR_DURATION_MS : this.snapshot.happyHourEndsAt;

    this.nextStartAllowedAt = now + ENGINE_TIMING.NEXT_CUSTOMER_GAP_MS;
    this.lastActivityAt = now;
    const nailShelf = this.addToNailShelf(card);
    this.commit({
      active: null,
      completed: [card, ...completed].slice(0, QUEUE_LIMITS.MAX_COMPLETED_SHELF),
      leavingQueue: [...leavingQueue, leaving].slice(-4),
      nailShelf,
      servedCount: nextServed,
      happyHourProgress,
      happyHourEndsAt,
      celebrationSeq: this.snapshot.celebrationSeq + 1,
    });
    const serviceName = translate(settings.language, `services.${card.serviceId}`, card.serviceId);
    const doneText = translate(settings.language, 'speech.serviceDone', 'Xong {{service}} cho {{name}} rồi nè 💖', { name: card.nickname, service: serviceName });
    this.say('done', doneText);
    if (this.isAudioOwner) {
      asmrAudio.playComplete();
    }
  }

  /** Finished hand and toe nail sets are saved on the stage showcase (today only). */
  private addToNailShelf(card: CompletedCard): CompletedCard[] {
    const current = loadNailShelf();
    if (!NAIL_SHOWCASE_CATEGORIES.has(getService(card.serviceId).category)) return current;
    const next = [card, ...current].slice(0, QUEUE_LIMITS.MAX_NAIL_SHELF);
    saveNailShelf(next);
    return next;
  }

  private tick(): void {
    const now = Date.now();
    const { active, speech, settings, queue } = this.snapshot;
    if (this.isAudioOwner) this.updateStepAudio(active, now);
    if (active && getSessionProgress(active, now) >= 1) this.finishActive(now);
    const { leavingQueue } = this.snapshot;
    if (leavingQueue.some((item) => now - item.finishedAt > 25000)) {
      this.commit({ leavingQueue: leavingQueue.filter((item) => now - item.finishedAt <= 25000) });
    }
    this.startNextIfReady(now);
    if (speech && now - speech.createdAt > ENGINE_TIMING.SPEECH_VISIBLE_MS) this.commit({ speech: null });

    const isIdle = !this.snapshot.active && queue.length === 0;
    const isIdleLongEnough = now - this.lastActivityAt > ENGINE_TIMING.IDLE_VIRTUAL_GUEST_MS;
    if (settings.isVirtualGuestsEnabled && !settings.isOrdersPaused && isIdle && isIdleLongEnough) {
      this.enqueueTestOrder(pickRandomService().id);
    }
    if (this.isAudioOwner) asmrAudio.setRainLoop(this.isRainAmbiance());
  }

  /** Drives the ASMR beds, step cues and per-nail tings from the active step (null = empty chair). */
  private updateStepAudio(active: ActiveSession | null, now: number): void {
    if (!active) {
      asmrAudio.updateStep(null, 0);
      return;
    }
    const step = resolveStep(getService(active.customer.serviceId), getSessionProgress(active, now));
    asmrAudio.updateStep(step.stepId, step.stepProgress);
  }

  // ---- Speech & chat ------------------------------------------------------

  private greetIfNew(viewer: Viewer): void {
    const { settings } = this.snapshot;
    if (!settings.isGreetingEnabled || this.greetedViewerIds.has(viewer.id) || isVirtualViewerId(viewer.id)) return;
    this.greetedViewerIds.add(viewer.id);
    this.say('greeting', translate(settings.language, 'speech.commentGreeting', 'Chào {{name}} 👋', { name: viewer.nickname }));
  }

  private replyWithChatbot(viewer: Viewer, text: string, now: number): void {
    const { settings, chatbotLog } = this.snapshot;
    if (!settings.isChatbotEnabled) return;
    const reply = this.chatbot.reply(viewer, text, settings.chatbot, settings.language, now);
    if (!reply) return;
    const bubble = this.say('chatbot', reply);
    this.commit({ chatbotLog: [bubble, ...chatbotLog].slice(0, QUEUE_LIMITS.MAX_CHATBOT_LOG) });
  }

  private notifyPaused(): void {
    const now = Date.now();
    if (now - this.lastPausedNoticeAt < PAUSED_NOTICE_GAP_MS) return;
    this.lastPausedNoticeAt = now;
    this.say('system', translate(this.snapshot.settings.language, 'speech.ordersPaused', 'Tiệm đang nghỉ xíu, quay lại sau nha 🌙'));
  }

  private say(kind: SpeechKind, text: string): SpeechBubble {
    const bubble: SpeechBubble = { id: createId('s'), kind, text, createdAt: Date.now() };
    this.commit({ speech: bubble });
    return bubble;
  }

  private pushCommentLog(entry: CommentLogEntry): void {
    this.commit({ commentLog: [entry, ...this.snapshot.commentLog].slice(0, QUEUE_LIMITS.MAX_COMMENT_LOG) });
  }

  // ---- Plumbing -----------------------------------------------------------

  private isRainAmbiance(): boolean {
    const resolved = resolveAmbiance(this.snapshot.settings.ambianceId);
    return AMBIANCE_LIGHTING[resolved].isRaining;
  }

  private applyAudioSettings(): void {
    if (!this.isAudioOwner) return;
    const { isSfxEnabled, sfxVolume, isServiceAsmrEnabled, isLofiMusicEnabled } = this.snapshot.settings;
    asmrAudio.configure(isSfxEnabled, sfxVolume);
    asmrAudio.configureExtras(isServiceAsmrEnabled, isLofiMusicEnabled);
  }

  private commit(patch: Partial<SpaSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch, updatedAt: Date.now() };
    this.listeners.forEach((listener) => listener(this.snapshot));
  }
}
