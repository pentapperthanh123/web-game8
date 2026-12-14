import { getBaristaPhrases } from '../baristaVoice';
import { buildSisterGreetingVariants } from '../chatGreeting';
import { composeDialogue } from '../dialogue/dialogueComposer';
import { DIALOGUE_INTENT } from '../dialogue/packs/dialogueTypes';
import { getRecipeLabel } from '../recipes';
import type { Language, MishapKind, RecipeId, RushBanterKind, ToppingId } from '../types';
import { formatDrinkOrderLabel } from './orderSpeech';
import { pickNonRepeatingVariant, pickRandomVariant, sanitizeTtsNickname } from './speechHelpers';

import { formatToppingNameList } from './orderSpeech';
export function formatTtsLikeCheerMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'likeCheer'));
}

const RUSH_TTS_GROUPS: Readonly<Record<RushBanterKind, 'rushRecruit' | 'rushRaisePay' | 'rushSelfCheer'>> = {
  RECRUIT: 'rushRecruit',
  RAISE_PAY: 'rushRaisePay',
  SELF_CHEER: 'rushSelfCheer',
};

const RUSH_BUBBLE_VARIANTS: Record<Language, Record<RushBanterKind, readonly string[]>> = {
  EN: {
    RECRUIT: [
      'Exhausted! Hire more staff pls! 😵',
      'Rush hour! Send CV in chat pls! 🥺',
      'Arms dying! Need backup ASAP! 💦',
      'Send CV! Paid in free matcha! 📋',
    ],
    RAISE_PAY: [
      'Boss raise my salary pls! 💸',
      'Overload! Need 2x pay + bonus! 🤑',
      '200% speed! Give raise now boss! 💰',
      'Solo carrying live! Raise pay 🙏',
    ],
    SELF_CHEER: [
      'Keep going! For a cozy holiday! 🧧✨',
      'Do not quit! Eyes on bonus! 💪🔥',
      'You got this! Shake for New Year! 🎉',
      'Tired? Nope! Push for big feast! 🥟',
    ],
  },
  VI: {
    RECRUIT: [
      'Mệt xỉu! Tuyển thêm NV đi! 😵',
      'Quá tải rồi! Nạp CV qua chat đi! 🥺',
      'Cần đồng đội phụ quầy gấp! 💦',
      'Tuyển gấp phụ múc trân châu! 🧋',
    ],
    RAISE_PAY: [
      'Chủ quán ơi tăng lương đi! 💸',
      'Bão đơn vầy phải x2 lương nha! 🤑',
      'Gánh cả quầy! Đòi tăng lương 💰',
      'Chủ quán ơi thưởng nóng gấp! 🙏',
    ],
    SELF_CHEER: [
      'Cố lên vì 1 cái Tết ấm no! 🧧✨',
      'Gồng mình chạy KPI nào tôi ơi! 💪',
      'Cố lên vì nồi thịt kho tàu! 🔥',
      'Không xỉu! Quyết đón Tết ấm no! 🎉',
    ],
  },
};

export function formatTtsFatigueMessage(
  language: Language,
  action: RushBanterKind = 'RECRUIT'
): string {
  const variants = getBaristaPhrases(language, RUSH_TTS_GROUPS[action] ?? RUSH_TTS_GROUPS.RECRUIT);
  return pickNonRepeatingVariant(variants, `fatigue_tts_${language}_${action}`);
}

export function formatFatigueSpeechBubble(
  language: Language,
  action: RushBanterKind = 'RECRUIT'
): string {
  const variants = RUSH_BUBBLE_VARIANTS[language][action] ?? RUSH_BUBBLE_VARIANTS[language].RECRUIT;
  return pickNonRepeatingVariant(variants, `fatigue_bubble_${language}_${action}`);
}

export function formatHeartRechargeSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return pickRandomVariant([
      'Recharged and hyped up! 💪',
      'Full energy again! Thanks fam! ⚡',
    ]);
  }
  return pickRandomVariant([
    'Hồi sức 100% đầy năng lượng! 💪✨',
    'Quán sung sức trở lại! Chiến tiếp! ⚡',
    'Đủ năng lượng rồi! Cảm ơn cả nhà! 🥰',
  ]);
}

export function formatTurboActivatedSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return 'MAX ENERGY! TURBO MODE ON ⚡🔥';
  }
  return 'MAX NĂNG LƯỢNG! SIÊU TỐC ⚡🔥';
}

/** TikTok gift names are short Latin labels ("Rose", "Finger Heart"); keep letters, digits and spaces only. */
function sanitizeTtsGiftName(giftName: string): string {
  return giftName
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

/**
 * Thank-you without a dance: a finished gift combo ("thanks for 30 Rose") when `count` is given, otherwise a
 * gift that arrived while the dance queue was full.
 */
export function formatTtsGiftThanksMessage(
  nickname: string,
  language: Language,
  giftName?: string,
  count?: number
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const cleanGift = giftName ? sanitizeTtsGiftName(giftName) : '';
  if (count && count > 1) {
    const giftLabel = cleanGift || (language === 'EN' ? 'gifts' : 'món quà');
    if (language === 'EN') {
      return pickRandomVariant([
        `Wow, ${cleanName} sent ${count} ${giftLabel}! Thank you so much!`,
        `A ${count} ${giftLabel} combo from ${cleanName}! You're amazing!`,
      ]);
    }
    return pickRandomVariant([
      `Trời ơi ${cleanName} tặng liền ${count} ${giftLabel} luôn! Cảm ơn bạn nhiều lắm nha!`,
      `Combo ${count} ${giftLabel} từ ${cleanName} nè cả nhà ơi! Thương ghê luôn á!`,
    ]);
  }
  if (language === 'EN') {
    return pickRandomVariant([
      `Thank you ${cleanName} for the gift!`,
      `${cleanName}, thank you so much for the sweet gift!`,
    ]);
  }
  return pickRandomVariant([
    `Cảm ơn ${cleanName} nhiều lắm luôn nha!`,
    `Quà của ${cleanName} nè, cảm ơn bạn yêu nhiều lắm!`,
  ]);
}

/** Short speech-banner text for a bar-crew / invite batch without restricted CTA words. */
export function formatSocialThanksSpeech(
  kind: 'FOLLOW' | 'SHARE',
  names: readonly string[],
  total: number,
  language: Language
): string {
  const extra = total - names.length;
  let suffix = '';
  if (extra > 0) {
    suffix = language === 'EN' ? ` +${extra}` : ` +${extra} bạn`;
  }
  const who = `${names.join(', ')}${suffix}`;
  if (language === 'EN') {
    const enFollowVariants: readonly string[] = [
      `Welcome ${who} — Regular Guest! 🎉`,
      `Yay ${who}! Full toppings unlocked! ✨`,
      `Regular pass for ${who}! Full Topping! 🧋`,
      `Happy to see ${who} join our regulars! 💛`,
    ];
    const enShareVariants: readonly string[] = [
      `Thanks ${who} for cheering on the cafe! 🎉`,
      `Big thanks ${who}! Free toppings for you! ✨`,
      `So sweet ${who}! Full toppings unlocked! 💖`,
      `Cheers ${who} for supporting the bar! 🧋`,
    ];
    return pickNonRepeatingVariant(
      kind === 'FOLLOW' ? enFollowVariants : enShareVariants,
      `social_speech_en_${kind}`
    );
  }
  const viFollowVariants: readonly string[] = [
    `Chào mừng Khách Quen ${who}! Full Topping! 🎉`,
    `Yay ${who} thành Khách Quen rồi! Mở full Topping! ✨`,
    `Trao thẻ Khách Quen cho ${who} nè! Full Topping! 🧋`,
    `Mừng ${who} gia nhập hội Khách Quen nha! 💛`,
  ];
  const viShareVariants: readonly string[] = [
    `Cảm ơn ${who} đã ủng hộ quán nha! 🎉`,
    `Thương ${who} ghê! Tặng full Topping luôn! ✨`,
    `Cảm ơn ${who} nhiều nha, mở khóa Topping liền! 💖`,
    `Quán cảm ơn ${who} nha, gọi thêm Topping thoải mái! 🧋`,
  ];
  return pickNonRepeatingVariant(
    kind === 'FOLLOW' ? viFollowVariants : viShareVariants,
    `social_speech_vi_${kind}`
  );
}

/** Spoken thanks for regular guests / supportive visitors, highlighting personal unlocked toppings. */
export function formatTtsSocialThanksMessage(
  kind: 'FOLLOW' | 'SHARE',
  names: readonly string[],
  total: number,
  language: Language
): string {
  const clean = names.map((n) => sanitizeTtsNickname(n, language));
  const extra = total - clean.length;
  const andWord = language === 'EN' ? 'and' : 'và';
  let who = clean.join(` ${andWord} `);
  if (extra > 0) who = `${clean.join(', ')} ${andWord} ${extra} ${language === 'EN' ? 'more friends' : 'bạn nữa'}`;
  if (language === 'EN') {
    const enFollowVariants: readonly string[] = [
      `Welcome ${who} as a Regular Guest! All free toppings are now unlocked for you!`,
      `Yay ${who}, thank you for becoming a regular! Your cup gets full free toppings from now on!`,
      `So happy to have ${who} as our regular guest! Full toppings unlocked just for you, enjoy!`,
      `Cheers ${who}! Regular guest perks activated, feel free to add any toppings you love!`,
    ];
    const enShareVariants: readonly string[] = [
      `Thank you ${who} for cheering for the cafe! All free toppings are now unlocked for you!`,
      `Big thanks ${who} for supporting the live! Enjoy free extra toppings in your drinks today!`,
      `So sweet of you ${who}! Full toppings are unlocked for your orders now, pick your favorite!`,
      `Thank you so much ${who}! You unlocked full free toppings at the bar!`,
    ];
    return pickNonRepeatingVariant(
      kind === 'FOLLOW' ? enFollowVariants : enShareVariants,
      `social_tts_en_${kind}`
    );
  }
  const viFollowVariants: readonly string[] = [
    `Chào mừng Khách Quen ${who} nha! Mình đã mở khóa full topping miễn phí riêng cho bạn rồi đó!`,
    `Yay cảm ơn ${who} đã trở thành Khách Quen! Toàn bộ topping miễn phí đã mở cho riêng bạn rồi nè!`,
    `Mừng ${who} gia nhập hội Khách Quen nha! Từ giờ bạn được mở khóa full topping mỗi khi gọi món đó!`,
    `Okela ${who} ơi! Thẻ Khách Quen đã kích hoạt, bạn tha hồ thêm trân châu hay bánh flan miễn phí nha!`,
    `Quán cảm ơn Khách Quen ${who} nhiều nha! Đặc quyền full topping đã bật cho tài khoản của bạn rồi nè!`,
  ];
  const viShareVariants: readonly string[] = [
    `Cảm ơn ${who} đã ghé ủng hộ quán nha! Mình đã mở khóa full topping miễn phí cho bạn rồi nè!`,
    `Thương ${who} nhiều nha! Quán mở khóa toàn bộ topping miễn phí cho bạn gọi món thả ga luôn!`,
    `Cảm ơn ${who} đã tiếp sức cho quán nha! Giờ bạn được mở khóa full topping miễn phí rồi đó!`,
    `Xịn quá ${who} ơi, cảm ơn bạn đã ủng hộ live! Toàn bộ topping đã mở khóa riêng cho bạn rồi nè!`,
    `Quán cảm ơn ${who} rất nhiều! Bạn vừa được mở khóa full topping miễn phí khi đặt nước nha!`,
  ];
  return pickNonRepeatingVariant(
    kind === 'FOLLOW' ? viFollowVariants : viShareVariants,
    `social_tts_vi_${kind}`
  );
}

/** Announcement when a big-gift show starts. */
export function formatTtsGiftSpectacleMessage(
  kind: 'GOLDEN_HOUR' | 'SHOP_PARTY' | 'HONORARY_OWNER' | 'STAR_NIGHT' | 'LEGEND',
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    // Thank the viewer only: the perks are shown, never announced as a reward for gifting
    if (kind === 'STAR_NIGHT') {
      return `Wow, thank you so much ${cleanName}! Look at the stars over the bar tonight!`;
    }
    if (kind === 'LEGEND') {
      return `${cleanName}, thank you so, so much! The whole bar says hello to you!`;
    }
    if (kind === 'GOLDEN_HOUR') {
      return `Thank you ${cleanName}! The bar is glowing tonight!`;
    }
    if (kind === 'SHOP_PARTY') {
      return `Thank you ${cleanName}! Party vibes at the counter!`;
    }
    return `Thank you so much ${cleanName}, welcome to the bar!`;
  }
  if (kind === 'STAR_NIGHT') {
    return `Ôi cảm ơn ${cleanName} nhiều lắm! Cả quán cùng ngắm trời sao nè!`;
  }
  if (kind === 'LEGEND') {
    return `Cảm ơn ${cleanName} rất rất nhiều nha! Cả quán gửi lời chào bạn!`;
  }
  if (kind === 'GOLDEN_HOUR') {
    return `Cảm ơn ${cleanName} nha! Quán lung linh hẳn lên luôn!`;
  }
  if (kind === 'SHOP_PARTY') {
    return `Cảm ơn ${cleanName} nha! Cả quán cùng vui nào!`;
  }
  return `Cảm ơn ${cleanName} nhiều lắm, chào mừng bạn ghé quán nha!`;
}

export function formatTtsTurboMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'turbo'));
}

export function formatTtsSwitchFlavorMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  switchCount = 1
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);

  if (switchCount >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Hey ${cleanName}, you're changing your mind so many times! Switched to ${drinkLabel} for you!`,
        `Whoa ${cleanName}, can't decide huh? Changed over to ${drinkLabel} one more time!`,
        `Haha ${cleanName}, you're switching drinks so much! Making ${drinkLabel} for you now!`,
      ]);
    }
    return pickRandomVariant([
      `Trời ơi ${cleanName} ơi, bạn đổi món nhiều lần quá nha! Đổi sang ${drinkLabel} lần chót nè!`,
      `Gì dợ ${cleanName}, phân vân dữ vậy nè! Thôi đổi qua ${drinkLabel} cho bạn yêu luôn á nha!`,
      `Đổi hoài luôn á ${cleanName} ơi, làm chủ quán chóng mặt nha! Đã chuyển qua ${drinkLabel} rồi nè!`,
      `${cleanName} ơi đổi nữa là tính tiền gấp đôi á nha! Giỡn xíu chứ đã đổi sang ${drinkLabel} rồi nè!`,
    ]);
  }

  if (switchCount === 2) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got it ${cleanName}, switched your cup to ${drinkLabel} again!`,
        `No worries ${cleanName}, switching over to ${drinkLabel} for you!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} đổi món nữa nè, okila đổi sang ${drinkLabel} cho bạn liền nha!`,
      `Lại đổi nữa ta ơi! Chốt lại ly ${drinkLabel} cho ${cleanName} rồi nè!`,
    ]);
  }

  if (language === 'EN') {
    return `Switched ${cleanName}'s cup to ${drinkLabel} right away!`;
  }
  return `Okila ${cleanName} ơi, đã đổi món sang ${drinkLabel} cho bạn yêu rồi nè!`;
}

export function formatTtsWakeUpMessage(language: Language): string {
  return pickRandomVariant(getBaristaPhrases(language, 'wakeUp'));
}

export function formatOverLimitSpeechBubble(language: Language, maxAllowed: number): string {
  if (maxAllowed <= 0) {
    return language === 'EN' ? 'Queue full! Wait a bit 🙏' : 'Đủ số ly rồi! Chờ xíu nha 🙏';
  }
  if (language === 'EN') {
    return `Max ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''}! Pick again 🙏`;
  }
  return `Tối đa ${maxAllowed} ly! Chọn lại nha 🙏`;
}

export function formatTtsOverLimitMessage(
  nickname: string,
  maxAllowed: number,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (maxAllowed <= 0) {
    if (language === 'EN') {
      return `Sorry ${cleanName}, you already reached the cup limit in queue! Please wait until your current cups are done!`;
    }
    return `Úi ${cleanName} ơi, bạn đã đủ số ly tối đa rồi nè! Chờ quán pha xong rồi hãy đặt tiếp để tránh spam nha!`;
  }
  if (language === 'EN') {
    return pickRandomVariant([
      `Whoa ${cleanName}, that's too many cups! Order cancelled — please pick again up to ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''} only!`,
      `Sorry ${cleanName}, max ${maxAllowed} cup${maxAllowed > 1 ? 's' : ''} per order! Please choose again cleanly!`,
    ]);
  }
  return pickRandomVariant([
    `Úi ${cleanName} ơi đặt nhiều quá số lượng rồi, quán xin hủy lượt này nha! Bạn chọn lại tối đa ${maxAllowed} ly thôi để tránh spam nhé!`,
    `Quá số lượng rồi ${cleanName} ơi! Mỗi lượt chỉ nhận tối đa ${maxAllowed} ly thôi, bạn chọn lại giúp quán nha!`,
  ]);
}

export function formatOrderWaitingReminderSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return pickRandomVariant([
      `Hang tight ${cleanName}, your ${drinkLabel} is in queue! 🍵`,
      `${cleanName}, your ${drinkLabel} is coming up soon! ⏳`,
      `Got your ${drinkLabel} order, ${cleanName}! Brewing shortly! ✨`,
    ]);
  }
  return pickRandomVariant([
    `${cleanName} ơi, ly ${drinkLabel} đang trong hàng chờ nè! Quán làm liền nha 🍵`,
    `Ly ${drinkLabel} của ${cleanName} đang đợi pha rồi nè, chờ xíu nha! ⏳`,
    `${cleanName} yên tâm nha, quán nhớ đơn ${drinkLabel} của bạn rồi nè! ✨`,
  ]);
}

export function formatBrewingActiveReminderSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return `Currently brewing ${drinkLabel} for ${cleanName}! Please wait for your turn 🙏`;
  }
  return `Đang pha ${drinkLabel} cho bạn ${cleanName} rồi nha, vui lòng đợi lượt tiếp theo giúp quán nhé! 🙏`;
}

export function formatTtsBrewingActiveReminderMessage(
  nickname: string,
  recipeId: RecipeId,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return `Currently brewing ${drinkLabel} for ${cleanName}! Please wait for the next turn!`;
  }
  return pickRandomVariant([
    `Quán đang pha ${drinkLabel} cho bạn ${cleanName} rồi nha, vui lòng đợi lượt tiếp theo giúp quán nhé!`,
    `Ly ${drinkLabel} của ${cleanName} đang được pha trên quầy rồi nè, bạn yêu đợi nhận ly xong hẵng đặt lượt tiếp theo nha!`,
  ]);
}

export function formatOrderModifierUpdatedSpeech(
  nickname: string,
  recipeId: RecipeId,
  language: Language,
  isHot = false,
  addedToppings: readonly ToppingId[] = [],
  toppings: readonly ToppingId[] = [],
  secretComboName?: string
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (addedToppings.length > 0) {
    // Say what went in: "Đã thêm bánh plan cho X: Trà sữa trân châu thêm bánh plan nè!"
    const cupLabel = formatDrinkOrderLabel(recipeId, toppings, language, secretComboName);
    return language === 'EN'
      ? `Added ${formatToppingNameList(addedToppings, language)} for ${cleanName}: ${cupLabel}! 🧋`
      : `Đã thêm ${formatToppingNameList(addedToppings, language)} cho ${cleanName}: ${cupLabel} nè! 🧋`;
  }
  const drinkLabel = getRecipeLabel(recipeId, language, true);
  if (language === 'EN') {
    return isHot
      ? `Updated ${drinkLabel} to hot for ${cleanName}! ☕♨️`
      : `Updated preferences for ${cleanName}'s ${drinkLabel}! ✨`;
  }
  return isHot
    ? `Đã đổi ${drinkLabel} sang nóng cho ${cleanName} nè! ☕♨️`
    : `Đã chỉnh vị ly ${drinkLabel} cho ${cleanName} nè! ✨`;
}

export function formatRecruitmentSpeechBubble(language: Language): string {
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      'Drop that CV! Paid in boba 🤣',
      'Quiz: Can u shake matcha fast? 😎',
      'Send CV in chat for boss review! 📋',
      'Hired! Morning shift at 6 AM! 😂',
      'Yes! Push for holiday bonus! 🧧',
      'Team up for that pay raise! 💸',
    ], `recruit_bubble_${language}`);
  }
  return pickNonRepeatingVariant([
    'Nạp CV liền! Lương = trà sữa 🤣',
    'Phỏng vấn: Biết lắc matcha k? 😎',
    'Gửi CV qua chat cho chủ quán duyệt! 📋',
    'Ủng hộ tui đòi tăng lương nha! 💸',
    'Cố lên vì 1 cái Tết ấm no! 🧧✨',
    'Cấm uống vụng của khách nha! 🧋',
    'Chốt CV nha! Mai 6h trực quầy 😂',
    'Nhận thưởng Tết cùng cả nhà! 🎉',
  ], `recruit_bubble_${language}`);
}

export function formatTtsRecruitmentTeaseMessage(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Ooh ${cleanName} wants to apply! Drop your CV right here, salary is unlimited iced matcha every day!`,
      `Hey ${cleanName}, help me convince the boss for a pay raise and bonus right now!`,
      `Thanks ${cleanName}! Cheering together for a cozy holiday feast ahead!`,
      `Welcome to the interview ${cleanName}! First test: pick your favorite drink from the menu and bring great energy!`,
    ], `recruit_tts_${language}`);
  }
  return pickNonRepeatingVariant([
    `Ủa ${cleanName} muốn nạp CV ứng tuyển hả? Gửi liền qua đây nha, lương trả bằng trà sữa full topping mỗi ngày luôn á!`,
    `Cảm ơn ${cleanName} cổ vũ nha! Hai đứa mình cố lên vì một cái Tết thật ấm no bánh chưng đầy thịt nè!`,
    `Đúng rồi ${cleanName} ơi, nói phụ tui một tiếng cho chủ quán duyệt tăng lương thưởng Tết liền đi bạn yêu!`,
    `Trời ơi ${cleanName} xin ứng tuyển thiệt hả? Comment chọn liền một món tủ để chủ quán duyệt hồ sơ cái rẹt nè!`,
    `Nghe ${cleanName} nhắc thưởng Tết ấm no là tự nhiên hết mệt ngang luôn á! Cố lên pha tiếp nè cả nhà!`,
  ], `recruit_tts_${language}`);
}

export function formatTtsOrdersPausedMessage(
  isPaused: boolean,
  language: Language
): string {
  const group = isPaused ? 'ordersPaused' : 'ordersOpened';
  return pickNonRepeatingVariant(getBaristaPhrases(language, group), `${group}_${language}`);
}

export function formatTtsSleepyMessage(language: Language): string {
  return pickNonRepeatingVariant(getBaristaPhrases(language, 'sleepy'), `sleepy_${language}`);
}

export function formatTtsFollowHintMessage(
  nickname: string,
  language: Language,
  lockedToppings: readonly ToppingId[] = []
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (lockedToppings.length > 0) {
    const names = formatToppingNameList(lockedToppings, language);
    if (language === 'EN') {
      return pickNonRepeatingVariant(
        [
          `${cleanName}, regular guests at the bar enjoy ${names} free in their cup!`,
          `Hey ${cleanName}, become a regular guest to unlock ${names} for free anytime!`,
          `${cleanName}, unlock regular guest perks so I can scoop ${names} into your drink right away!`,
          `Good news ${cleanName}! Regular guests get ${names} added free on every order!`,
        ],
        'follow_hint_locked_en'
      );
    }
    return pickNonRepeatingVariant(
      [
        `${cleanName} ơi, khách quen của quán luôn được thêm ${names} miễn phí nè!`,
        `${cleanName} muốn thêm ${names} hả? Khách quen được mở khóa miễn phí món topping này luôn đó!`,
        `Nhắc nhỏ ${cleanName} nè, trở thành khách quen là quán múc thêm ${names} đầy ly cho bạn ngay!`,
        `${cleanName} ơi, cứ là khách quen thì ${names} đều được thêm miễn phí không giới hạn nha!`,
      ],
      'follow_hint_locked_vi'
    );
  }
  if (language === 'EN') {
    return pickNonRepeatingVariant(
      [
        `Regular guests at the bar always get extra free toppings, ${cleanName}!`,
        `${cleanName}, regular guests unlock full extra toppings on every drink here!`,
        `Hey ${cleanName}, regular perks give you free pearls, pudding, and cheese foam anytime!`,
      ],
      'follow_hint_open_en'
    );
  }
  return pickNonRepeatingVariant(
    [
      `${cleanName} ơi, khách quen của quán luôn được ưu tiên thêm topping miễn phí nha!`,
      `${cleanName} nhớ nha, thành khách quen là được mở khóa full topping miễn phí mỗi ly luôn đó!`,
      `Ghé chơi với quán lâu lâu thành khách quen đi ${cleanName}, topping gì quán cũng khao hết!`,
    ],
    'follow_hint_open_vi'
  );
}

export function formatTtsFollowWelcomeMessage(
  nickname: string,
  language: Language,
  alreadyUnlocked = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (alreadyUnlocked) {
    if (language === 'EN') {
      return pickNonRepeatingVariant(
        [
          `${cleanName}, your full free toppings are already unlocked — order any drink with extra toppings anytime!`,
          `Good news ${cleanName}! You already have all toppings unlocked at the bar, mix away!`,
          `Checked for you ${cleanName}: full toppings are active on your account, go ahead and order!`,
          `Hey ${cleanName}, your regular topping pass is already active — enjoy free toppings on every cup!`,
        ],
        'topping_already_unlocked_en'
      );
    }
    return pickNonRepeatingVariant(
      [
        `Bạn ${cleanName} ơi, tài khoản của bạn đã được mở khóa sẵn full topping từ trước rồi nè, đặt món thả ga luôn nha!`,
        `Mình kiểm tra rồi nha ${cleanName}: quyền full topping của bạn đang bật sẵn rồi đó, gọi thêm topping thoải mái nè!`,
        `${cleanName} đã có sẵn đặc quyền mở khóa full topping rồi nha, cứ gõ tên món kèm topping mình làm liền!`,
        `Xác nhận lại cho ${cleanName} nè: full topping miễn phí cho bạn vẫn đang mở sẵn luôn rồi nha!`,
      ],
      'topping_already_unlocked_vi'
    );
  }

  if (language === 'VI') {
    const composedUnlock = composeDialogue(DIALOGUE_INTENT.TOPPING_UNLOCK, { name: cleanName });
    if (composedUnlock) return composedUnlock;
    return pickNonRepeatingVariant(
      [
        `Chúc mừng Khách Quen ${cleanName} nha! Mình vừa mở khóa full topping miễn phí riêng cho bạn rồi nè!`,
        `Xong rồi nè ${cleanName} ơi! Toàn bộ topping của quán đã được mở khóa cho riêng bạn rồi đó!`,
        `Ting ting! ${cleanName} vừa được mở khóa trọn bộ topping miễn phí để gọi món thả ga nha!`,
        `Quán đã bật mở khóa full topping miễn phí cho tài khoản ${cleanName} rồi nha, chọn món liền đi nào!`,
        `Tuyệt vời ${cleanName} ơi! Từ ly này trở đi bạn đã được mở khóa full topping miễn phí luôn rồi!`,
        `Hoan hô ${cleanName}! Toàn bộ trân châu, thạch với kem cheese đã mở khóa cho riêng bạn rồi nè!`,
      ],
      'topping_unlock_vi'
    );
  }

  return pickNonRepeatingVariant(
    [
      `Welcome Regular Guest ${cleanName}! All free toppings are now unlocked just for you!`,
      `Yay ${cleanName}! Your personal full-topping pass is unlocked — order any drink you crave!`,
      `Congratulations ${cleanName}! Every pearl, pudding, and cheese foam topping is unlocked for you now!`,
      `Unlocked! ${cleanName}, you now get full free toppings on every cup at the bar!`,
      `Boom! ${cleanName} just unlocked all free toppings! Drop your favorite drink and topping combo in chat!`,
      `Awesome news ${cleanName}! Full toppings are officially unlocked for your orders now!`,
    ],
    'topping_unlock_en'
  );
}

const GENERIC_TTS_FALLBACK_NAMES: Readonly<Record<Language, string>> = {
  VI: 'bạn yêu',
  EN: 'friend',
};

function formatCompactSpeechWithLimit(prefix: string, displayName: string, suffix: string, maxChars: number): string {
  const full = `${prefix}${displayName}${suffix}`;
  if (full.length <= maxChars) {
    return full;
  }
  const availableNameChars = Math.max(3, maxChars - prefix.length - suffix.length - 1);
  return `${prefix}${displayName.slice(0, availableNameChars).trim()}…${suffix}`;
}

export function formatToppingUnlockBubble(
  nickname: string,
  language: Language,
  maxChars: number,
  alreadyUnlocked = false
): string {
  const trimmed = nickname.trim();
  const displayName = trimmed || (language === 'EN' ? 'friend' : 'bạn yêu');
  if (alreadyUnlocked) {
    const pairs: readonly [string, string][] =
      language === 'EN'
        ? [
            ['All toppings ready for ', '! ✨'],
            ['', ' already unlocked! 🧋'],
            ['Free toppings active, ', '! 🎉'],
          ]
        : [
            ['', ' đã mở sẵn full Topping! ✨'],
            ['Full Topping sẵn sàng cho ', '! 🧋'],
            ['', ' gọi Topping thả ga nha! 🎉'],
          ];
    const picked = pairs[Math.floor(Math.random() * pairs.length)];
    return formatCompactSpeechWithLimit(picked[0], displayName, picked[1], maxChars);
  }

  const pairs: readonly [string, string][] =
    language === 'EN'
      ? [
          ['Unlocked all toppings for ', '! 🎉'],
          ['Full Topping pass for ', '! ✨'],
          ['Yay ', ', free toppings unlocked! 🧋'],
          ['Enjoy free toppings, ', '! 💖'],
        ]
      : [
          ['Đã mở full Topping cho ', '! 🎉'],
          ['Mở khóa Topping riêng cho ', '! ✨'],
          ['Chúc mừng ', ' mở full Topping! 🧋'],
          ['', ' được mở full Topping rồi! 💖'],
        ];
  const picked = pairs[Math.floor(Math.random() * pairs.length)];
  return formatCompactSpeechWithLimit(picked[0], displayName, picked[1], maxChars);
}

export function formatTtsRoomJoinGreeting(
  nickname: string,
  language: Language,
  isReturningFollower = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (!cleanName || cleanName === GENERIC_TTS_FALLBACK_NAMES[language]) {
    const group = isReturningFollower ? 'followerJoinWelcomeGeneric' : 'joinWelcomeGeneric';
    return pickRandomVariant(getBaristaPhrases(language, group));
  }

  if (isReturningFollower) {
    if (language === 'VI') {
      const composedFollower = composeDialogue(DIALOGUE_INTENT.GREETING_FOLLOWER, { name: cleanName });
      if (composedFollower) return composedFollower;
    }

    const followerVariants: readonly string[] =
      language === 'EN'
        ? [
            `Welcome back ${cleanName}! Ready for your usual drink or trying something new today?`,
            `Hey ${cleanName}, so good to see a regular back in the live! Drop your favorite drink in chat!`,
            `Ooh ${cleanName} is back at the bar! Thanks for hanging out again, what can I brew for you?`,
            `Welcome back ${cleanName}! Always happy to see you here, comment any drink and I will make it now!`,
            `Look who is back! Hey ${cleanName}, your regular free-topping pass is ready whenever you order!`,
            `So happy to see ${cleanName} stop by again! Feel like milk tea, matcha, or salted coffee today?`,
            `Hey hey ${cleanName}! A regular in the house makes the whole bar brighter, what are we shaking?`,
            `Welcome back ${cleanName}, missed you at the counter! Type your favorite combo and I am right on it!`,
          ]
        : [
            `Ôi chào ${cleanName} quay lại quán nha! Hôm nay uống món tủ nào để mình pha liền nè!`,
            `Ơi người quen ${cleanName} ghé lại live rồi nè! Nhắn tên món yêu thích đi mình làm cho nha!`,
            `Chào mừng khách quen ${cleanName} trở lại quầy nha! Hôm nay đổi vị hay vẫn món cũ nè?`,
            `Aaaa thấy ${cleanName} vào xem rồi nha! Cảm ơn bạn luôn ủng hộ quán, thích uống gì cứ comment nha!`,
            `Khách ruột ${cleanName} quay lại kìa! Full topping miễn phí luôn sẵn sàng chờ đơn của bạn nha!`,
            `Thấy ${cleanName} ghé lại là quầy vui hẳn luôn á! Hôm nay bạn muốn uống thanh mát hay béo thơm nè?`,
            `Chào bạn quen ${cleanName} trở lại live nha! Gõ tên món để mình ưu tiên lắc liền cho bạn nè!`,
            `Mừng ${cleanName} ghé lại quán nhỏ tụi mình nha! Chúc bạn có khoảng thời gian xem live thật chill!`,
          ];

    return pickNonRepeatingVariant(
      followerVariants,
      `follower_join_greet_${language}`
    );
  }

  if (language === 'VI') {
    const composedGreeting = composeDialogue(DIALOGUE_INTENT.GREETING_SINGLE, { name: cleanName });
    if (composedGreeting) return composedGreeting;
  }

  const variants: readonly string[] =
    language === 'EN'
      ? [
          `Welcome in ${cleanName}! Drop a drink name in chat and I will make it right away!`,
          `Hey ${cleanName}, welcome to the drink bar! What are you craving today?`,
          `Hi ${cleanName}, glad you stopped by! Type any drink on the menu and I will brew it now!`,
          `Welcome ${cleanName}! My hands are free, comment your favorite drink anytime!`,
          `Hello ${cleanName}! Grab a cozy seat at the bar and pick anything you like off the menu!`,
          `Hey ${cleanName}, nice to meet you! Less ice, less sugar, or hot drinks are all ready to brew!`,
          `Welcome to our little cafe ${cleanName}! Feel free to chat or call out your favorite drink!`,
          `Hi ${cleanName}, thanks for dropping into the live! Let me shake up a refreshing cup for you!`,
        ]
      : [
          `Chào ${cleanName} mới ghé quán nha! Thích uống gì cứ comment mình pha liền nè!`,
          `Ơi chào ${cleanName} mới vào live nha! Nhắn tên món trên menu để mình làm cho nè!`,
          `Hoan nghênh ${cleanName} ghé quầy pha chế nha! Hôm nay bạn muốn uống trà sữa hay cà phê nè?`,
          `Chào mừng ${cleanName} nha! Quán đang rảnh tay, comment tên nước mình pha liền cho bạn luôn!`,
          `Chào mừng ${cleanName} tới tiệm nước nhỏ xinh nha! Cần ít đá hay ít đường cứ dặn mình nhé!`,
          `A ${cleanName} mới vào xem nè, chào bạn thật to luôn! Ngồi chill cùng cả nhà nha!`,
        ];

  return pickNonRepeatingVariant(variants, `room_join_greet_${language}`);
}

/** Spoken reply when a viewer says hi / "chào chị" in chat (pure Vietnamese in VI mode). */
export function formatTtsChatReplyGreeting(
  nickname: string,
  language: Language,
  isSisterGreeting: boolean,
  isReturningFollower = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'VI' && isSisterGreeting && cleanName && cleanName !== GENERIC_TTS_FALLBACK_NAMES.VI) {
    return pickNonRepeatingVariant(buildSisterGreetingVariants(cleanName), 'chat_sister_greet_vi');
  }
  return formatTtsRoomJoinGreeting(nickname, language, isReturningFollower);
}

/** 2–3 viewers greeted together in one line. */
export function formatTtsBatchGreeting(nicknames: readonly string[], language: Language): string {
  const cleanNames = nicknames.map((nickname) => sanitizeTtsNickname(nickname, language));
  if (language === 'VI') {
    const composed = composeDialogue(DIALOGUE_INTENT.GREETING_BATCH, { names: cleanNames });
    if (composed) return composed;
  }
  const joined = language === 'EN' ? cleanNames.join(' and ') : cleanNames.join(' với ');
  if (language === 'EN') {
    return pickNonRepeatingVariant(
      [
        `Welcome in ${joined}! Drop a drink name in chat anytime!`,
        `Hi ${joined}, glad you stopped by the bar!`,
        `Ooh a whole crew arrived! Welcome ${joined}, pick any drink off the menu!`,
        `Hello ${joined}! Make yourselves comfortable and tell me what you want to drink!`,
        `Hey ${joined}, so fun seeing you all drop in together!`,
      ],
      'batch_greeting_en'
    );
  }
  return pickNonRepeatingVariant(
    [
      `Chào ${joined} cùng ghé quán nha!`,
      `Ồ đông vui quá, chào ${joined} ghé quầy pha chế nè!`,
      `Chào ${joined} nha, mỗi bạn chọn một ly yêu thích để mình pha cho nha!`,
      `Mừng ${joined} cùng vào live nhé, chúc cả nhà xem live thật vui!`,
    ],
    'batch_greeting_vi'
  );
}

/** A composed everyday question for a quiet room (Vietnamese), or null to use the fixed idle lines. */
export function formatTtsAmbientChatter(language: Language): string | null {
  return language === 'VI' ? composeDialogue(DIALOGUE_INTENT.IDLE_AMBIENT) : null;
}

const JOIN_BUBBLE_PAIRS_VI: readonly [string, string][] = [
  ['Chào ', ' nha! 👋'],
  ['Hello ', ' ghé quán! ✨'],
  ['Mừng ', ' mới vào! 🌸'],
  ['Hi ', ', uống gì nè? 🧋'],
  ['Chào ', ' nè! Chill nha ☕'],
];

const JOIN_BUBBLE_PAIRS_EN: readonly [string, string][] = [
  ['Hi ', '! 👋'],
  ['Welcome ', '! ✨'],
  ['Hello ', ', drop a drink! 🧋'],
  ['Hey ', ', glad you came! 🌸'],
];

const FOLLOWER_BUBBLE_PAIRS_VI: readonly [string, string][] = [
  ['Mừng ', ' quay lại! 💛'],
  ['Chào khách quen ', '! ✨'],
  ['Ơi ', ' ghé lại nè! 🧋'],
  ['Hello người quen ', '! 💖'],
  ['Khách ruột ', ' tới rồi! 🌟'],
];

const FOLLOWER_BUBBLE_PAIRS_EN: readonly [string, string][] = [
  ['Welcome back ', '! 💛'],
  ['Hey regular ', '! ✨'],
  ['So good to see ', '! 🧋'],
  ['Our VIP regular ', '! 💖'],
];

export function formatJoinGreetingBubble(
  nickname: string,
  language: Language,
  maxChars: number,
  isReturningFollower = false
): string {
  const trimmed = nickname.trim();
  const fallbackName = language === 'EN' ? 'friend' : 'bạn mới';
  const followerFallbackName = language === 'EN' ? 'friend' : 'khách quen';
  const displayName = trimmed || (isReturningFollower ? followerFallbackName : fallbackName);

  let pool: readonly [string, string][];
  if (language === 'EN') {
    pool = isReturningFollower ? FOLLOWER_BUBBLE_PAIRS_EN : JOIN_BUBBLE_PAIRS_EN;
  } else {
    pool = isReturningFollower ? FOLLOWER_BUBBLE_PAIRS_VI : JOIN_BUBBLE_PAIRS_VI;
  }
  const [prefix, suffix] = pool[Math.floor(Math.random() * pool.length)];
  return formatCompactSpeechWithLimit(prefix, displayName, suffix, maxChars);
}

const TTS_MISHAP_LINES: Readonly<Record<Language, Readonly<Record<MishapKind, (name: string) => string>>>> = {
  VI: {
    forgot_topping: (name) => `Ối quên bỏ topping cho ${name}, để mình múc bù gấp đôi liền nha!`,
    wrong_ice: (name) => `Á chết, ${name} dặn không đá mà mình lỡ tay, đợi mình vớt ra nha!`,
    too_much_sugar: (name) => `Ui lỡ tay rót hơi nhiều đường cho ${name} rồi, uống ngọt xíu cho yêu đời nha!`,
    shaker_overflow: (name) => `Hic lắc sung quá trào bọt luôn rồi, mời ${name} nhận ly siêu bọt nha!`,
    dropped_ice: (name) => `Rớt có một cục đá ra ngoài à, không sao đâu ${name} ha!`,
    bonus_topping: (name) => `Quán lỡ tay múc nhầm thêm topping cho ${name}, coi như quán mời nha!`,
    power_flicker: (name) => `Á cúp điện nhẹ rồi ${name} ơi, bật đèn pin điện thoại pha tiếp luôn nha!`,
    foam_volcano: (name) => `Úi chà bọt nổ bồng bềnh như núi luôn rồi, ${name} uống ly siêu bọt mây nha!`,
    spoon_drop: (name) => `Leng keng rớt cái muỗng, đợi mình đổi muỗng sạch cho ${name} liền nha!`,
  },
  EN: {
    forgot_topping: (name) => `Oops, I forgot the topping for ${name}, let me add a double scoop right now!`,
    wrong_ice: (name) => `Oh no, ${name} said no ice and I slipped, give me a sec to scoop it out!`,
    too_much_sugar: (name) => `Oops, a little too much sugar for ${name}, enjoy an extra sweet sip!`,
    shaker_overflow: (name) => `I shook it too hard and it foamed over, here is an extra foamy cup for ${name}!`,
    dropped_ice: (name) => `Just one ice cube fell out, no big deal right ${name}?`,
    bonus_topping: (name) => `I accidentally added an extra topping for ${name}, it is on the house!`,
    power_flicker: (name) => `Whoops a tiny power flicker! Brewing ${name}'s cup by phone flashlight!`,
    foam_volcano: (name) => `Whoa, a giant cloud of foam! Lucky fluffy cup coming up for ${name}!`,
    spoon_drop: (name) => `Clink, dropped the spoon! Grabbing a fresh clean spoon for ${name} right now!`,
  },
};

/** Apology / cover-up line spoken when a brewing mishap happens. */
export function formatTtsMishapMessage(kind: MishapKind, nickname: string, language: Language): string {
  return TTS_MISHAP_LINES[language][kind](sanitizeTtsNickname(nickname, language));
}
