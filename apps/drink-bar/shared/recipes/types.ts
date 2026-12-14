import type { SyrupSlot } from '../ingredients';
import type { BrewToolType, DrinkCategoryId, FruitGarnishType, RecipeId, RecipePipelineType } from '../types';

export interface DrinkLayers {
  bottomColor: string;
  topColor?: string;
  bottomRatio?: number;
  foamColor?: string;
  /** Even colour once a milkFirstWhisk drink is whisked (foamColor = its froth head). */
  whiskedColor?: string;
  prepLiquidColor?: string;
  prepFoamColor?: string;
}

export interface DrinkCategoryMeta {
  id: DrinkCategoryId;
  icon: string;
  slideTitleVi: string;
  slideTitleEn: string;
  tabLabelVi: string;
  tabLabelEn: string;
  pillBg: string;
  headerBg: string;
}

export type JuiceWallSliceKind = 'orange' | 'lime' | 'kiwi' | 'strawberry' | 'pineapple' | 'none';
export type JuiceFloatingBitsKind =
  | 'watermelon_seeds'
  | 'chia_seeds'
  | 'citrus_pulp'
  | 'mint_bits'
  | 'none';
export type JuiceRimStyle = 'none' | 'chili_salt' | 'sugar_frost';
export type JuiceTopGarnishKind =
  | 'watermelon_skewer'
  | 'rosemary_citrus'
  | 'pineapple_leaves'
  | 'chili_skewer_mint'
  | 'berry_mint'
  | 'apple_fan_mint'
  | 'carrot_curl_mint';

export interface JuiceDecorStyle {
  foamColor?: string;
  insideWallSlices?: JuiceWallSliceKind;
  floatingBits?: JuiceFloatingBitsKind;
  rimStyle?: JuiceRimStyle;
  topGarnish?: JuiceTopGarnishKind;
}

export interface DrinkRecipe {
  id: RecipeId;
  category: DrinkCategoryId;
  recipeType: RecipePipelineType;
  icon: string;
  nameEn: string;
  nameVi: string;
  shortNameEn: string;
  shortNameVi: string;
  menuCommand: string;
  botKeyword: string;
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  layers: DrinkLayers;
  toolType: BrewToolType;
  fruitType: FruitGarnishType;
  hasBoba?: boolean;
  hasCreamCap?: boolean;
  hasFruitGarnish?: boolean;
  decorStyle?: JuiceDecorStyle;
  hasTigerStripe?: boolean;
  isSmoothie?: boolean;
  hasSteam?: boolean;
  syrupSlot?: SyrupSlot;
  /** Always made in the shaker machine (milk teas, fruit teas, coconut coffee). */
  usesShaker?: boolean;
  /** Iced orders are shaken in the shaker machine like the boba-shop version; hot orders keep the frother. */
  shakesWhenCold?: boolean;
  /**
   * Vietnamese cà phê sữa order: condensed milk goes into the cup while the espresso extracts, the coffee is
   * poured on top, whisked into one even colour, and the ice goes in last (MILK_FIRST_WHISK_BREW_PHASES).
   */
  milkFirstWhisk?: boolean;
  /** True for secret/specialty chat-ordered drinks that keep the 6-slot visual MENU board unchanged. */
  hiddenFromMenu?: boolean;
  keywords: readonly string[];
}
