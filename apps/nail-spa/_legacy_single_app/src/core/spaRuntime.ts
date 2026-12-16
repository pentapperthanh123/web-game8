import { SYNC_TIMING } from '../constants/stage';
import { useSpaStore } from '../store/spaStore';
import { AutoBot } from './autoBot';
import { LiveConnector, type LiveConnectorHandlers } from './liveConnector';
import { QueueEngine } from './queueEngine';
import { SyncBus } from './syncBus';

/** Singletons shared by the admin UI. Only one window at a time runs the engine as host. */
export const queueEngine = new QueueEngine();
export const liveConnector = new LiveConnector();
export const autoBot = new AutoBot(queueEngine);
const syncBus = new SyncBus();

const liveHandlers: LiveConnectorHandlers = {
  onComment: (viewer, text) => queueEngine.handleComment(viewer, text),
  onJoin: (viewer) => queueEngine.handleViewerJoin(viewer),
  onStatus: (status) => useSpaStore.getState().setLiveStatus(status),
};

/** Admin window: owns the engine, the LIVE connection and broadcasts to Mirror windows. */
export function startHostRuntime(): () => void {
  const store = useSpaStore.getState();
  store.setRole('host');
  syncBus.open();
  const offEngine = queueEngine.subscribe((snapshot) => {
    useSpaStore.getState().setSnapshot(snapshot);
    syncBus.publishSnapshot(snapshot);
  });
  const offHello = syncBus.onHello(() => syncBus.publishSnapshot(queueEngine.getSnapshot()));
  const heartbeat = setInterval(() => syncBus.publishSnapshot(queueEngine.getSnapshot()), SYNC_TIMING.HEARTBEAT_MS);
  queueEngine.start(true);
  liveConnector.start(liveHandlers);

  return () => {
    clearInterval(heartbeat);
    offEngine();
    offHello();
    autoBot.stop();
    queueEngine.stop();
    liveConnector.stop();
    syncBus.close();
  };
}

/**
 * Mirror window (`?mirror=1`): follows the admin host. If no host answers (e.g. opened
 * alone as an OBS browser source) it runs its own engine + LIVE connection until one appears.
 */
export function startMirrorRuntime(): () => void {
  let lockedHostId: string | null = null;
  // Grace period before the first watchdog check so an open admin can answer HELLO
  let lastHostAt = Date.now();
  let offStandaloneEngine: (() => void) | null = null;

  const stopStandalone = () => {
    if (!offStandaloneEngine) return;
    offStandaloneEngine();
    offStandaloneEngine = null;
    queueEngine.stop();
    liveConnector.stop();
  };

  const startStandalone = () => {
    if (offStandaloneEngine) return;
    useSpaStore.getState().setRole('host');
    offStandaloneEngine = queueEngine.subscribe((snapshot) => useSpaStore.getState().setSnapshot(snapshot));
    queueEngine.start(true);
    liveConnector.start(liveHandlers);
  };

  syncBus.open();
  const offSnapshot = syncBus.onSnapshot((snapshot, hostId) => {
    const now = Date.now();
    const isLockedHostSilent = now - lastHostAt > SYNC_TIMING.HOST_SILENCE_MS;
    if (lockedHostId && hostId !== lockedHostId && !isLockedHostSilent) return;
    lockedHostId = hostId;
    lastHostAt = now;
    stopStandalone();
    useSpaStore.getState().setRole('follower');
    useSpaStore.getState().setSnapshot(snapshot);
  });
  syncBus.requestSnapshot();

  const watchdog = setInterval(() => {
    if (Date.now() - lastHostAt > SYNC_TIMING.HOST_SILENCE_MS) startStandalone();
  }, SYNC_TIMING.HEARTBEAT_MS);

  return () => {
    clearInterval(watchdog);
    offSnapshot();
    stopStandalone();
    syncBus.close();
  };
}
