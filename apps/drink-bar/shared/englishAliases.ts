import type { RecipeId, ToppingId } from './types';

/**
 * English order words for international viewers. Matching is accent-free and case-insensitive (the chat is
 * normalized first) and the longest phrase wins, so "mint soda" beats the generic "soda".
 * Generic words ("soda", "smoothie", "juice", "iced tea") order the first drink of their tab; "coffee" and
 * "latte" keep their existing meaning (cà phê sữa). Vietnamese keywords always win over an English alias.
 */
export const ENGLISH_DRINK_ALIASES: Readonly<Partial<Record<RecipeId, readonly string[]>>> = {
  // ---- Coffee ----
  coffee_black: ['iced coffee', 'black coffee', 'iced black coffee', 'americano', 'vietnamese black coffee'],
  coffee_milk: ['coffee', 'latte', 'milk coffee', 'iced milk coffee', 'coffee with milk', 'vietnamese coffee', 'vietnamese milk coffee'],
  bac_xiu: ['bac xiu', 'iced latte', 'cappuccino', 'white coffee'],
  coffee_salt: ['salt coffee', 'salted coffee', 'sea salt coffee', 'salted cream coffee'],
  cacao: ['cocoa', 'iced cocoa', 'chocolate', 'hot chocolate', 'chocolate milk'],
  coconut_coffee: ['coconut coffee', 'coconut cream coffee'],
  // ---- Milk tea ----
  thai_tea: ['milk tea', 'classic milk tea', 'thai tea', 'thai milk tea', 'boba milk tea', 'bubble tea', 'boba tea', 'pearl milk tea'],
  thai_red_tea: ['thai red tea', 'red milk tea', 'thai red milk tea'],
  matcha: ['matcha', 'matcha latte', 'iced matcha', 'green tea latte'],
  thai_green_tea: ['thai green tea', 'green milk tea', 'thai green milk tea'],
  taro_milk_tea: ['taro', 'taro milk tea', 'taro tea'],
  brown_sugar_milk: ['brown sugar', 'brown sugar milk tea', 'brown sugar boba', 'brown sugar milk', 'tiger milk tea'],
  strawberry_milk_tea: ['strawberry milk tea', 'strawberry boba'],
  // ---- Fruit tea ----
  peach_tea: ['peach tea', 'iced tea', 'iced peach tea', 'peach lemongrass tea'],
  lime_tea: ['lemon tea', 'lime tea', 'iced lemon tea', 'lemonade tea'],
  strawberry_tea: ['strawberry tea', 'iced strawberry tea'],
  lychee_tea: ['lychee tea', 'iced lychee tea'],
  guava_tea: ['guava tea', 'pink guava tea'],
  custard_apple_tea: ['soursop tea', 'custard apple tea'],
  // ---- Soda ----
  berry_soda: ['soda', 'blueberry soda', 'blueberry'],
  passion_soda: ['passion fruit soda', 'passionfruit soda', 'passion soda', 'passion fruit'],
  mint_soda: ['mint soda', 'mint'],
  mulberry_soda: ['mulberry soda', 'mulberry'],
  peach_soda: ['peach soda'],
  kiwi_soda: ['kiwi soda', 'kiwi'],
  // ---- Smoothie ----
  avocado_smoothie: ['smoothie', 'avocado smoothie', 'avocado'],
  strawberry_smoothie: ['strawberry smoothie'],
  mango_smoothie: ['mango smoothie', 'mango'],
  custard_apple_smoothie: ['soursop smoothie', 'custard apple smoothie', 'soursop'],
  blueberry_smoothie: ['blueberry smoothie', 'blueberry shake'],
  sapodilla_smoothie: ['sapodilla smoothie', 'sapodilla'],
  // ---- Juice ----
  blue_citrus: ['juice', 'orange juice', 'fresh orange juice', 'orange'],
  watermelon_juice: ['watermelon juice', 'watermelon'],
  guava_juice: ['guava juice', 'pink guava juice'],
  pineapple_juice: ['pineapple juice', 'pineapple'],
  apple_juice: ['apple juice'],
  carrot_juice: ['carrot juice', 'carrot'],
};

/** English topping words (added to each topping's Vietnamese keywords). */
export const ENGLISH_TOPPING_ALIASES: Readonly<Record<ToppingId, readonly string[]>> = {
  boba_pearls: ['boba', 'tapioca', 'tapioca pearl', 'tapioca pearls', 'black pearl', 'black pearls', 'black boba', 'brown sugar boba', 'honey boba', 'pearls'],
  white_pearls: ['white pearl', 'white pearls', 'white boba', 'crystal boba', 'crystal pearl', 'agar boba', 'konjac boba', 'popping boba'],
  golden_pearls: ['golden boba', 'golden pearl', 'golden pearls', 'gold boba', 'amber boba'],
  pudding_jelly: ['pudding', 'egg pudding', 'pudding jelly', 'coconut jelly', 'aloe vera', 'grass jelly', 'jelly', 'lychee jelly'],
  coffee_jelly: ['coffee jelly', 'espresso jelly'],
  egg_pudding: ['flan', 'caramel', 'caramel flan', 'creme caramel', 'custard', 'custard pudding'],
};

/** English ice / sugar words, merged into the parser's Vietnamese modifier lists. */
export const ENGLISH_MODIFIER_ALIASES = {
  NO_ICE: ['no ice', 'without ice', 'zero ice', 'ice free'],
  LESS_ICE: ['less ice', 'light ice', 'little ice', 'low ice'],
  EXTRA_ICE: ['extra ice', 'more ice', 'lots of ice'],
  NORMAL_ICE: ['regular ice', 'normal ice'],
  /** The bar has no separate "no sugar" level: "không đường" is the least-sugar level. */
  LESS_SUGAR: ['no sugar', 'sugar free', 'sugarless', 'less sugar', 'less sweet', 'low sugar', 'half sugar'],
  SWEET_SUGAR: ['extra sugar', 'more sugar', 'extra sweet', 'sweeter'],
  NORMAL_SUGAR: ['regular sugar', 'normal sugar', 'normal sweet'],
} as const;

/**
 * Whole messages that are only a topping word but mean a drink ("Boba" = a boba milk tea): rewritten before
 * parsing. Matched on the normalized chat, so "1 boba pls", "a boba please" also work.
 */
export const ENGLISH_STANDALONE_DRINK_MESSAGES: readonly { pattern: RegExp; replacement: string }[] = [
  {
    pattern: /^(?:(?:\d{1,2}|a|one)\s+)?(?:boba|bubble)(?:\s+(?:please|pls|plz))?$/,
    replacement: 'bubble tea',
  },
];
