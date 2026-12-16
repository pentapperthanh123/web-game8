import React from 'react';
import { ROOM_SIZE } from '@shared/constants/scene';
import { THEMES } from '@shared/constants/themes';
import type { ThemeId } from '@shared/core/types';
import { useNow } from '../../hooks/useNow';
import { useSpaStore } from '../../store/spaStore';
import { FallingParticles } from './FallingParticles';

const WALL_Z = ROOM_SIZE.BACK_WALL_Z + 0.08;
const GARLAND_Y = 3.05;
const GARLAND_COUNT = 11;
const GARLAND_SPAN = 4.4;
// Between the window and the facial station, clear of the technician's walking path
const CORNER_DECOR_POSITION: [number, number, number] = [0.9, 0, ROOM_SIZE.BACK_WALL_Z + 0.22];
const CORNER_DECOR_SCALE = 0.75;

function garlandPositions(): [number, number, number][] {
  return Array.from({ length: GARLAND_COUNT }, (_, index) => {
    const t = index / (GARLAND_COUNT - 1);
    const x = -GARLAND_SPAN / 2 + t * GARLAND_SPAN;
    const sag = Math.sin(t * Math.PI) * 0.25;
    return [x, GARLAND_Y - sag, WALL_Z];
  });
}

const GARLAND = garlandPositions();

const PastelDecor: React.FC = () => {
  const theme = THEMES.pastel;
  return (
    <>
      {GARLAND.map((position, index) => (
        <mesh key={position[0]} position={position}>
          <sphereGeometry args={[0.07, 10, 8]} />
          <meshStandardMaterial color={index % 2 === 0 ? theme.decorSecondary : theme.decorPrimary} roughness={0.7} />
        </mesh>
      ))}
    </>
  );
};

const NoelDecor: React.FC = () => {
  const theme = THEMES.noel;
  const bulbColors = [theme.wallTrim, theme.decorPrimary, theme.decorSecondary];
  return (
    <>
      {GARLAND.map((position, index) => (
        <mesh key={position[0]} position={position}>
          <sphereGeometry args={[0.05, 8, 6]} />
          <meshStandardMaterial color={bulbColors[index % 3]} emissive={bulbColors[index % 3]} emissiveIntensity={0.9} />
        </mesh>
      ))}
      <group position={CORNER_DECOR_POSITION} scale={CORNER_DECOR_SCALE}>
        {[0, 1, 2].map((tier) => (
          <mesh key={tier} position={[0, 0.45 + tier * 0.32, 0]}>
            <coneGeometry args={[0.42 - tier * 0.11, 0.5, 14]} />
            <meshStandardMaterial color={theme.decorPrimary} roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[0, 1.38, 0]}>
          <octahedronGeometry args={[0.08]} />
          <meshStandardMaterial color={theme.decorSecondary} emissive={theme.decorSecondary} emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.08, 0.1, 0.2, 10]} />
          <meshStandardMaterial color="#8A5A3B" />
        </mesh>
        {[-0.3, 0.32].map((x, index) => (
          <mesh key={x} position={[x, 0.09, 0.3]}>
            <boxGeometry args={[0.18, 0.18, 0.18]} />
            <meshStandardMaterial color={index === 0 ? theme.wallTrim : theme.decorSecondary} />
          </mesh>
        ))}
      </group>
      <FallingParticles color="#FFFFFF" shape="snow" />
    </>
  );
};

const TetDecor: React.FC = () => {
  const theme = THEMES.tet;
  return (
    <>
      {[-0.85, 0.85].map((x) => (
        <group key={x} position={[x, 2.75, WALL_Z + 0.3]}>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.006, 0.006, 0.5, 6]} />
            <meshStandardMaterial color={theme.uiAccent} />
          </mesh>
          <mesh scale={[1, 0.85, 1]}>
            <sphereGeometry args={[0.16, 14, 10]} />
            <meshStandardMaterial color={theme.decorSecondary} emissive={theme.decorSecondary} emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[0, -0.17, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.05, 10]} />
            <meshStandardMaterial color={theme.uiAccent} />
          </mesh>
        </group>
      ))}
      <group position={CORNER_DECOR_POSITION} scale={CORNER_DECOR_SCALE}>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.14, 0.18, 0.4, 14]} />
          <meshStandardMaterial color={theme.uiAccent} roughness={0.4} />
        </mesh>
        {[-0.35, 0, 0.3].map((tilt) => (
          <mesh key={tilt} position={[Math.sin(tilt) * 0.35, 0.75, 0]} rotation={[0, 0, -tilt]}>
            <cylinderGeometry args={[0.015, 0.025, 0.75, 6]} />
            <meshStandardMaterial color="#6B4430" />
          </mesh>
        ))}
        {[-0.3, -0.12, 0.05, 0.2, 0.33, -0.22, 0.12].map((x, index) => (
          <mesh key={x} position={[x, 0.95 + (index % 3) * 0.12, 0.02]}>
            <sphereGeometry args={[0.055, 8, 6]} />
            <meshStandardMaterial color={theme.decorPrimary} roughness={0.6} />
          </mesh>
        ))}
      </group>
      <FallingParticles color={theme.decorPrimary} shape="petal" />
    </>
  );
};

const DECOR_BY_THEME: Record<ThemeId, React.FC> = {
  pastel: PastelDecor,
  noel: NoelDecor,
  tet: TetDecor,
};

/** Concept decor swapped instantly with the theme; also drops golden pastel petals during Happy Hour. */
export const ThemeDecor: React.FC = () => {
  const themeId = useSpaStore((state) => state.snapshot.settings.themeId);
  const happyHourEndsAt = useSpaStore((state) => state.snapshot.happyHourEndsAt);
  const now = useNow(1000, happyHourEndsAt > 0);
  const isHappyHour = happyHourEndsAt > now;
  const Decor = DECOR_BY_THEME[themeId];
  return (
    <>
      <Decor />
      {isHappyHour && <FallingParticles color="#FFD0E6" shape="petal" />}
    </>
  );
};
