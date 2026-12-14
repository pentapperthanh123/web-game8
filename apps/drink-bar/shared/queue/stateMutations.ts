import { GAMEPLAY_LIMITS, MISHAP_KINDS, MISHAP_TEST_ORDERS } from '../config';
import { getMessages } from '../i18n';
import { pickAvailableRecipeId, restockAllRecipes, restockSingleRecipe, updateInventoryMaxCapacity } from '../inventory';
import { isHotDrinkOrder, RECIPE_MAP } from '../recipes';
import {
  GLOW_LAYER_TOPPINGS,
  mergeUniqueToppings,
  pickNextMissingTopping,
  SIGNATURE_TOPPINGS,
} from '../toppings';
import type {
  ActiveDrink,
  DrinkBarLiveState,
  DrinkOrder,
  GiftTier,
  MishapKind,
  RecipeId,
  SfxKind,
  ToppingId,
} from '../types';
import { promoteNextFromQueue, toActiveDrink, toFinishedDrink } from './helpers';
import { userChatSpamMap } from './spamTracker';
import { createOrderId, normalizeUserId, type QueueTransitionResult } from './types';

import { resolveOrderSpecialName } from './helpers';
import { computeCrowdShowcaseMs } from './types';
export function isBobaExcludedRecipe(recipeId?: RecipeId): boolean {
  if (!recipeId) return true;
  return !RECIPE_MAP[recipeId]?.hasBoba;
}

export function resolveActiveDrinkToppings(
  current: readonly ToppingId[],
  isDonorActive: boolean,
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (!isDonorActive) {
    resolved = [...current];
  } else if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(current, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(current, GLOW_LAYER_TOPPINGS);
  } else {
    resolved = [...current];
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

export function resolveOrderToppingsForTier(
  existing: readonly ToppingId[],
  tier: GiftTier,
  recipeId?: RecipeId
): ToppingId[] {
  let resolved: ToppingId[];
  if (tier === 'SUPER' || tier === 'LARGE') {
    resolved = mergeUniqueToppings(existing, SIGNATURE_TOPPINGS);
  } else if (tier === 'MEDIUM') {
    resolved = mergeUniqueToppings(existing, GLOW_LAYER_TOPPINGS);
  } else {
    const extra = pickNextMissingTopping(existing, undefined, recipeId);
    resolved = mergeUniqueToppings(existing, [extra]);
  }
  return isBobaExcludedRecipe(recipeId) ? resolved.filter((t) => t !== 'boba_pearls') : resolved;
}

export function completeDrinkInSlot(
  state: DrinkBarLiveState,
  _slotIndex: 1 | 2,
  now: number
): QueueTransitionResult {
  const target = state.activeDrink;
  if (!target || target.phase === 'SHOWCASE') {
    return { state, effects: {} };
  }

  const waitingCount = state.vipQueue.length + state.normalQueue.length;
  const isTurboActive = now < (state.turboUntil ?? 0);
  const completed: ActiveDrink = {
    ...target,
    progress: 100,
    phase: 'SHOWCASE',
    showcaseRemainingMs: computeCrowdShowcaseMs(waitingCount, isTurboActive),
    lastUpdatedAt: now,
  };

  const finishedItem = toFinishedDrink(completed, now);
  const nextShelf = [
    finishedItem,
    ...state.finishedShelf.filter((item) => item.orderId !== finishedItem.orderId),
  ].slice(0, GAMEPLAY_LIMITS.MAX_SHELF_ITEMS);

  const isDancing = now < state.danceUntil;
  const finishMood = completed.isSignature ? 'CHEERING' : 'HAPPY';

  const userKey = normalizeUserId(completed.user);
  const remainingForUser =
    state.vipQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length +
    state.normalQueue.filter((o) => normalizeUserId(o.user) === userKey && o.orderId !== completed.orderId).length;
  const isFinalBatchCup = remainingForUser === 0;
  const userSpam = userChatSpamMap.get(userKey);
  const batchCupsCount = Math.max(1, userSpam?.totalOrdersPlaced ?? 1);
  if (isFinalBatchCup && userSpam) {
    userSpam.totalOrdersPlaced = 0;
  }

  const nextState: DrinkBarLiveState = {
    ...state,
    activeDrink: completed,
    secondaryDrink: null,
    activeSlots: [completed, null],
    finishedShelf: nextShelf,
    todayDoneCount: state.todayDoneCount + 1,
    bartenderMood: isDancing ? 'TIKTOK_DANCE' : finishMood,
    waveUntil: Math.max(state.waveUntil, now + GAMEPLAY_LIMITS.SHOWCASE_DURATION_MS),
    lastEventAt: now,
  };

  return {
    state: nextState,
    effects: {
      sfxToPlay: completed.isSignature ? 'signature' : 'chime',
      burstKind: completed.isSignature ? 'signature' : 'complete',
      ttsHint: {
        kind: 'ready',
        orderId: completed.orderId,
        nickname: completed.user.nickname,
        recipeId: completed.recipeId,
        isFinalBatchCup,
        batchCupsCount,
        isHot: isHotDrinkOrder(completed),
        secretComboName: completed.secretComboName,
        toppings: completed.toppings,
      },
    },
  };
}

export function completeActiveDrink(
  state: DrinkBarLiveState,
  now: number
): QueueTransitionResult {
  if (state.activeDrink && state.activeDrink.phase === 'BREWING') {
    return completeDrinkInSlot(state, 1, now);
  }
  return { state, effects: {} };
}

export function addToppingToActiveDrink(
  state: DrinkBarLiveState,
  preferredTopping: ToppingId | undefined,
  now: number
): QueueTransitionResult {
  let nextActive = state.activeDrink;
  let didAdd = false;

  if (nextActive && nextActive.phase === 'BREWING') {
    const nextTopping =
      preferredTopping ?? pickNextMissingTopping(nextActive.toppings, undefined, nextActive.recipeId);
    if (isBobaExcludedRecipe(nextActive.recipeId) && nextTopping === 'boba_pearls') {
      return { state, effects: {} };
    }
    const mergedToppings = mergeUniqueToppings(nextActive.toppings, [nextTopping]);
    const nextSecretComboName =
      resolveOrderSpecialName(nextActive.recipeId, mergedToppings, nextActive.flavorShot, state.config.language) ??
      nextActive.secretComboName;
    nextActive = {
      ...nextActive,
      toppings: mergedToppings,
      secretComboName: nextSecretComboName,
      lastUpdatedAt: now,
    };
    didAdd = true;
  }

  if (!didAdd) {
    return { state, effects: {} };
  }

  const isDancing = now < state.danceUntil;
  return {
    state: {
      ...state,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      bartenderMood: isDancing ? 'TIKTOK_DANCE' : 'HAPPY',
      lastEventAt: now,
    },
    effects: { sfxToPlay: 'topping', burstKind: 'topping' },
  };
}

/** Admin "Test Pha Lỗi": queue a sample order (served next) that always gets the chosen mishap. */
export function enqueueMishapTestOrder(
  state: DrinkBarLiveState,
  requested: MishapKind | 'random',
  now: number
): QueueTransitionResult {
  const kind = requested === 'random' ? MISHAP_KINDS[Math.floor(Math.random() * MISHAP_KINDS.length)] : requested;
  const sample = MISHAP_TEST_ORDERS[kind];
  const order: DrinkOrder = {
    orderId: createOrderId('order_mishap_test'),
    user: { id: 'guest_mishap_test', nickname: getMessages(state.config.language).mishapTestGuestName },
    recipeId: sample.recipeId,
    toppings: [...sample.toppings],
    sugarLevel: sample.sugarLevel,
    iceLevel: sample.iceLevel,
    isVip: true,
    isSignature: false,
    isGlowUpgraded: false,
    createdAt: now,
    forcedMishap: kind,
  };
  const nextState = promoteNextFromQueue({ ...state, vipQueue: [order, ...state.vipQueue], lastEventAt: now }, now);
  return { state: nextState, effects: { sfxToPlay: 'chat_pop' } };
}

export function setBrewProgressOnState(
  state: DrinkBarLiveState,
  progress: number,
  now: number
): QueueTransitionResult {
  let workingState = promoteNextFromQueue(state, now);

  if (!workingState.activeDrink) {
    const demoOrder: DrinkOrder = {
      orderId: createOrderId('order_test'),
      user: { id: 'guest_test', nickname: 'Khách Test' },
      recipeId: pickAvailableRecipeId(workingState.inventory),
      toppings: [],
      sugarLevel: 'NORMAL',
      iceLevel: 'NORMAL',
      isVip: false,
      isSignature: false,
      isGlowUpgraded: false,
      createdAt: now,
    };
    workingState = {
      ...workingState,
      activeDrink: toActiveDrink(demoOrder, now),
    };
  }

  const clamped = Math.max(0, Math.min(100, progress));
  if (clamped >= 100) {
    return completeActiveDrink(workingState, now);
  }

  const nextActive: ActiveDrink | null = workingState.activeDrink
    ? {
        ...workingState.activeDrink,
        progress: clamped,
        phase: 'BREWING',
        lastUpdatedAt: now,
      }
    : null;

  let sfxToPlay: SfxKind = 'ice_clink';
  if (clamped >= 90) {
    sfxToPlay = 'lid_snap';
  } else if (clamped >= 75) {
    sfxToPlay = 'topping';
  } else if (clamped >= 45) {
    sfxToPlay = 'pour';
  }

  return {
    state: {
      ...workingState,
      activeDrink: nextActive,
      secondaryDrink: null,
      activeSlots: [nextActive, null],
      lastEventAt: now,
    },
    effects: { sfxToPlay },
  };
}

export function restockRecipeInState(
  state: DrinkBarLiveState,
  recipeId: RecipeId,
  addMl?: number,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockSingleRecipe(state.inventory, recipeId, addMl),
    lastEventAt: now,
  };
}

export function restockAllInState(
  state: DrinkBarLiveState,
  now: number = Date.now()
): DrinkBarLiveState {
  return {
    ...state,
    inventory: restockAllRecipes(state.inventory),
    lastEventAt: now,
  };
}

export function setDefaultCapacityInState(
  state: DrinkBarLiveState,
  capacityMl: number,
  now: number = Date.now()
): DrinkBarLiveState {
  const nextInventory = updateInventoryMaxCapacity(state.inventory, capacityMl);
  return {
    ...state,
    config: {
      ...state.config,
      defaultCapacityMl: nextInventory.matcha.maxMl,
    },
    inventory: nextInventory,
    lastEventAt: now,
  };
}
