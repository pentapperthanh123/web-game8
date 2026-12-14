import {
  MISHAP_KINDS,
  MISHAP_RULES,
  MISHAP_TRIGGER_PROGRESS,
} from './config';
import { drinkUsesShaker, RECIPE_MAP, recipeUsesSugarButton } from './recipes';
import { TOPPING_LIST } from './toppings';
import type { ActiveDrink, DrinkMishap, DrinkOrder, MishapKind, ToppingId } from './types';

/** Does this order actually allow the mishap? (Smart condition matching.) */
export function isMishapEligible(kind: MishapKind, order: DrinkOrder): boolean {
  const recipe = RECIPE_MAP[order.recipeId];
  // Coconut coffee scoops its ice early and cà phê sữa adds it last (62–84%), so the 53% ice mishaps would not line up
  const hasNormalIceStep = recipe.id !== 'coconut_coffee' && !recipe.milkFirstWhisk;
  switch (kind) {
    case 'forgot_topping':
      return order.toppings.length > 0;
    case 'wrong_ice':
      return order.iceLevel === 'NONE' && hasNormalIceStep && !order.isHot;
    case 'too_much_sugar':
      return order.sugarLevel === 'LESS' && recipeUsesSugarButton(recipe);
    case 'shaker_overflow':
      return drinkUsesShaker(order);
    case 'dropped_ice':
      return order.iceLevel !== 'NONE' && hasNormalIceStep && !order.isHot;
    case 'foam_volcano':
      return (
        drinkUsesShaker(order) ||
        recipe.recipeType === 'matcha' ||
        recipe.recipeType === 'cacao' ||
        recipe.recipeType === 'coffee' ||
        recipe.recipeType === 'soda'
      );
    case 'power_flicker':
    case 'spoon_drop':
    case 'bonus_topping':
      return true;
  }
}

/** Effective chance (0..1) for the next order: 0 when disabled, doubled during an order storm. */
export function resolveMishapChance(ratePercent: number, waitingOrders: number): number {
  const rate = Math.max(MISHAP_RULES.MIN_RATE_PERCENT, Math.min(MISHAP_RULES.MAX_RATE_PERCENT, ratePercent));
  if (rate <= 0) return 0;
  const multiplier = waitingOrders >= MISHAP_RULES.STORM_WAITING_ORDERS ? MISHAP_RULES.STORM_RATE_MULTIPLIER : 1;
  return Math.min(1, (rate * multiplier) / 100);
}

export function createDrinkMishap(kind: MishapKind): DrinkMishap {
  const minMs = kind === 'power_flicker' ? MISHAP_RULES.POWER_FLICKER_MIN_MS : MISHAP_RULES.MIN_DURATION_MS;
  const maxMs = kind === 'power_flicker' ? MISHAP_RULES.POWER_FLICKER_MAX_MS : MISHAP_RULES.MAX_DURATION_MS;
  const span = maxMs - minMs;
  return {
    kind,
    atProgress: MISHAP_TRIGGER_PROGRESS[kind],
    durationMs: Math.round(minMs + Math.random() * span),
  };
}

/**
 * Roll a mishap for an order that is about to start brewing.
 * Forced (admin test) mishaps always win; otherwise respect the rate, the storm multiplier and the cooldown,
 * then pick uniformly among the variants this order allows.
 */
export function rollMishapForOrder(
  order: DrinkOrder,
  ratePercent: number,
  waitingOrders: number,
  ordersSinceMishap: number
): DrinkMishap | null {
  if (order.forcedMishap) {
    return createDrinkMishap(order.forcedMishap);
  }
  if (ordersSinceMishap < MISHAP_RULES.COOLDOWN_ORDERS) return null;
  const chance = resolveMishapChance(ratePercent, waitingOrders);
  if (chance <= 0 || Math.random() >= chance) return null;
  const eligible = MISHAP_KINDS.filter((kind) => isMishapEligible(kind, order));
  if (eligible.length === 0) return null;
  return createDrinkMishap(eligible[Math.floor(Math.random() * eligible.length)]);
}

/** True while the drink is frozen at its mishap point (started, progress not yet moved past it). */
export function isMishapHolding(drink: ActiveDrink | null): boolean {
  const mishap = drink?.mishap;
  return Boolean(
    drink &&
      mishap &&
      mishap.startedAt !== undefined &&
      drink.phase === 'BREWING' &&
      drink.progress <= mishap.atProgress + 0.001
  );
}

/** 0..1 through the mishap animation at `now` (epoch ms); 0 when not holding. */
export function resolveMishapProgress(drink: ActiveDrink | null, now: number): number {
  if (!drink?.mishap || drink.mishap.startedAt === undefined || !isMishapHolding(drink)) return 0;
  const t = (now - drink.mishap.startedAt) / drink.mishap.durationMs;
  return Math.max(0, Math.min(1, t));
}

/** Topping the "bonus" mishap adds by accident: one the cup does not have yet. */
export function pickBonusTopping(drink: ActiveDrink): ToppingId | null {
  const recipe = RECIPE_MAP[drink.recipeId];
  const candidates = TOPPING_LIST.map((t) => t.id).filter(
    (id) =>
      !drink.toppings.includes(id) &&
      // Boba only goes into drinks that are built for it
      (id !== 'boba_pearls' || Boolean(recipe.hasBoba))
  );
  if (candidates.length === 0) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}
