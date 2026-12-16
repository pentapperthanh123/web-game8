import React from 'react';
import { ROOM_SIZE } from '@shared/constants/scene';
import { THEMES } from '@shared/constants/themes';
import type { ThemeId } from '@shared/core/types';

const SHELF_X = 1.65;
const SHELF_Y = 1.55;
const SHELF_Z = ROOM_SIZE.BACK_WALL_Z + 0.14;
const WOOD = '#D7B48E';
const TOWEL_COLORS = ['#FFFFFF', '#BFE3D8', '#F7C6D6'];
const JAR_COLORS = ['#F3D9A4', '#C7B3E5', '#9ACB9A'];
const PLANT_X = 2.3;
const POT_COLOR = '#F4EDE4';
const LEAF_COLOR = '#7CC4A0';

interface WallShelvesProps {
  themeId: ThemeId;
}

/** Two floating shelves (towel rolls / herbal jars) and floor plants framing the window. */
export const WallShelves: React.FC<WallShelvesProps> = ({ themeId }) => {
  const theme = THEMES[themeId];
  return (
    <group>
      {[-SHELF_X, SHELF_X].map((x, shelfIndex) => (
        <group key={x} position={[x, SHELF_Y, SHELF_Z]}>
          <mesh>
            <boxGeometry args={[0.62, 0.04, 0.24]} />
            <meshStandardMaterial color={WOOD} roughness={0.8} />
          </mesh>
          {(shelfIndex === 0 ? TOWEL_COLORS : JAR_COLORS).map((color, index) => (
            <mesh
              key={color}
              position={[-0.2 + index * 0.2, 0.08, 0]}
              rotation={shelfIndex === 0 ? [0, 0, Math.PI / 2] : [0, 0, 0]}
            >
              <cylinderGeometry args={[0.065, 0.065, shelfIndex === 0 ? 0.16 : 0.12, 12]} />
              <meshStandardMaterial color={color} roughness={shelfIndex === 0 ? 0.95 : 0.3} />
            </mesh>
          ))}
        </group>
      ))}
      {[-PLANT_X, PLANT_X].map((x) => (
        <group key={x} position={[x, 0, ROOM_SIZE.BACK_WALL_Z + 0.4]}>
          <mesh position={[0, 0.16, 0]}>
            <cylinderGeometry args={[0.15, 0.12, 0.32, 14]} />
            <meshStandardMaterial color={POT_COLOR} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.55, 0]} scale={[1, 1.35, 1]}>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial color={LEAF_COLOR} roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.33, 0]}>
            <torusGeometry args={[0.15, 0.02, 6, 16]} />
            <meshStandardMaterial color={theme.wallTrim} roughness={0.6} />
          </mesh>
        </group>
      ))}
    </group>
  );
};
