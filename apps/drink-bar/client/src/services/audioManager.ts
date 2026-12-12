import type { DanceStyle, DrinkBarSyncMessage, GiftStingerId, GiftTier, SfxKind } from '@shared/types';
import type { GiftOverlaySfxKind } from '@shared/giftOverlaySfxSynth';
import { soundEngine } from './soundEngine';

class DrinkBarAudioManager {
  public setEnabled(enabled: boolean): void {
    soundEngine.setSfxEnabled(enabled);
  }

  public setMusicEnabled(enabled: boolean): void {
    soundEngine.setMusicEnabled(enabled);
  }

  public setBgmEnabled(enabled: boolean): void {
    soundEngine.setBgmEnabled(enabled);
  }

  public enableAutoCafeBgm(enabled: boolean): void {
    soundEngine.enableAutoCafeBgm(enabled);
  }

  public setMasterVolume(volume: number): void {
    soundEngine.setMasterVolume(volume);
  }

  public setMicMode(micMode: boolean): void {
    soundEngine.setMicMode(micMode);
  }

  public setTtsDucking(ducking: boolean): void {
    soundEngine.setTtsDucking(ducking);
  }

  public isUnlocked(): boolean {
    return soundEngine.isUnlocked();
  }

  public subscribeUnlocked(listener: (unlocked: boolean) => void): () => void {
    return soundEngine.subscribeUnlocked(listener);
  }

  public async unlock(playConfirmTone = false): Promise<boolean> {
    return soundEngine.unlock(playConfirmTone);
  }

  /** Gift overlay sounds play only on this stage (never relayed: a missed ting is better than a late one). */
  public playGiftOverlaySfx(kind: GiftOverlaySfxKind, volume: number, pitchScale = 1): void {
    soundEngine.playGiftOverlaySfx(kind, volume, pitchScale);
  }

  public stopBrewingSfx(): void {
    soundEngine.stopBrewingSfx();
  }

  /** Fade out a long recorded SFX (frother) when its brewing step is over. */
  public stopSample(kind: SfxKind): void {
    soundEngine.stopSample(kind);
  }

  public stopDanceMusic(): void {
    soundEngine.stopDanceMusic();
  }

  public setExternalDanceActive(active: boolean): void {
    soundEngine.setExternalDanceActive(active);
  }

  /** Test mode: the next dance of `style` plays at `scale` x speed (used once). */
  public setNextDanceTestTempo(style: DanceStyle, scale: number): void {
    soundEngine.setNextDanceTestTempo(style, scale);
  }

  private postToParentFrame(relayMsg: DrinkBarSyncMessage): void {
    if (typeof window === 'undefined' || !window.parent || window.parent === window) return;
    try {
      window.parent.postMessage(relayMsg, '*');
    } catch {
      // Ignore cross-frame error
    }
  }

  public playGiftStinger(id: GiftStingerId): void {
    const playedLocally = soundEngine.playGiftStinger(id);
    if (playedLocally) return;
    this.postToParentFrame({
      type: 'RELAY_GIFT_STINGER',
      id,
      timestamp: Date.now(),
    });
  }

  public play(
    kind: SfxKind,
    tier?: GiftTier,
    danceStyle?: DanceStyle,
    pitchScale = 1,
    danceDurationMs?: number,
    danceStartedAt?: number
  ): void {
    const playedLocally = soundEngine.play(kind, tier, danceStyle, pitchScale, danceDurationMs, danceStartedAt);
    if (playedLocally) return;

    // If running inside Live Preview iframe (?mirror=1) while browser blocks iframe AudioContext,
    // relay audio event to Admin parent window which holds active user gesture activation.
    this.postToParentFrame({
      type: 'RELAY_SFX',
      kind,
      tier,
      danceStyle,
      pitchScale,
      danceDurationMs,
      danceStartedAt,
      timestamp: Date.now(),
    });
  }
}

export const drinkBarAudio = new DrinkBarAudioManager();
