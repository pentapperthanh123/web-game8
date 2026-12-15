import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { installPreferIpv4Lookup } from './utils/preferIpv4Lookup.js';

// Flaky IPv6 here made each TikTok (re)connect hang ~20s on the sign server; see the helper.
installPreferIpv4Lookup();

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.resolve(SERVER_ROOT, '../.env') });
dotenv.config({ path: path.join(SERVER_ROOT, '.env'), override: true });

import cors from 'cors';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { DEFAULT_DUEL_STATE, getBossThemeForRound } from './constants/apps/web-game1/series.js';
import { registerConfigRoutes } from './routes/configRoutes.js';
import { registerPlayerLeaderboardRoutes } from './routes/playerLeaderboardRoutes.js';
import { registerTikTokRoutes } from './routes/tiktokRoutes.js';
import { registerCasterRoutes, registerCasterSocketHandlers } from './routes/casterRoutes.js';
import { registerTtsProxyRoute } from './routes/ttsProxyRoute.js';
import { registerDrinkBarChatbotRoutes } from './routes/drinkBarChatbotRoute.js';
import { TTS_ENV, TTS_MODULE } from './tts/ttsConfig.js';
import { loadStaticPhrases, TtsOrchestrator } from './tts/ttsOrchestrator.js';
import { createDefaultTtsRegistry } from './tts/ttsRegistry.js';
import { registerModularTtsRoutes } from './tts/ttsRoutes.js';
import { createCasterTtsService } from './services/caster/casterTtsService.js';
import { createTtsProviderChain } from './services/caster/ttsProviders.js';
import {
  installSocketAdminAuth,
  logAdminAuthMode,
  requireAdminForApiWrites,
  resolveCorsOrigin,
} from './security/adminAuth.js';
import { OPS_ALERT_KIND } from './constants/liveOps.js';
import { DEFAULT_TIKTOK_USERNAME, DEFAULT_USE_USER_AVATAR } from './constants/tiktok.js';
import { createModerationService } from './moderation/moderationService.js';
import { createDuelService } from './services/duelService.js';
import { createLiveOpsService } from './services/liveOpsService.js';
import { createOpsAlertService } from './services/opsAlertService.js';
import { createPlayerProfileService } from './services/playerProfileService.js';
import { createTikTokConnectionService } from './services/tiktokConnectionService.js';
import { createConnectorManager, registerConnectorRoutes } from './connectors/index.js';
import { GatewayAdapter } from './services/gatewayAdapter.js';
import { registerSocketHub } from './socket/registerSocketHub.js';
import {
  loadGiftConfigFromDisk,
  loadLiveOpsConfigFromDisk,
  loadOverlayVisibilityFromDisk,
  loadSeriesConfigFromDisk,
  loadTeamConfigFromDisk,
} from './storage/jsonFileStore.js';
import {
  DEFAULT_AUTO_PRO_BATTLE_CONFIG,
  DEFAULT_BOSS_SKILL_CONFIG,
  DEFAULT_PARTICIPATION_RULE_CONFIG,
  ServerContext,
  ServerState,
} from './types/serverState.js';
import { attachServerLifecycle, logServerListeningBanner } from './utils/serverLifecycle.js';

const DEFAULT_SERVER_PORT = 4000;
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : DEFAULT_SERVER_PORT;

const corsOrigin = resolveCorsOrigin();
logAdminAuthMode();

const app = express();
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '5mb' }));
app.use(requireAdminForApiWrites);

const httpServer = createServer(app);
httpServer.on('connection', (socket) => {
  socket.setNoDelay(true);
});
const io = new Server(httpServer, {
  maxHttpBufferSize: 5e6,
  perMessageDeflate: false,
  httpCompression: false,
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
  },
});
installSocketAdminAuth(io);

const liveOpsConfig = loadLiveOpsConfigFromDisk();
const initialTikTokUsername = (process.env.TIKTOK_USERNAME || DEFAULT_TIKTOK_USERNAME)
  .trim()
  .replace(/^@+/, '');

const initialSeriesConfig = loadSeriesConfigFromDisk();
const initialGameTheme = getBossThemeForRound(
  initialSeriesConfig.currentRound,
  initialSeriesConfig.format
);

const state: ServerState = {
  overlayVisibility: loadOverlayVisibilityFromDisk(),
  teamConfig: loadTeamConfigFromDisk(),
  seriesConfig: initialSeriesConfig,
  silverScrapesDuelState: { ...DEFAULT_DUEL_STATE },
  gameTheme: initialGameTheme,
  bossSkillConfig: { ...DEFAULT_BOSS_SKILL_CONFIG },
  autoProBattleConfig: { ...DEFAULT_AUTO_PRO_BATTLE_CONFIG },
  championDamageMultiplier: 1,
  championshipTally: null,
  giftConfig: loadGiftConfigFromDisk(),
  giftCatalog: { items: [], fetchedAt: 0, error: null },
  useUserAvatar: DEFAULT_USE_USER_AVATAR,
  participationRuleConfig: { ...DEFAULT_PARTICIPATION_RULE_CONFIG },
  chatLimitConfig: liveOpsConfig.chatLimitConfig,
  casterConfig: liveOpsConfig.casterConfig,
  tiktokUsername: initialTikTokUsername,
  tiktokRoomId: undefined,
  connectionStatus: 'DISCONNECTED',
  lastErrorMessage: '',
  reconnectAttempt: 0,
  nextRetryAt: null,
  tiktokConnection: null,
};

const ctx: ServerContext = { io, state };
const moderation = createModerationService();
const opsAlerts = createOpsAlertService();
const duelService = createDuelService(ctx);
const tiktokService = createTikTokConnectionService(ctx, duelService, { moderation, opsAlerts });
const playerProfileService = createPlayerProfileService(ctx);
const liveOpsService = createLiveOpsService(ctx, moderation, opsAlerts);
const connectorManager = createConnectorManager({
  tiktokService,
  pipeline: tiktokService.getPipeline(),
  emit: (eventName, payload) => {
    ctx.io.emit(eventName, payload);
  },
  emitToRoom: (room, eventName, payload) => {
    ctx.io.to(room).emit(eventName, payload);
  },
});

registerConfigRoutes(app, ctx);
registerTikTokRoutes(app, ctx, tiktokService);
registerConnectorRoutes(app, connectorManager);
// server/ (SERVER_ROOT resolved at top of file for dotenv initialization)
const casterTts = createCasterTtsService({
  providers: createTtsProviderChain(process.env, SERVER_ROOT),
  serverRoot: SERVER_ROOT,
  getCasterConfig: () => ctx.state.casterConfig,
  containsBlocked: (text) => moderation.containsBlocked(text),
});
registerCasterRoutes(app, casterTts, SERVER_ROOT, ctx);
registerCasterSocketHandlers(io, casterTts);
console.log(`[CasterTTS] voice: ${casterTts.providerName}${casterTts.fallbackName ? ` (fallback ${casterTts.fallbackName})` : ''}`);
registerTtsProxyRoute(app, casterTts);
registerDrinkBarChatbotRoutes(app);

// Modular TTS (Drink Bar barista voice): provider registry + two-tier cache + per-provider breaker
const ttsRegistry = createDefaultTtsRegistry();
const ttsPrewarmProviders = (process.env[TTS_ENV.PREWARM_PROVIDERS] ?? TTS_MODULE.DEFAULT_PREWARM_PROVIDERS.join(','))
  .split(',')
  .map((id) => id.trim())
  .filter((id) => id && id !== 'none');
const ttsOrchestrator = new TtsOrchestrator(
  ttsRegistry,
  loadStaticPhrases(SERVER_ROOT, process.env),
  path.resolve(SERVER_ROOT, process.env[TTS_ENV.CACHE_DIR]?.trim() || TTS_MODULE.CACHE_DIR),
  ttsPrewarmProviders
);
registerModularTtsRoutes(app, ttsRegistry, ttsOrchestrator);
registerPlayerLeaderboardRoutes(app, playerProfileService);
registerSocketHub(ctx, duelService, tiktokService, playerProfileService, liveOpsService, connectorManager);

// Optional connection to live-connect-gateway service
const gatewayUrl = process.env.LIVE_GATEWAY_URL?.trim();
let gatewayAdapter: GatewayAdapter | null = null;
if (gatewayUrl) {
  gatewayAdapter = new GatewayAdapter(ctx, tiktokService.getPipeline(), {
    gatewayUrl,
    apiKey: process.env.GATEWAY_API_KEY,
  });
  gatewayAdapter.start();
}

attachServerLifecycle(httpServer, io, PORT, () => {
  if (gatewayAdapter) {
    gatewayAdapter.stop();
  }
  void connectorManager.disconnectAll();
  tiktokService.disconnectOnShutdown();
  playerProfileService.flush();
});

httpServer.listen(PORT, '0.0.0.0', () => {
  logServerListeningBanner(PORT);
  void opsAlerts.sendOpsAlert(OPS_ALERT_KIND.SERVER_START);
  // Background: disk -> RAM for the static barista lines, then render the missing ones one by one
  for (const providerId of ttsPrewarmProviders) {
    void ttsOrchestrator.prewarmStaticCache(providerId);
  }

  if (process.env.AUTO_CONNECT_TIKTOK === 'true' && initialTikTokUsername) {
    console.log(`[TikTok Live] AUTO_CONNECT_TIKTOK is enabled. Auto-connecting to @${initialTikTokUsername}...`);
    tiktokService.connectToRoom(initialTikTokUsername);
  }
});
