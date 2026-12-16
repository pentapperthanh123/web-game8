import { SYNC_TIMING } from '@shared/constants/stage';
import type { SpaSnapshot } from '@shared/core/types';
import {
  DEFAULT_BOT_STATE,
  EMBED_MESSAGE_SOURCE,
  isEmbedMessage,
  outranks,
  type AdminCommand,
  type AdminCommandEnvelope,
  type BotState,
  type HostIdentity,
  type HostStatePayload,
  type ModelStatus,
} from '@shared/protocol';
import { useSpaStore } from '../store/spaStore';
import { debugStats } from '../scene/debugStats';
import { AutoBot } from './autoBot';
import { HubLink } from './hubLink';
import { LiveConnector, type LiveConnectorHandlers } from './liveConnector';
import { readModelStatuses } from './modelTelemetry';
import { QueueEngine } from './queueEngine';
import { SyncBus } from './syncBus';

/** Engine singletons. Only the elected host window runs them; the others follow its state. */
export const queueEngine = new QueueEngine();
export const liveConnector = new LiveConnector();
export const autoBot = new AutoBot(queueEngine);

/** The hub carries full snapshots, so it gets at most this many per second (plus the heartbeat). */
const HUB_PUBLISH_MIN_GAP_MS = 250;
/** Remembered admin command ids (the same command can arrive by hub, iframe and BroadcastChannel). */
const MAX_SEEN_COMMAND_IDS = 200;
/** Commands an embedded follower received before any host existed; run if it becomes host soon. */
const PENDING_COMMAND_MAX_AGE_MS = 5000;
const CUSTOM_MODEL_MIME = 'model/gltf-binary';

export interface ClientRuntimeOptions {
  /** Running inside the admin's preview iframe. */
  isEmbedded: boolean;
  /** QA screenshot run: become host immediately. */
  isQa: boolean;
}

type CommandOrigin = 'hub' | 'peer' | 'parent' | 'local';

let localCommandSeq = 0;
let dispatchLocal: ((envelope: AdminCommandEnvelope) => void) | null = null;

/** Commands raised inside a client window (e.g. the debug orbit camera): run here or on the host. */
export function dispatchClientCommand(command: AdminCommand): void {
  localCommandSeq += 1;
  dispatchLocal?.({ id: `local_${Date.now()}_${localCommandSeq}`, command, sentAt: Date.now() });
}

/**
 * Starts a client window. Windows elect one host (stand-alone windows beat the admin's preview
 * iframe, then the oldest wins): the host runs the queue engine, the LIVE connection and the
 * auto-bot and publishes its state over BroadcastChannel (same browser) and the hub (other
 * browsers, the admin). Everyone else renders the host's snapshots.
 */
export function startClientRuntime(options: ClientRuntimeOptions): () => void {
  const identity: HostIdentity = {
    hostId: `w_${Math.random().toString(36).slice(2, 10)}`,
    rank: options.isEmbedded ? 0 : 1,
    startedAt: Date.now(),
  };
  const syncBus = new SyncBus(identity.hostId);
  const hubLink = new HubLink();
  const seenCommandIds: string[] = [];
  const seenCommandSet = new Set<string>();
  const pendingCommands: AdminCommandEnvelope[] = [];

  let isHost = false;
  let followedHost: HostIdentity | null = null;
  /** Latest state mirrored from another host: the starting point if this window takes over. */
  let mirroredSnapshot: SpaSnapshot | null = null;
  let lastHostSeenAt = Date.now();
  let seq = 0;
  let bot: BotState = DEFAULT_BOT_STATE;
  let models: ModelStatus[] = [];
  let offEngine: (() => void) | null = null;
  let lastHubPublishAt = 0;
  let hubPublishTimer: ReturnType<typeof setTimeout> | null = null;

  const buildPayload = (): HostStatePayload => {
    seq += 1;
    return {
      ...identity,
      seq,
      sentAt: Date.now(),
      snapshot: queueEngine.getSnapshot(),
      bot,
      liveStatus: useSpaStore.getState().liveStatus,
      telemetry: { fps: debugStats.fps, drawCalls: debugStats.drawCalls, triangles: debugStats.triangles, models },
    };
  };

  const relayToParent = (payload: HostStatePayload) => {
    if (!options.isEmbedded || window.parent === window) return;
    try {
      window.parent.postMessage({ source: EMBED_MESSAGE_SOURCE.CLIENT, kind: 'state', payload }, '*');
    } catch (error) {
      console.warn('[nail-spa] Could not post state to the admin', error);
    }
  };

  const publishToHub = () => {
    if (hubPublishTimer) clearTimeout(hubPublishTimer);
    hubPublishTimer = null;
    lastHubPublishAt = Date.now();
    hubLink.publishState(buildPayload());
  };

  /** Local channels get every change; the hub is throttled with a trailing publish. */
  const publishState = () => {
    if (!isHost) return;
    const payload = buildPayload();
    syncBus.publishState(payload);
    relayToParent(payload);
    const wait = HUB_PUBLISH_MIN_GAP_MS - (Date.now() - lastHubPublishAt);
    if (wait <= 0) publishToHub();
    else if (!hubPublishTimer) hubPublishTimer = setTimeout(publishToHub, wait);
  };

  const liveHandlers: LiveConnectorHandlers = {
    onComment: (viewer, text) => queueEngine.handleComment(viewer, text),
    onJoin: (viewer) => queueEngine.handleViewerJoin(viewer),
    onStatus: (status) => {
      useSpaStore.getState().setLiveStatus(status);
      publishState();
    },
  };

  const applyBot = (next: BotState) => {
    const wasRunning = autoBot.isRunning;
    bot = next;
    if (!next.isRunning) autoBot.stop();
    else if (wasRunning) autoBot.update(next.pace, next.filter);
    else autoBot.start(next.pace, next.filter);
  };

  const runCommand = (command: AdminCommand) => {
    switch (command.type) {
      case 'updateSettings':
        queueEngine.updateSettings(command.patch);
        break;
      case 'testClip':
        queueEngine.testTechnicianClip(command.clip);
        break;
      case 'completeNow':
        queueEngine.completeNow();
        break;
      case 'nextCustomer':
        queueEngine.nextCustomer();
        break;
      case 'resetEmpty':
        queueEngine.resetEmpty();
        break;
      case 'clearQueue':
        queueEngine.clearQueue();
        break;
      case 'enqueueTestOrder':
        queueEngine.enqueueTestOrder(command.serviceId, command.viewer);
        break;
      case 'enqueueBulk':
        queueEngine.enqueueBulkTestOrders(command.count);
        break;
      case 'comment':
        queueEngine.handleComment(command.viewer, command.text);
        break;
      case 'setBot':
        applyBot(command.bot);
        break;
      case 'guestSeated':
        queueEngine.markGuestSeated(command.ticketId);
        break;
      case 'customModel': {
        // Blob URLs work in every same-origin window while this one stays open
        const url = URL.createObjectURL(new Blob([command.bytes], { type: CUSTOM_MODEL_MIME }));
        queueEngine.updateSettings({ characterId: 'customUpload', customModelUrl: url, customModelName: command.fileName });
        break;
      }
      case 'requestState':
        break;
    }
    publishState();
  };

  const markSeen = (id: string): boolean => {
    if (seenCommandSet.has(id)) return false;
    seenCommandSet.add(id);
    seenCommandIds.push(id);
    if (seenCommandIds.length > MAX_SEEN_COMMAND_IDS) {
      const oldest = seenCommandIds.shift();
      if (oldest) seenCommandSet.delete(oldest);
    }
    return true;
  };

  const handleCommand = (envelope: AdminCommandEnvelope, origin: CommandOrigin) => {
    if (isHost) {
      if (markSeen(envelope.id)) runCommand(envelope.command);
      return;
    }
    if (origin !== 'parent' && origin !== 'local') return;
    // The host may live in another window of this browser: hand the command over to it
    syncBus.forwardCommand(envelope);
    pendingCommands.push(envelope);
  };

  const becomeHost = () => {
    if (isHost) return;
    isHost = true;
    followedHost = null;
    useSpaStore.getState().setRole('host');
    if (mirroredSnapshot) queueEngine.adoptSnapshot(mirroredSnapshot);
    mirroredSnapshot = null;
    offEngine = queueEngine.subscribe((snapshot) => {
      useSpaStore.getState().setSnapshot(snapshot);
      publishState();
    });
    queueEngine.start(true);
    liveConnector.start(liveHandlers);
    if (bot.isRunning) applyBot({ ...bot, isRunning: true });
    const now = Date.now();
    pendingCommands.splice(0).forEach((envelope) => {
      if (now - envelope.sentAt <= PENDING_COMMAND_MAX_AGE_MS) handleCommand(envelope, 'parent');
    });
    void readModelStatuses().then((statuses) => {
      models = statuses;
      publishState();
    });
  };

  const stepDown = () => {
    if (!isHost) return;
    isHost = false;
    offEngine?.();
    offEngine = null;
    autoBot.stop();
    queueEngine.stop();
    liveConnector.stop();
    useSpaStore.getState().setRole('follower');
  };

  const handleRemoteState = (payload: HostStatePayload) => {
    if (payload.hostId === identity.hostId) return;
    const now = Date.now();
    if (isHost) {
      if (!outranks(payload, identity)) {
        // Let the weaker host hear us so it steps down
        publishState();
        return;
      }
      stepDown();
    }
    const isFollowedHostSilent = now - lastHostSeenAt > SYNC_TIMING.HOST_SILENCE_MS;
    if (followedHost && payload.hostId !== followedHost.hostId && !outranks(payload, followedHost) && !isFollowedHostSilent) return;
    followedHost = { hostId: payload.hostId, rank: payload.rank, startedAt: payload.startedAt };
    lastHostSeenAt = now;
    bot = payload.bot;
    models = payload.telemetry.models;
    pendingCommands.length = 0;
    mirroredSnapshot = payload.snapshot;
    const store = useSpaStore.getState();
    store.setSnapshot(payload.snapshot);
    store.setLiveStatus(payload.liveStatus);
    relayToParent(payload);
    // A stand-alone (OBS / Mirror) window takes over from the admin preview it was following
    if (outranks(identity, payload)) becomeHost();
  };

  const handleParentMessage = (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || !isEmbedMessage(event.data)) return;
    if (event.data.source !== EMBED_MESSAGE_SOURCE.ADMIN) return;
    if (event.data.kind === 'command') handleCommand(event.data.envelope, 'parent');
    else if (event.data.kind === 'previewHud') useSpaStore.getState().setPreviewHudVisible(event.data.isVisible);
  };

  useSpaStore.getState().setRole('follower');
  useSpaStore.getState().setEmbedded(options.isEmbedded);
  syncBus.open();
  const offState = syncBus.onState(handleRemoteState);
  const offHello = syncBus.onHello(publishState);
  const offCommand = syncBus.onCommand((envelope) => handleCommand(envelope, 'peer'));
  hubLink.open((envelope) => handleCommand(envelope, 'hub'), handleRemoteState);
  window.addEventListener('message', handleParentMessage);
  if (options.isEmbedded && window.parent !== window) {
    window.parent.postMessage({ source: EMBED_MESSAGE_SOURCE.CLIENT, kind: 'ready' }, '*');
  }
  dispatchLocal = (envelope) => handleCommand(envelope, 'local');
  syncBus.requestState();
  if (options.isQa) becomeHost();

  const watchdog = setInterval(() => {
    if (isHost) {
      publishToHub();
      syncBus.publishState(buildPayload());
    } else if (Date.now() - lastHostSeenAt > SYNC_TIMING.HOST_SILENCE_MS) {
      becomeHost();
    }
  }, SYNC_TIMING.HEARTBEAT_MS);

  return () => {
    clearInterval(watchdog);
    dispatchLocal = null;
    if (hubPublishTimer) clearTimeout(hubPublishTimer);
    window.removeEventListener('message', handleParentMessage);
    offState();
    offHello();
    offCommand();
    stepDown();
    hubLink.close();
    syncBus.close();
  };
}
