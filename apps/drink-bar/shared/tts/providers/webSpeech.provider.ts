import { getLocaleMeta } from '../../i18n';
import type { Language } from '../../types';
import type { ClientTtsSpeakOptions, IClientTtsProvider, TtsProviderMeta } from '../types';

export function selectPreferredSpeechVoice(
  voices: readonly SpeechSynthesisVoice[],
  language: Language
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const locale = getLocaleMeta(language);
  const targetPrefix = locale.ttsLang;
  const langMatches = voices.filter((v) => v.lang.toLowerCase().startsWith(targetPrefix));
  if (!langMatches.length) return null;

  const googleMatch = langMatches.find((v) => v.name.toLowerCase().includes('google'));
  if (googleMatch) return googleMatch;

  const femaleMatch = langMatches.find((v) => {
    const lower = v.name.toLowerCase();
    return lower.includes('hoaimy') || lower.includes('linh') || lower.includes('female');
  });
  if (femaleMatch) return femaleMatch;

  const exactLocale = locale.bcp47Lower;
  const exactMatch = langMatches.find((v) => v.lang.toLowerCase().replace('_', '-') === exactLocale);
  return exactMatch ?? langMatches[0];
}

/**
 * Browser voice (window.speechSynthesis): instant and offline, the last link of every chain.
 * Prefers a Vietnamese voice installed on Windows / the browser.
 */
export class WebSpeechProvider implements IClientTtsProvider {
  readonly meta: TtsProviderMeta = {
    id: 'web-speech',
    label: 'Web Speech (giọng trình duyệt)',
    runtime: 'client',
    supportsWordBoundary: false,
  };

  private voices: SpeechSynthesisVoice[] = [];
  private bound = false;

  private hasApi(): boolean {
    return (
      typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  private bindVoices(): void {
    if (!this.hasApi() || this.bound) return;
    this.bound = true;
    const refresh = () => {
      try {
        this.voices = window.speechSynthesis.getVoices();
      } catch {
        this.voices = [];
      }
    };
    refresh();
    try {
      window.speechSynthesis.addEventListener('voiceschanged', refresh);
    } catch {
      // Older browsers without addEventListener on speechSynthesis
    }
  }

  /** No matching voice for Vietnamese = unavailable (an English voice reading Vietnamese sounds broken). */
  isAvailable(language: Language): boolean {
    if (!this.hasApi()) return false;
    this.bindVoices();
    if (this.voices.length === 0) return true;
    return selectPreferredSpeechVoice(this.voices, language) !== null;
  }

  speak(options: ClientTtsSpeakOptions): void {
    if (!this.hasApi()) {
      options.onEnd();
      return;
    }
    this.bindVoices();
    try {
      const utterance = new SpeechSynthesisUtterance(options.text);
      utterance.lang = getLocaleMeta(options.language).bcp47;
      utterance.rate = options.rate;
      utterance.pitch = options.pitch;
      utterance.volume = Math.max(0.15, Math.min(1, options.volume));
      const voice = selectPreferredSpeechVoice(this.voices, options.language);
      if (voice) utterance.voice = voice;
      utterance.onstart = () => options.onStart();
      utterance.onboundary = (event) => {
        if (event.name === 'word') options.onWord(event.charIndex);
      };
      utterance.onend = () => options.onEnd();
      utterance.onerror = (event) => {
        const reason = (event as SpeechSynthesisErrorEvent).error;
        if (reason === 'not-allowed' || reason === 'audio-busy') {
          options.onBlocked();
          return;
        }
        options.onEnd();
      };
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore resume errors
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      options.onEnd();
    }
  }

  cancel(): void {
    if (!this.hasApi()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
}
