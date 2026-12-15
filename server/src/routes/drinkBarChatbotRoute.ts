import type { Express, Request, Response } from 'express';
import {
  loadRawChatbotConfigFromDisk,
  maskChatbotConfigForUi,
  saveChatbotConfigToDisk,
  type StoredChatbotConfig,
} from '../services/drinkBarChatbotConfigStore.js';
import {
  generateChatbotReply,
  getChatbotEnvKeyStatus,
  testChatbotProvider,
  type ChatbotProviderSlot,
  type ChatbotReplyRequest,
} from '../services/drinkBarChatbotLlm.js';

const CHATBOT_ENDPOINTS = {
  REPLY: '/api/drinkbar-chatbot/reply',
  STATUS: '/api/drinkbar-chatbot/status',
  CONFIG: '/api/drinkbar-chatbot/config',
  TEST_PROVIDER: '/api/drinkbar-chatbot/test-provider',
} as const;

export function registerDrinkBarChatbotRoutes(app: Express): void {
  app.get(CHATBOT_ENDPOINTS.STATUS, (_req: Request, res: Response) => {
    res.json(getChatbotEnvKeyStatus());
  });

  app.get(CHATBOT_ENDPOINTS.CONFIG, (_req: Request, res: Response) => {
    const stored = loadRawChatbotConfigFromDisk();
    res.json({
      ok: true,
      config: stored ? maskChatbotConfigForUi(stored) : null,
      envStatus: getChatbotEnvKeyStatus(),
    });
  });

  app.post(CHATBOT_ENDPOINTS.CONFIG, (req: Request, res: Response) => {
    try {
      const payload = (req.body ?? {}) as StoredChatbotConfig;
      const saved = saveChatbotConfigToDisk(payload);
      res.json({ ok: true, config: saved });
    } catch {
      res.status(400).json({ ok: false, error: 'INVALID_CONFIG' });
    }
  });

  app.post(CHATBOT_ENDPOINTS.TEST_PROVIDER, async (req: Request, res: Response) => {
    try {
      const slot = (req.body ?? {}) as ChatbotProviderSlot;
      const result = await testChatbotProvider(slot);
      res.status(result.ok ? 200 : 400).json(result);
    } catch {
      res.status(400).json({ ok: false, error: 'INVALID_REQUEST' });
    }
  });

  app.post(CHATBOT_ENDPOINTS.REPLY, async (req: Request, res: Response) => {
    try {
      const payload = (req.body ?? {}) as ChatbotReplyRequest;
      const result = await generateChatbotReply(payload);
      res.status(result.ok ? 200 : 400).json(result);
    } catch {
      res.status(400).json({ ok: false, error: 'INVALID_REQUEST' });
    }
  });
}
