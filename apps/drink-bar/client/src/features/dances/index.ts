import type { DanceStyle } from '@shared/types';
import { aptDance } from './aptDance';
import { cheerGrooveDance } from './cheerGroove';
import { choppingDance } from './chopping';
import { cupidHeartDance } from './cupidHeart';
import { grooveWaveDance } from './grooveWave';
import { handWashDance } from './handWash';
import { horseRideDance } from './horseRide';
import { idolStarDance } from './idolStar';
import { kittyMeowDance } from './kittyMeow';
import { ninjaIllusionDance } from './ninjaIllusion';
import { partyHypeDance } from './partyHype';
import { tinhTangDance } from './tinhTang';
import type { DanceModule } from './types';

export type {
  DanceModule,
  DanceRenderMode,
  DanceSfxCue,
  DanceSfxState,
  DanceStageEnv,
  PlayDanceSfx,
  RiggedDanceEnv,
  RiggedDanceSpec,
} from './types';

/** Every dance style -> its module (a new dance = one file + one line here). */
export const DANCE_REGISTRY: Readonly<Record<DanceStyle, DanceModule>> = {
  heart_sway: cupidHeartDance,
  groove_wave: grooveWaveDance,
  party_hype: partyHypeDance,
  super_spin: idolStarDance,
  hay_hay: cheerGrooveDance,
  lang_la: ninjaIllusionDance,
  meo_meo: kittyMeowDance,
  rua_tay: handWashDance,
  chat_thit: choppingDance,
  tinh_tang: tinhTangDance,
  cuoi_ngua: horseRideDance,
  apt: aptDance,
};

export const ALL_DANCE_MODULES: readonly DanceModule[] = Object.values(DANCE_REGISTRY);

export function getDanceModule(style: DanceStyle): DanceModule {
  return DANCE_REGISTRY[style] ?? cupidHeartDance;
}
