import { GAMEPLAY_LIMITS } from './config';
import {
  canRecipeTakeFlavorShot,
  matchExplicitFlavorClause,
  matchFlavorOnlyClause,
  matchLeadingFlavorShot,
} from './flavors';
import type {
  ActiveDrink,
  BrewStageNumber,
  BrewToolType,
  DrinkCategoryId,
  FruitGarnishType,
  IceLevel,
  Language,
  RecipeId,
  RecipePipelineType,
  SugarLevel,
  FlavorShotId,
  ToppingId,
} from './types';
import type { SyrupSlot } from './ingredients';
import {
  ENGLISH_DRINK_ALIASES,
  ENGLISH_MODIFIER_ALIASES,
  ENGLISH_STANDALONE_DRINK_MESSAGES,
} from './englishAliases';
import { applyToppingChatAliases, mergeUniqueToppings, parseToppingsFromSegment } from './toppings';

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

export const DRINK_CATEGORIES: readonly DrinkCategoryMeta[] = [
  {
    id: 'coffee',
    icon: '☕',
    slideTitleVi: 'CÀ PHÊ',
    slideTitleEn: 'COFFEE',
    tabLabelVi: 'Cà phê',
    tabLabelEn: 'Coffee',
    pillBg: '#F9EFE2',
    headerBg: '#F6DFC5',
  },
  {
    id: 'milktea',
    icon: '🍵',
    slideTitleVi: 'TRÀ SỮA',
    slideTitleEn: 'MILK TEA',
    tabLabelVi: 'Trà sữa',
    tabLabelEn: 'Milk Tea',
    pillBg: '#FFF4E8',
    headerBg: '#FCE3C8',
  },
  {
    id: 'fruit_tea',
    icon: '🍑',
    slideTitleVi: 'TRÀ TRÁI CÂY',
    slideTitleEn: 'FRUIT TEA',
    tabLabelVi: 'Trà trái cây',
    tabLabelEn: 'Fruit Tea',
    pillBg: '#F1F9F5',
    headerBg: '#D8F1E5',
  },
  {
    id: 'soda',
    icon: '🥤',
    slideTitleVi: 'SODA',
    slideTitleEn: 'SODA',
    tabLabelVi: 'Soda',
    tabLabelEn: 'Soda',
    pillBg: '#EEF3FF',
    headerBg: '#D6E2FF',
  },
  {
    id: 'smoothie',
    icon: '🥭',
    slideTitleVi: 'SINH TỐ',
    slideTitleEn: 'SMOOTHIE',
    tabLabelVi: 'Sinh tố',
    tabLabelEn: 'Smoothie',
    pillBg: '#FFF6E8',
    headerBg: '#FCE6B8',
  },
  {
    id: 'juice',
    icon: '🍊',
    slideTitleVi: 'NƯỚC ÉP',
    slideTitleEn: 'JUICE',
    tabLabelVi: 'Nước ép',
    tabLabelEn: 'Juice',
    pillBg: '#FFF1EA',
    headerBg: '#FFD9C4',
  },
] as const;

export const DRINK_CATEGORY_MAP: Record<DrinkCategoryId, DrinkCategoryMeta> = {
  coffee: DRINK_CATEGORIES[0],
  milktea: DRINK_CATEGORIES[1],
  fruit_tea: DRINK_CATEGORIES[2],
  soda: DRINK_CATEGORIES[3],
  smoothie: DRINK_CATEGORIES[4],
  juice: DRINK_CATEGORIES[5],
};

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

export const RECIPE_LIST: readonly DrinkRecipe[] = [
  // ======================== 1. CÀ PHÊ & CACAO (coffee) ========================
  {
    id: 'coffee_black',
    category: 'coffee',
    recipeType: 'coffee',
    icon: '☕',
    nameEn: 'Black Coffee',
    nameVi: 'Cà Phê Đen',
    shortNameEn: 'Black Coffee',
    shortNameVi: 'Cà phê đen',
    menuCommand: 'cà phê đen',
    botKeyword: 'cà phê đen',
    baseColor: '#3B2216',
    secondaryColor: '#6E452F',
    accentColor: '#24130B',
    layers: {
      bottomColor: '#3B2216',
      foamColor: '#6E452F',
      prepLiquidColor: '#3B2216',
      prepFoamColor: '#8B5A3C',
    },
    toolType: 'coffee_machine',
    fruitType: 'bean',
    hasCreamCap: false,
    hasSteam: true,
    keywords: [
      'cà phê đen đá',
      'ca phe den da',
      'cafe đen đá',
      'cafe den da',
      'cà phê đen nóng',
      'ca phe den nong',
      'cafe đen nóng',
      'cafe den nong',
      'cà phê nóng',
      'ca phe nong',
      'cafe nóng',
      'cafe nong',
      'cà phê đen',
      'ca phe den',
      'caphe den',
      'cafe đen',
      'cafe den',
      'cf đen đá',
      'cf den da',
      'cf đen nóng',
      'cf den nong',
      'cf nóng',
      'cf nong',
      'cà phê đá',
      'ca phe da',
      'cafe đá',
      'cafe da',
      'cf đá',
      'cf da',
      'cf đen',
      'cf den',
      'cfden',
      'cfd',
      'đen đá',
      'den da',
      'đen nóng',
      'den nong',
      'black coffee',
      'americano',
      'espresso',
    ],
  },
  {
    id: 'coffee_milk',
    category: 'coffee',
    recipeType: 'coffee',
    icon: '🥛',
    nameEn: 'Milk Coffee',
    nameVi: 'Cà Phê Sữa',
    shortNameEn: 'Milk Coffee',
    shortNameVi: 'Cà phê sữa',
    menuCommand: 'cà phê sữa',
    botKeyword: 'cà phê sữa',
    baseColor: '#7A4C32',
    secondaryColor: '#F5DFC2',
    accentColor: '#56321F',
    layers: {
      bottomColor: '#F5DFC2',
      topColor: '#6F4732',
      bottomRatio: 0.3,
      // Iced cà phê sữa after whisking: warm caramel body under a creamy froth head
      whiskedColor: '#B07844',
      foamColor: '#E2C29A',
      prepLiquidColor: '#6F4732',
      prepFoamColor: '#F5DFC2',
    },
    toolType: 'coffee_machine',
    fruitType: 'bean',
    hasCreamCap: false,
    hasSteam: true,
    milkFirstWhisk: true,
    keywords: [
      'cà phê sữa đá',
      'ca phe sua da',
      'cafe sữa đá',
      'cafe sua da',
      'cà phê sữa nóng',
      'ca phe sua nong',
      'cafe sữa nóng',
      'cafe sua nong',
      'cf sữa nóng',
      'cf sua nong',
      'cà phê sữa',
      'ca phe sua',
      'caphe sua',
      'cafe sữa',
      'cafe sua',
      'cà phê nâu',
      'ca phe nau',
      'cf sữa đá',
      'cf sua da',
      'cf sữa',
      'cf sua',
      'cfsua',
      'cfs',
      'nâu đá',
      'nau da',
      'nâu nóng',
      'nau nong',
      'cf nâu',
      'cf nau',
      'cà phê',
      'ca phe',
      'cà fe',
      'ca fe',
      'caphe',
      'cafe',
      'cf',
      'coffee',
      'latte',
    ],
  },
  {
    id: 'bac_xiu',
    category: 'coffee',
    recipeType: 'coffee',
    icon: '🤎',
    nameEn: 'Bac Xiu',
    nameVi: 'Bạc Xỉu',
    shortNameEn: 'Bac Xiu',
    shortNameVi: 'Bạc xỉu',
    menuCommand: 'bạc xỉu',
    botKeyword: 'bạc xỉu',
    baseColor: '#C59369',
    secondaryColor: '#FFF7E8',
    accentColor: '#8E5E3B',
    layers: {
      bottomColor: '#FFF7E8',
      topColor: '#B5835A',
      bottomRatio: 0.58,
      foamColor: '#FFFDF7',
      prepLiquidColor: '#B5835A',
      prepFoamColor: '#FFFDF7',
    },
    toolType: 'coffee_machine',
    fruitType: 'bean',
    hasCreamCap: true,
    hasSteam: true,
    keywords: [
      'bạc xỉu đá',
      'bac xiu da',
      'bạc xỉu nóng',
      'bac xiu nong',
      'bạc sỉu nóng',
      'bac siu nong',
      'bạc sỉu đá',
      'bac siu da',
      'bạc xỉu',
      'bac xiu',
      'bacxiu',
      'bạc sỉu',
      'bac siu',
      'bacsiu',
      'white coffee',
    ],
  },
  {
    id: 'coffee_salt',
    category: 'coffee',
    recipeType: 'coffee',
    icon: '🧂',
    nameEn: 'Salted Coffee',
    nameVi: 'Cà Phê Muối',
    shortNameEn: 'Salted Coffee',
    shortNameVi: 'Cà phê muối',
    menuCommand: 'cà phê muối',
    botKeyword: 'cà phê muối',
    baseColor: '#613820',
    secondaryColor: '#FFF6E8',
    accentColor: '#9C6644',
    layers: {
      bottomColor: '#613820',
      foamColor: '#FFF6E8',
      prepLiquidColor: '#5A321C',
      prepFoamColor: '#FFF6E8',
    },
    toolType: 'coffee_machine',
    fruitType: 'bean',
    hasCreamCap: true,
    hasSteam: true,
    keywords: [
      'cà phê kem muối',
      'ca phe kem muoi',
      'caphe kem muoi',
      'cafe kem muối',
      'cafe kem muoi',
      'cà phê muối đá',
      'ca phe muoi da',
      'cà phê muối',
      'ca phe muoi',
      'caphe muoi',
      'cafe muối',
      'cafe muoi',
      'cf kem muối',
      'cf kem muoi',
      'cf muối đá',
      'cf muoi da',
      'cf muối',
      'cf muoi',
      'cfmuoi',
      'cfm',
      'salted coffee',
      'salt coffee',
    ],
  },
  {
    id: 'cacao',
    category: 'coffee',
    recipeType: 'cacao',
    icon: '🍫',
    nameEn: 'Cacao',
    nameVi: 'Cacao',
    shortNameEn: 'Cacao',
    shortNameVi: 'Cacao',
    menuCommand: 'cacao',
    botKeyword: 'cacao',
    baseColor: '#7B462B',
    secondaryColor: '#F3DFCE',
    accentColor: '#4E2918',
    layers: {
      bottomColor: '#7B462B',
      foamColor: '#F3DFCE',
      prepLiquidColor: '#7B462B',
      prepFoamColor: '#F3DFCE',
    },
    toolType: 'chasen',
    fruitType: 'bean',
    hasCreamCap: true,
    hasSteam: true,
    shakesWhenCold: true,
    keywords: [
      'trà sữa socola',
      'tra sua socola',
      'trà sữa cacao',
      'tra sua cacao',
      'sữa cacao',
      'sua cacao',
      'cacao latte',
      'cacao sữa đá',
      'ca cao sua da',
      'cacao sữa',
      'ca cao sua',
      'cacao đá',
      'cacao da',
      'ca cao đá',
      'ca cao da',
      'cacao nóng',
      'cacao nong',
      'cacao',
      'ca cao',
      'cô cao',
      'co cao',
      'cocoa',
      'chocolate',
      'choco',
      'socola',
      'sô cô la',
      'milo',
    ],
  },
  {
    id: 'coconut_coffee',
    category: 'coffee',
    recipeType: 'coffee',
    icon: '🥥',
    nameEn: 'Coconut Coffee',
    nameVi: 'Cà Phê Dừa',
    shortNameEn: 'Coconut Coffee',
    shortNameVi: 'Cà phê dừa',
    menuCommand: 'cà phê dừa',
    botKeyword: 'cà phê dừa',
    baseColor: '#5B331E',
    secondaryColor: '#FFF9F0',
    accentColor: '#3E2112',
    layers: {
      bottomColor: '#FFF9F0',
      topColor: '#5B331E',
      bottomRatio: 0.56,
      foamColor: '#FFFDF8',
      prepLiquidColor: '#FFF8EE',
      prepFoamColor: '#FFFFFF',
    },
    toolType: 'coffee_machine',
    fruitType: 'bean',
    hasCreamCap: false,
    hasSteam: false,
    usesShaker: true,
    keywords: [
      'cà phê cốt dừa',
      'ca phe cot dua',
      'caphe cot dua',
      'cà phê dừa',
      'ca phe dua',
      'caphe dua',
      'cafe cốt dừa',
      'cafe cot dua',
      'cafe dừa',
      'cafe dua',
      'cf cốt dừa',
      'cf cot dua',
      'cf dừa',
      'cf dua',
      'cfdua',
      'coconut coffee',
    ],
  },

  // ======================== 2. TRÀ SỮA & MATCHA (milktea) ========================
  {
    id: 'thai_tea',
    category: 'milktea',
    recipeType: 'milktea_boba',
    icon: '🧋',
    nameEn: 'Pearl Milk Tea',
    nameVi: 'Trà Sữa Trân Châu',
    shortNameEn: 'Milk Tea',
    shortNameVi: 'Trà sữa trân châu',
    menuCommand: 'trà sữa',
    botKeyword: 'trà sữa',
    baseColor: '#D89E68',
    secondaryColor: '#FFF8EE',
    accentColor: '#B87842',
    layers: {
      bottomColor: '#D89E68',
      foamColor: '#FFF6DC',
      prepLiquidColor: '#D89E68',
      prepFoamColor: '#FFF6DC',
    },
    toolType: 'shaker',
    fruitType: 'peach',
    hasBoba: true,
    hasCreamCap: true,
    usesShaker: true,
    keywords: [
      'trà sữa trân châu',
      'tra sua tran chau',
      'trà sữa truyền thống',
      'tra sua truyen thong',
      'trà sữa latte',
      'tra sua latte',
      'hồng trà sữa',
      'hong tra sua',
      'trà sữa',
      'tra sua',
      'trasua',
      'tstc',
      'ts',
      'milk tea',
      'bubble tea',
      'hong tra',
      'hồng trà',
    ],
  },
  {
    id: 'matcha',
    category: 'milktea',
    recipeType: 'matcha',
    icon: '🍵',
    nameEn: 'Matcha Latte',
    nameVi: 'Matcha Latte',
    shortNameEn: 'Matcha Latte',
    shortNameVi: 'Matcha Latte',
    menuCommand: 'matcha',
    botKeyword: 'matcha',
    baseColor: '#A7D397',
    secondaryColor: '#FFFDF7',
    accentColor: '#7FB86B',
    layers: {
      bottomColor: '#FFFDF7',
      topColor: '#A7D397',
      bottomRatio: 0.48,
      foamColor: '#DCEFD2',
      prepLiquidColor: '#A7D397',
      prepFoamColor: '#DCF0CE',
    },
    toolType: 'chasen',
    fruitType: 'leaf',
    hasBoba: false,
    hasCreamCap: false,
    keywords: [
      'trà sữa matcha',
      'tra sua matcha',
      'ts matcha',
      'matcha latte',
      'matcha sữa',
      'matcha sua',
      'matcha đá',
      'matcha da',
      'mát cha đá',
      'mat cha da',
      'matcha',
      'tra xanh matcha',
      'trà xanh matcha',
      'trà xanh sữa',
      'tra xanh sua',
      'tra xanh',
      'trà xanh',
      'green tea',
      'mat cha',
      'mát cha',
      'matxa',
    ],
  },
  {
    id: 'thai_green_tea',
    category: 'milktea',
    recipeType: 'milktea_boba',
    icon: '🌿',
    nameEn: 'Thai Green Tea',
    nameVi: 'Trà Sữa Thái Xanh',
    shortNameEn: 'Thai Green',
    shortNameVi: 'Trà sữa thái xanh',
    menuCommand: 'thái xanh',
    botKeyword: 'thái xanh',
    baseColor: '#6DC698',
    secondaryColor: '#EBF9F0',
    accentColor: '#3E9A6B',
    layers: {
      bottomColor: '#6DC698',
      foamColor: '#F3FCF6',
      prepLiquidColor: '#6DC698',
      prepFoamColor: '#F3FCF6',
    },
    toolType: 'shaker',
    fruitType: 'leaf',
    hasBoba: true,
    hasCreamCap: true,
    usesShaker: true,
    keywords: [
      'trà sữa thái xanh',
      'tra sua thai xanh',
      'trà sữa xanh',
      'tra sua xanh',
      'trà thái xanh',
      'tra thai xanh',
      'ts thái xanh',
      'ts thai xanh',
      'ts xanh',
      'thái xanh',
      'thai xanh',
      'thaixanh',
      'tstx',
      'thai green',
    ],
  },
  {
    id: 'thai_red_tea',
    category: 'milktea',
    recipeType: 'milktea_boba',
    hiddenFromMenu: true,
    icon: '🧡',
    nameEn: 'Thai Red Tea',
    nameVi: 'Trà Sữa Thái Đỏ',
    shortNameEn: 'Thai Red',
    shortNameVi: 'Trà sữa thái đỏ',
    menuCommand: 'thái đỏ',
    botKeyword: 'thái đỏ',
    baseColor: '#E56D3B',
    secondaryColor: '#FFF4EA',
    accentColor: '#C44D1E',
    layers: {
      bottomColor: '#E56D3B',
      foamColor: '#FFF6ED',
      prepLiquidColor: '#E56D3B',
      prepFoamColor: '#FFF6ED',
    },
    toolType: 'shaker',
    fruitType: 'peach',
    hasBoba: true,
    hasCreamCap: true,
    usesShaker: true,
    keywords: [
      'trà sữa thái đỏ',
      'tra sua thai do',
      'trà sữa đỏ',
      'tra sua do',
      'trà thái đỏ',
      'tra thai do',
      'ts thái đỏ',
      'ts thai do',
      'ts đỏ',
      'ts do',
      'thái đỏ',
      'thai do',
      'thaido',
      'tstd',
      'thai red',
    ],
  },
  {
    id: 'taro_milk_tea',
    category: 'milktea',
    recipeType: 'milktea_boba',
    icon: '🍠',
    nameEn: 'Taro Milk Tea',
    nameVi: 'Trà Sữa Khoai Môn',
    shortNameEn: 'Taro Tea',
    shortNameVi: 'Trà sữa khoai môn',
    menuCommand: 'khoai môn',
    botKeyword: 'khoai môn',
    baseColor: '#CFA9DF',
    secondaryColor: '#F7EFFB',
    accentColor: '#9E73B6',
    layers: {
      bottomColor: '#CFA9DF',
      foamColor: '#FAF4FD',
      prepLiquidColor: '#CFA9DF',
      prepFoamColor: '#FAF4FD',
    },
    toolType: 'shaker',
    fruitType: 'berry',
    hasBoba: true,
    hasCreamCap: true,
    syrupSlot: 4,
    usesShaker: true,
    keywords: [
      'trà sữa khoai môn',
      'tra sua khoai mon',
      'ts khoai môn',
      'ts khoai mon',
      'khoai môn sữa',
      'khoai mon sua',
      'khoai môn',
      'khoai mon',
      'khoaimon',
      'tskm',
      'taro milk tea',
      'taro',
    ],
  },
  {
    id: 'brown_sugar_milk',
    category: 'milktea',
    recipeType: 'milktea_boba',
    icon: '🍯',
    nameEn: 'Brown Sugar Boba',
    nameVi: 'Sữa Tươi TC Đường Đen',
    shortNameEn: 'Brown Sugar',
    shortNameVi: 'Sữa tươi đường đen',
    menuCommand: 'sữa tươi đường đen',
    botKeyword: 'st đường đen',
    baseColor: '#D69F6A',
    secondaryColor: '#FFFDF7',
    accentColor: '#6D3E20',
    layers: {
      bottomColor: '#FFFDF7',
      foamColor: '#FFF6E8',
      prepLiquidColor: '#FFFDF7',
      prepFoamColor: '#FFF6E8',
    },
    toolType: 'shaker',
    fruitType: 'bean',
    hasBoba: true,
    hasCreamCap: true,
    hasTigerStripe: true,
    usesShaker: true,
    keywords: [
      'st đường đen',
      'st duong den',
      'stduongden',
      'st đường nâu',
      'st duong nau',
      'sữa tươi trân châu đường đen',
      'sua tuoi tran chau duong den',
      'sữa tươi tc đường đen',
      'sua tuoi tc duong den',
      'sữa tươi tc đường nâu',
      'sua tuoi tc duong nau',
      'trà sữa tc đường đen',
      'tra sua tc duong den',
      'st tc đường đen',
      'st tc duong den',
      'ts tc đường đen',
      'ts tc duong den',
      'tc đường đen',
      'tc duong den',
      'sữa tươi trân châu đường nâu',
      'sua tuoi tran chau duong nau',
      'trà sữa trân châu đường đen',
      'tra sua tran chau duong den',
      'trà sữa trân châu đường nâu',
      'tra sua tran chau duong nau',
      'trà sữa đường đen',
      'tra sua duong den',
      'trà sữa đường nâu',
      'tra sua duong nau',
      'ts đường đen',
      'ts duong den',
      'trân châu đường đen',
      'tran chau duong den',
      'sữa tươi đường đen',
      'sua tuoi duong den',
      'sữa tươi đường nâu',
      'sua tuoi duong nau',
      'sữa đường đen',
      'sua duong den',
      'đường đen',
      'duong den',
      'duongden',
      'đường nâu',
      'duong nau',
      'sttcdd',
      'stdd',
      'brown sugar',
    ],
  },
  {
    id: 'strawberry_milk_tea',
    category: 'milktea',
    recipeType: 'milktea_boba',
    icon: '🍓',
    nameEn: 'Strawberry Milk Tea',
    nameVi: 'Trà Sữa Dâu Tây',
    shortNameEn: 'Strawberry Boba',
    shortNameVi: 'Trà sữa dâu tây',
    menuCommand: 'trà sữa dâu',
    botKeyword: 'trà sữa dâu',
    baseColor: '#F9B8CB',
    secondaryColor: '#FFF5F8',
    accentColor: '#E04F6D',
    layers: {
      bottomColor: '#F9B8CB',
      foamColor: '#FFF5F8',
      prepLiquidColor: '#F9B8CB',
      prepFoamColor: '#FFF5F8',
    },
    toolType: 'shaker',
    fruitType: 'berry',
    hasBoba: true,
    hasCreamCap: false,
    hasFruitGarnish: true,
    syrupSlot: 1,
    usesShaker: true,
    keywords: [
      'trà sữa dâu tây',
      'tra sua dau tay',
      'trà sữa dâu',
      'tra sua dau',
      'trasuadau',
      'ts dâu tây',
      'ts dau tay',
      'ts dâu',
      'ts dau',
      'tsdau',
      'sữa tươi dâu',
      'sua tuoi dau',
      'sữa dâu tây',
      'sua dau tay',
      'sữa dâu',
      'sua dau',
      'strawberry milk tea',
    ],
  },

  // ======================== 3. TRÀ TRÁI CÂY (fruit_tea) & 4. SODA (soda) ========================
  {
    id: 'peach_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍑',
    nameEn: 'Peach Tea',
    nameVi: 'Trà Đào',
    shortNameEn: 'Peach Tea',
    shortNameVi: 'Trà đào',
    menuCommand: 'trà đào',
    botKeyword: 'trà đào',
    baseColor: '#FF9D5C',
    secondaryColor: '#FFE5C7',
    accentColor: '#F26D30',
    layers: {
      bottomColor: '#FF9D5C',
      prepLiquidColor: '#FF9D5C',
      prepFoamColor: '#FFE5C7',
    },
    toolType: 'shaker',
    fruitType: 'peach',
    hasFruitGarnish: true,
    syrupSlot: 2,
    usesShaker: true,
    keywords: [
      'trà đào cam sả',
      'tra dao cam sa',
      'đào cam sả',
      'dao cam sa',
      'trà đào cam',
      'tra dao cam',
      'tradaocamsa',
      'hồng trà đào',
      'hong tra dao',
      'trà xanh đào',
      'tra xanh dao',
      'trà đào',
      'tra dao',
      'tradao',
      'tdcs',
      'peach tea',
      'peach',
    ],
  },
  {
    id: 'lime_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍋',
    nameEn: 'Lime Tea',
    nameVi: 'Trà Chanh',
    shortNameEn: 'Lime Tea',
    shortNameVi: 'Trà chanh',
    menuCommand: 'trà chanh',
    botKeyword: 'trà chanh',
    baseColor: '#A4D466',
    secondaryColor: '#EFF9DC',
    accentColor: '#6CA832',
    layers: {
      bottomColor: '#A4D466',
      prepLiquidColor: '#A4D466',
      prepFoamColor: '#EFF9DC',
    },
    toolType: 'shaker',
    fruitType: 'lime',
    hasFruitGarnish: true,
    syrupSlot: 3,
    usesShaker: true,
    keywords: [
      'trà chanh giã tay',
      'tra chanh gia tay',
      'trà chanh sả',
      'tra chanh sa',
      'hồng trà chanh',
      'hong tra chanh',
      'hồng trà tắc',
      'hong tra tac',
      'trà xanh chanh',
      'tra xanh chanh',
      'trà chanh',
      'tra chanh',
      'trachanh',
      'trà tắc',
      'tra tac',
      'tratac',
      'trà quất',
      'tra quat',
      'traquat',
      'nước chanh',
      'nuoc chanh',
      'chanh sả',
      'chanh sa',
      'chanh tươi',
      'chanh tuoi',
      'chanh đá',
      'chanh da',
      'chanh muối',
      'chanh muoi',
      'lemon tea',
      'lime tea',
    ],
  },
  {
    id: 'strawberry_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍓',
    nameEn: 'Strawberry Tea',
    nameVi: 'Trà Dâu',
    shortNameEn: 'Strawberry Tea',
    shortNameVi: 'Trà dâu',
    menuCommand: 'trà dâu',
    botKeyword: 'trà dâu',
    baseColor: '#F26B82',
    secondaryColor: '#FFE3E8',
    accentColor: '#D63E5B',
    layers: {
      bottomColor: '#F26B82',
      prepLiquidColor: '#F26B82',
      prepFoamColor: '#FFE3E8',
    },
    toolType: 'shaker',
    fruitType: 'berry',
    hasFruitGarnish: true,
    syrupSlot: 1,
    usesShaker: true,
    keywords: [
      'trà dâu tằm',
      'tra dau tam',
      'trà dâu tây',
      'tra dau tay',
      'trà dâu đá',
      'tra dau da',
      'hồng trà dâu',
      'hong tra dau',
      'trà xanh dâu',
      'tra xanh dau',
      'trà dâu',
      'tra dau',
      'tradau',
      'strawberry tea',
    ],
  },
  {
    id: 'lychee_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍑',
    nameEn: 'Lychee Tea',
    nameVi: 'Trà Vải',
    shortNameEn: 'Lychee Tea',
    shortNameVi: 'Trà vải',
    menuCommand: 'trà vải',
    botKeyword: 'trà vải',
    baseColor: '#F6B6AC',
    secondaryColor: '#FFF6F4',
    accentColor: '#E57A84',
    layers: {
      bottomColor: '#F6B6AC',
      prepLiquidColor: '#F6B6AC',
      prepFoamColor: '#FFF6F4',
    },
    toolType: 'shaker',
    fruitType: 'lychee',
    hasFruitGarnish: true,
    syrupSlot: 2,
    usesShaker: true,
    keywords: [
      'trà vải thiều',
      'tra vai thieu',
      'hồng trà vải',
      'hong tra vai',
      'trà xanh vải',
      'tra xanh vai',
      'trà vải',
      'tra vai',
      'travai',
      'lychee tea',
      'lychee',
    ],
  },
  {
    id: 'guava_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍐',
    nameEn: 'Pink Guava Tea',
    nameVi: 'Trà Ổi Hồng',
    shortNameEn: 'Guava Tea',
    shortNameVi: 'Trà ổi hồng',
    menuCommand: 'trà ổi hồng',
    botKeyword: 'trà ổi hồng',
    baseColor: '#F7A9A0',
    secondaryColor: '#FFEDEA',
    accentColor: '#E2707A',
    layers: {
      bottomColor: '#F7A9A0',
      prepLiquidColor: '#F7A9A0',
      prepFoamColor: '#FFEDEA',
    },
    toolType: 'shaker',
    fruitType: 'guava',
    hasFruitGarnish: true,
    syrupSlot: 6,
    usesShaker: true,
    keywords: [
      'trà ổi hồng',
      'tra oi hong',
      'traoihong',
      'hồng trà ổi',
      'hong tra oi',
      'trà ổi',
      'tra oi',
      'traoi',
      'pink guava tea',
      'guava tea',
    ],
  },
  {
    id: 'custard_apple_tea',
    category: 'fruit_tea',
    recipeType: 'fruit_tea',
    icon: '🍈',
    nameEn: 'Soursop Tea',
    nameVi: 'Trà Mãng Cầu',
    shortNameEn: 'Soursop Tea',
    shortNameVi: 'Trà mãng cầu',
    menuCommand: 'trà mãng cầu',
    botKeyword: 'trà mãng cầu',
    baseColor: '#F3E6B5',
    secondaryColor: '#FFFBEA',
    accentColor: '#C9B26A',
    layers: {
      bottomColor: '#F3E6B5',
      prepLiquidColor: '#F3E6B5',
      prepFoamColor: '#FFFBEA',
    },
    toolType: 'shaker',
    fruitType: 'custard_apple',
    hasFruitGarnish: true,
    syrupSlot: 7,
    usesShaker: true,
    keywords: [
      'trà mãng cầu xiêm',
      'tra mang cau xiem',
      'trà mãng cầu',
      'tra mang cau',
      'tramangcau',
      'trà mãng',
      'tra mang',
      'soursop tea',
      'custard apple tea',
    ],
  },
  {
    id: 'berry_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🫐',
    nameEn: 'Blueberry Soda',
    nameVi: 'Soda Việt Quất',
    shortNameEn: 'Blueberry Soda',
    shortNameVi: 'Soda việt quất',
    menuCommand: 'soda việt quất',
    botKeyword: 'soda việt quất',
    baseColor: '#6E8CE8',
    secondaryColor: '#EAEEFF',
    accentColor: '#4862BA',
    layers: {
      bottomColor: '#5042A8',
      topColor: '#6E8CE8',
      bottomRatio: 0.28,
      prepLiquidColor: '#5042A8',
      prepFoamColor: '#D9E1FF',
    },
    toolType: 'soda_pour',
    fruitType: 'blueberry',
    hasFruitGarnish: true,
    syrupSlot: 5,
    keywords: [
      'soda việt quất',
      'soda viet quat',
      'soda vietquat',
      'soda v quất',
      'soda v quat',
      'soda v.quất',
      'soda v.quat',
      'soda vquat',
      'sd việt quất',
      'sd viet quat',
      'sd vq',
      'soda vq',
      'việt quất',
      'viet quat',
      'vietquat',
      'vq',
      'soda',
      'blueberry soda',
      'blueberry',
      'sparkling',
    ],
  },
  {
    id: 'passion_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🍹',
    nameEn: 'Passion Soda',
    nameVi: 'Soda Chanh Dây',
    shortNameEn: 'Passion Soda',
    shortNameVi: 'Soda chanh dây',
    menuCommand: 'soda chanh dây',
    botKeyword: 'soda chanh dây',
    baseColor: '#F7C948',
    secondaryColor: '#FFF9DF',
    accentColor: '#E59A1A',
    layers: {
      bottomColor: '#E58A14',
      topColor: '#F7C948',
      bottomRatio: 0.28,
      prepLiquidColor: '#E58A14',
      prepFoamColor: '#FFF2C2',
    },
    toolType: 'soda_pour',
    fruitType: 'passion',
    hasFruitGarnish: true,
    syrupSlot: 2,
    keywords: [
      'soda chanh dây',
      'soda chanh day',
      'soda chanh leo',
      'soda ch dây',
      'soda ch day',
      'soda ch.dây',
      'soda ch.day',
      'soda cd',
      'sd chanh dây',
      'sd chanh day',
      'sd cd',
      'chanh dây soda',
      'chanh day soda',
      'chanh dây',
      'chanh day',
      'chanhday',
      'chanh leo',
      'passion soda',
      'passionfruit',
    ],
  },

  {
    id: 'mint_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🌿',
    nameEn: 'Mint Soda',
    nameVi: 'Soda Bạc Hà',
    shortNameEn: 'Mint Soda',
    shortNameVi: 'Soda bạc hà',
    menuCommand: 'soda bạc hà',
    botKeyword: 'soda bạc hà',
    baseColor: '#9EE3CB',
    secondaryColor: '#E6FBF3',
    accentColor: '#2E9C72',
    layers: {
      bottomColor: '#3FBF8F',
      topColor: '#9EE3CB',
      bottomRatio: 0.28,
      prepLiquidColor: '#3FBF8F',
      prepFoamColor: '#E6FBF3',
    },
    toolType: 'soda_pour',
    fruitType: 'mint',
    hasFruitGarnish: true,
    syrupSlot: 8,
    keywords: [
      'soda bạc hà',
      'soda bac ha',
      'sodabacha',
      'bạc hà soda',
      'bac ha soda',
      'nước bạc hà',
      'nuoc bac ha',
      'bạc hà',
      'bac ha',
      'mint soda',
      'soda mint',
    ],
  },
  {
    id: 'mulberry_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🫐',
    nameEn: 'Mulberry Soda',
    nameVi: 'Soda Dâu Tằm',
    shortNameEn: 'Mulberry Soda',
    shortNameVi: 'Soda dâu tằm',
    menuCommand: 'soda dâu tằm',
    botKeyword: 'soda dâu tằm',
    baseColor: '#C25A86',
    secondaryColor: '#F7DDE9',
    accentColor: '#8E2A5C',
    layers: {
      bottomColor: '#7A1F4C',
      topColor: '#C25A86',
      bottomRatio: 0.28,
      prepLiquidColor: '#7A1F4C',
      prepFoamColor: '#F7DDE9',
    },
    toolType: 'soda_pour',
    fruitType: 'mulberry',
    hasFruitGarnish: true,
    syrupSlot: 9,
    keywords: [
      'soda dâu tằm',
      'soda dau tam',
      'sodadautam',
      'dâu tằm soda',
      'dau tam soda',
      'nước dâu tằm',
      'nuoc dau tam',
      'dâu tằm',
      'dau tam',
      'mulberry soda',
    ],
  },
  {
    id: 'peach_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🍑',
    nameEn: 'Peach Soda',
    nameVi: 'Soda Đào',
    shortNameEn: 'Peach Soda',
    shortNameVi: 'Soda đào',
    menuCommand: 'soda đào',
    botKeyword: 'soda đào',
    baseColor: '#FFB08A',
    secondaryColor: '#FFF0E6',
    accentColor: '#E2632A',
    layers: {
      bottomColor: '#F2843E',
      topColor: '#FFB08A',
      bottomRatio: 0.28,
      prepLiquidColor: '#F2843E',
      prepFoamColor: '#FFF0E6',
    },
    toolType: 'soda_pour',
    fruitType: 'peach',
    hasFruitGarnish: true,
    syrupSlot: 2,
    keywords: [
      'soda đào',
      'soda dao',
      'sodadao',
      'đào soda',
      'dao soda',
      'peach soda',
    ],
  },
  {
    id: 'kiwi_soda',
    category: 'soda',
    recipeType: 'soda',
    icon: '🥝',
    nameEn: 'Kiwi Soda',
    nameVi: 'Soda Kiwi',
    shortNameEn: 'Kiwi Soda',
    shortNameVi: 'Soda kiwi',
    menuCommand: 'soda kiwi',
    botKeyword: 'soda kiwi',
    baseColor: '#C3E08A',
    secondaryColor: '#F2FAE4',
    accentColor: '#5E9A2A',
    layers: {
      bottomColor: '#7DB53A',
      topColor: '#C3E08A',
      bottomRatio: 0.28,
      prepLiquidColor: '#7DB53A',
      prepFoamColor: '#F2FAE4',
    },
    toolType: 'soda_pour',
    fruitType: 'kiwi',
    hasFruitGarnish: true,
    syrupSlot: 10,
    keywords: [
      'soda kiwi',
      'sodakiwi',
      'kiwi soda',
      'nước kiwi',
      'nuoc kiwi',
      'kiwi',
    ],
  },
  // ======================== 5. SINH TỐ (smoothie) & 6. NƯỚC ÉP (juice) ========================
  {
    id: 'blue_citrus',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🍊',
    nameEn: 'Fresh Orange Juice',
    nameVi: 'Nước Cam Tươi',
    shortNameEn: 'Orange Juice',
    shortNameVi: 'Nước cam tươi',
    menuCommand: 'nước cam',
    botKeyword: 'nước cam',
    baseColor: '#FF9526',
    secondaryColor: '#FFF3E0',
    accentColor: '#FF6E14',
    layers: {
      bottomColor: '#FF9526',
      prepLiquidColor: '#FF9526',
      prepFoamColor: '#FFF3E0',
    },
    toolType: 'juicer',
    fruitType: 'orange',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFE8C8',
      insideWallSlices: 'orange',
      floatingBits: 'citrus_pulp',
      rimStyle: 'sugar_frost',
      topGarnish: 'rosemary_citrus',
    },
    isSmoothie: false,
    usesShaker: true,
    keywords: [
      'nước cam tươi',
      'nuoc cam tuoi',
      'nước ép cam',
      'nuoc ep cam',
      'nước cam vắt',
      'nuoc cam vat',
      'nước cam',
      'nuoc cam',
      'nuoccam',
      'ép cam',
      'ep cam',
      'epcam',
      'cam ép',
      'cam ep',
      'camep',
      'cam tươi',
      'cam tuoi',
      'cam vắt',
      'cam vat',
      'cam đá',
      'cam da',
      'cam mật ong',
      'cam mat ong',
      'cam đường',
      'cam duong',
      'cam sữa',
      'cam sua',
      'orange juice',
      'orange',
    ],
  },
  {
    id: 'watermelon_juice',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🍉',
    nameEn: 'Watermelon Juice',
    nameVi: 'Ép Dưa Hấu',
    shortNameEn: 'Watermelon',
    shortNameVi: 'Ép dưa hấu',
    menuCommand: 'ép dưa hấu',
    botKeyword: 'ép dưa hấu',
    baseColor: '#FF5C6C',
    secondaryColor: '#FFE5E8',
    accentColor: '#D93B4E',
    layers: {
      bottomColor: '#FF5C6C',
      prepLiquidColor: '#FF5C6C',
      prepFoamColor: '#FFE5E8',
    },
    toolType: 'juicer',
    fruitType: 'watermelon',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFD6DF',
      // Watermelon only: no lime wedges or mint leaves (green bits read as leaves floating in the juice)
      insideWallSlices: 'none',
      floatingBits: 'watermelon_seeds',
      rimStyle: 'none',
      topGarnish: 'watermelon_skewer',
    },
    isSmoothie: false,
    usesShaker: true,
    keywords: [
      'nước ép dưa hấu',
      'nuoc ep dua hau',
      'nước dưa hấu',
      'nuoc dua hau',
      'sinh tố dưa hấu',
      'sinh to dua hau',
      'st dưa hấu',
      'st dua hau',
      'ép dưa hấu',
      'ep dua hau',
      'epduahau',
      'dưa hấu',
      'dua hau',
      'duahau',
      'watermelon juice',
      'watermelon',
    ],
  },
  {
    id: 'avocado_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🥑',
    nameEn: 'Avocado Smoothie',
    nameVi: 'Sinh Tố Bơ',
    shortNameEn: 'Avocado',
    shortNameVi: 'Sinh tố bơ',
    menuCommand: 'sinh tố bơ',
    botKeyword: 'sinh tố bơ',
    baseColor: '#98C964',
    secondaryColor: '#ECF7DF',
    accentColor: '#679938',
    layers: {
      bottomColor: '#98C964',
      foamColor: '#ECF7DF',
      prepLiquidColor: '#98C964',
      prepFoamColor: '#ECF7DF',
    },
    toolType: 'juicer',
    fruitType: 'avocado',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố bơ',
      'sinh to bo',
      'sinhtobo',
      'bơ sữa',
      'bo sua',
      'bơ dầm',
      'bo dam',
      'st bơ',
      'st bo',
      'stbo',
      'avocado smoothie',
      'avocado',
    ],
  },
  {
    id: 'strawberry_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🍓',
    nameEn: 'Strawberry Smoothie',
    nameVi: 'Sinh Tố Dâu',
    shortNameEn: 'Strawberry',
    shortNameVi: 'Sinh tố dâu',
    menuCommand: 'sinh tố dâu',
    botKeyword: 'sinh tố dâu',
    baseColor: '#F48CA3',
    secondaryColor: '#FFEBF0',
    accentColor: '#D95775',
    layers: {
      bottomColor: '#F48CA3',
      foamColor: '#FFEBF0',
      prepLiquidColor: '#F48CA3',
      prepFoamColor: '#FFEBF0',
    },
    toolType: 'juicer',
    fruitType: 'berry',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố dâu tây',
      'sinh to dau tay',
      'sinh tố dâu',
      'sinh to dau',
      'sinhtodau',
      'dâu sữa',
      'dau sua',
      'dâu dầm',
      'dau dam',
      'st dâu tây',
      'st dau tay',
      'st dâu',
      'st dau',
      'stdau',
      'strawberry smoothie',
    ],
  },
  {
    id: 'mango_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🥭',
    nameEn: 'Mango Smoothie',
    nameVi: 'Sinh Tố Xoài',
    shortNameEn: 'Mango',
    shortNameVi: 'Sinh tố xoài',
    menuCommand: 'sinh tố xoài',
    botKeyword: 'sinh tố xoài',
    baseColor: '#FFB838',
    secondaryColor: '#FFF5D6',
    accentColor: '#E58A14',
    layers: {
      bottomColor: '#FFB838',
      foamColor: '#FFF5D6',
      prepLiquidColor: '#FFB838',
      prepFoamColor: '#FFF5D6',
    },
    toolType: 'juicer',
    fruitType: 'mango',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố xoài',
      'sinh to xoai',
      'sinhtoxoai',
      'xoài sữa',
      'xoai sua',
      'xoài dầm',
      'xoai dam',
      'nước ép xoài',
      'nuoc ep xoai',
      'nước xoài',
      'nuoc xoai',
      'ép xoài',
      'ep xoai',
      'xoài đá',
      'xoai da',
      'st xoài',
      'st xoai',
      'stxoai',
      'mango smoothie',
      'mango',
    ],
  },
  {
    id: 'custard_apple_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🍈',
    nameEn: 'Soursop Smoothie',
    nameVi: 'Sinh Tố Mãng Cầu',
    shortNameEn: 'Soursop',
    shortNameVi: 'Sinh tố mãng cầu',
    menuCommand: 'sinh tố mãng cầu',
    botKeyword: 'sinh tố mãng cầu',
    baseColor: '#F4EEDC',
    secondaryColor: '#FFFDF4',
    accentColor: '#B9A877',
    layers: {
      bottomColor: '#F4EEDC',
      foamColor: '#FFFDF4',
      prepLiquidColor: '#F4EEDC',
      prepFoamColor: '#FFFDF4',
    },
    toolType: 'juicer',
    fruitType: 'custard_apple',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố mãng cầu xiêm',
      'sinh to mang cau xiem',
      'sinh tố mãng cầu',
      'sinh to mang cau',
      'st mãng cầu',
      'st mang cau',
      'stmangcau',
      'mãng cầu xay',
      'mang cau xay',
      'mãng cầu',
      'mang cau',
      'soursop smoothie',
    ],
  },
  {
    id: 'blueberry_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🫐',
    nameEn: 'Blueberry Smoothie',
    nameVi: 'Sinh Tố Việt Quất',
    shortNameEn: 'Blueberry',
    shortNameVi: 'Sinh tố việt quất',
    menuCommand: 'sinh tố việt quất',
    botKeyword: 'sinh tố việt quất',
    baseColor: '#8B7AE8',
    secondaryColor: '#EFEAFF',
    accentColor: '#5240B8',
    layers: {
      bottomColor: '#8B7AE8',
      foamColor: '#EFEAFF',
      prepLiquidColor: '#8B7AE8',
      prepFoamColor: '#EFEAFF',
    },
    toolType: 'juicer',
    fruitType: 'blueberry',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố việt quất',
      'sinh to viet quat',
      'st việt quất',
      'st viet quat',
      'stvietquat',
      'việt quất xay',
      'viet quat xay',
      'việt quất sữa',
      'viet quat sua',
      'blueberry smoothie',
      'blueberry shake',
    ],
  },
  {
    id: 'sapodilla_smoothie',
    category: 'smoothie',
    recipeType: 'juice_smoothie',
    icon: '🟤',
    nameEn: 'Sapodilla Smoothie',
    nameVi: 'Sinh Tố Sapoche',
    shortNameEn: 'Sapodilla',
    shortNameVi: 'Sinh tố sapoche',
    menuCommand: 'sinh tố sapoche',
    botKeyword: 'sinh tố sapoche',
    baseColor: '#D6A877',
    secondaryColor: '#FBEBD8',
    accentColor: '#9C6A3E',
    layers: {
      bottomColor: '#D6A877',
      foamColor: '#FBEBD8',
      prepLiquidColor: '#D6A877',
      prepFoamColor: '#FBEBD8',
    },
    toolType: 'juicer',
    fruitType: 'sapodilla',
    hasFruitGarnish: true,
    hasCreamCap: true,
    isSmoothie: true,
    keywords: [
      'sinh tố sapoche',
      'sinh to sapoche',
      'sinh tố hồng xiêm',
      'sinh to hong xiem',
      'st sapoche',
      'st sapo',
      'st hồng xiêm',
      'st hong xiem',
      'sapoche',
      'sapo',
      'hồng xiêm',
      'hong xiem',
      'sapodilla smoothie',
      'sapodilla',
    ],
  },
  {
    id: 'guava_juice',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🍐',
    nameEn: 'Pink Guava Juice',
    nameVi: 'Ép Ổi',
    shortNameEn: 'Guava Juice',
    shortNameVi: 'Ép ổi',
    menuCommand: 'ép ổi',
    botKeyword: 'ép ổi',
    baseColor: '#F9A8B8',
    secondaryColor: '#FCE0E6',
    accentColor: '#E05B7A',
    layers: {
      bottomColor: '#F9A8B8',
      prepLiquidColor: '#F9A8B8',
      prepFoamColor: '#FCE0E6',
    },
    toolType: 'juicer',
    fruitType: 'guava',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFE4EC',
      insideWallSlices: 'none',
      floatingBits: 'chia_seeds',
      rimStyle: 'chili_salt',
      topGarnish: 'chili_skewer_mint',
    },
    usesShaker: true,
    keywords: [
      'nước ép ổi hồng',
      'nuoc ep oi hong',
      'nước ép ổi',
      'nuoc ep oi',
      'nước ổi hồng',
      'nuoc oi hong',
      'nước ổi',
      'nuoc oi',
      'ép ổi hồng',
      'ep oi hong',
      'ép ổi',
      'ep oi',
      'epoi',
      'ổi ép',
      'oi ep',
      'oiep',
      'sinh tố ổi',
      'sinh to oi',
      'st ổi',
      'st oi',
      'ổi hồng',
      'oi hong',
      'guava juice',
      'pink guava',
    ],
  },
  {
    id: 'pineapple_juice',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🍍',
    nameEn: 'Pineapple Juice',
    nameVi: 'Ép Thơm',
    shortNameEn: 'Pineapple',
    shortNameVi: 'Ép thơm',
    menuCommand: 'ép thơm',
    botKeyword: 'ép thơm',
    baseColor: '#FFD94A',
    secondaryColor: '#FFF7CF',
    accentColor: '#E5A912',
    layers: {
      bottomColor: '#FFD94A',
      prepLiquidColor: '#FFD94A',
      prepFoamColor: '#FFF7CF',
    },
    toolType: 'juicer',
    fruitType: 'pineapple',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFF7C2',
      insideWallSlices: 'pineapple',
      floatingBits: 'citrus_pulp',
      rimStyle: 'none',
      topGarnish: 'pineapple_leaves',
    },
    isSmoothie: false,
    usesShaker: true,
    keywords: [
      'nước ép thơm',
      'nuoc ep thom',
      'nước thơm',
      'nuoc thom',
      'ép thơm',
      'ep thom',
      'epthom',
      'thơm ép',
      'thom ep',
      'nước ép khóm',
      'nuoc ep khom',
      'ép khóm',
      'ep khom',
      'nước ép dứa',
      'nuoc ep dua',
      'ép dứa',
      'pineapple juice',
      'pineapple',
    ],
  },
  {
    id: 'apple_juice',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🍎',
    nameEn: 'Apple Juice',
    nameVi: 'Ép Táo',
    shortNameEn: 'Apple Juice',
    shortNameVi: 'Ép táo',
    menuCommand: 'ép táo',
    botKeyword: 'ép táo',
    baseColor: '#EFC96B',
    secondaryColor: '#FFF6DA',
    accentColor: '#C98F1E',
    layers: {
      bottomColor: '#EFC96B',
      prepLiquidColor: '#EFC96B',
      prepFoamColor: '#FFF6DA',
    },
    toolType: 'juicer',
    fruitType: 'apple',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFF8DB',
      insideWallSlices: 'none',
      floatingBits: 'mint_bits',
      rimStyle: 'sugar_frost',
      topGarnish: 'apple_fan_mint',
    },
    isSmoothie: false,
    usesShaker: true,
    keywords: [
      'nước ép táo',
      'nuoc ep tao',
      'nước táo',
      'nuoc tao',
      'ép táo',
      'ep tao',
      'eptao',
      'táo ép',
      'tao ep',
      'apple juice',
    ],
  },
  {
    id: 'carrot_juice',
    category: 'juice',
    recipeType: 'juice_smoothie',
    icon: '🥕',
    nameEn: 'Carrot Juice',
    nameVi: 'Ép Cà Rốt',
    shortNameEn: 'Carrot Juice',
    shortNameVi: 'Ép cà rốt',
    menuCommand: 'ép cà rốt',
    botKeyword: 'ép cà rốt',
    baseColor: '#FF8C3A',
    secondaryColor: '#FFE9D6',
    accentColor: '#E0661A',
    layers: {
      bottomColor: '#FF8C3A',
      prepLiquidColor: '#FF8C3A',
      prepFoamColor: '#FFE9D6',
    },
    toolType: 'juicer',
    fruitType: 'carrot',
    hasFruitGarnish: true,
    decorStyle: {
      foamColor: '#FFE5C4',
      insideWallSlices: 'orange',
      floatingBits: 'citrus_pulp',
      rimStyle: 'none',
      topGarnish: 'carrot_curl_mint',
    },
    isSmoothie: false,
    usesShaker: true,
    keywords: [
      'nước ép cà rốt',
      'nuoc ep ca rot',
      'nước cà rốt',
      'nuoc ca rot',
      'ép cà rốt',
      'ep ca rot',
      'ep carot',
      'cà rốt ép',
      'ca rot ep',
      'cà rốt',
      'ca rot',
      'carot',
      'carrot juice',
      'carrot',
    ],
  },
] as const;

export const RECIPE_MAP: Record<RecipeId, DrinkRecipe> = RECIPE_LIST.reduce(
  (acc, recipe) => {
    acc[recipe.id] = recipe;
    return acc;
  },
  {} as Record<RecipeId, DrinkRecipe>
);

/** Active customer-facing menu (36 drinks: 6 categories × 6) */
export const MENU_RECIPE_LIST: readonly DrinkRecipe[] = RECIPE_LIST.filter(
  (recipe) => !recipe.hiddenFromMenu
);

export function getRecipesByCategory(category: DrinkCategoryId): readonly DrinkRecipe[] {
  return MENU_RECIPE_LIST.filter((recipe) => recipe.category === category);
}

/** Curated 3 featured drink suggestions shown in the Waiting Lobby CTA for each MENU category tab. */
export const CATEGORY_SUGGESTED_RECIPES: Readonly<
  Record<DrinkCategoryId, readonly [RecipeId, RecipeId, RecipeId]>
> = {
  coffee: ['coffee_milk', 'coffee_salt', 'bac_xiu'],
  milktea: ['matcha', 'thai_tea', 'brown_sugar_milk'],
  fruit_tea: ['peach_tea', 'strawberry_tea', 'lychee_tea'],
  soda: ['passion_soda', 'berry_soda', 'mint_soda'],
  smoothie: ['avocado_smoothie', 'mango_smoothie', 'strawberry_smoothie'],
  juice: ['blue_citrus', 'watermelon_juice', 'guava_juice'],
};

export function getSuggestedRecipeIdsForCategory(
  category: DrinkCategoryId
): readonly [RecipeId, RecipeId, RecipeId] {
  return CATEGORY_SUGGESTED_RECIPES[category] ?? CATEGORY_SUGGESTED_RECIPES.coffee;
}

/** Formats the top-bar quick order hint using the first 2 drinks of the active MENU category tab. */
export function formatCategoryTopBarHint(
  category: DrinkCategoryId,
  language: Language
): string {
  const recipes = getRecipesByCategory(category);
  const first = recipes[0];
  const second = recipes[1];
  if (!first || !second) {
    return language === 'EN'
      ? 'Type matcha / peach tea...'
      : 'Gõ matcha / trà đào...';
  }
  if (language === 'EN') {
    return `Type ${first.shortNameEn.toLowerCase()} / ${second.shortNameEn.toLowerCase()}...`;
  }
  return `Gõ ${first.menuCommand} / ${second.menuCommand}...`;
}

/** Recipes whose sweetness comes from the counter sugar button (15–20% of the brew). */
export function recipeUsesSugarButton(recipe: DrinkRecipe): boolean {
  const pipeline = recipe.recipeType;
  return (
    pipeline !== 'matcha' &&
    pipeline !== 'cacao' &&
    recipe.id !== 'coconut_coffee' &&
    recipe.id !== 'strawberry_milk_tea' &&
    // Condensed milk already sweetens cà phê sữa: no sugar step
    !recipe.milkFirstWhisk &&
    !recipe.hasTigerStripe
  );
}

export type BrewPhaseAction =
  | 'dispense'
  | 'tool_prep'
  | 'add_ice'
  | 'pour_mix'
  | 'topping'
  | 'seal';

export interface BrewStepInfo {
  step: BrewStageNumber;
  action: BrewPhaseAction;
  minProgress: number;
  maxProgress: number;
  labelVi: string;
  labelEn: string;
  shortVi: string;
  shortEn: string;
}

const PIPELINE_BREW_PHASES: Record<RecipePipelineType, readonly BrewStepInfo[]> = {
  matcha: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Lấy cốc, lấy Matcha trên kệ & sữa',
      labelEn: 'Cup, shelf matcha & oat milk',
      shortVi: 'Lấy Matcha',
      shortEn: 'Prep Matcha',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Đánh tơi Matcha tạo bọt mịn',
      labelEn: 'Whisking & frothing matcha',
      shortVi: 'Đánh tơi',
      shortEn: 'Frothing',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót sữa Oatside & Matcha vào ly',
      labelEn: 'Pouring milk & matcha layers',
      shortVi: 'Rót vào ly',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  milktea_boba: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Lấy cốc, hứng trà & bấm đường',
      labelEn: 'Cup, tea urn & sugar button',
      shortVi: 'Hứng trà',
      shortEn: 'Dispense',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Lắc trà sữa bằng máy lắc đôi',
      labelEn: 'Shaking in shaker machine',
      shortVi: 'Máy lắc',
      shortEn: 'Shaking',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Múc trân châu đen & bỏ đá vào ly',
      labelEn: 'Scooping boba & ice cubes',
      shortVi: 'Trân châu & đá',
      shortEn: 'Boba & Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót trà sữa & trân châu vào ly',
      labelEn: 'Pouring milk tea & boba',
      shortVi: 'Rót vào ly',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  fruit_tea: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Lấy cốc, hứng Trà Nền & bơm siro trái cây',
      labelEn: 'Cup, tea urn, fruit syrup & sugar',
      shortVi: 'Hứng trà nền',
      shortEn: 'Tea & Syrup',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Lắc đều trà trái cây mát lạnh',
      labelEn: 'Shaking fresh fruit tea',
      shortVi: 'Lắc trà',
      shortEn: 'Shaking',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót trà trái cây & gài lát trái cây',
      labelEn: 'Pouring fruit tea & fresh garnish',
      shortVi: 'Rót & trang trí',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  coffee: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Chiết xuất cà phê vào ca',
      labelEn: 'Extracting espresso to pitcher',
      shortVi: 'Chiết xuất',
      shortEn: 'Extract',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Đánh tơi bọt cà phê & kem béo',
      labelEn: 'Frothing coffee & cream',
      shortVi: 'Đánh tơi',
      shortEn: 'Frothing',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót cà phê chuẩn vị vào ly',
      labelEn: 'Pouring rich coffee into cup',
      shortVi: 'Rót cà phê',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  cacao: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Rót sữa tươi & pha bột cacao',
      labelEn: 'Pouring milk & cacao powder',
      shortVi: 'Pha cacao',
      shortEn: 'Mix Cacao',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Đánh bông cacao sệt mịn béo',
      labelEn: 'Whisking rich creamy cacao',
      shortVi: 'Đánh bông',
      shortEn: 'Frothing',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót cacao đậm vị & phủ kem sữa',
      labelEn: 'Pouring rich cacao & cream cap',
      shortVi: 'Rót cacao',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  soda: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Nhấn siro trái cây & hứng cốt vào ca',
      labelEn: 'Pumping fruit syrup to jug',
      shortVi: 'Nhấn siro',
      shortEn: 'Syrup',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 42,
      labelVi: 'Đánh hòa tan cốt trái cây tươi',
      labelEn: 'Mixing fresh fruit base',
      shortVi: 'Đánh đều',
      shortEn: 'Mixing',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 42,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót siro & soda sủi bọt vào ly',
      labelEn: 'Pouring syrup & sparkling soda',
      shortVi: 'Rót soda',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
  juice_smoothie: [
    {
      step: 1,
      action: 'dispense',
      minProgress: 0,
      maxProgress: 20,
      labelVi: 'Lấy trái cây từ tủ lạnh & cho vào máy ép',
      labelEn: 'Grabbing fresh fruit from fridge to juicer',
      shortVi: 'Lấy trái cây',
      shortEn: 'Fridge Fruit',
    },
    {
      step: 2,
      action: 'tool_prep',
      minProgress: 20,
      maxProgress: 48,
      labelVi: 'Ép trái cây tươi & lắc lạnh trong bình lắc',
      labelEn: 'Juicing fresh fruit & shaking cold',
      shortVi: 'Ép & lắc',
      shortEn: 'Juice & Shake',
    },
    {
      step: 3,
      action: 'add_ice',
      minProgress: 48,
      maxProgress: 56,
      labelVi: 'Bỏ đá viên vào ly',
      labelEn: 'Dropping ice cubes',
      shortVi: 'Bỏ đá',
      shortEn: 'Add Ice',
    },
    {
      step: 4,
      action: 'pour_mix',
      minProgress: 56,
      maxProgress: 84,
      labelVi: 'Rót nước trái cây tươi & gài lát trang trí',
      labelEn: 'Pouring fresh blend & garnish',
      shortVi: 'Rót vào ly',
      shortEn: 'Pouring',
    },
    {
      step: 5,
      action: 'seal',
      minProgress: 84,
      maxProgress: 101,
      labelVi: 'Đóng nắp & trả ly',
      labelEn: 'Sealing & serving',
      shortVi: 'Đóng nắp',
      shortEn: 'Sealing',
    },
  ],
};

const BROWN_SUGAR_BREW_PHASES: readonly BrewStepInfo[] = [
  {
    step: 1,
    action: 'dispense',
    minProgress: 0,
    maxProgress: 20,
    labelVi: 'Lấy cốc & rót sữa tươi lạnh',
    labelEn: 'Cup & chilled fresh milk prep',
    shortVi: 'Rót sữa tươi',
    shortEn: 'Fresh Milk',
  },
  {
    step: 2,
    action: 'tool_prep',
    minProgress: 20,
    maxProgress: 42,
    labelVi: 'Lắc lạnh sữa tươi mịn béo',
    labelEn: 'Chilling fresh milk in shaker',
    shortVi: 'Lắc sữa',
    shortEn: 'Chilling',
  },
  {
    step: 3,
    action: 'add_ice',
    minProgress: 42,
    maxProgress: 56,
    labelVi: 'Quét đường đen quanh ly, múc trân châu & bỏ đá',
    labelEn: 'Brown sugar rim swirl, boba & ice',
    shortVi: 'Viền đường đen',
    shortEn: 'Sugar Rim',
  },
  {
    step: 4,
    action: 'pour_mix',
    minProgress: 56,
    maxProgress: 84,
    labelVi: 'Rót sữa tươi lên vân đường đen & kem',
    labelEn: 'Pouring milk over brown sugar swirl',
    shortVi: 'Rót sữa tươi',
    shortEn: 'Pouring',
  },
  {
    step: 5,
    action: 'seal',
    minProgress: 84,
    maxProgress: 101,
    labelVi: 'Đóng nắp & trả ly',
    labelEn: 'Sealing & serving',
    shortVi: 'Đóng nắp',
    shortEn: 'Sealing',
  },
];

const SMOOTHIE_BREW_PHASES: readonly BrewStepInfo[] = [
  {
    step: 1,
    action: 'dispense',
    minProgress: 0,
    maxProgress: 20,
    labelVi: 'Lấy trái cây từ tủ lạnh & cho vào máy xay',
    labelEn: 'Grabbing fresh fruit from fridge to blender',
    shortVi: 'Lấy trái cây',
    shortEn: 'Fridge Fruit',
  },
  {
    step: 2,
    action: 'tool_prep',
    minProgress: 20,
    maxProgress: 42,
    labelVi: 'Xay nhuyễn sinh tố mịn béo bằng máy',
    labelEn: 'Blending creamy fruit smoothie',
    shortVi: 'Máy xay',
    shortEn: 'Blending',
  },
  {
    step: 3,
    action: 'add_ice',
    minProgress: 42,
    maxProgress: 56,
    labelVi: 'Làm mát & chuẩn bị ly sinh tố',
    labelEn: 'Chilling smoothie glass',
    shortVi: 'Chuẩn bị ly',
    shortEn: 'Prep Glass',
  },
  {
    step: 4,
    action: 'pour_mix',
    minProgress: 56,
    maxProgress: 84,
    labelVi: 'Rót sinh tố sánh mịn & gài lát trái cây',
    labelEn: 'Pouring smoothie & fresh garnish',
    shortVi: 'Rót sinh tố',
    shortEn: 'Pouring',
  },
  {
    step: 5,
    action: 'seal',
    minProgress: 84,
    maxProgress: 101,
    labelVi: 'Đóng nắp & trả ly',
    labelEn: 'Sealing & serving',
    shortVi: 'Đóng nắp',
    shortEn: 'Sealing',
  },
];

/**
 * Cà phê sữa: condensed milk into the cup while the espresso extracts -> pour the coffee on top ->
 * whisk it even in the cup -> ice last -> lid. Seal stays at 84% like every other drink.
 */
const MILK_FIRST_WHISK_BREW_PHASES: readonly BrewStepInfo[] = [
  {
    step: 1,
    action: 'dispense',
    minProgress: 0,
    maxProgress: 20,
    labelVi: 'Chiết xuất cà phê & rót sữa đặc vào ly',
    labelEn: 'Brewing espresso & adding condensed milk',
    shortVi: 'Sữa & cà phê',
    shortEn: 'Milk & Coffee',
  },
  {
    step: 2,
    action: 'pour_mix',
    minProgress: 20,
    maxProgress: 40,
    labelVi: 'Rót cà phê lên lớp sữa đặc',
    labelEn: 'Pouring coffee over the milk',
    shortVi: 'Rót cà phê',
    shortEn: 'Pour Coffee',
  },
  {
    step: 3,
    action: 'tool_prep',
    minProgress: 40,
    maxProgress: 62,
    labelVi: 'Đánh tơi cho sữa & cà phê hòa đều',
    labelEn: 'Whisking milk & coffee smooth',
    shortVi: 'Đánh tơi',
    shortEn: 'Whisking',
  },
  {
    step: 4,
    action: 'add_ice',
    minProgress: 62,
    maxProgress: 84,
    labelVi: 'Bỏ đá viên vào ly',
    labelEn: 'Dropping ice cubes',
    shortVi: 'Bỏ đá',
    shortEn: 'Add Ice',
  },
  {
    step: 5,
    action: 'seal',
    minProgress: 84,
    maxProgress: 101,
    labelVi: 'Đóng nắp & trả ly',
    labelEn: 'Sealing & serving',
    shortVi: 'Đóng nắp',
    shortEn: 'Sealing',
  },
];

const COCONUT_COFFEE_BREW_PHASES: readonly BrewStepInfo[] = [
  {
    step: 1,
    action: 'dispense',
    minProgress: 0,
    maxProgress: 20,
    labelVi: 'Lấy cốt dừa từ tủ lạnh & đá viên vào máy lắc',
    labelEn: 'Grabbing coconut cream & ice for shaker',
    shortVi: 'Cốt dừa & đá',
    shortEn: 'Coconut & Ice',
  },
  {
    step: 2,
    action: 'tool_prep',
    minProgress: 20,
    maxProgress: 42,
    labelVi: 'Đánh bông cốt dừa trắng kem bằng máy lắc',
    labelEn: 'Whipping creamy coconut foam',
    shortVi: 'Đánh cốt dừa',
    shortEn: 'Whip Coconut',
  },
  {
    step: 3,
    action: 'add_ice',
    minProgress: 42,
    maxProgress: 56,
    labelVi: 'Chiết xuất shot cà phê espresso nâu đậm',
    labelEn: 'Pulling rich espresso shot',
    shortVi: 'Chiết xuất cafe',
    shortEn: 'Espresso',
  },
  {
    step: 4,
    action: 'pour_mix',
    minProgress: 56,
    maxProgress: 84,
    labelVi: 'Rót cốt dừa đáy ly & rót tầng cà phê lên trên',
    labelEn: 'Layering coconut cream & espresso',
    shortVi: 'Rót 2 tầng',
    shortEn: 'Layering',
  },
  {
    step: 5,
    action: 'seal',
    minProgress: 84,
    maxProgress: 101,
    labelVi: 'Đóng nắp & trả ly',
    labelEn: 'Sealing & serving',
    shortVi: 'Đóng nắp',
    shortEn: 'Sealing',
  },
];

export const RECIPE_BREW_PHASES: Record<RecipeId, readonly BrewStepInfo[]> = RECIPE_LIST.reduce(
  (acc, recipe) => {
    if (recipe.id === 'coconut_coffee') {
      acc[recipe.id] = COCONUT_COFFEE_BREW_PHASES;
    } else if (recipe.milkFirstWhisk) {
      acc[recipe.id] = MILK_FIRST_WHISK_BREW_PHASES;
    } else if (recipe.hasTigerStripe) {
      acc[recipe.id] = BROWN_SUGAR_BREW_PHASES;
    } else if (recipe.isSmoothie) {
      acc[recipe.id] = SMOOTHIE_BREW_PHASES;
    } else {
      acc[recipe.id] = PIPELINE_BREW_PHASES[recipe.recipeType];
    }
    return acc;
  },
  {} as Record<RecipeId, readonly BrewStepInfo[]>
);

export function getBrewStep(
  progress: number,
  recipeId: RecipeId = 'matcha'
): BrewStepInfo {
  const phases = RECIPE_BREW_PHASES[recipeId] ?? RECIPE_BREW_PHASES.matcha;
  const clamped = Math.max(0, Math.min(100, progress));
  for (const phase of phases) {
    if (clamped >= phase.minProgress && clamped < phase.maxProgress) {
      return phase;
    }
  }
  return phases[phases.length - 1];
}

export function isColdOnlyRecipe(recipeId: RecipeId): boolean {
  const recipe = RECIPE_MAP[recipeId];
  return recipe.recipeType === 'soda' || recipe.recipeType === 'juice_smoothie';
}

export function isHotDrinkOrder(
  drink: Pick<ActiveDrink, 'recipeId' | 'iceLevel' | 'isHot' | 'isSeparateIce'> | null
): boolean {
  if (!drink) return false;
  if (drink.isSeparateIce || isColdOnlyRecipe(drink.recipeId)) {
    return false;
  }
  const recipe = RECIPE_MAP[drink.recipeId];
  return Boolean(drink.isHot || (recipe?.hasSteam && drink.iceLevel === 'NONE'));
}

/** Does this order go through the shaker machine? (Shaken-when-cold recipes only when served cold.) */
export function drinkUsesShaker(
  drink: Pick<ActiveDrink, 'recipeId' | 'iceLevel' | 'isHot' | 'isSeparateIce'>
): boolean {
  const recipe = RECIPE_MAP[drink.recipeId];
  if (recipe.usesShaker) return true;
  return Boolean(recipe.shakesWhenCold) && !isHotDrinkOrder(drink);
}

export interface ShakerLoadWindow {
  readonly START: number;
  readonly POUR_END: number;
  readonly ICE_END: number;
  readonly LID_END: number;
  readonly START_END: number;
}

/**
 * Loading the shaker at the start of step 2 (progress %): pour the prep jug into the open shaker, scoop ice in,
 * put the lid on, then press the machine's start button; the machine shakes from START_END to the end of step 2.
 */
export const SHAKER_LOAD_PROGRESS: ShakerLoadWindow = {
  START: 20,
  POUR_END: 24.5,
  ICE_END: 27,
  LID_END: 28.5,
  START_END: 30,
} as const;
/** Fruit teas: clear tea+syrup pour into shaker, ice, lid, start, then shake until 42% (fruit slice decorates after pouring). */
export const FRUIT_TEA_SHAKER_LOAD_PROGRESS: ShakerLoadWindow = {
  START: 20,
  POUR_END: 26,
  ICE_END: 29.5,
  LID_END: 31.2,
  START_END: 33,
} as const;
/** Fresh juices: extract in juicer (20..31%), then pour juice + ice into shaker (31..40.5%) and shake (40.5..48%). */
export const JUICE_SHAKER_LOAD_PROGRESS: ShakerLoadWindow = {
  START: 31,
  POUR_END: 35.5,
  ICE_END: 38,
  LID_END: 39.2,
  START_END: 40.5,
} as const;
/** Coconut coffee fills its shaker with coconut cream and ice in step 1, so step 2 only closes and starts it. */
const COCONUT_SHAKER_LOAD_PROGRESS: ShakerLoadWindow = {
  START: 20,
  POUR_END: 20,
  ICE_END: 20,
  LID_END: 22,
  START_END: 23.5,
} as const;
/** Coconut coffee: ice (11.5..15.5%) then coconut cream (15.5..20%) go into the open shaker in step 1. */
export const COCONUT_SHAKER_FILL_START_PROGRESS = 11.5;

export type ShakerLoadBeat = 'pour' | 'ice' | 'lid' | 'start';

/** True for the 6 fresh-juice recipes (extract in juicer first, then load & shake in the shaker machine). */
export function isJuiceShakenRecipe(recipeId: RecipeId): boolean {
  const recipe = RECIPE_MAP[recipeId];
  return recipe.category === 'juice' && Boolean(recipe.usesShaker);
}

/** True during the juicer-extraction half (20..31%) of a shaken fresh-juice order. */
export function isJuiceJuicingSubstep(drink: ActiveDrink | null): boolean {
  if (!drink || drink.phase !== 'BREWING') return false;
  if (!isJuiceShakenRecipe(drink.recipeId)) return false;
  return drink.progress >= 20 && drink.progress < JUICE_SHAKER_LOAD_PROGRESS.START;
}

function resolveShakerLoadWindow(recipeId: RecipeId): ShakerLoadWindow {
  if (recipeId === 'coconut_coffee') return COCONUT_SHAKER_LOAD_PROGRESS;
  if (isJuiceShakenRecipe(recipeId)) return JUICE_SHAKER_LOAD_PROGRESS;
  if (RECIPE_MAP[recipeId].recipeType === 'fruit_tea') return FRUIT_TEA_SHAKER_LOAD_PROGRESS;
  return SHAKER_LOAD_PROGRESS;
}

/** Progress where the barista starts loading the shaker for this recipe. */
export function resolveShakerLoadStartProgress(recipeId: RecipeId): number {
  return resolveShakerLoadWindow(recipeId).START;
}

/** Progress where the shaker machine starts shaking this order. */
export function resolveShakerMachineStartProgress(recipeId: RecipeId): number {
  return resolveShakerLoadWindow(recipeId).START_END;
}

/** No-ice orders skip the ice beat: the pour stretches over it. */
function resolveShakerPourEnd(drink: ActiveDrink): number {
  const w = resolveShakerLoadWindow(drink.recipeId);
  return drink.iceLevel === 'NONE' ? w.ICE_END : w.POUR_END;
}

/** Current shaker-loading beat of a brewing order, or null outside the loading window. */
export function resolveShakerLoadBeat(drink: ActiveDrink): ShakerLoadBeat | null {
  if (drink.phase !== 'BREWING' || !drinkUsesShaker(drink)) return null;
  const w = resolveShakerLoadWindow(drink.recipeId);
  const p = drink.progress;
  if (p < w.START || p >= w.START_END) return null;
  if (p < resolveShakerPourEnd(drink)) return 'pour';
  if (p < w.ICE_END) return 'ice';
  if (p < w.LID_END) return 'lid';
  return 'start';
}

/** 0..1 through the given loading beat. */
export function resolveShakerLoadBeatT(drink: ActiveDrink, beat: ShakerLoadBeat): number {
  const w = resolveShakerLoadWindow(drink.recipeId);
  const pourEnd = resolveShakerPourEnd(drink);
  let start: number = w.START;
  let end: number = pourEnd;
  if (beat === 'ice') {
    start = pourEnd;
    end = w.ICE_END;
  } else if (beat === 'lid') {
    start = w.ICE_END;
    end = w.LID_END;
  } else if (beat === 'start') {
    start = w.LID_END;
    end = w.START_END;
  }
  return Math.max(0, Math.min(1, (drink.progress - start) / Math.max(0.01, end - start)));
}

function resolveNoIceStepShort(drink: ActiveDrink, language: Language): string {
  const recipe = RECIPE_MAP[drink.recipeId];
  if (isHotDrinkOrder(drink)) {
    return language === 'EN' ? 'Warm Cup' : 'Ủ ấm ly';
  }
  if (recipe?.hasTigerStripe) {
    return language === 'EN' ? 'Sugar & Boba' : 'Đường & TC';
  }
  if (recipe?.hasBoba) {
    return language === 'EN' ? 'Scoop Boba' : 'Múc trân châu';
  }
  return language === 'EN' ? 'Prep Cup' : 'Chuẩn bị ly';
}

export interface BrewBadgeDisplay {
  pct: number;
  step: BrewStageNumber;
  stepShort: string;
  pillText: string;
}

/**
 * Single deterministic formatter shared by both HÀNG CHỜ PHA UI and under-cup canvas pill.
 */
export function formatBrewStepBadge(
  drink: ActiveDrink,
  language: Language,
  readyLabel: string
): BrewBadgeDisplay {
  const pct = Math.max(0, Math.min(100, Math.floor(drink.progress)));
  const stepInfo = getBrewStep(pct, drink.recipeId);
  let stepShort = language === 'EN' ? stepInfo.shortEn : stepInfo.shortVi;
  if (stepInfo.action === 'add_ice' && drink.iceLevel === 'NONE') {
    stepShort = resolveNoIceStepShort(drink, language);
  }
  if (stepInfo.action === 'tool_prep' && drinkUsesShaker(drink)) {
    if (isJuiceJuicingSubstep(drink)) {
      stepShort = language === 'EN' ? 'Juicing' : 'Ép trái cây';
    } else if (resolveShakerLoadBeat(drink)) {
      stepShort = language === 'EN' ? 'Fill Shaker' : 'Vào bình lắc';
    } else if (isJuiceShakenRecipe(drink.recipeId) || !RECIPE_MAP[drink.recipeId].usesShaker) {
      stepShort = language === 'EN' ? 'Shaking' : 'Lắc lạnh';
    }
  }

  let pillText = `[P${stepInfo.step}] ${stepShort} ${pct}%`;
  if (drink.phase === 'SHOWCASE') {
    pillText = `✨ ${readyLabel}`;
  }

  return {
    pct,
    step: stepInfo.step,
    stepShort,
    pillText,
  };
}

export const ORDER_TRIGGER_KEYWORDS: readonly string[] = [
  'order',
  'dat mon',
  'đặt món',
  'dat nuoc',
  'đặt nước',
  'dat ly',
  'đặt ly',
  'cho 1 ly',
  'cho mot ly',
  'cho một ly',
  'cho 1 coc',
  'cho 1 cốc',
  'cho ly nuoc',
  'cho ly nước',
  'cho 1 mon',
  'cho 1 món',
  'lam 1 ly',
  'làm 1 ly',
  'pha 1 ly',
  'pha cho',
  'uong gi cung duoc',
  'uống gì cũng được',
  'mon gi cung duoc',
  'món gì cũng được',
  'random',
  'ngau nhien',
  'ngẫu nhiên',
  'tuy shop',
  'tùy shop',
  'tuy quan',
  'tùy quán',
  'drink',
];

const LESS_SUGAR_KEYWORDS: readonly string[] = [
  'it duong',
  'ít đường',
  'duong it',
  'đường ít',
  'it ngot',
  'ít ngọt',
  'ngot it',
  'ngọt ít',
  'bot duong',
  'bớt đường',
  'bot ngot',
  'bớt ngọt',
  'giam duong',
  'giảm đường',
  'giam ngot',
  'giảm ngọt',
  'less sugar',
  'khong duong',
  'không đường',
  'khong ngot',
  'không ngọt',
  'k duong',
  'ko duong',
  'kg duong',
  'k ngot',
  'ko ngot',
  'kg ngot',
  '0 duong',
  '0% duong',
  '0 ngot',
  '0% ngot',
  '30 duong',
  '30% duong',
  '50 duong',
  '50% duong',
  '70 duong',
  '70% duong',
  ...ENGLISH_MODIFIER_ALIASES.LESS_SUGAR,
];
const SWEET_SUGAR_KEYWORDS: readonly string[] = [
  'nhieu duong',
  'nhiều đường',
  'them duong',
  'thêm đường',
  '100 duong',
  '100% duong',
  'ngot',
  'ngọt',
  'extra sweet',
  ...ENGLISH_MODIFIER_ALIASES.SWEET_SUGAR,
];
const EXTRA_ICE_KEYWORDS: readonly string[] = [
  'nhieu da',
  'nhiều đá',
  'them da',
  'thêm đá',
  '100 da',
  '100% da',
  'extra ice',
  'full da',
  'full đá',
  ...ENGLISH_MODIFIER_ALIASES.EXTRA_ICE,
];
const LESS_ICE_KEYWORDS: readonly string[] = [
  'it da',
  'ít đá',
  'da it',
  'đá ít',
  'bot da',
  'bớt đá',
  'giam da',
  'giảm đá',
  '50 da',
  '50% da',
  '30 da',
  '30% da',
  'less ice',
  ...ENGLISH_MODIFIER_ALIASES.LESS_ICE,
];
const NO_ICE_KEYWORDS: readonly string[] = [
  'khong da',
  'không đá',
  'khong lay da',
  'không lấy đá',
  'ko lay da',
  'k lay da',
  'khong bo da',
  'không bỏ đá',
  'ko bo da',
  'k bo da',
  'k da',
  'ko da',
  'kg da',
  'no ice',
  '0 da',
  '0% da',
  ...ENGLISH_MODIFIER_ALIASES.NO_ICE,
];

const NORMAL_ICE_KEYWORDS: readonly string[] = [
  'da vua',
  'đá vừa',
  'da binh thuong',
  'đá bình thường',
  ...ENGLISH_MODIFIER_ALIASES.NORMAL_ICE,
];

const HOT_KEYWORDS: readonly string[] = [
  'nong',
  'nóng',
  'hot',
  'uong am',
  'uống ấm',
  'pha am',
  'pha ấm',
  'nuoc am',
  'nước ấm',
];

const SEPARATE_ICE_KEYWORDS: readonly string[] = [
  'da rieng',
  'đá riêng',
  'de da rieng',
  'để đá riêng',
  'cho da rieng',
  'cho đá riêng',
  'ly da rieng',
  'ly đá riêng',
  'bich da rieng',
  'bịch đá riêng',
  'mang ve',
  'mang về',
];

const EXTRA_BOLD_KEYWORDS: readonly string[] = [
  'dam dac',
  'đậm đặc',
  'dam vi',
  'đậm vị',
  'cho dam',
  'cho đậm',
  'pha dam',
  'pha đậm',
  'uong dam',
  'uống đậm',
  'dam cafe',
  'đậm cafe',
  'dam tra',
  'đậm trà',
  'nhieu cafe',
  'nhiều cafe',
  'nhieu cf',
  'nhiều cf',
  'them cafe',
  'thêm cafe',
  'them cf',
  'thêm cf',
  'extra shot',
  'double shot',
];

const EXTRA_CREAMY_KEYWORDS: readonly string[] = [
  'nhieu sua',
  'nhiều sữa',
  'beo ngay',
  'béo ngậy',
  'cho beo',
  'cho béo',
  'nhieu kem',
  'nhiều kem',
  'them sua',
  'thêm sữa',
  'them kem',
  'thêm kem',
  'extra milk',
  'extra cream',
];

const CHAT_SIZE_KEYWORDS: readonly string[] = [
  'size l',
  'size xl',
  'size lon',
  'size lớn',
  'ly to',
  'ly lon',
  'ly lớn',
  'ly bu',
  'ly bự',
  'size bu',
  'size bự',
  'khong lo',
  'khổng lồ',
  'size to',
  'ly khong lo',
  'ly khổng lồ',
  'big size',
  'large size',
];

const CHAT_TOPPING_KEYWORDS: readonly string[] = [
  'them tran chau',
  'thêm trân châu',
  'nhieu tran chau',
  'nhiều trân châu',
  'them thach',
  'thêm thạch',
  'nhieu thach',
  'nhiều thạch',
  'them topping',
  'thêm topping',
  'full topping',
  'them flan',
  'thêm flan',
  'them kem cheese',
  'thêm kem cheese',
  'extra topping',
  'extra boba',
];

const NORMAL_SUGAR_KEYWORDS: readonly string[] = [
  'ngot vua',
  'ngọt vừa',
  'vua duong',
  'vừa đường',
  'duong vua',
  'đường vừa',
  'vua uong',
  'vừa uống',
  'vua mieng',
  'vừa miệng',
  'normal sugar',
  ...ENGLISH_MODIFIER_ALIASES.NORMAL_SUGAR,
];

export function normalizeChatText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getRecipeLabel(
  recipeId: RecipeId,
  language: Language,
  short = false,
  isHot = false
): string {
  const recipe = RECIPE_MAP[recipeId];
  if (language === 'EN') {
    const label = short ? recipe.shortNameEn : recipe.nameEn;
    return isHot ? label.replace(/^iced\s+/i, '') : label;
  }
  const label = short ? recipe.shortNameVi : recipe.nameVi;
  return isHot ? label.replace(/\s+đá$/i, '') : label;
}

export function pickRandomRecipeId(): RecipeId {
  const index = Math.floor(Math.random() * MENU_RECIPE_LIST.length);
  return MENU_RECIPE_LIST[index].id;
}

const RECRUITMENT_CHAT_KEYWORDS: readonly string[] = [
  'ung tuyen',
  'ứng tuyển',
  'nop cv',
  'nộp cv',
  'nap cv',
  'nạp cv',
  'gui cv',
  'gửi cv',
  'cv',
  'nop ho so',
  'nộp hồ sơ',
  'nap ho so',
  'nạp hồ sơ',
  'tuyen nhan vien',
  'tuyển nhân viên',
  'tuyen nv',
  'tuyển nv',
  'tuyen pha che',
  'tuyển pha chế',
  'tuyen barista',
  'tuyển barista',
  'tuyen nguoi',
  'tuyển người',
  'tuyen phu',
  'tuyển phụ',
  'tuyen them',
  'tuyển thêm',
  'tuyen dung',
  'tuyển dụng',
  'xin lam',
  'xin làm',
  'xin viec',
  'xin việc',
  'xin phu',
  'xin phụ',
  'xin slot',
  'lam nhan vien',
  'làm nhân viên',
  'lam them',
  'làm thêm',
  'phu quan',
  'phụ quán',
  'ung vien',
  'ứng viên',
  'phong van',
  'phỏng vấn',
  'thu viec',
  'thử việc',
  'luong bao nhieu',
  'lương bao nhiêu',
  'tra luong',
  'trả lương',
  'tang luong',
  'tăng lương',
  'doi luong',
  'đòi lương',
  'thuong tet',
  'thưởng tết',
  'tet am no',
  'tết ấm no',
  'thuong nong',
  'thưởng nóng',
  'part time',
  'parttime',
  'full time',
  'hire me',
  'hiring',
  'apply',
  'resume',
  'submit cv',
  'barista job',
];

export interface ParsedDrinkOrderItem {
  recipeId: RecipeId;
  quantity: number;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  toppings: ToppingId[];
  flavorShot?: FlavorShotId;
  noBuiltInPearls?: boolean;
}

export interface ParsedDrinkChat {
  isOrderIntent: boolean;
  isRecruitmentChat?: boolean;
  items: ParsedDrinkOrderItem[];
  recipeId?: RecipeId;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
  toppings: ToppingId[];
  flavorShot?: FlavorShotId;
  noBuiltInPearls?: boolean;
  hasFlavorModifier: boolean;
}

const MAX_QUANTITY_PER_ITEM = 10;

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface CompiledDrinkKeyword {
  normKw: string;
  recipeId: RecipeId;
}

const COMPILED_DRINK_KEYWORDS: readonly CompiledDrinkKeyword[] = (() => {
  const entries: CompiledDrinkKeyword[] = [];
  const seen = new Set<string>();
  const addKeyword = (kw: string, recipeId: RecipeId) => {
    const normKw = normalizeChatText(kw);
    if (!normKw || seen.has(normKw)) return;
    seen.add(normKw);
    entries.push({ normKw, recipeId });
  };
  // Every Vietnamese keyword first, then the English aliases (englishAliases.ts): English never steals a word
  for (const recipe of MENU_RECIPE_LIST) {
    for (const kw of recipe.keywords) addKeyword(kw, recipe.id);
  }
  for (const recipe of MENU_RECIPE_LIST) {
    for (const kw of ENGLISH_DRINK_ALIASES[recipe.id] ?? []) addKeyword(kw, recipe.id);
  }
  entries.sort((a, b) => b.normKw.length - a.normKw.length);
  return entries;
})();

const KEYWORD_TO_RECIPE_MAP: ReadonlyMap<string, RecipeId> = new Map(
  COMPILED_DRINK_KEYWORDS.map((entry) => [entry.normKw, entry.recipeId])
);

const DRINK_ALTERNATION = COMPILED_DRINK_KEYWORDS.map((e) => escapeRegexLiteral(e.normKw)).join('|');
const DRINK_SCAN_REGEX = new RegExp(`(^|[^a-z])(${DRINK_ALTERNATION})(?=[^a-z]|$)`, 'g');
const SEGMENT_SPLIT_REGEX = new RegExp(
  `[,;+&/\\n]+|\\s+(?:va|voi|cung)\\s+|\\s+(?=\\d{1,2}\\s*(?:ly|coc|tach|chai|phan|suat|cai)?\\s*(?:${DRINK_ALTERNATION})(?:[^a-z]|$))`,
  'gi'
);
const LEADING_QTY_REGEX = /(?:^|[^a-z0-9])(\d{1,2})\s*(?:ly|coc|tach|chai|phan|suat|cai)?\s*$/;
const TRAILING_QTY_REGEX =
  /^\s*(?:(?:x|\*)\s*(\d{1,2})|(\d{1,2})\s*(?:ly|coc|tach|chai|phan|suat|cai))(?=[^a-z0-9]|$)/;
const BOLD_COFFEE_MODIFIER_REGEX =
  /(^|[^a-z])(?:(?:nhieu|dam)\s+(?:cafe|ca phe|cf)|extra\s+shot|double\s+shot)(?=[^a-z]|$)/gi;
const TRAILING_THEM_REGEX = /(?:^|[^a-z])them\s*$/;
const TRAILING_SOT_REGEX = /(?:^|[^a-z])sot\s*$/;
const COFFEE_SHOT_ALIAS_KEYWORDS = new Set(['cafe', 'ca phe', 'caphe', 'cf', 'coffee']);

interface SegmentModifiers {
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  isHot: boolean;
  isSeparateIce: boolean;
  isExtraBold: boolean;
  isExtraCreamy: boolean;
  hasChatSizeRequest: boolean;
  hasChatToppingRequest: boolean;
}

interface ScannedDrinkMatch {
  recipeId: RecipeId;
  matchedKw: string;
  kwStart: number;
  kwEnd: number;
  extraBoldFollowing: boolean;
}

function createEmptyModifiers(): SegmentModifiers {
  return {
    sugarLevel: undefined,
    iceLevel: undefined,
    isHot: false,
    isSeparateIce: false,
    isExtraBold: false,
    isExtraCreamy: false,
    hasChatSizeRequest: false,
    hasChatToppingRequest: false,
  };
}

function matchKeywordToken(normalized: string, rawLower: string, keyword: string): boolean {
  const cleanKw = normalizeChatText(keyword);
  const pattern = new RegExp(`(^|[^a-z])${escapeRegexLiteral(cleanKw)}([^a-z]|$)`, 'i');
  return pattern.test(normalized) || rawLower === keyword.toLowerCase();
}

function matchAnyKeyword(normalized: string, rawLower: string, keywords: readonly string[]): boolean {
  return keywords.some((kw) => matchKeywordToken(normalized, rawLower, kw));
}

function parseSegmentModifiers(segmentNorm: string): SegmentModifiers {
  let sugarLevel: SugarLevel | undefined;
  if (matchAnyKeyword(segmentNorm, segmentNorm, LESS_SUGAR_KEYWORDS)) {
    sugarLevel = 'LESS';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, SWEET_SUGAR_KEYWORDS)) {
    sugarLevel = 'SWEET';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NORMAL_SUGAR_KEYWORDS)) {
    sugarLevel = 'NORMAL';
  }

  let iceLevel: IceLevel | undefined;
  let isHot = false;

  let isSeparateIce = false;

  if (matchAnyKeyword(segmentNorm, segmentNorm, SEPARATE_ICE_KEYWORDS)) {
    iceLevel = 'NONE';
    isSeparateIce = true;
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, HOT_KEYWORDS)) {
    iceLevel = 'NONE';
    isHot = true;
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NO_ICE_KEYWORDS)) {
    iceLevel = 'NONE';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_ICE_KEYWORDS)) {
    iceLevel = 'EXTRA';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, LESS_ICE_KEYWORDS)) {
    iceLevel = 'LESS';
  } else if (matchAnyKeyword(segmentNorm, segmentNorm, NORMAL_ICE_KEYWORDS)) {
    iceLevel = 'NORMAL';
  }

  const isExtraBold = matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_BOLD_KEYWORDS);
  const isExtraCreamy = matchAnyKeyword(segmentNorm, segmentNorm, EXTRA_CREAMY_KEYWORDS);
  // Pending biến thể kích thích donate tăng size & topping theo yêu cầu
  const hasChatSizeRequest = false;
  const hasChatToppingRequest = false;

  return {
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    hasChatSizeRequest,
    hasChatToppingRequest,
  };
}

function mergeModifiersIntoTarget(
  target: Pick<
    ParsedDrinkOrderItem,
    'sugarLevel' | 'iceLevel' | 'isHot' | 'isSeparateIce' | 'isExtraBold' | 'isExtraCreamy'
  >,
  additions: SegmentModifiers
): void {
  if (!target.sugarLevel && additions.sugarLevel) {
    target.sugarLevel = additions.sugarLevel;
  }
  if (!target.iceLevel && additions.iceLevel) {
    target.iceLevel = additions.iceLevel;
  }
  if (!target.isHot && additions.isHot) {
    target.isHot = true;
    target.isSeparateIce = false;
    target.iceLevel = 'NONE';
  }
  if (!target.isSeparateIce && additions.isSeparateIce) {
    target.isSeparateIce = true;
    target.isHot = false;
    target.iceLevel = 'NONE';
  }
  if (additions.isExtraBold) {
    target.isExtraBold = true;
  }
  if (additions.isExtraCreamy) {
    target.isExtraCreamy = true;
  }
}

function mergeCappedChatToppings(
  existing: readonly ToppingId[],
  additions: readonly ToppingId[]
): ToppingId[] {
  return mergeUniqueToppings(existing, additions).slice(
    0,
    GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP
  );
}

function extractBoldCoffeeModifier(segment: string): {
  cleanedSegment: string;
  hasExtraBold: boolean;
} {
  BOLD_COFFEE_MODIFIER_REGEX.lastIndex = 0;
  if (!BOLD_COFFEE_MODIFIER_REGEX.test(segment)) {
    return { cleanedSegment: segment, hasExtraBold: false };
  }
  BOLD_COFFEE_MODIFIER_REGEX.lastIndex = 0;
  const cleanedSegment = segment
    .replace(BOLD_COFFEE_MODIFIER_REGEX, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
  return { cleanedSegment, hasExtraBold: true };
}

function scanDrinkMatchesInSegment(cleanedSegment: string): ScannedDrinkMatch[] {
  const matches: ScannedDrinkMatch[] = [];
  DRINK_SCAN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null = DRINK_SCAN_REGEX.exec(cleanedSegment);
  while (match !== null) {
    const matchedKw = match[2];
    const recipeId = KEYWORD_TO_RECIPE_MAP.get(matchedKw);
    if (recipeId) {
      const kwStart = match.index + match[1].length;
      const kwEnd = kwStart + matchedKw.length;
      const beforeMatch = cleanedSegment.slice(0, kwStart);

      // Protect chocolate/cacao sauce toppings ("sốt socola", "sốt choco", "sốt cacao") from spawning a Cacao drink
      if (recipeId === 'cacao' && TRAILING_SOT_REGEX.test(beforeMatch)) {
        match = DRINK_SCAN_REGEX.exec(cleanedSegment);
        continue;
      }

      const prevMatch = matches[matches.length - 1];
      const betweenPrev = prevMatch ? cleanedSegment.slice(prevMatch.kwEnd, kwStart) : '';

      const isExtraCoffeeShotModifier =
        Boolean(prevMatch) &&
        recipeId === 'coffee_milk' &&
        COFFEE_SHOT_ALIAS_KEYWORDS.has(matchedKw) &&
        TRAILING_THEM_REGEX.test(betweenPrev);

      if (isExtraCoffeeShotModifier && prevMatch) {
        prevMatch.extraBoldFollowing = true;
      } else {
        matches.push({
          recipeId,
          matchedKw,
          kwStart,
          kwEnd,
          extraBoldFollowing: false,
        });
      }
    }
    match = DRINK_SCAN_REGEX.exec(cleanedSegment);
  }

  return matches;
}

function extractQuantityAroundMatch(beforeText: string, afterText: string): {
  quantity: number;
  hasExplicitQty: boolean;
} {
  const leadMatch = LEADING_QTY_REGEX.exec(beforeText);
  if (leadMatch) {
    const num = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Number(leadMatch[1]) || 1));
    return { quantity: num, hasExplicitQty: true };
  }
  const trailMatch = TRAILING_QTY_REGEX.exec(afterText);
  if (trailMatch) {
    const trailDigits = trailMatch[1] ?? trailMatch[2];
    const num = Math.max(1, Math.min(MAX_QUANTITY_PER_ITEM, Number(trailDigits) || 1));
    return { quantity: num, hasExplicitQty: true };
  }
  return { quantity: 1, hasExplicitQty: false };
}

/** "Boba" alone means a boba milk tea (ENGLISH_STANDALONE_DRINK_MESSAGES), not a lone topping. */
function applyStandaloneDrinkMessages(normalizedText: string): string {
  const trimmed = normalizedText.trim().replace(/[!.?]+$/, '').trim();
  for (const { pattern, replacement } of ENGLISH_STANDALONE_DRINK_MESSAGES) {
    if (pattern.test(trimmed)) return replacement;
  }
  return normalizedText;
}

export function parseDrinkChat(text: string): ParsedDrinkChat {
  const rawLower = text.trim().toLowerCase();
  const normalized = applyToppingChatAliases(applyStandaloneDrinkMessages(normalizeChatText(text)));

  const segments = normalized
    .split(SEGMENT_SPLIT_REGEX)
    .map((part) => part.trim())
    .filter(Boolean);

  const items: ParsedDrinkOrderItem[] = [];
  let pendingLeadingModifiers = createEmptyModifiers();
  let pendingLeadingToppings: ToppingId[] = [];
  let pendingLeadingFlavor: FlavorShotId | undefined;
  let pendingLeadingNoPearls = false;

  for (const segment of segments) {
    const { cleanedSegment, hasExtraBold } = extractBoldCoffeeModifier(segment);

    // "vị việt quất" / "thêm dâu": a flavour request, even when the fruit word is also a drink keyword
    const explicitFlavor = matchExplicitFlavorClause(cleanedSegment, rawLower);
    if (explicitFlavor) {
      const lastCup = items[items.length - 1];
      if (lastCup) {
        if (canRecipeTakeFlavorShot(lastCup.recipeId)) lastCup.flavorShot = explicitFlavor;
      } else {
        pendingLeadingFlavor = explicitFlavor;
      }
      continue;
    }

    const matches = scanDrinkMatchesInSegment(cleanedSegment);

    if (matches.length === 0) {
      // Orphan modifier/topping segment (e.g. "+ kem cheese", ", ít đường") attaches to the previous drink only
      const segModifiers = parseSegmentModifiers(segment);
      if (hasExtraBold) {
        segModifiers.isExtraBold = true;
      }
      const segToppingScan = parseToppingsFromSegment(segment);
      const segToppings = segToppingScan.toppings;
      const segFlavor = matchFlavorOnlyClause(segment, rawLower) ?? matchLeadingFlavorShot(segment, rawLower);
      const segNoPearls = segToppingScan.negated.includes('boba_pearls');
      const previousItem = items[items.length - 1];
      if (previousItem) {
        mergeModifiersIntoTarget(previousItem, segModifiers);
        if (segToppings.length > 0) {
          previousItem.toppings = mergeCappedChatToppings(previousItem.toppings, segToppings);
        }
        if (segFlavor && canRecipeTakeFlavorShot(previousItem.recipeId)) {
          previousItem.flavorShot = segFlavor;
        }
        if (segNoPearls) previousItem.noBuiltInPearls = true;
      } else {
        mergeModifiersIntoTarget(pendingLeadingModifiers, segModifiers);
        if (segToppings.length > 0) {
          pendingLeadingToppings = mergeCappedChatToppings(pendingLeadingToppings, segToppings);
        }
        if (segFlavor) pendingLeadingFlavor = segFlavor;
        if (segNoPearls) pendingLeadingNoPearls = true;
      }
      continue;
    }

    // "matcha + việt quất": a clause that is only a flavour word flavours the previous cup (not a 2nd drink)
    const clauseFlavor = matchFlavorOnlyClause(cleanedSegment, rawLower);
    const previousCup = items[items.length - 1];
    if (clauseFlavor && matches.length === 1 && previousCup && canRecipeTakeFlavorShot(previousCup.recipeId)) {
      previousCup.flavorShot = clauseFlavor;
      continue;
    }

    const seenRecipeInSegment = new Set<RecipeId>();
    for (let i = 0; i < matches.length; i += 1) {
      const current = matches[i];
      // "matcha việt quất": a bare flavour word right after a mixable base flavours it instead of ordering a 2nd drink
      if (i > 0) {
        const lastItem = items[items.length - 1];
        const joined = cleanedSegment.slice(matches[i - 1].kwEnd, current.kwEnd);
        const inlineFlavor = matchFlavorOnlyClause(joined, rawLower);
        if (
          inlineFlavor &&
          lastItem &&
          lastItem.recipeId === matches[i - 1].recipeId &&
          canRecipeTakeFlavorShot(lastItem.recipeId)
        ) {
          lastItem.flavorShot = inlineFlavor;
          // "matcha việt quất trân châu trắng ít đá": what follows the flavour word still belongs to this cup
          const flavorTailEnd = i + 1 < matches.length ? matches[i + 1].kwStart : cleanedSegment.length;
          const flavorTail = cleanedSegment.slice(current.kwEnd, flavorTailEnd).replace(LEADING_QTY_REGEX, '');
          mergeModifiersIntoTarget(lastItem, parseSegmentModifiers(flavorTail));
          const tailToppingScan = parseToppingsFromSegment(flavorTail);
          if (tailToppingScan.toppings.length > 0) {
            lastItem.toppings = mergeCappedChatToppings(lastItem.toppings, tailToppingScan.toppings);
          }
          if (tailToppingScan.negated.includes('boba_pearls')) lastItem.noBuiltInPearls = true;
          continue;
        }
      }
      const spanStart = i === 0 ? 0 : matches[i - 1].kwEnd;
      const spanEnd = i + 1 < matches.length ? matches[i + 1].kwStart : cleanedSegment.length;
      const beforeText = cleanedSegment.slice(spanStart, current.kwStart);
      const rawAfterText = cleanedSegment.slice(current.kwEnd, spanEnd);
      const afterText =
        i + 1 < matches.length ? rawAfterText.replace(LEADING_QTY_REGEX, '') : rawAfterText;

      const { quantity, hasExplicitQty } = extractQuantityAroundMatch(beforeText, rawAfterText);
      const leadingClause = i === 0 ? `${beforeText} ` : '';
      const ownedModifierText = `${leadingClause}${current.matchedKw} ${afterText}`;
      // Exclude matchedKw from topping scanner so drink names ("cà phê kem muối", "trà đào", "trà sữa trân châu") never get eaten or mis-flagged as extra toppings
      const ownedToppingText = `${leadingClause}${afterText}`;

      const itemModifiers = parseSegmentModifiers(ownedModifierText);
      if (hasExtraBold || current.extraBoldFollowing) {
        itemModifiers.isExtraBold = true;
      }
      const itemToppingScan = parseToppingsFromSegment(ownedToppingText);
      const itemToppings = itemToppingScan.toppings;
      const itemFlavor = canRecipeTakeFlavorShot(current.recipeId)
        ? (matchLeadingFlavorShot(afterText, rawLower) ?? undefined)
        : undefined;
      const itemNoPearls = itemToppingScan.negated.includes('boba_pearls');

      // Collapse redundant alias in the same clause (e.g. "1 cf cà phê" -> 1 Coffee, not 2)
      if (!seenRecipeInSegment.has(current.recipeId) || hasExplicitQty) {
        seenRecipeInSegment.add(current.recipeId);
        const newItem: ParsedDrinkOrderItem = {
          recipeId: current.recipeId,
          quantity,
          sugarLevel: itemModifiers.sugarLevel,
          iceLevel: itemModifiers.iceLevel,
          isHot: itemModifiers.isHot,
          isSeparateIce: itemModifiers.isSeparateIce,
          isExtraBold: itemModifiers.isExtraBold,
          isExtraCreamy: itemModifiers.isExtraCreamy,
          hasChatSizeRequest: itemModifiers.hasChatSizeRequest,
          hasChatToppingRequest: itemModifiers.hasChatToppingRequest,
          toppings: [...itemToppings],
          ...(itemFlavor ? { flavorShot: itemFlavor } : {}),
          ...(itemNoPearls ? { noBuiltInPearls: true } : {}),
        };

        if (items.length === 0) {
          mergeModifiersIntoTarget(newItem, pendingLeadingModifiers);
          if (pendingLeadingToppings.length > 0) {
            newItem.toppings = mergeCappedChatToppings(pendingLeadingToppings, newItem.toppings);
          }
          if (!newItem.flavorShot && pendingLeadingFlavor && canRecipeTakeFlavorShot(newItem.recipeId)) {
            newItem.flavorShot = pendingLeadingFlavor;
          }
          if (pendingLeadingNoPearls) newItem.noBuiltInPearls = true;
          pendingLeadingModifiers = createEmptyModifiers();
          pendingLeadingToppings = [];
          pendingLeadingFlavor = undefined;
          pendingLeadingNoPearls = false;
        }

        items.push(newItem);
      } else {
        const previousItem = items[items.length - 1];
        if (previousItem && previousItem.recipeId === current.recipeId) {
          mergeModifiersIntoTarget(previousItem, itemModifiers);
          if (itemToppings.length > 0) {
            previousItem.toppings = mergeCappedChatToppings(previousItem.toppings, itemToppings);
          }
          if (itemFlavor) previousItem.flavorShot = itemFlavor;
          if (itemNoPearls) previousItem.noBuiltInPearls = true;
        }
      }
    }
  }

  const firstItem = items[0];
  const matchedRecipe = firstItem?.recipeId;
  const sugarLevel = firstItem ? firstItem.sugarLevel : pendingLeadingModifiers.sugarLevel;
  const iceLevel = firstItem ? firstItem.iceLevel : pendingLeadingModifiers.iceLevel;
  const isHot = firstItem ? Boolean(firstItem.isHot) : pendingLeadingModifiers.isHot;
  const isSeparateIce = firstItem
    ? Boolean(firstItem.isSeparateIce)
    : pendingLeadingModifiers.isSeparateIce;
  const isExtraBold = firstItem
    ? Boolean(firstItem.isExtraBold)
    : pendingLeadingModifiers.isExtraBold;
  const isExtraCreamy = firstItem
    ? Boolean(firstItem.isExtraCreamy)
    : pendingLeadingModifiers.isExtraCreamy;
  const hasChatSizeRequest = false;
  const hasChatToppingRequest = false;
  const toppings = firstItem ? [...firstItem.toppings] : [...pendingLeadingToppings];
  const flavorShot = firstItem ? firstItem.flavorShot : pendingLeadingFlavor;
  const noBuiltInPearls = firstItem ? Boolean(firstItem.noBuiltInPearls) : pendingLeadingNoPearls;

  const hasOrderWord = matchAnyKeyword(normalized, rawLower, ORDER_TRIGGER_KEYWORDS);
  const hasFlavorModifier = Boolean(
    matchedRecipe ||
    sugarLevel ||
    iceLevel ||
    isHot ||
    isSeparateIce ||
    isExtraBold ||
    isExtraCreamy ||
    toppings.length > 0 ||
    flavorShot ||
    noBuiltInPearls
  );
  const isRecruitmentChat =
    items.length === 0 && matchAnyKeyword(normalized, rawLower, RECRUITMENT_CHAT_KEYWORDS);
  const isOrderIntent = !isRecruitmentChat && (items.length > 0 || hasOrderWord);

  return {
    isOrderIntent,
    isRecruitmentChat,
    items,
    recipeId: matchedRecipe,
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    hasChatSizeRequest,
    hasChatToppingRequest,
    toppings,
    flavorShot,
    noBuiltInPearls,
    hasFlavorModifier,
  };
}
