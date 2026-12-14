import { getErrorMessage } from '../../utils/payloadSanitizers.js';
import { CONNECTOR_DEFAULTS } from '../connectorConfig.js';
import {
  LIVE_PLATFORM,
  type ConnectorCheckResult,
  type ConnectorConnectOptions,
  type ConnectorHooks,
  type ILiveConnector,
  type LiveConnectorMeta,
} from '../types.js';

const TWITCH_IRC_WS_URL = 'wss://irc-ws.chat.twitch.tv:443';
const TWITCH_ANON_NICK_PREFIX = 'justinfan';
const TWITCH_SUB_DEFAULT_COINS = 500;

interface TwitchIrcMessage {
  tags: Record<string, string>;
  prefix: string;
  command: string;
  params: string[];
  trailing: string;
}

function normalizeChannelName(raw: string): string {
  const trimmed = raw.trim().replace(/^@+/, '');
  const urlMatch = trimmed.match(/twitch\.tv\/([a-zA-Z0-9_]+)/i);
  return (urlMatch ? urlMatch[1] : trimmed).toLowerCase();
}

function unescapeTagValue(value: string): string {
  return value
    .replace(/\\s/g, ' ')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\:/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseTwitchIrcLine(line: string): TwitchIrcMessage | null {
  const trimmed = line.replace(/\r?\n$/, '');
  if (!trimmed) return null;

  let rest = trimmed;
  const tags: Record<string, string> = {};

  if (rest.startsWith('@')) {
    const spaceIdx = rest.indexOf(' ');
    if (spaceIdx === -1) return null;
    const rawTags = rest.slice(1, spaceIdx);
    rest = rest.slice(spaceIdx + 1).trimStart();
    for (const pair of rawTags.split(';')) {
      const eqIdx = pair.indexOf('=');
      if (eqIdx === -1) {
        tags[pair] = '';
      } else {
        tags[pair.slice(0, eqIdx)] = unescapeTagValue(pair.slice(eqIdx + 1));
      }
    }
  }

  let prefix = '';
  if (rest.startsWith(':')) {
    const spaceIdx = rest.indexOf(' ');
    if (spaceIdx === -1) return null;
    prefix = rest.slice(1, spaceIdx);
    rest = rest.slice(spaceIdx + 1).trimStart();
  }

  const trailingIdx = rest.indexOf(' :');
  let trailing = '';
  if (trailingIdx !== -1) {
    trailing = rest.slice(trailingIdx + 2);
    rest = rest.slice(0, trailingIdx);
  }

  const parts = rest.split(' ').filter(Boolean);
  const command = parts[0] ?? '';
  if (!command) return null;

  return { tags, prefix, command, params: parts.slice(1), trailing };
}

function extractSenderFromPrefix(prefix: string): string {
  const bangIdx = prefix.indexOf('!');
  return bangIdx > 0 ? prefix.slice(0, bangIdx) : prefix;
}

/**
 * Direct Twitch chat & cheer/sub connector over Twitch IRC WebSocket (`wss://irc-ws.chat.twitch.tv:443`).
 * Works anonymously (read-only) with `justinfan` or with an optional OAuth token.
 */
export class TwitchConnector implements ILiveConnector {
  public readonly meta: LiveConnectorMeta;

  constructor(customId: string = LIVE_PLATFORM.TWITCH) {
    this.meta = {
      id: customId,
      platform: LIVE_PLATFORM.TWITCH,
      label: 'Twitch Live',
      capabilities: ['chat', 'gift', 'follow'],
      configFields: [
        { key: 'targetId', label: 'Twitch Channel / URL', type: 'text', placeholder: 'shroud', required: true },
        { key: 'oauthToken', label: 'OAuth Token (optional)', type: 'password', placeholder: 'oauth:...' },
      ],
    };
  }

  private ws: WebSocket | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isConnectionWanted = false;
  private activeChannel = '';
  private activeHooks: ConnectorHooks | null = null;
  private activeToken = '';

  public async connect(options: ConnectorConnectOptions, hooks: ConnectorHooks): Promise<void> {
    const channel = normalizeChannelName(options.targetId);
    if (!channel) {
      throw new Error('Twitch channel name is required');
    }

    this.cleanupSocket();
    this.clearReconnectTimer();
    this.isConnectionWanted = true;
    this.activeChannel = channel;
    this.activeHooks = hooks;
    this.activeToken = options.config?.oauthToken?.trim() || process.env.TWITCH_OAUTH_TOKEN?.trim() || '';

    this.openSocket();
  }

  public disconnect(): void {
    this.isConnectionWanted = false;
    this.clearReconnectTimer();
    this.cleanupSocket();
    this.activeHooks?.onStatus({ status: 'DISCONNECTED', targetId: this.activeChannel });
    this.activeHooks = null;
  }

  public async checkStatus(options: ConnectorConnectOptions): Promise<ConnectorCheckResult> {
    const channel = normalizeChannelName(options.targetId);
    const startMs = Date.now();
    if (!channel) {
      return {
        success: false,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: '',
        isLive: false,
        status: 'ERROR',
        latencyMs: 0,
        message: 'Twitch channel name is required.',
        checkedAt: Date.now(),
      };
    }

    try {
      const response = await fetch(`https://decapi.me/twitch/uptime/${encodeURIComponent(channel)}`, {
        signal: AbortSignal.timeout(CONNECTOR_DEFAULTS.CHECK_TIMEOUT_MS),
      });
      const text = (await response.text()).trim();
      const latencyMs = Date.now() - startMs;
      const isOffline = /offline/i.test(text) || !response.ok;
      return {
        success: true,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: channel,
        isLive: !isOffline,
        status: isOffline ? 'OFFLINE' : 'LIVE',
        latencyMs,
        message: isOffline
          ? `Twitch channel "${channel}" is currently offline.`
          : `Twitch channel "${channel}" is LIVE (${text}).`,
        checkedAt: Date.now(),
      };
    } catch (error) {
      return {
        success: false,
        connectorId: this.meta.id,
        platform: this.meta.platform,
        targetId: channel,
        isLive: false,
        status: 'ERROR',
        latencyMs: Date.now() - startMs,
        message: getErrorMessage(error, 'Failed to check Twitch channel status'),
        checkedAt: Date.now(),
      };
    }
  }

  private openSocket(): void {
    if (!this.isConnectionWanted || !this.activeHooks) return;

    const ws = new WebSocket(TWITCH_IRC_WS_URL);
    this.ws = ws;

    ws.addEventListener('open', () => {
      if (this.ws !== ws) return;
      const nick = `${TWITCH_ANON_NICK_PREFIX}${Math.floor(10000 + Math.random() * 89999)}`;
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      if (this.activeToken) {
        const pass = this.activeToken.startsWith('oauth:') ? this.activeToken : `oauth:${this.activeToken}`;
        ws.send(`PASS ${pass}`);
      }
      ws.send(`NICK ${nick}`);
      ws.send(`JOIN #${this.activeChannel}`);
      this.activeHooks?.onStatus({
        status: 'CONNECTED',
        targetId: this.activeChannel,
        roomId: this.activeChannel,
        error: '',
        attempt: 0,
        nextRetryAt: null,
      });
    });

    ws.addEventListener('message', (event) => {
      if (this.ws !== ws) return;
      const payload = typeof event.data === 'string' ? event.data : String(event.data);
      for (const rawLine of payload.split('\n')) {
        this.handleRawLine(ws, rawLine);
      }
    });

    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (!this.isConnectionWanted) return;
      this.scheduleReconnect('Twitch IRC connection closed. Reconnecting...');
    });

    ws.addEventListener('error', () => {
      if (this.ws !== ws || !this.isConnectionWanted) return;
      this.activeHooks?.onStatus({
        status: 'ERROR',
        targetId: this.activeChannel,
        error: 'Twitch IRC WebSocket error',
      });
    });
  }

  private handleRawLine(ws: WebSocket, rawLine: string): void {
    const parsed = parseTwitchIrcLine(rawLine);
    if (!parsed) return;

    if (parsed.command === 'PING') {
      ws.send(`PONG :${parsed.trailing || 'tmi.twitch.tv'}`);
      return;
    }

    if (parsed.command === 'PRIVMSG') {
      this.handlePrivMsg(parsed);
      return;
    }

    if (parsed.command === 'USERNOTICE') {
      this.handleUserNotice(parsed);
    }
  }

  private handlePrivMsg(msg: TwitchIrcMessage): void {
    if (!this.activeHooks) return;
    const username = extractSenderFromPrefix(msg.prefix) || msg.tags['user-id'] || 'twitch_user';
    const nickname = msg.tags['display-name'] || username;
    const isSubscriber = msg.tags.subscriber === '1';
    const user = {
      id: msg.tags['user-id'] || username,
      username,
      nickname,
      isFollower: isSubscriber,
      followRole: isSubscriber ? 1 : 0,
    };

    const bits = Number(msg.tags.bits || 0);
    if (Number.isFinite(bits) && bits > 0) {
      this.activeHooks.onEvent({
        type: 'GIFT',
        platform: LIVE_PLATFORM.TWITCH,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: msg.tags.id,
        user,
        giftId: 'twitch_bits',
        giftName: `Twitch Cheer (${bits} Bits)`,
        rawAmount: bits,
        currency: 'BITS',
        repeatCount: 1,
        isStreakEnd: true,
      });
    }

    if (msg.trailing.trim()) {
      this.activeHooks.onEvent({
        type: 'CHAT',
        platform: LIVE_PLATFORM.TWITCH,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: msg.tags.id,
        user,
        text: msg.trailing,
      });
    }
  }

  private handleUserNotice(msg: TwitchIrcMessage): void {
    if (!this.activeHooks) return;
    const msgId = msg.tags['msg-id'] || '';
    const username = msg.tags.login || extractSenderFromPrefix(msg.prefix) || 'twitch_sub';
    const nickname = msg.tags['display-name'] || username;
    const user = {
      id: msg.tags['user-id'] || username,
      username,
      nickname,
      isFollower: true,
      followRole: 1,
    };

    if (msgId === 'sub' || msgId === 'resub' || msgId === 'subgift' || msgId === 'submysterygift') {
      this.activeHooks.onEvent({
        type: 'GIFT',
        platform: LIVE_PLATFORM.TWITCH,
        connectorId: this.meta.id,
        timestamp: Date.now(),
        eventId: msg.tags.id,
        user,
        giftId: `twitch_${msgId}`,
        giftName: `Twitch ${msgId.toUpperCase()}`,
        rawAmount: TWITCH_SUB_DEFAULT_COINS,
        currency: 'COINS',
        repeatCount: 1,
        isStreakEnd: true,
      });
    }
  }

  private scheduleReconnect(reason: string): void {
    if (this.reconnectTimer || !this.isConnectionWanted) return;
    const retryAt = Date.now() + CONNECTOR_DEFAULTS.TWITCH_RECONNECT_DELAY_MS;
    this.activeHooks?.onStatus({
      status: 'RECONNECTING',
      targetId: this.activeChannel,
      error: reason,
      nextRetryAt: retryAt,
    });
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, CONNECTOR_DEFAULTS.TWITCH_RECONNECT_DELAY_MS);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private cleanupSocket(): void {
    if (!this.ws) return;
    try {
      this.ws.close();
    } catch {
      // Ignore close errors during cleanup
    }
    this.ws = null;
  }
}
