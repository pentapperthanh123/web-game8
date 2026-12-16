import type { Language } from '@shared/core/types';

const TTS_MIN_GAP_MS = 2400;
const TTS_RATE = 1.04;
const TTS_PITCH = 1.08;
const TTS_VOLUME = 0.85;

/** Lightweight Web Speech API helper for optional Vietnamese / English salon greetings. */
class TtsEngine {
  private lastSpokenAt = 0;

  public speak(text: string, language: Language, isEnabled: boolean): void {
    if (!isEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = Date.now();
    if (now - this.lastSpokenAt < TTS_MIN_GAP_MS) return;

    const synth = window.speechSynthesis;
    const cleanText = text.replace(/[\u{1F300}-\u{1FAFF}✨❤️💅🌸🫧🌿🌰🍋🌺🧖🥒]/gu, '').trim();
    if (!cleanText) return;

    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      const targetLang = language === 'vi' ? 'vi-VN' : 'en-US';
      utterance.lang = targetLang;
      utterance.rate = TTS_RATE;
      utterance.pitch = TTS_PITCH;
      utterance.volume = TTS_VOLUME;

      const voices = synth.getVoices();
      const matched = voices.find((v) => v.lang.toLowerCase().startsWith(language));
      if (matched) utterance.voice = matched;

      this.lastSpokenAt = now;
      synth.speak(utterance);
    } catch (error) {
      console.warn('[nail-spa/tts] Failed to speak utterance', error);
    }
  }

  public stop(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cleanup errors
    }
  }
}

export const ttsEngine = new TtsEngine();
