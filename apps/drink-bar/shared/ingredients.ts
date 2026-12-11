import type { RecipeId } from './types';

/**
 * Ingredient registry: every real-world ingredient the barista fetches has a fixed home
 * (fridge top shelf, syrup shelf, sauce shelf) so the scene and the barista agree on where it lives.
 */

export type CreamIngredientId = 'salt_cream' | 'cheese_foam' | 'fresh_milk' | 'whipped_cream';

/** How the fetched cream reaches the cup. */
export type CreamApplyStyle = 'scoop' | 'pour' | 'swirl';

/** Physical container stored in the fridge; it is also the tool the barista applies the cream with. */
export type CreamContainerShape = 'tub' | 'pitcher' | 'bottle' | 'piping_bag';

export interface CreamIngredientSpec {
  id: CreamIngredientId;
  nameVi: string;
  nameEn: string;
  shape: CreamContainerShape;
  /** Container body color. */
  bodyColor: string;
  /** Lid / band / cap accent color — the quick visual cue that tells creams apart. */
  accentColor: string;
  /** Cream color inside the container and in the stream. */
  creamColor: string;
  /** Slot index (0 = leftmost) on the fridge top shelf. */
  fridgeSlot: 0 | 1 | 2 | 3;
}

export const CREAM_INGREDIENTS: Readonly<Record<CreamIngredientId, CreamIngredientSpec>> = {
  salt_cream: {
    id: 'salt_cream',
    nameVi: 'Kem muối',
    nameEn: 'Salt cream',
    shape: 'tub',
    bodyColor: '#FFFDF9',
    accentColor: '#8FD3E6',
    creamColor: '#FFF6E8',
    fridgeSlot: 0,
  },
  cheese_foam: {
    id: 'cheese_foam',
    nameVi: 'Kem cheese',
    nameEn: 'Cheese foam',
    shape: 'pitcher',
    bodyColor: '#FFFDF9',
    accentColor: '#F7C95B',
    creamColor: '#FFF3D6',
    fridgeSlot: 1,
  },
  fresh_milk: {
    id: 'fresh_milk',
    nameVi: 'Sữa tươi',
    nameEn: 'Fresh milk',
    shape: 'bottle',
    bodyColor: '#F4FBFE',
    accentColor: '#5AA9D6',
    creamColor: '#FFFDF7',
    fridgeSlot: 2,
  },
  whipped_cream: {
    id: 'whipped_cream',
    nameVi: 'Kem tươi',
    nameEn: 'Whipped cream',
    shape: 'piping_bag',
    bodyColor: '#FFFDF9',
    accentColor: '#F48BA3',
    creamColor: '#FFF8F2',
    fridgeSlot: 3,
  },
};

export const CREAM_INGREDIENT_LIST: readonly CreamIngredientSpec[] = [
  CREAM_INGREDIENTS.salt_cream,
  CREAM_INGREDIENTS.cheese_foam,
  CREAM_INGREDIENTS.fresh_milk,
  CREAM_INGREDIENTS.whipped_cream,
];

export interface RecipeCreamSpec {
  ingredient: CreamIngredientId;
  style: CreamApplyStyle;
}

/** Drinks whose cream cap is fetched from the fridge (coconut coffee keeps its own coconut-milk carton flow). */
const RECIPE_CREAM_SPECS: Partial<Readonly<Record<RecipeId, RecipeCreamSpec>>> = {
  coffee_salt: { ingredient: 'salt_cream', style: 'scoop' },
  bac_xiu: { ingredient: 'fresh_milk', style: 'pour' },
  cacao: { ingredient: 'whipped_cream', style: 'swirl' },
  thai_tea: { ingredient: 'cheese_foam', style: 'pour' },
  thai_red_tea: { ingredient: 'cheese_foam', style: 'pour' },
  thai_green_tea: { ingredient: 'cheese_foam', style: 'pour' },
  taro_milk_tea: { ingredient: 'cheese_foam', style: 'pour' },
  brown_sugar_milk: { ingredient: 'cheese_foam', style: 'pour' },
  avocado_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
  strawberry_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
  mango_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
  custard_apple_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
  blueberry_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
  sapodilla_smoothie: { ingredient: 'whipped_cream', style: 'swirl' },
};

export function getRecipeCreamSpec(recipeId: RecipeId): RecipeCreamSpec | null {
  return RECIPE_CREAM_SPECS[recipeId] ?? null;
}

/** 1–5 stand on the back shelf, 6–10 on top of the fridge (positions: SYRUP_BOTTLE_POSITIONS in the scene). */
export type SyrupSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type SyrupFruitIcon =
  | 'strawberry'
  | 'peach'
  | 'lime'
  | 'taro'
  | 'blueberry'
  | 'guava'
  | 'custard_apple'
  | 'mint'
  | 'mulberry'
  | 'kiwi';
export type SyrupBottleShape = 'tall' | 'square' | 'round';

export interface SyrupIngredientSpec {
  slot: SyrupSlot;
  nameVi: string;
  nameEn: string;
  fruit: SyrupFruitIcon;
  shape: SyrupBottleShape;
  /** Glass body tint. */
  bodyColor: string;
  /** Syrup liquid color. */
  syrupColor: string;
}

/** Index = slot - 1. Positions come from BAR_STATION_COORDS.SYRUP_n_X so the barista's pump hand matches. */
export const SYRUP_INGREDIENTS: readonly SyrupIngredientSpec[] = [
  { slot: 1, nameVi: 'Siro dâu', nameEn: 'Strawberry syrup', fruit: 'strawberry', shape: 'tall', bodyColor: '#F9CCD9', syrupColor: '#E04F6D' },
  { slot: 2, nameVi: 'Siro đào', nameEn: 'Peach syrup', fruit: 'peach', shape: 'round', bodyColor: '#FDE4BA', syrupColor: '#F7B955' },
  { slot: 3, nameVi: 'Siro chanh', nameEn: 'Lime syrup', fruit: 'lime', shape: 'square', bodyColor: '#D9F0C7', syrupColor: '#7FB86B' },
  { slot: 4, nameVi: 'Siro khoai môn', nameEn: 'Taro syrup', fruit: 'taro', shape: 'tall', bodyColor: '#EFE3F7', syrupColor: '#9E73B6' },
  { slot: 5, nameVi: 'Siro việt quất', nameEn: 'Blueberry syrup', fruit: 'blueberry', shape: 'round', bodyColor: '#DCE3FF', syrupColor: '#5042A8' },
  { slot: 6, nameVi: 'Siro ổi hồng', nameEn: 'Pink guava syrup', fruit: 'guava', shape: 'round', bodyColor: '#FBD9DF', syrupColor: '#EE7A93' },
  { slot: 7, nameVi: 'Siro mãng cầu', nameEn: 'Soursop syrup', fruit: 'custard_apple', shape: 'square', bodyColor: '#F4F1DC', syrupColor: '#E3D79C' },
  { slot: 8, nameVi: 'Siro bạc hà', nameEn: 'Mint syrup', fruit: 'mint', shape: 'tall', bodyColor: '#D8F5EA', syrupColor: '#3FBF8F' },
  { slot: 9, nameVi: 'Siro dâu tằm', nameEn: 'Mulberry syrup', fruit: 'mulberry', shape: 'round', bodyColor: '#EBD3E0', syrupColor: '#8E2A5C' },
  { slot: 10, nameVi: 'Siro kiwi', nameEn: 'Kiwi syrup', fruit: 'kiwi', shape: 'square', bodyColor: '#E6F3D2', syrupColor: '#8CC63F' },
];

export const CHOCO_SAUCE_INGREDIENT = {
  nameVi: 'Sốt socola',
  nameEn: 'Chocolate sauce',
  bodyColor: '#6B3A22',
  capColor: '#F48BA3',
} as const;
