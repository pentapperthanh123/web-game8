import React from 'react';
import { SHADOW_SETTINGS } from '@shared/constants/scene';
import { AMBIANCE_LIGHTING, THEMES } from '@shared/constants/themes';
import { useNow } from '../../hooks/useNow';
import { useResolvedAmbiance } from '../../hooks/useResolvedAmbiance';
import { useSpaStore } from '../../store/spaStore';

const PENDANT_LIGHT_COLOR = '#FFD7A8';
const HAPPY_HOUR_GOLD = '#FFE1A3';
const HAPPY_HOUR_REFRESH_MS = 1000;
/** Sky / ground fill replaces a flat ambient light, so it is a little stronger. */
const HEMISPHERE_FILL_SCALE = 1.6;
export const PENDANT_POSITIONS: [number, number, number][] = [
  [-0.95, 2.55, -0.9],
  [0.95, 2.55, -0.9],
];

/**
 * Day / sunset / relaxing night / rainy light rig: hemisphere fill + one shadow-casting sun,
 * plus two warm pendant point lights (GPU budget: no other real-time lights).
 */
export const AmbianceLights: React.FC = () => {
  const ambiance = AMBIANCE_LIGHTING[useResolvedAmbiance()];
  const themeId = useSpaStore((state) => state.snapshot.settings.themeId);
  const happyHourEndsAt = useSpaStore((state) => state.snapshot.happyHourEndsAt);
  const now = useNow(HAPPY_HOUR_REFRESH_MS, happyHourEndsAt > 0);
  const isHappyHour = happyHourEndsAt > now;
  const theme = THEMES[themeId];
  const half = SHADOW_SETTINGS.CAMERA_HALF_SIZE;

  return (
    <>
      <hemisphereLight args={[isHappyHour ? HAPPY_HOUR_GOLD : ambiance.ambientColor, theme.floor, ambiance.ambientIntensity * HEMISPHERE_FILL_SCALE + (isHappyHour ? 0.2 : 0)]} />
      <directionalLight
        color={isHappyHour ? HAPPY_HOUR_GOLD : ambiance.sunColor}
        intensity={ambiance.sunIntensity + (isHappyHour ? 0.35 : 0)}
        position={ambiance.sunPosition}
        castShadow
        shadow-mapSize={[SHADOW_SETTINGS.MAP_SIZE, SHADOW_SETTINGS.MAP_SIZE]}
        shadow-bias={SHADOW_SETTINGS.BIAS}
        shadow-normalBias={SHADOW_SETTINGS.NORMAL_BIAS}
        shadow-camera-left={-half}
        shadow-camera-right={half}
        shadow-camera-top={half}
        shadow-camera-bottom={-half}
        shadow-camera-near={SHADOW_SETTINGS.NEAR}
        shadow-camera-far={SHADOW_SETTINGS.FAR}
      />
      {PENDANT_POSITIONS.map((position) => (
        <pointLight
          key={position.join(',')}
          color={PENDANT_LIGHT_COLOR}
          intensity={ambiance.lampIntensity * 2.2}
          distance={4.5}
          decay={1.6}
          position={[position[0], position[1] - 0.35, position[2]]}
        />
      ))}
    </>
  );
};
