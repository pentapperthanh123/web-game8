# Standalone Multi-Platform Live Connector API

`server/` acts as an independent Live Connector Hub. External apps (`web-game1`, `drink-bar`, `team-clash`, or any future project) can connect to TikTok, YouTube, Twitch, NimoTV, or `live-connect-gateway` purely via REST + Socket.IO **without modifying `server/`**.

## 1. Discover Platforms & Active Connectors
```http
GET /api/connectors
```
Returns:
- `platforms`: dynamic factories available (`youtube`, `twitch`, `nimotv`, `gateway`)
- `connectors`: registered connector metadata & `configFields`
- `states`: live runtime status of all active connectors

## 2. Connect (Shared or Isolated Per-App Instance)

### YouTube Live Dual-Mode (Zero-Key Innertube + Optional Data API v3)
- **Zero-config Innertube mode (default)**: Omit `apiKey` and `YOUTUBE_API_KEY`. Pass any `@handle` (`@channel`), `https://youtube.com/@channel/live`, `https://youtube.com/live/VIDEO_ID`, or `VIDEO_ID`. Captures live chat, Super Chat, Super Stickers, new Memberships, and Gifted Memberships with no quota limits.
- **Data API v3 mode (optional)**: Provide `YOUTUBE_API_KEY` env var or `config.apiKey`.

### Option A: Connect a shared platform connector
```http
POST /api/connectors/twitch/connect
Content-Type: application/json

{ "targetId": "shroud" }
```

### Option B: Spin up an isolated per-app instance (recommended for multi-app setups)
```http
POST /api/connectors/connect
Content-Type: application/json

{
  "platform": "youtube",
  "instanceId": "my-app-yt-1",
  "targetId": "https://www.youtube.com/live/VIDEO_ID",
  "config": { "apiKey": "OPTIONAL_OVERRIDE" }
}
```

### Disconnect
```http
POST /api/connectors/disconnect
Content-Type: application/json

{ "connectorId": "my-app-yt-1" }
```

## 3. Subscribe to Events via Socket.IO

### Receive all connectors (default)
```ts
const socket = io('http://localhost:4000');
socket.on('live:event', (event) => {
  // event.type: 'CHAT' | 'GIFT' | 'LIKE' | 'FOLLOW' | 'SHARE' | 'JOIN' | 'ROOM_STATS'
  // event.platform: 'tiktok' | 'youtube' | 'twitch' | 'nimotv' | 'gateway'
  // event.connectorId: 'tiktok' | 'my-app-yt-1' | ...
  // event.coinValue: normalized game coins
});
```

### Receive only your app's connector(s)
```ts
socket.emit('live:subscribe', { connectorIds: ['my-app-yt-1', 'twitch'] });
socket.on('live:event', (event) => {
  // Only events from 'my-app-yt-1' and 'twitch' arrive here
});
```

## 4. Simulate Events for Any Platform
```http
POST /api/connectors/youtube/simulate
Content-Type: application/json

{
  "type": "GIFT",
  "username": "test_fan",
  "nickname": "Test Fan",
  "giftName": "Super Chat",
  "rawAmount": 5,
  "currency": "USD"
}
```
