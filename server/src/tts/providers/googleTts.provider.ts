import { GOOGLE_TTS, TTS_MODULE } from '../ttsConfig.js';
import {
  TtsProviderError,
  type IServerTtsProvider,
  type TtsAudioResult,
  type TtsProviderMeta,
  type TtsSynthesisInput,
} from '../types.js';

/** Keep a line under Google's limit, cutting at a word boundary. */
function clampText(text: string): string {
  const clean = text.trim();
  if (clean.length <= GOOGLE_TTS.MAX_CHARS) return clean;
  const sliced = clean.slice(0, GOOGLE_TTS.MAX_CHARS);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > GOOGLE_TTS.MAX_CHARS * 0.6 ? sliced.slice(0, lastSpace) : sliced).trim();
}

/** "Chị Google" (translate_tts) as a provider: main engine or fallback. No word boundaries. */
export class GoogleTtsProvider implements IServerTtsProvider {
  readonly meta: TtsProviderMeta = {
    id: GOOGLE_TTS.ID,
    label: GOOGLE_TTS.LABEL,
    runtime: 'server',
    supportsWordBoundary: false,
  };

  async synthesize(input: TtsSynthesisInput): Promise<TtsAudioResult> {
    const url =
      `${GOOGLE_TTS.URL}?ie=UTF-8&client=tw-ob&tl=${GOOGLE_TTS.LANG[input.language]}` +
      `&q=${encodeURIComponent(clampText(input.text))}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GOOGLE_TTS.TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': GOOGLE_TTS.USER_AGENT, Referer: GOOGLE_TTS.REFERER },
      });
      if (!response.ok) {
        throw new TtsProviderError(`Google returned ${response.status}`, response.status);
      }
      const audio = Buffer.from(await response.arrayBuffer());
      if (audio.length < TTS_MODULE.MIN_AUDIO_BYTES) {
        throw new TtsProviderError(`clip too short (${audio.length} bytes)`);
      }
      return { audio, mimeType: 'audio/mpeg', boundaries: [] };
    } catch (err) {
      if (err instanceof TtsProviderError) throw err;
      throw new TtsProviderError(err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(timer);
    }
  }
}
