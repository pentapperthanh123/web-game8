import type { ActiveDrink, BrewStageNumber, Language, RecipeId, RecipePipelineType } from '../types';
import { RECIPE_LIST, RECIPE_MAP } from './catalog';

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
