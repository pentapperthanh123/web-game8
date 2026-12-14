import type { CharacterId } from '@shared/characterCatalog';
import type { CharacterBlueprint } from '../../core/character/types';
import { chibiGirlBarista } from './chibiGirlBarista';
import { classicBarista } from './classicBarista';

export const CHARACTER_REGISTRY: Readonly<Record<CharacterId, CharacterBlueprint>> = {
  classicBarista,
  chibiGirlBarista,
};

export const ALL_CHARACTERS: readonly CharacterBlueprint[] = [classicBarista, chibiGirlBarista];

export function getCharacterBlueprint(id: CharacterId): CharacterBlueprint {
  return CHARACTER_REGISTRY[id] ?? classicBarista;
}
