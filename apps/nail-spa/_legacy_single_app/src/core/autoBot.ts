import type { BotPace, ServiceCategoryFilter } from './types';
import { createVirtualViewer, pickRandom, pickRandomService } from './virtualGuests';
import type { QueueEngine } from './queueEngine';

export const BOT_PACE_INTERVAL_MS: Record<BotPace, number> = {
  slow: 9000,
  normal: 5000,
  fast: 2500,
};

export const BOT_PACE_ORDER: BotPace[] = ['slow', 'normal', 'fast'];

/** Share of bot comments that are small talk instead of an order (exercises the chatbot). */
const SMALL_TALK_RATIO = 0.2;
const SMALL_TALK_COMMENTS = ['xin chao', 'menu', 'dep qua', 'hello'];

/**
 * Auto-Bot Spa: sends fake viewer comments through the real comment path,
 * so keyword parsing, greeting and chatbot replies are all exercised.
 */
export class AutoBot {
  private timer: ReturnType<typeof setInterval> | null = null;
  private pace: BotPace = 'normal';
  private filter: ServiceCategoryFilter = 'all';

  constructor(private readonly engine: QueueEngine) {}

  public start(pace: BotPace, filter: ServiceCategoryFilter): void {
    this.pace = pace;
    this.filter = filter;
    this.restartTimer();
    this.sendComment();
  }

  public stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  public get isRunning(): boolean {
    return this.timer !== null;
  }

  public update(pace: BotPace, filter: ServiceCategoryFilter): void {
    const hasPaceChanged = pace !== this.pace;
    this.pace = pace;
    this.filter = filter;
    if (this.isRunning && hasPaceChanged) this.restartTimer();
  }

  private restartTimer(): void {
    this.stop();
    this.timer = setInterval(() => this.sendComment(), BOT_PACE_INTERVAL_MS[this.pace]);
  }

  private sendComment(): void {
    const viewer = createVirtualViewer();
    if (Math.random() < SMALL_TALK_RATIO) {
      this.engine.handleComment(viewer, pickRandom(SMALL_TALK_COMMENTS));
      return;
    }
    const service = pickRandomService(this.filter);
    this.engine.handleComment(viewer, pickRandom(service.keywords));
  }
}
