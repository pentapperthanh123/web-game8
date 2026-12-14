import { canRecipeTakeFlavorShot } from '../flavors';
import {
  GAMEPLAY_LIMITS,
  IDLE_AUTO_ORDER_RULES,
} from '../config';
import {
  formatBrewingActiveReminderSpeech,
  formatDrinkOrderLabel,
  formatOrderModifierUpdatedSpeech,
  formatOrderSpeechBubble,
  formatOrderWaitingReminderSpeech,
  formatOverLimitSpeechBubble,
  formatRecruitmentSpeechBubble,
  formatRegularCustomerOrderLine,
  formatToppingFollowAddHint,
  getMessages,
} from '../i18n';
import { deductDrinkStock, isRecipeAvailable, pickAvailableRecipeId, refundDrinkStock } from '../inventory';
import { formatHousePickLine, HOUSE_PICK_BUBBLE, isQuickRandomOrderMessage, QUICK_RANDOM_ORDER_RULES } from '../quickOrder';
import { isColdOnlyRecipe, normalizeChatText, parseDrinkChat, pickRandomRecipeId, RECIPE_MAP } from '../recipes';
import { mergeUniqueToppings, resolveFreePearlChoice, TOPPING_LIST } from '../toppings';
import type {
  CustomerHistoryEntry,
  DrinkBarLiveState,
  DrinkOrder,
  FlavorShotId,
  IceLevel,
  RecipeId,
  SugarLevel,
  ToppingId,
  ViewerProfile,
} from '../types';
import {
  appendCappedRecord,
  countOtherUsersQueuedOrders,
  countUserActiveAndQueuedOrders,
  isUserActiveNow,
  promoteNextFromQueue,
  upsertGuestBubble,
} from './helpers';
import { insertVipOrdersByTier } from './giftHandler';
import { tryStartChatKeywordDance } from './likeAndDance';
import {
  claimFollowHintSlot,
  getOrCreateSpamRecord,
  registerSpamViolation,
  spamRuntime,
} from './spamTracker';
import { createOrderId, normalizeUserId, type QueueTransitionResult } from './types';


import { grantLockedToppingsToUser, isUserAlreadyInQueue, resolveOrderSpecialName } from './helpers';
import { addFreeOwnerTopping, applyHonoraryOwnerOrderPerks, isHonoraryOwnerActive, isRoomFreeToppingActive } from './likeAndDance';
import { markUsersActiveInState } from './spamTracker';
function resolveUpdatedOrderPreferences(
  targetOrder: DrinkOrder,
  parsed: ReturnType<typeof parseDrinkChat>,
  isUserUnlocked: boolean
): {
  recipeId: RecipeId;
  sugarLevel: SugarLevel;
  iceLevel: IceLevel;
  isHot: boolean;
  isSeparateIce: boolean;
  isExtraBold: boolean;
  isExtraCreamy: boolean;
  toppings: ToppingId[];
  flavorShot: FlavorShotId | undefined;
  noBuiltInPearls: boolean;
  requestedLockedTopping: boolean;
  lockedToppings: ToppingId[];
  addedToppings: ToppingId[];
  isRecipeChanged: boolean;
  hasAnyChange: boolean;
} {
  const recipeId = parsed.recipeId ?? targetOrder.recipeId;
  const isRecipeChanged = recipeId !== targetOrder.recipeId;
  const hasExplicitRecipe = Boolean(parsed.recipeId);

  const sugarLevel = parsed.sugarLevel ?? targetOrder.sugarLevel;
  let iceLevel: IceLevel = targetOrder.iceLevel;
  let isHot = Boolean(targetOrder.isHot);
  let isSeparateIce = Boolean(targetOrder.isSeparateIce);

  if (parsed.isHot) {
    if (isColdOnlyRecipe(recipeId)) {
      isHot = false;
      isSeparateIce = false;
      iceLevel = 'NORMAL';
    } else {
      isHot = true;
      isSeparateIce = false;
      iceLevel = 'NONE';
    }
  } else if (parsed.isSeparateIce) {
    isHot = false;
    isSeparateIce = true;
    iceLevel = 'NONE';
  } else if (parsed.iceLevel) {
    isHot = false;
    isSeparateIce = false;
    iceLevel = parsed.iceLevel;
  } else if (hasExplicitRecipe) {
    const wasTempBasedNoIce = Boolean(targetOrder.isHot || targetOrder.isSeparateIce);
    isHot = false;
    isSeparateIce = false;
    if (wasTempBasedNoIce) {
      iceLevel = 'NORMAL';
    }
  }

  const isExtraBold = isRecipeChanged
    ? Boolean(parsed.isExtraBold)
    : Boolean(parsed.isExtraBold || targetOrder.isExtraBold);
  const isExtraCreamy = isRecipeChanged
    ? Boolean(parsed.isExtraCreamy)
    : Boolean(parsed.isExtraCreamy || targetOrder.isExtraCreamy);

  const requestedToppings = parsed.toppings ?? [];
  // Locked viewers still get their pearl choice on a drink that comes with pearls (a swap, not an extra topping)
  const grantedToppings = isUserUnlocked
    ? requestedToppings
    : resolveFreePearlChoice(Boolean(RECIPE_MAP[recipeId]?.hasBoba), requestedToppings);
  const lockedToppings = requestedToppings.filter((id) => !grantedToppings.includes(id));
  const requestedLockedTopping = lockedToppings.length > 0;
  let toppings: ToppingId[] = [...targetOrder.toppings];
  if (grantedToppings.length > 0) {
    toppings = isRecipeChanged
      ? grantedToppings.slice(0, GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP)
      : mergeUniqueToppings(targetOrder.toppings, grantedToppings).slice(
          0,
          GAMEPLAY_LIMITS.MAX_CHAT_TOPPINGS_PER_CUP
        );
  }

  const toppingsChanged =
    toppings.length !== targetOrder.toppings.length ||
    toppings.some((topping, idx) => topping !== targetOrder.toppings[idx]);

  // A new drink drops the old flavour unless this chat names one; flavours only fit milky bases
  const requestedFlavor = parsed.flavorShot ?? (isRecipeChanged ? undefined : targetOrder.flavorShot);
  const flavorShot = requestedFlavor && canRecipeTakeFlavorShot(recipeId) ? requestedFlavor : undefined;
  const noBuiltInPearls = Boolean(parsed.noBuiltInPearls || (!isRecipeChanged && targetOrder.noBuiltInPearls));

  const hasAnyChange =
    isRecipeChanged ||
    toppingsChanged ||
    sugarLevel !== targetOrder.sugarLevel ||
    iceLevel !== targetOrder.iceLevel ||
    isHot !== Boolean(targetOrder.isHot) ||
    isSeparateIce !== Boolean(targetOrder.isSeparateIce) ||
    isExtraBold !== Boolean(targetOrder.isExtraBold) ||
    isExtraCreamy !== Boolean(targetOrder.isExtraCreamy) ||
    flavorShot !== targetOrder.flavorShot ||
    noBuiltInPearls !== Boolean(targetOrder.noBuiltInPearls);

  return {
    recipeId,
    sugarLevel,
    iceLevel,
    isHot,
    isSeparateIce,
    isExtraBold,
    isExtraCreamy,
    toppings,
    flavorShot,
    noBuiltInPearls,
    requestedLockedTopping,
    lockedToppings,
    addedToppings: toppings.filter((id) => !targetOrder.toppings.includes(id)),
    isRecipeChanged,
    hasAnyChange,
  };
}

function pickRandomEntry<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** The bar's treat on its own pick: one random topping, QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE of the time. */
function pickHousePickTreat(): ToppingId[] {
  if (Math.random() >= QUICK_RANDOM_ORDER_RULES.TOPPING_TREAT_CHANCE) return [];
  return [pickRandomEntry(TOPPING_LIST).id];
}

export function applyChatToState(
  state: DrinkBarLiveState,
  user: ViewerProfile,
  text: string,
  now: number,
  isFollowerFromEvent = false
): QueueTransitionResult {
  const cleanText = text.trim();
  if (!cleanText) {
    return { state, effects: {} };
  }

  const userId = normalizeUserId(user);
  const normalizedChatText = normalizeChatText(cleanText);
  const spamRecord = getOrCreateSpamRecord(userId);
  // "me" / "em" / "tui" / "random" alone: the bar picks a random drink (same anti-spam and quota path as any order)
  const isQuickRandomOrder = isQuickRandomOrderMessage(cleanText);
  const rawParsed = parseDrinkChat(cleanText);
  const parsed = isQuickRandomOrder ? { ...rawParsed, items: [], toppings: [], isOrderIntent: true } : rawParsed;

  // Soft-mute check: If user spam-flooded too many times, silently drop interactions for USER_SPAM_SOFT_MUTE_MS
  if (spamRecord.mutedUntil > now) {
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }

  // Check if there are other viewers currently waiting in queue (ít người / không có hàng chờ)
  const otherQueuedCount = countOtherUsersQueuedOrders(state, userId);
  const userOrderCount = countUserActiveAndQueuedOrders(state, userId);
  const isQueueFreeForUser = otherQueuedCount === 0;
  const hasNoPendingOrder = userOrderCount === 0;

  // Multi-window Duplicate Chat check (tracks last 3 normalized chat tokens):
  // When no other viewers are waiting OR this viewer's previous drink is already done,
  // allow ordering the same drink again after 1.2s; otherwise enforce DUPLICATE_CHAT_COOLDOWN_MS (10s).
  const duplicateCooldownMs =
    (isQueueFreeForUser || hasNoPendingOrder) && parsed.isOrderIntent
      ? 1200
      : GAMEPLAY_LIMITS.DUPLICATE_CHAT_COOLDOWN_MS;

  const isDuplicateSpam =
    spamRecord.lastTexts.includes(normalizedChatText) &&
    now - spamRecord.lastTextAt < duplicateCooldownMs;

  if (isDuplicateSpam) {
    registerSpamViolation(spamRecord, now);
    return { state: markUsersActiveInState(state, [userId], now), effects: {} };
  }
  spamRecord.lastTexts = [normalizedChatText, ...spamRecord.lastTexts.filter((t) => t !== normalizedChatText)].slice(0, 3);
  spamRecord.lastTextAt = now;

  let nextState: DrinkBarLiveState = markUsersActiveInState(
    {
      ...state,
      guestBubbles: upsertGuestBubble(state.guestBubbles, user, cleanText, now),
      lastEventAt: now,
    },
    [userId],
    now
  );

  if (parsed.isRecruitmentChat) {
    const isWindowOpen =
      now <= spamRuntime.recruitmentOpenUntil &&
      spamRuntime.recruitmentRepliesInWindow < GAMEPLAY_LIMITS.RECRUITMENT_MAX_REPLIES_PER_WINDOW;
    if (!isWindowOpen) {
      return { state: nextState, effects: {} };
    }
    const canReplyUser =
      spamRecord.lastBanterAt === 0 ||
      now - spamRecord.lastBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_USER_COOLDOWN_MS;
    const canReplyGlobal =
      spamRuntime.lastRecruitmentBanterAt === 0 ||
      now - spamRuntime.lastRecruitmentBanterAt >= GAMEPLAY_LIMITS.RECRUITMENT_BANTER_GLOBAL_COOLDOWN_MS;
    if (!canReplyUser || !canReplyGlobal) {
      return { state: nextState, effects: {} };
    }
    spamRecord.lastBanterAt = now;
    spamRuntime.lastRecruitmentBanterAt = now;
    spamRuntime.recruitmentRepliesInWindow += 1;
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: formatRecruitmentSpeechBubble(nextState.config.language),
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
        waveUntil: Math.max(nextState.waveUntil, now + GAMEPLAY_LIMITS.WAVE_DURATION_MS),
      },
      effects: {
        sfxToPlay: 'chime',
        ttsHint: {
          kind: 'recruitment',
          nickname: user.nickname,
        },
      },
    };
  }

  if (!parsed.isOrderIntent && !isQuickRandomOrder) {
    const danceState = tryStartChatKeywordDance(nextState, user, normalizedChatText, spamRecord, now);
    if (danceState) {
      return { state: danceState, effects: { burstKind: 'like', sfxToPlay: 'dance_jingle' } };
    }
  }

  const isAlreadyQueued = isUserAlreadyInQueue(nextState, userId);
  const maxPerUser = nextState.config.maxOrdersPerUser ?? 1;

  // The host's per-viewer cap applies even when nobody else is waiting yet: a viewer spamming the
  // drink name into an empty shop would otherwise stack up cups that everyone arriving later must wait out.
  // They can order again as soon as their current cup(s) are done. 0 = unlimited (host's choice).
  const effectiveLimit: number = maxPerUser > 0 ? maxPerUser : GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL;
  const remainingUserQuota = Math.max(0, effectiveLimit - userOrderCount);
  const totalQueued = nextState.vipQueue.length + nextState.normalQueue.length;
  const remainingStageSpace = Math.max(0, GAMEPLAY_LIMITS.MAX_QUEUE_TOTAL - totalQueued);
  const maxAllowedThisTurn = Math.min(
    GAMEPLAY_LIMITS.MAX_CUPS_PER_COMMENT,
    remainingUserQuota,
    remainingStageSpace
  );

  const isVirtualIdleGuest = userId.startsWith(IDLE_AUTO_ORDER_RULES.USER_ID_PREFIX);
  if (isFollowerFromEvent) {
    const prevFollowers = nextState.followedUserIds ?? [];
    const prevUnlocked = nextState.unlockedToppingUserIds ?? [];
    const nextFollowers = prevFollowers.includes(userId)
      ? prevFollowers
      : [...prevFollowers, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    const nextUnlocked = prevUnlocked.includes(userId)
      ? prevUnlocked
      : [...prevUnlocked, userId].slice(-GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED);
    if (nextFollowers !== prevFollowers || nextUnlocked !== prevUnlocked) {
      nextState = grantLockedToppingsToUser(
        {
          ...nextState,
          followedUserIds: nextFollowers,
          unlockedToppingUserIds: nextUnlocked,
        },
        userId
      );
    }
  }
  const isUserFollower =
    isFollowerFromEvent ||
    Boolean(nextState.followedUserIds?.includes(userId)) ||
    Boolean(nextState.unlockedToppingUserIds?.includes(userId));
  const isUserVip = Boolean(nextState.vipUsers?.[userId]);
  const isUserUnlocked = isVirtualIdleGuest || isUserFollower || isUserVip;

  const isPureModifierUpdate =
    isAlreadyQueued &&
    !parsed.recipeId &&
    Boolean(
      parsed.sugarLevel ||
        parsed.iceLevel ||
        parsed.isHot ||
        parsed.isSeparateIce ||
        parsed.isExtraBold ||
        parsed.isExtraCreamy ||
        parsed.toppings.length > 0 ||
        parsed.flavorShot ||
        parsed.noBuiltInPearls
    );

  // Order cooldown: 1.2s when queue is free or viewer's previous drink is done, else ORDER_SPAM_COOLDOWN_MS
  const orderCooldownMs =
    isQueueFreeForUser || hasNoPendingOrder
      ? 1200
      : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;

  const isOrderOnCooldown =
    spamRecord.lastOrderAt > 0 &&
    now - spamRecord.lastOrderAt < orderCooldownMs;

  const isUnlimited = nextState.config.unlimitedInventory;

  if (nextState.config.ordersPaused && !isPureModifierUpdate && parsed.isOrderIntent) {
    const canShowClosedNotice =
      spamRuntime.lastOrdersPausedNoticeAt === 0 ||
      now - spamRuntime.lastOrdersPausedNoticeAt >= GAMEPLAY_LIMITS.ORDERS_PAUSED_NOTICE_COOLDOWN_MS;
    if (!canShowClosedNotice) {
      return { state: nextState, effects: {} };
    }
    spamRuntime.lastOrdersPausedNoticeAt = now;
    const msg = getMessages(nextState.config.language);
    return {
      state: {
        ...nextState,
        bartenderSpeech: {
          text: msg.ordersPausedSpeech,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      },
      effects: {
        sfxToPlay: 'chime',
      },
    };
  }

  if (!isPureModifierUpdate && parsed.isOrderIntent) {
    const requestedSpecs =
      parsed.items.length > 0
        ? parsed.items.flatMap((item) =>
            Array.from({ length: item.quantity }, () => ({
              recipeId: item.recipeId,
              sugarLevel: item.sugarLevel ?? 'NORMAL',
              iceLevel: item.iceLevel ?? 'NORMAL',
              isHot: Boolean(item.isHot),
              isSeparateIce: Boolean(item.isSeparateIce),
              isExtraBold: Boolean(item.isExtraBold),
              isExtraCreamy: Boolean(item.isExtraCreamy),
              hasChatSizeRequest: Boolean(item.hasChatSizeRequest),
              hasChatToppingRequest: Boolean(item.hasChatToppingRequest),
              toppings: [...item.toppings],
              flavorShot: item.flavorShot,
              noBuiltInPearls: Boolean(item.noBuiltInPearls),
              isHousePick: false,
            }))
          )
        : [
            {
              recipeId: isUnlimited
                ? pickRandomRecipeId()
                : pickAvailableRecipeId(nextState.inventory),
              sugarLevel: parsed.sugarLevel ?? 'NORMAL',
              iceLevel: isQuickRandomOrder ? pickRandomEntry(QUICK_RANDOM_ORDER_RULES.ICE_LEVELS) : parsed.iceLevel ?? 'NORMAL',
              isHot: parsed.isHot ?? false,
              isSeparateIce: parsed.isSeparateIce ?? false,
              isExtraBold: parsed.isExtraBold ?? false,
              isExtraCreamy: parsed.isExtraCreamy ?? false,
              hasChatSizeRequest: parsed.hasChatSizeRequest ?? false,
              hasChatToppingRequest: parsed.hasChatToppingRequest ?? false,
              toppings: isQuickRandomOrder ? pickHousePickTreat() : [...(parsed.toppings ?? [])],
              flavorShot: undefined as FlavorShotId | undefined,
              noBuiltInPearls: false,
              // No drink named ("me", "order", "tùy quán"): the bar chose it, so say so
              isHousePick: true,
            },
          ];

    const requestedAnyTopping = requestedSpecs.some((s) => s.toppings.length > 0);
    let hadFollowHint = false;
    let lockedOrderToppings: ToppingId[] = [];
    // Per requested cup: toppings held back until the viewer follows / shares
    const lockedToppingsBySpec: ToppingId[][] = requestedSpecs.map(() => []);

    const isFreeToppingTreat = isRoomFreeToppingActive(nextState, now);
    if (requestedAnyTopping && !isUserUnlocked && !isFreeToppingTreat) {
      for (const [specIndex, spec] of requestedSpecs.entries()) {
        // A topping the bar adds to its own quick pick is a treat, not the viewer's request
        if (spec.isHousePick && isQuickRandomOrder) continue;
        // Pearl choice on a drink with built-in pearls stays free; every other topping needs Follow/Share
        const freeToppings = resolveFreePearlChoice(Boolean(RECIPE_MAP[spec.recipeId]?.hasBoba), spec.toppings);
        const stripped = spec.toppings.filter((id) => !freeToppings.includes(id));
        if (stripped.length > 0) {
          hadFollowHint = true;
          lockedOrderToppings = mergeUniqueToppings(lockedOrderToppings, stripped);
          lockedToppingsBySpec[specIndex] = stripped;
        }
        spec.toppings = freeToppings;
      }
    }
    // The unlock nudge is rationed; the toppings above stay locked even when it is skipped
    const showFollowHint = hadFollowHint && claimFollowHintSlot(spamRecord, now);

    const isSingleFlavorSwitchAttempt =
      isAlreadyQueued && parsed.hasFlavorModifier && requestedSpecs.length === 1;
    const isOverLimitOrder =
      requestedSpecs.length > maxAllowedThisTurn && !isSingleFlavorSwitchAttempt;

    const isUserCurrentlyActiveAtBar = isUserActiveNow(nextState, userId);

    if (isOverLimitOrder) {
      // If the user's cup is currently active & brewing on the bar station and they comment again
      if (isUserCurrentlyActiveAtBar && nextState.activeDrink) {
        const canNotifyActiveReminder =
          spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
        if (!canNotifyActiveReminder) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastRejectAt = now;
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: formatBrewingActiveReminderSpeech(
                user.nickname,
                nextState.activeDrink.recipeId,
                nextState.config.language
              ),
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
            ttsHint: {
              kind: 'brewing_active',
              nickname: user.nickname,
              recipeId: nextState.activeDrink.recipeId,
            },
          },
        };
      }

      // A viewer already at their cup cap who keeps spamming hears the "đủ ly rồi" line rarely,
      // so their repeats don't crowd other viewers' announcements out of the TTS queue
      const rejectCooldownMs =
        maxAllowedThisTurn <= 0
          ? GAMEPLAY_LIMITS.ORDER_QUOTA_FULL_NOTICE_COOLDOWN_MS
          : GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
      const canNotifyReject =
        spamRecord.lastRejectAt === 0 || now - spamRecord.lastRejectAt >= rejectCooldownMs;
      if (!canNotifyReject) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastRejectAt = now;
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: formatOverLimitSpeechBubble(nextState.config.language, maxAllowedThisTurn),
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
          ttsHint: {
            kind: 'over_limit',
            nickname: user.nickname,
            maxAllowed: maxAllowedThisTurn,
          },
        },
      };
    }

    if (isOrderOnCooldown && !isSingleFlavorSwitchAttempt && remainingUserQuota > 0 && maxAllowedThisTurn > 0) {
      const canNotifyCooldown =
        spamRecord.lastRejectAt === 0 ||
        now - spamRecord.lastRejectAt >= GAMEPLAY_LIMITS.ORDER_SPAM_COOLDOWN_MS;
      if (!canNotifyCooldown) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastRejectAt = now;
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text:
              nextState.config.language === 'EN'
                ? 'Give me a sec before your next cup! 🙏'
                : 'Đợi 1 xíu rồi gọi tiếp nha! 🙏',
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: { sfxToPlay: 'chime' },
      };
    }

    if (!isOrderOnCooldown && remainingUserQuota > 0 && maxAllowedThisTurn > 0) {
      const maxToEnqueue = Math.min(requestedSpecs.length, maxAllowedThisTurn);

    let workingInventory = nextState.inventory;
    const createdOrders: DrinkOrder[] = [];
    let sawSoldOut = false;

    for (let i = 0; i < maxToEnqueue; i += 1) {
      const spec = requestedSpecs[i];
      if (!isUnlimited && !isRecipeAvailable(workingInventory, spec.recipeId)) {
        sawSoldOut = true;
        continue;
      }
      if (!isUnlimited) {
        workingInventory = deductDrinkStock(
          workingInventory,
          spec.recipeId,
          nextState.config.autoRestockEnabled,
          now
        );
      }
      const flavorShot =
        spec.flavorShot && canRecipeTakeFlavorShot(spec.recipeId) ? spec.flavorShot : undefined;
      const secretComboName = resolveOrderSpecialName(
        spec.recipeId,
        spec.toppings,
        flavorShot,
        nextState.config.language
      );
      const isColdOnlyHotRequest = Boolean(spec.isHot && isColdOnlyRecipe(spec.recipeId));
      const orderIceLevel: IceLevel = isColdOnlyHotRequest ? 'NORMAL' : spec.iceLevel;
      const orderIsHot = isColdOnlyHotRequest ? false : spec.isHot;

      const hasVipBadge = Boolean(nextState.vipUsers?.[userId]);
      const hasFollowerBadge = Boolean(
        nextState.followedUserIds?.includes(userId) ||
          nextState.unlockedToppingUserIds?.includes(userId)
      );
      const ownerPerksEnabled = isHonoraryOwnerActive(nextState, now);
      const finalToppings = ownerPerksEnabled
        ? addFreeOwnerTopping(spec.toppings, spec.recipeId, orderIsHot)
        : spec.toppings;
      const finalSpecialName =
        finalToppings.length !== spec.toppings.length
          ? resolveOrderSpecialName(spec.recipeId, finalToppings, flavorShot, nextState.config.language)
          : secretComboName;

      createdOrders.push({
        orderId: createOrderId('order'),
        user: { ...user, id: userId },
        recipeId: spec.recipeId,
        toppings: finalToppings,
        secretComboName: finalSpecialName,
        ...(flavorShot ? { flavorShot } : {}),
        ...(spec.noBuiltInPearls ? { noBuiltInPearls: true } : {}),
        ...(lockedToppingsBySpec[i].length > 0 ? { lockedToppings: lockedToppingsBySpec[i] } : {}),
        ...(spec.isHousePick ? { isHousePick: true } : {}),
        sugarLevel: spec.sugarLevel,
        iceLevel: orderIceLevel,
        isHot: orderIsHot,
        isSeparateIce: spec.isSeparateIce,
        isExtraBold: spec.isExtraBold,
        isExtraCreamy: spec.isExtraCreamy,
        hasChatSizeRequest: spec.hasChatSizeRequest,
        hasChatToppingRequest: spec.hasChatToppingRequest,
        isVip: false,
        ...(hasVipBadge ? { hasVipBadge: true } : {}),
        ...(hasFollowerBadge ? { hasFollowerBadge: true } : {}),
        isSignature: false,
        isGlowUpgraded: false,
        createdAt: now,
        lastActiveAt: now,
      });
    }

    if (createdOrders.length === 0 && sawSoldOut) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    if (createdOrders.length > 0) {
      const { orders: finalOrders, isOwnerOrder } = applyHonoraryOwnerOrderPerks(
        createdOrders,
        nextState,
        userId,
        now
      );
      spamRecord.lastOrderAt = now;
      spamRecord.switchCount = 0;
      spamRecord.totalOrdersPlaced = (spamRecord.totalOrdersPlaced ?? 0) + finalOrders.length;
      const totalUserCups = spamRecord.totalOrdersPlaced;
      const firstOrder = finalOrders[0];
      const firstRequestedHot = Boolean(requestedSpecs[0]?.isHot || firstOrder.isHot);
      const prevHistory = nextState.customerHistory?.[userId];
      const isRegularCustomer = (prevHistory?.orderCount ?? 0) >= 1 && !isVirtualIdleGuest;
      const isSameRecipeAsLast = Boolean(
        isRegularCustomer && prevHistory?.lastRecipeId === firstOrder.recipeId
      );
      const nextHistoryEntry: CustomerHistoryEntry = {
        orderCount: (prevHistory?.orderCount ?? 0) + finalOrders.length,
        lastRecipeId: finalOrders[finalOrders.length - 1].recipeId,
      };
      const nextCustomerHistory = isVirtualIdleGuest
        ? nextState.customerHistory
        : appendCappedRecord(
            nextState.customerHistory,
            userId,
            nextHistoryEntry,
            GAMEPLAY_LIMITS.UNLOCKED_USERS_MAX_TRACKED
          );

      const drinkDisplayLabel = formatDrinkOrderLabel(
        firstOrder.recipeId,
        firstOrder.toppings,
        nextState.config.language,
        firstOrder.secretComboName
      );
      const speechText = isRegularCustomer && !firstOrder.isHousePick && !showFollowHint
        ? formatRegularCustomerOrderLine(
            user.nickname,
            drinkDisplayLabel,
            nextState.config.language,
            isSameRecipeAsLast
          )
        : formatOrderSpeechBubble(
            user.nickname,
            firstOrder.recipeId,
            nextState.config.language,
            totalUserCups,
            finalOrders.length,
            firstOrder.sugarLevel,
            firstOrder.iceLevel,
            firstRequestedHot,
            firstOrder.isSeparateIce,
            firstOrder.isExtraBold,
            firstOrder.isExtraCreamy,
            firstOrder.hasChatSizeRequest,
            firstOrder.hasChatToppingRequest,
            firstOrder.toppings,
            firstOrder.secretComboName
          );
      const housePickSpeech = firstOrder.isHousePick
        ? formatHousePickLine(
            HOUSE_PICK_BUBBLE[nextState.config.language],
            user.nickname,
            formatDrinkOrderLabel(firstOrder.recipeId, firstOrder.toppings, nextState.config.language)
          )
        : null;
      const orderSpeech = {
        // Locked viewer: confirm the main cup they get AND show the bilingual unlock nudge
        text:
          housePickSpeech ??
          (showFollowHint
            ? `${speechText} ${formatToppingFollowAddHint(lockedOrderToppings, nextState.config.language, user.nickname)}`
            : speechText),
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      };

      const isCurrentlyDancing = now < nextState.danceUntil;
      let nextSpeech = orderSpeech;
      if (!showFollowHint && isCurrentlyDancing && nextState.bartenderSpeech) {
        nextSpeech = nextState.bartenderSpeech;
      }
      nextState = {
        ...nextState,
        inventory: workingInventory,
        vipQueue: isOwnerOrder ? insertVipOrdersByTier(nextState.vipQueue, finalOrders, 'SUPER') : nextState.vipQueue,
        normalQueue: isOwnerOrder ? nextState.normalQueue : [...nextState.normalQueue, ...finalOrders],
        customerHistory: nextCustomerHistory,
        bartenderSpeech: nextSpeech,
      };
      const wasIdleBeforeOrder = nextState.activeDrink === null;
      nextState = promoteNextFromQueue(nextState, now);
      if (wasIdleBeforeOrder && nextState.activeDrink) {
        // Kickstart progress > 0 immediately on the exact arrival frame so barista & HUD react in 0ms
        nextState = {
          ...nextState,
          activeDrink: {
            ...nextState.activeDrink,
            progress: 1.5,
          },
          activeSlots: [
            {
              ...nextState.activeDrink,
              progress: 1.5,
            },
            null,
          ],
        };
      }
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'chat_pop',
          ttsHint: {
                kind: 'order',
                nickname: firstOrder.user.nickname,
                recipeId: firstOrder.recipeId,
                cups: finalOrders.map((o) => ({
                  recipeId: o.recipeId,
                  toppings: [...o.toppings],
                  ...(o.secretComboName ? { secretComboName: o.secretComboName } : {}),
                  isHot: Boolean(o.isHot),
                })),
                totalUserCups,
                batchCupsCount: finalOrders.length,
                sugarLevel: firstOrder.sugarLevel,
                iceLevel: firstOrder.iceLevel,
                isHot: firstRequestedHot,
                isSeparateIce: firstOrder.isSeparateIce,
                isExtraBold: firstOrder.isExtraBold,
                isExtraCreamy: firstOrder.isExtraCreamy,
                hasChatSizeRequest: firstOrder.hasChatSizeRequest,
                hasChatToppingRequest: firstOrder.hasChatToppingRequest,
                secretComboName: firstOrder.secretComboName,
                toppings: firstOrder.toppings,
                ...(firstOrder.isHousePick ? { isHousePick: true } : {}),
                ...(isRegularCustomer ? { isRegularCustomer: true, isSameRecipeAsLast } : {}),
                ...(showFollowHint ? { lockedToppings: lockedOrderToppings } : {}),
              },
        },
      };
      }
    }
  }

  // If user is queued (not brewing yet) and interacts with flavor/recipe keywords
  if (isAlreadyQueued && parsed.hasFlavorModifier) {
    let targetOrderId: string | null = null;
    let targetOrder: DrinkOrder | null = null;
    for (let i = nextState.vipQueue.length - 1; i >= 0; i -= 1) {
      if (normalizeUserId(nextState.vipQueue[i].user) === userId) {
        targetOrderId = nextState.vipQueue[i].orderId;
        targetOrder = nextState.vipQueue[i];
        break;
      }
    }
    if (!targetOrderId || !targetOrder) {
      for (let i = nextState.normalQueue.length - 1; i >= 0; i -= 1) {
        if (normalizeUserId(nextState.normalQueue[i].user) === userId) {
          targetOrderId = nextState.normalQueue[i].orderId;
          targetOrder = nextState.normalQueue[i];
          break;
        }
      }
    }

    if (!targetOrderId || !targetOrder) {
      return { state: nextState, effects: {} };
    }

    const resolved = resolveUpdatedOrderPreferences(targetOrder, parsed, isUserUnlocked);
    const nextRecipeId = resolved.recipeId;
    const { isRecipeChanged, hasAnyChange } = resolved;

    const resolveNextLockedToppings = (
      existing: readonly ToppingId[] | undefined,
      resetExisting: boolean
    ): ToppingId[] | undefined => {
      if (isUserUnlocked && !resolved.requestedLockedTopping) {
        return undefined;
      }
      const base = resetExisting ? [] : (existing ?? []);
      const merged = resolved.requestedLockedTopping
        ? mergeUniqueToppings(base, resolved.lockedToppings)
        : [...base];
      return merged.length > 0 ? merged : undefined;
    };

    // CASE 1: The user repeatedly typed the exact same order (e.g. typing "matcha" multiple times).
    // Do NOT treat this as a flavor switch. Reassure them their drink is in queue without spamming.
    if (!hasAnyChange) {
      if (resolved.requestedLockedTopping) {
        const nextLocked = resolveNextLockedToppings(targetOrder.lockedToppings, false);
        const attachLocked = (order: DrinkOrder): DrinkOrder =>
          order.orderId === targetOrderId ? { ...order, lockedToppings: nextLocked } : order;
        nextState = {
          ...nextState,
          vipQueue: nextState.vipQueue.map(attachLocked),
          normalQueue: nextState.normalQueue.map(attachLocked),
        };
        if (!claimFollowHintSlot(spamRecord, now)) {
          return { state: nextState, effects: {} };
        }
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname),
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chat_pop',
            ttsHint: {
              kind: 'follow_hint',
              nickname: user.nickname,
              recipeId: targetOrder.recipeId,
              lockedToppings: resolved.lockedToppings,
            },
          },
        };
      }

      const canShowReminder =
        spamRecord.lastReminderAt === 0 ||
        now - spamRecord.lastReminderAt >= GAMEPLAY_LIMITS.WAITING_REMINDER_COOLDOWN_MS;

      if (!canShowReminder) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastReminderAt = now;
      const reminderSpeech = formatOrderWaitingReminderSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language
      );
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: reminderSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chat_pop',
        },
      };
    }

    // CASE 2: The drink recipe is the same, but the user adjusted preference (sugar, ice, hot, bold, creamy, toppings).
    if (!isRecipeChanged) {
      const currentModifierEdits = targetOrder.modifierUpdateCount ?? 0;
      if (currentModifierEdits >= GAMEPLAY_LIMITS.MAX_MODIFIER_UPDATES_PER_ORDER) {
        const canShowLockNotice =
          spamRecord.lastModifierAt === 0 ||
          now - spamRecord.lastModifierAt >= GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
        if (!canShowLockNotice) {
          return { state: nextState, effects: {} };
        }
        spamRecord.lastModifierAt = now;
        const msg = getMessages(nextState.config.language);
        return {
          state: {
            ...nextState,
            bartenderSpeech: {
              text: msg.maxModifiersReachedSpeech,
              expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
            },
          },
          effects: {
            sfxToPlay: 'chime',
          },
        };
      }

      const isModifierOnCooldown =
        spamRecord.lastModifierAt > 0 &&
        now - spamRecord.lastModifierAt < GAMEPLAY_LIMITS.MODIFIER_UPDATE_COOLDOWN_MS;
      if (isModifierOnCooldown) {
        registerSpamViolation(spamRecord, now);
        return { state: nextState, effects: {} };
      }
      spamRecord.lastModifierAt = now;

      const nextSecretComboName = resolveOrderSpecialName(
        targetOrder.recipeId,
        resolved.toppings,
        resolved.flavorShot,
        nextState.config.language
      );

      const nextLockedToppings = resolveNextLockedToppings(targetOrder.lockedToppings, false);
      const baseToppings =
        isHonoraryOwnerActive(nextState, now)
          ? addFreeOwnerTopping(resolved.toppings, targetOrder.recipeId, resolved.isHot)
          : resolved.toppings;
      const effectiveSecretComboName =
        resolveOrderSpecialName(targetOrder.recipeId, baseToppings, resolved.flavorShot, nextState.config.language) ??
        nextSecretComboName;

      const updateOrder = (order: DrinkOrder): DrinkOrder => {
        if (order.orderId !== targetOrderId) return order;
        return {
          ...order,
          toppings: baseToppings,
          secretComboName: effectiveSecretComboName,
          flavorShot: resolved.flavorShot,
          noBuiltInPearls: resolved.noBuiltInPearls || undefined,
          lockedToppings: nextLockedToppings,
          sugarLevel: resolved.sugarLevel,
          iceLevel: resolved.iceLevel,
          isHot: resolved.isHot,
          isSeparateIce: resolved.isSeparateIce,
          isExtraBold: resolved.isExtraBold,
          isExtraCreamy: resolved.isExtraCreamy,
          modifierUpdateCount: currentModifierEdits + 1,
        };
      };
      const modifierSpeech = formatOrderModifierUpdatedSpeech(
        user.nickname,
        targetOrder.recipeId,
        nextState.config.language,
        resolved.isHot,
        resolved.addedToppings,
        resolved.toppings,
        nextSecretComboName
      );
      const showModifierFollowHint = resolved.requestedLockedTopping && claimFollowHintSlot(spamRecord, now);
      const modifierBubbleText = showModifierFollowHint
        ? `${modifierSpeech} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname)}`
        : modifierSpeech;
      nextState = {
        ...nextState,
        vipQueue: nextState.vipQueue.map(updateOrder),
        normalQueue: nextState.normalQueue.map(updateOrder),
        bartenderSpeech: {
          text: modifierBubbleText,
          expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
        },
      };
      return {
        state: nextState,
        effects: {
          sfxToPlay: 'shaker',
          ...(showModifierFollowHint
            ? {
                ttsHint: {
                  kind: 'follow_hint' as const,
                  nickname: user.nickname,
                  recipeId: targetOrder.recipeId,
                  lockedToppings: resolved.lockedToppings,
                },
              }
            : {}),
        },
      };
    }

    // CASE 3: Legitimate flavor switch to a different recipe (e.g. matcha -> tradao).
    const currentOrderSwitches = targetOrder.flavorSwitchCount ?? 0;
    if (currentOrderSwitches >= GAMEPLAY_LIMITS.MAX_FLAVOR_SWITCHES_PER_ORDER) {
      const canShowLockNotice =
        spamRecord.lastSwitchAt === 0 ||
        now - spamRecord.lastSwitchAt >= GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
      if (!canShowLockNotice) {
        return { state: nextState, effects: {} };
      }
      spamRecord.lastSwitchAt = now;
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.maxSwitchesReachedSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {
          sfxToPlay: 'chime',
        },
      };
    }

    const isSwitchOnCooldown =
      spamRecord.lastSwitchAt > 0 &&
      now - spamRecord.lastSwitchAt < GAMEPLAY_LIMITS.FLAVOR_SWITCH_COOLDOWN_MS;
    if (isSwitchOnCooldown) {
      registerSpamViolation(spamRecord, now);
      return { state: nextState, effects: {} };
    }

    let workingInventory = nextState.inventory;
    if (!isUnlimited && !isRecipeAvailable(workingInventory, nextRecipeId)) {
      const msg = getMessages(nextState.config.language);
      return {
        state: {
          ...nextState,
          bartenderSpeech: {
            text: msg.soldOutSpeech,
            expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
          },
        },
        effects: {},
      };
    }

    spamRecord.lastSwitchAt = now;
    spamRecord.switchCount = (spamRecord.switchCount ?? 0) + 1;
    const currentSwitchCount = spamRecord.switchCount;

    if (!isUnlimited) {
      workingInventory = refundDrinkStock(workingInventory, targetOrder.recipeId);
      workingInventory = deductDrinkStock(
        workingInventory,
        nextRecipeId,
        nextState.config.autoRestockEnabled,
        now
      );
    }

    const nextToppings = isHonoraryOwnerActive(nextState, now)
      ? addFreeOwnerTopping(resolved.toppings, nextRecipeId, resolved.isHot)
      : resolved.toppings;
    const nextSecretComboName = resolveOrderSpecialName(
      nextRecipeId,
      nextToppings,
      resolved.flavorShot,
      nextState.config.language
    );
    const nextLockedToppings = resolveNextLockedToppings(targetOrder.lockedToppings, true);

    const updateOrder = (order: DrinkOrder): DrinkOrder => {
      if (order.orderId !== targetOrderId) return order;
      return {
        ...order,
        recipeId: nextRecipeId,
        toppings: nextToppings,
        secretComboName: nextSecretComboName,
        flavorShot: resolved.flavorShot,
        noBuiltInPearls: resolved.noBuiltInPearls || undefined,
        lockedToppings: nextLockedToppings,
        sugarLevel: resolved.sugarLevel,
        iceLevel: resolved.iceLevel,
        isHot: resolved.isHot,
        isSeparateIce: resolved.isSeparateIce,
        isExtraBold: resolved.isExtraBold,
        isExtraCreamy: resolved.isExtraCreamy,
        flavorSwitchCount: currentOrderSwitches + 1,
      };
    };

    const msg = getMessages(nextState.config.language);
    const recipeName = formatDrinkOrderLabel(nextRecipeId, resolved.toppings, nextState.config.language);

    let switchBubbleText = `${msg.flavorUpdatedPrefix} ${recipeName}`;
    if (currentSwitchCount >= 3) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `${user.nickname} changed again! 😂`
          : `${user.nickname} đổi nhiều lần quá nha! 😂`;
    } else if (currentSwitchCount === 2) {
      switchBubbleText =
        nextState.config.language === 'EN'
          ? `Switched 2nd time, ${user.nickname}! 🍹`
          : `Đổi món lần 2 nè ${user.nickname}! 🍹`;
    }
    const showSwitchFollowHint = resolved.requestedLockedTopping && claimFollowHintSlot(spamRecord, now);
    if (showSwitchFollowHint) {
      // Close the plain "Đổi món: X" line before the bilingual unlock nudge
      const closedText = /[\p{L}\p{N}]$/u.test(switchBubbleText) ? `${switchBubbleText}!` : switchBubbleText;
      switchBubbleText = `${closedText} ${formatToppingFollowAddHint(resolved.lockedToppings, nextState.config.language, user.nickname)}`;
    }

    nextState = {
      ...nextState,
      vipQueue: nextState.vipQueue.map(updateOrder),
      normalQueue: nextState.normalQueue.map(updateOrder),
      inventory: workingInventory,
      bartenderSpeech: {
        text: switchBubbleText,
        expiresAt: now + GAMEPLAY_LIMITS.SPEECH_TTL_MS,
      },
    };
    return {
      state: nextState,
      effects: {
        sfxToPlay: 'shaker',
        ttsHint: {
          kind: 'switch',
          nickname: user.nickname,
          recipeId: nextRecipeId,
          switchCount: currentSwitchCount,
          ...(showSwitchFollowHint ? { lockedToppings: resolved.lockedToppings } : {}),
        },
      },
    };
  }

  return { state: nextState, effects: {} };
}
