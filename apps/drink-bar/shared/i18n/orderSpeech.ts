import { composeDialogue, DIALOGUE_INTENT } from '@dialogue/dialogueComposer';
import { getRecipeLabel, isColdOnlyRecipe, RECIPE_MAP } from '../recipes';
import { getToppingLabel, PEARL_TOPPINGS } from '../toppings';
import { getFullToppingWord, isSpokenAsFullTopping } from '../tts/voiceSegments';
import type { DanceStyle, IceLevel, Language, RecipeId, SugarLevel, ToppingId } from '../types';
import { pickNonRepeatingVariant, pickRandomVariant, pickStableNonRepeatingVariant, sanitizeTtsNickname } from './speechHelpers';
import { getDanceSpokenName, getMessages } from './uiLabels';

export function getTtsDonateVariants(
  nickname: string,
  danceStyle: DanceStyle,
  language: Language,
  isManual = false
): string[] {
  const danceName = getDanceSpokenName(danceStyle, language);
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (language === 'EN') {
    if (isManual) {
      return [
        `Cue the music! Starting the cute ${danceName} dance right now!`,
        `Yay! Time to groove with ${danceName} for everyone!`,
      ];
    }
    return [
      `Thank you so much ${cleanName}!`,
      `Aww, thank you ${cleanName}, that made the whole bar smile!`,
      `${cleanName}, thank you for hanging out with us tonight!`,
      `Big thanks ${cleanName}, enjoy your time at the bar!`,
      `Thank you ${cleanName}, you made the counter extra cheerful!`,
      `Hi ${cleanName}, thanks a lot and have a lovely evening!`,
      `Thanks ${cleanName}! So happy you are here with us!`,
      `Thank you ${cleanName}, the whole bar says hello to you!`,
    ];
  }
  if (isManual) {
    return [
      `Lên nhạc nè cả nhà ơi! Bắt đầu điệu nhảy ${danceName} siêu cưng nha!`,
      `Quẩy lên nào! Nhân viên quầy nhảy điệu ${danceName} tặng mấy bạn yêu nè!`,
    ];
  }
  return [
    `Cảm ơn ${cleanName} nhiều lắm nha!`,
    `Ôi cảm ơn ${cleanName} nha, quán vui hẳn lên luôn!`,
    `${cleanName} ơi, cảm ơn bạn đã ghé quán chơi nha!`,
    `Cảm ơn ${cleanName} nè, chúc bạn một buổi tối thật vui!`,
    `Cảm ơn ${cleanName} đã làm quán rộn ràng hẳn lên nha!`,
    `Hello ${cleanName}, quán cảm ơn bạn nhiều lắm luôn!`,
    `Cảm ơn ${cleanName} nha, ngồi chill cùng quán tiếp nhé!`,
    `Cảm ơn ${cleanName} rất nhiều, cả quán gửi lời chào bạn nè!`,
    `${cleanName} ơi, có bạn ghé chơi là quán vui lắm luôn, cảm ơn nha!`,
    `Cảm ơn ${cleanName} nha, uống nước vui vẻ cùng quán nhé!`,
  ];
}

export function formatTtsDonateMessage(
  nickname: string,
  danceStyle: DanceStyle,
  language: Language,
  isManual = false,
  isShortFollowUp = false
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  if (isShortFollowUp) {
    return language === 'EN'
      ? `Thank you so much ${cleanName} for the gifts!`
      : `Cảm ơn ${cleanName} nhiều lắm luôn nha!`;
  }
  return pickNonRepeatingVariant(
    getTtsDonateVariants(nickname, danceStyle, language, isManual),
    `donate_${isManual ? 'manual' : 'gift'}_${language}`
  );
}

export interface OrderDialogueContext {
  recipeId?: RecipeId;
  sugarLevel?: SugarLevel;
  iceLevel?: IceLevel;
  batchCupsCount?: number;
  isHot?: boolean;
  isSeparateIce?: boolean;
  isExtraBold?: boolean;
  isExtraCreamy?: boolean;
  hasChatSizeRequest?: boolean;
  hasChatToppingRequest?: boolean;
}

const RECIPE_ORDER_BANTER_VI: Partial<Record<RecipeId, readonly string[]>> = {
  coffee_black: [
    'Úi chà, {name} quất ly cà phê đen đậm đặc luôn, tính thức cày deadline xuyên đêm hả ta?',
    'Gu cà phê đen đậm đà phong trần ghê nha {name}, uống là tỉnh táo tức thì luôn!',
  ],
  coffee_milk: [
    'Cà phê sữa thơm nồng ngọt béo cho {name} nè, nạp năng lượng phấn khởi liền nha!',
    'Một ly cà phê sữa chuẩn vị truyền thống cho {name} lên đơn liền tay!',
  ],
  bac_xiu: [
    'Bạc xỉu ba tầng béo ngậy cho {name}, ngọt ngào dễ thương y như bạn vậy á!',
    'Một ly bạc xỉu thơm béo chuẩn vị Sài Gòn cho {name} nè!',
  ],
  coffee_salt: [
    'Cà phê muối béo mặn cuốn lưỡi cho {name} nè, món hot trend uống là dính!',
    'Lớp kem muối béo ngậy kết hợp cà phê thơm lừng cho {name} lên đơn liền nè!',
  ],
  cacao: [
    'Cacao thơm lừng béo ngậy cho {name}, uống một ngụm là thấy hạnh phúc liền!',
    'Một ly cacao ấm lòng ngọt ngào cho {name} đang chuẩn bị đây nha!',
  ],
  coconut_coffee: [
    'Cà phê dừa cốt dừa béo mịn hòa cùng espresso đậm đà cho {name} nè!',
    'Một ly cà phê dừa hai tầng mát lạnh thơm nức mũi cho {name} lên đơn liền nha!',
  ],
  thai_tea: [
    'Trà sữa trân châu dẻo dai cho {name} nè, hôm nay xả calo thả ga cùng quán nha!',
    'Món quốc dân trà sữa lên đơn cho {name}, ngập tràn topping ngọt ngào luôn!',
  ],
  matcha: [
    'Matcha thơm mát chuẩn vị Nhật cho {name} nè, màu xanh tươi mát dịu mắt luôn!',
    'Ly matcha latte xanh mướt nhiều năng lượng cho {name} pha liền đây!',
  ],
  thai_green_tea: [
    'Trà thái xanh thơm lừng béo ngậy cho {name}, giải nhiệt bao phê luôn nha!',
    'Thái xanh đậm vị trà thơm vị sữa cho {name} có ngay có ngay!',
  ],
  thai_red_tea: [
    'Trà sữa thái đỏ cam rực thơm lừng vị trà cho {name} rót ngay từ bình riêng nè!',
    'Ly thái đỏ đậm đà béo ngậy cho {name} lên đơn liền tay nha!',
  ],
  taro_milk_tea: [
    'Trà sữa khoai môn tím lịm tìm sim cho {name}, béo bùi thơm nức mũi nè!',
    'Tín đồ khoai môn {name} chọn chuẩn bài luôn, ly này ngon xỉu lên xỉu xuống!',
  ],
  brown_sugar_milk: [
    'Sữa tươi trân châu đường đen cho {name}, vân đường hổ siêu quyến rũ nè!',
    'Lắc đều trước khi uống nha {name}, trân châu đường đen dẻo quánh luôn á!',
  ],
  strawberry_milk_tea: [
    'Trà sữa dâu tây hồng pastel ngọt dịu cho {name} nè, xinh xỉu luôn!',
    'Một ly trà sữa dâu tây trân châu béo thơm cho {name} lên đơn ngay đây!',
  ],
  peach_tea: [
    'Trà đào cam sả thanh mát cho {name}, giòn ngọt từng miếng đào luôn nha!',
    'Giải nhiệt cấp tốc với ly trà đào thơm phức cho {name} nè!',
  ],
  lime_tea: [
    'Trà chanh hoa đậu biếc chuyển màu ảo diệu cho {name}, vừa đẹp vừa thanh mát!',
    'Chua chua ngọt ngọt mát lạnh cho {name}, tỉnh cả người luôn nha!',
  ],
  strawberry_tea: [
    'Trà dâu tằm chua ngọt dễ thương cho {name}, uống là thấy yêu đời liền!',
    'Sắc đỏ ngọt ngào của trà dâu tằm cho {name} đang pha chế đây nha!',
  ],
  lychee_tea: [
    'Trà vải thơm ngọt thanh mát với trái vải mọng nước cho {name} nè!',
    'Một ly trà vải vàng hồng trong trẻo giải nhiệt cực đã cho {name} nha!',
  ],
  berry_soda: [
    'Soda việt quất sủi bọt mát lạnh bung nóc cho {name}, sảng khoái cực độ!',
    'Ly soda xanh tím long lanh cho {name} nè, đập tan mọi cơn khát luôn!',
  ],
  passion_soda: [
    'Soda chanh dây chua thanh bùng nổ vị giác cho {name}, sướng rơn người luôn!',
    'Hương chanh dây thơm lừng hòa cùng bọt soda mát rượi cho {name} nè!',
  ],
  watermelon_juice: [
    'Nước ép dưa hấu đỏ au ngọt mát cho {name}, giải nhiệt tức thì luôn nha!',
    'Dưa hấu tươi mọng ngọt thanh cho {name}, uống ngụm nào mát lòng ngụm đó!',
  ],
  avocado_smoothie: [
    'Sinh tố bơ Đắk Lắk béo ngậy đặc sánh cho {name}, đẹp da giữ dáng chuẩn chỉnh!',
    'Một ly bơ béo thơm lừng nức mũi cho {name} đang trên cối xay đây nha!',
  ],
  strawberry_smoothie: [
    'Sinh tố dâu đỏ hồng xinh xắn cho {name}, thơm ngọt chua dịu cưng xỉu!',
    'Vitamin hạnh phúc từ dâu tây tươi cho {name} chuẩn bị lên ly nè!',
  ],
  mango_smoothie: [
    'Sinh tố xoài cát thơm lừng ngọt lịm cho {name}, hương vị nhiệt đới bùng nổ!',
    'Vàng óng ánh ngọt mát lành cho {name}, ly sinh tố xoài tới liền đây!',
  ],
  guava_juice: [
    'Nước ép ổi hồng thơm lừng giàu vitamin C cho {name} nè!',
    'Một ly ép ổi hồng tươi mát ngọt thanh cho {name} đang ép ngay đây!',
  ],
};

const RECIPE_ORDER_BANTER_EN: Partial<Record<RecipeId, readonly string[]>> = {
  coffee_black: [
    'Bold black coffee for {name}, ready to conquer the whole day!',
    'Ooh, rich black coffee for {name}! Maximum energy unlocked!',
  ],
  coffee_milk: [
    'Vietnamese iced milk coffee for {name}, classic, creamy and energizing!',
    'Fresh iced milk coffee for {name}, brewing with love!',
  ],
  bac_xiu: [
    'Sweet white coffee for {name}, creamy, layered and delicious!',
    'Layered white coffee for {name}, smooth and sweet!',
  ],
  coffee_salt: [
    'Salted cream coffee for {name}, trendy, savory and addictive!',
    'Rich salted foam coffee for {name}, unforgettable taste!',
  ],
  cacao: [
    'Rich chocolate cacao for {name}, warm and comforting!',
    'Decadent cacao drink for {name}, pure chocolate bliss!',
  ],
  coconut_coffee: [
    'Creamy coconut coffee for {name}, whipped coconut cream and bold espresso!',
    'Layered coconut coffee for {name}, tropical richness in every sip!',
  ],
  thai_tea: [
    'Boba milk tea for {name}, chewy pearls and sweet sips all day!',
    'Classic pearl milk tea for {name}, happiness in a cup!',
  ],
  matcha: [
    'Earthy matcha latte for {name}, calm focus and antioxidant power!',
    'Vibrant green matcha for {name}, zen vibes coming right up!',
  ],
  thai_green_tea: [
    'Thai green tea for {name}, fragrant and refreshing!',
    'Chilled Thai green milk tea for {name}, super aromatic!',
  ],
  thai_red_tea: [
    'Rich orange Thai red milk tea for {name}, freshly poured from the Thai Red urn!',
    'Creamy Thai red tea for {name}, vibrant and fragrant!',
  ],
  taro_milk_tea: [
    'Taro milk tea for {name}, pretty purple and creamy sweet!',
    'Nutty and sweet taro tea for {name}, cozy and delicious!',
  ],
  brown_sugar_milk: [
    'Brown sugar boba milk for {name}, rich caramelized goodness!',
    'Tiger sugar boba milk for {name}, sweet caramel luxury!',
  ],
  strawberry_milk_tea: [
    'Pastel strawberry milk tea for {name}, sweet, creamy and adorable!',
    'Boba strawberry milk tea for {name}, berry bliss in a cup!',
  ],
  peach_tea: [
    'Peach lemongrass tea for {name}, juicy and super refreshing!',
    'Crisp peach tea for {name}, pure summer in a cup!',
  ],
  lime_tea: [
    'Butterfly pea lemon tea for {name}, magical colors and tangy bliss!',
    'Tangy floral iced tea for {name}, eye candy and super thirst-quenching!',
  ],
  strawberry_tea: [
    'Mulberry tea for {name}, sweet, tangy and mood boosting!',
    'Berry infusion tea for {name}, bursting with fresh fruity flavor!',
  ],
  lychee_tea: [
    'Fragrant lychee iced tea for {name}, sweet, floral and super refreshing!',
    'Chilled lychee tea with juicy lychee for {name}, pure summer perfection!',
  ],
  berry_soda: [
    'Sparkling blueberry soda for {name}, fizzy, fruity and icy cold!',
    'Fizzy blueberry soda for {name}, sparkling delight in every sip!',
  ],
  passion_soda: [
    'Passion fruit soda for {name}, tangy tropical sparkle!',
    'Zesty passion fruit soda for {name}, tingling with fizzy energy!',
  ],
  watermelon_juice: [
    'Fresh watermelon juice for {name}, crisp, sweet and thirst quenching!',
    'Chilled watermelon juice for {name}, summer refreshment in a glass!',
  ],
  avocado_smoothie: [
    'Creamy avocado smoothie for {name}, rich, nutritious and velvety smooth!',
    'Fresh avocado blend for {name}, super creamy and healthy!',
  ],
  strawberry_smoothie: [
    'Fresh strawberry smoothie for {name}, pretty in pink and berry sweet!',
    'Luscious strawberry smoothie for {name}, deliciously fruity!',
  ],
  mango_smoothie: [
    'Mango smoothie for {name}, lush tropical sweetness in every sip!',
    'Ripe mango smoothie for {name}, pure tropical sunshine!',
  ],
  guava_juice: [
    'Fresh pink guava juice for {name}, fragrant, sweet and full of vitamin C!',
    'Chilled pink guava juice for {name}, crisp tropical refreshment!',
  ],
};

export function formatTtsOrderMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  totalUserCups = 1,
  context?: OrderDialogueContext
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);

  // 1. Returning Regular: 3+ cups (Option B)
  if (totalUserCups >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Hey ${cleanName}, another ${drinkLabel} order? Drink slowly cutie!`,
        `Yay ${cleanName}, you love drinks today! One more ${drinkLabel}, but pace yourself!`,
        `Whoa ${cleanName}, cup number ${totalUserCups}! Barista loves you, but remember to sip slowly!`,
        `${cleanName} is back again for ${drinkLabel}! Brewing now, take your time enjoying it!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} lại order ly ${drinkLabel} nữa nè, uống ít thôi nha bạn yêu ơi!`,
      `Lại là ${cleanName} nữa ta ơi! Thêm ly ${drinkLabel} nữa, uống từ từ thôi nha!`,
      `Thương ${cleanName} ghê, mà uống nhiều nước ngọt quá coi chừng tiểu đường á nha!`,
      `Trời ơi ${cleanName} ơi, mê quán tui tới vậy luôn hả? Ly thứ ${totalUserCups} rồi đó, nhớ uống giãn ra nha!`,
      `Khách ruột ${cleanName} quất ly thứ ${totalUserCups} luôn, coi chừng no căng bụng nha bạn iu!`,
    ]);
  }

  // 2. Returning Regular: 2nd cup (Option B)
  if (totalUserCups === 2) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Welcome back ${cleanName}! Second cup of the day, barista VIP pass coming your way!`,
        `Hey ${cleanName}, loved the first cup? Whipping up your second ${drinkLabel} right now!`,
        `Yay ${cleanName}, back for round two with ${drinkLabel}!`,
      ]);
    }
    return pickRandomVariant([
      `Ủa ${cleanName} quay lại nè! Ly thứ 2 là quán sắp trao thẻ khách quen cho bạn rồi á!`,
      `Lại gặp ${cleanName} nè, ly đầu uống hợp miệng lắm đúng hông? Pha tiếp ly ${drinkLabel} liền nha!`,
      `Hello khách ruột ${cleanName}, tiếp tục nạp ly ${drinkLabel} thứ hai nè!`,
    ]);
  }

  // 3. Hot drink banter (Option A & Temperature variants)
  if (context?.isHot) {
    const isColdOnlyDrink = context.recipeId ? isColdOnlyRecipe(context.recipeId) : false;

    if (isColdOnlyDrink) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Haha ${cleanName}, smoothies and sodas don't come hot! Mixing it ice-cold and yummy for you instead!`,
          `Whoa ${cleanName}, hot fruit drink? Serving it nice and chilled so it tastes delicious!`,
        ]);
      }
      return pickRandomVariant([
        `Ủa ${cleanName} ơi, món này mà đòi uống nóng là tính luộc trái cây hả ta? Quán pha mát lạnh thơm ngon cho bạn nha!`,
        `Trời ơi ${cleanName} kêu món này nóng là tui cười xỉu luôn á! Thôi tui làm ly mát lạnh giải khát chuẩn bài cho bạn nghen!`,
      ]);
    }

    if (language === 'EN') {
      return pickRandomVariant([
        `A piping hot cup of ${drinkLabel} for ${cleanName}, warm and comforting for your soul!`,
        `Hot steaming ${drinkLabel} coming right up for ${cleanName}, sip carefully cutie!`,
        `Freshly brewed hot ${drinkLabel} for ${cleanName}, perfect for a cozy moment!`,
      ]);
    }
    return pickRandomVariant([
      `Một ly ${drinkLabel} nóng hổi vừa thổi vừa uống cho ${cleanName} nè, ấm lòng luôn nha!`,
      `Có ngay ly ${drinkLabel} nóng thơm lừng cho ${cleanName}, cẩn thận kẻo phỏng môi nha bạn yêu!`,
      `Trời se se lạnh làm ly ${drinkLabel} nóng cho ${cleanName} là chuẩn bài luôn rồi á!`,
      `Dạ có liền! ${drinkLabel} nóng nghi ngút khói thơm nức mũi cho ${cleanName} đây nha!`,
    ]);
  }

  // 4. Ice-on-the-side / Takeaway banter
  if (context?.isSeparateIce) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got your ${drinkLabel} with ice on the side for ${cleanName}, perfect for taking home!`,
        `Ice on the side for ${cleanName}! Keep that ${drinkLabel} fresh and full-flavored!`,
      ]);
    }
    return pickRandomVariant([
      `Okila ${cleanName} ơi, quán làm ly ${drinkLabel} đóng gói đá riêng mang về cho bạn nha!`,
      `Có ngay ${drinkLabel} kèm bịch đá riêng xách về tận giường cho ${cleanName} nè, chu đáo số một luôn!`,
      `Chốt đơn ${drinkLabel} đá riêng cho ${cleanName}, tha hồ mang đi xa không sợ loãng vị nha!`,
    ]);
  }

  // 5. Extra Bold / Intense coffee banter
  if (context?.isExtraBold) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Extra bold ${drinkLabel} for ${cleanName}! Double the power to power through your day!`,
        `Rich and intense ${drinkLabel} coming right up for ${cleanName}, maximum energy unlocked!`,
      ]);
    }
    return pickRandomVariant([
      `Úi chà, ${cleanName} quất ly ${drinkLabel} siêu đậm đặc luôn, uống xong là mắt sáng trưng thức tới sáng mai luôn nha!`,
      `Một ly ${drinkLabel} đậm đà x2 năng lượng cho dân chuyên nghiệp ${cleanName} lên sàn liền!`,
      `Gu đậm vị chuẩn bài của ${cleanName} nè, quầy chiết xuất đậm đà từng giọt cho bạn luôn nha!`,
    ]);
  }

  // 6. Extra Creamy / Milky banter
  if (context?.isExtraCreamy) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Extra creamy and sweet ${drinkLabel} for ${cleanName}, pure comfort in every sip!`,
        `Rich milky goodness in your ${drinkLabel} for ${cleanName}, sweet delight coming up!`,
      ]);
    }
    return pickRandomVariant([
      `Một ly ${drinkLabel} béo ngậy ngọt lịm cho ${cleanName} nè, uống một ngụm là ngập tràn hạnh phúc luôn!`,
      `Thêm sữa thêm béo cho người thích ngọt ngào như ${cleanName}, béo ngậy thơm nức mũi luôn nha!`,
    ]);
  }

  // 7. Size request banter (comments & vibes only — no heart/gift solicitation)
  if (context?.hasChatSizeRequest) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Order up for ${cleanName}! A big ${drinkLabel} coming right up in full energy mode!`,
        `Super-sized cravings ${cleanName}? Your ${drinkLabel} is on the way, extra big cup coming up!`,
      ]);
    }
    return pickRandomVariant([
      `Lên đơn ${drinkLabel} cho ${cleanName} nha! Quán dồn toàn lực pha ly thật chất cho bạn liền á!`,
      `Thích ly to hả ${cleanName}? Quán pha ${drinkLabel} liền nè, tăng tốc hết công suất phục vụ bạn luôn nha!`,
    ]);
  }

  // 8. Topping request banter (regular guest roleplay without follow/share CTAs)
  if (context?.hasChatToppingRequest) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Got your ${drinkLabel} for ${cleanName}! Regular guests at the bar always get extra toppings in every cup!`,
        `Craving extra toppings ${cleanName}? Regular guests get free toppings scooped right into their cup!`,
      ]);
    }
    return pickRandomVariant([
      `Nhận đơn ${drinkLabel} của ${cleanName} nè! Khách quen của quán luôn được ưu tiên thêm topping đầy ly nha!`,
      `${cleanName} thèm nhiều topping hả? Khách quen ghé quán là tụi mình múc topping ngập ly cho bạn liền nè!`,
    ]);
  }

  // 3. Time-of-day contextual banter (Option B) - 30% chance for special hours
  const currentHour = new Date().getHours();
  const isLateNight = currentHour >= 22 || currentHour < 5;
  const isEarlyMorning = currentHour >= 5 && currentHour < 9;
  const roll = Math.random();

  if (roll < 0.3) {
    if (isLateNight) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Night owl ${cleanName} burning the midnight oil? Here is your late night ${drinkLabel} boost!`,
          `Late night vibes with ${cleanName}! Brewing your ${drinkLabel} right up!`,
        ]);
      }
      return pickRandomVariant([
        `Cú đêm ${cleanName} nạp năng lượng cày đêm hả ta? Có ngay ly ${drinkLabel} tiếp sức nè!`,
        `Nửa đêm rồi mà ${cleanName} vẫn thức ủng hộ quán, cưng xỉu luôn á! Có ngay ${drinkLabel} nha!`,
      ]);
    }
    if (isEarlyMorning) {
      if (language === 'EN') {
        return pickRandomVariant([
          `Good morning ${cleanName}! Kickstarting your day with a fresh ${drinkLabel}!`,
          `Rise and shine ${cleanName}! Freshly brewed ${drinkLabel} coming right up!`,
        ]);
      }
      return pickRandomVariant([
        `Chào buổi sáng ${cleanName} nha! Khởi động ngày mới với một ly ${drinkLabel} tràn đầy năng lượng nè!`,
        `Mở mắt ra là thấy ${cleanName} ủng hộ quán liền, ấm lòng ghê! Ly ${drinkLabel} tới ngay!`,
      ]);
    }
  }

  // 4. Sugar & Ice customization banter (Option A) - 40% chance if customized
  const sugar = context?.sugarLevel;
  const ice = context?.iceLevel;
  const hasCustomAddon = Boolean((sugar && sugar !== 'NORMAL') || (ice && ice !== 'NORMAL'));

  if (hasCustomAddon && roll < 0.65) {
    if (ice === 'NONE') {
      if (language === 'EN') {
        return `No ice for ${cleanName}! Full rich flavor in every single drop!`;
      }
      return pickRandomVariant([
        `Không đá cho đậm vị nguyên bản luôn, ${cleanName} sành uống ghê ta!`,
        `${cleanName} chọn không đá ấm bụng nha, trọn vẹn từng giọt luôn nè!`,
      ]);
    }
    if (ice === 'EXTRA') {
      if (language === 'EN') {
        return `Extra icy cold for ${cleanName}! Pure refreshment coming right up!`;
      }
      return pickRandomVariant([
        `Thêm nhiều đá mát lạnh tê tái cho ${cleanName} đập tan cái nóng liền nha!`,
        `Nhiều đá lạnh buốt sảng khoái cho ${cleanName} nè, đã khát luôn!`,
      ]);
    }
    if (ice === 'LESS') {
      if (language === 'EN') {
        return `Light ice for ${cleanName}! Smooth, chilled, and full of flavor!`;
      }
      return pickRandomVariant([
        `Ít đá vừa mát vừa đậm vị cho ${cleanName} nè, chuẩn gu luôn nha!`,
        `Quán bỏ ít đá cho ${cleanName} uống đỡ lạnh cổ mà vẫn thơm ngon nha!`,
      ]);
    }
    if (sugar === 'LESS') {
      if (language === 'EN') {
        return `Less sweet for ${cleanName}! Perfectly balanced and waistline friendly!`;
      }
      return pickRandomVariant([
        `${cleanName} uống ít đường giữ dáng nè, ngọt dịu thanh tao quán làm chuẩn luôn nha!`,
        `Ít đường chuẩn vị cho ${cleanName}, vừa ngon vừa không lo tăng cân nè!`,
      ]);
    }
    if (sugar === 'SWEET') {
      if (language === 'EN') {
        return `Extra sweet treat for ${cleanName}! Pure happiness in a cup!`;
      }
      return pickRandomVariant([
        `Thêm ngọt ngào cho người hảo ngọt như ${cleanName} nè, tràn ngập năng lượng tích cực luôn!`,
        `Đậm đà ngọt lịm cho ${cleanName} nha, uống vào là thấy yêu đời liền!`,
      ]);
    }
  }

  // 5. Specific Recipe Banter (Option A)
  if (context?.recipeId) {
    const banterMap = language === 'EN' ? RECIPE_ORDER_BANTER_EN : RECIPE_ORDER_BANTER_VI;
    const variants = banterMap[context.recipeId];
    if (variants && variants.length > 0 && roll < 0.85) {
      const template = pickRandomVariant(variants);
      return template.replace(/\{name\}/g, cleanName);
    }
  }

  // 6. General Friendly Fallback Variants
  if (language === 'EN') {
    return pickRandomVariant([
      `Yay! Got a fresh ${drinkLabel} order for ${cleanName}!`,
      `Ooh, mixing a yummy ${drinkLabel} for ${cleanName} right away!`,
      `Order up for ${cleanName}! One delicious ${drinkLabel} coming right up!`,
      `${cleanName} ordered ${drinkLabel}, barista is on it!`,
    ]);
  }
  const composedOrderLine = composeDialogue(DIALOGUE_INTENT.ORDER_CONFIRM_SINGLE, { name: cleanName, item: drinkLabel });
  if (composedOrderLine) return composedOrderLine;
  return pickRandomVariant([
    `Okila ${cleanName} ơi, có ngay một ly ${drinkLabel} mát rượi nè!`,
    `Chốt đơn cho ${cleanName} nha, đợi xíu mình pha ly ${drinkLabel} ngon xỉu luôn!`,
    `Hello ${cleanName} nè, nhận đơn ${drinkLabel} liền tay cho bạn yêu nha!`,
    `Lên đơn ly ${drinkLabel} siêu xinh cho ${cleanName} rồi á!`,
    `Dạ có liền! Một ly ${drinkLabel} thơm ngon chuẩn bị phục vụ ${cleanName} nè!`,
  ]);
}

/**
 * "trân châu trắng và bánh plan" / "White Pearls and Flan"; a long list (SPOKEN_TOPPING_RULES) is just
 * "full topping" so the voice does not read every topping.
 */
export function formatToppingNameList(toppings: readonly ToppingId[], language: Language): string {
  if (isSpokenAsFullTopping(toppings.length)) return getFullToppingWord(language);
  const names = toppings.map((id) =>
    language === 'EN' ? getToppingLabel(id, language) : getToppingLabel(id, language).toLowerCase()
  );
  return names.join(language === 'EN' ? ' and ' : ' và ');
}

/**
 * Name of a cup as the barista says it, toppings included: "Trà sữa trân châu trắng", "Trà vải thêm trân châu đen",
 * "Trà sữa trân châu thêm bánh plan". A pearl choice on a drink that already has pearls renames its pearls
 * instead of reading as an extra topping. A secret combo / flavour mix name wins as-is.
 */
export function formatDrinkOrderLabel(
  recipeId: RecipeId,
  toppings: readonly ToppingId[] | undefined,
  language: Language,
  secretComboName?: string,
  isHot = false,
  includeHotWord = false
): string {
  if (secretComboName) return secretComboName;
  const effectiveHot = isHot && !isColdOnlyRecipe(recipeId);
  let label = getRecipeLabel(recipeId, language, true, effectiveHot);
  if (effectiveHot && includeHotWord) {
    label = language === 'EN' ? `Hot ${label}` : `${label} nóng`;
  }
  if (!toppings || toppings.length === 0) return label;
  const hasBuiltInPearls = Boolean(RECIPE_MAP[recipeId]?.hasBoba);
  const swapPearl =
    hasBuiltInPearls && !toppings.includes('boba_pearls')
      ? toppings.find((id) => PEARL_TOPPINGS.includes(id))
      : undefined;
  if (swapPearl) {
    const pearlName = getToppingLabel(swapPearl, language);
    if (language === 'EN') {
      label = `${label} with ${pearlName}`;
    } else {
      const lowerPearl = pearlName.toLowerCase();
      label = /trân châu/i.test(label) ? label.replace(/trân châu/i, lowerPearl) : `${label} ${lowerPearl}`;
    }
  }
  // Black pearls the drink already has are not an extra
  const extras = toppings.filter((id) => id !== swapPearl && !(hasBuiltInPearls && id === 'boba_pearls'));
  if (extras.length === 0) return label;
  const connector = language === 'EN' ? (swapPearl ? 'and' : 'with') : 'thêm';
  return `${label} ${connector} ${formatToppingNameList(extras, language)}`;
}

/**
 * Order line that must name the cup with its toppings: some banter lines only greet the viewer, so when the
 * line does not already say the cup label, close it with "Ly Trà vải thêm trân châu đen nha!".
 */
export function ensureTtsMentionsCupLabel(text: string, cupLabel: string, language: Language): string {
  if (!cupLabel || text.toLowerCase().includes(cupLabel.toLowerCase())) return text;
  return language === 'EN' ? `${text} That's ${cupLabel}!` : `${text} Ly ${cupLabel} nha!`;
}

/** Roleplay topping-unlock nudge for a locked viewer who asked for toppings. */
export function formatToppingFollowAddHint(
  lockedToppings: readonly ToppingId[],
  language: Language,
  nickname?: string
): string {
  const cleanName = nickname?.trim() || (language === 'EN' ? 'friend' : 'bạn yêu');
  return getMessages(language)
    .toppingFollowAddHint.replace('{name}', cleanName)
    .replace('{toppings}', formatToppingNameList(lockedToppings, language));
}

export function formatBulletinUnlockToast(nickname: string, language: Language): string {
  const cleanName = nickname.trim() || (language === 'EN' ? 'Guest' : 'Bạn');
  return getMessages(language).bulletinUnlockToast.replace('{name}', cleanName);
}

export function formatOrderSpeechBubble(
  nickname: string,
  recipeId: RecipeId,
  language: Language,
  totalUserCups = 1,
  batchCupsCount = 1,
  _sugarLevel: SugarLevel = 'NORMAL',
  _iceLevel: IceLevel = 'NORMAL',
  isHot = false,
  isSeparateIce = false,
  isExtraBold = false,
  isExtraCreamy = false,
  hasChatSizeRequest = false,
  hasChatToppingRequest = false,
  toppings: readonly ToppingId[] = [],
  secretComboName?: string
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const drinkLabel = formatDrinkOrderLabel(recipeId, toppings, language, secretComboName, isHot);

  if (totalUserCups >= 3) {
    if (language === 'EN') {
      return `${cleanName}, drink slowly! 😂`;
    }
    return `${cleanName} uống ít thôi nha! 😂🍹`;
  }
  if (totalUserCups === 2) {
    if (language === 'EN') {
      return `Back again, ${cleanName}! 💖`;
    }
    return `Ủa ${cleanName} nữa nè, ly 2 nha! 💖`;
  }
  if (batchCupsCount >= 2) {
    if (language === 'EN') {
      return `Combo for ${cleanName}! 🍹✨`;
    }
    return `Combo khủng của ${cleanName}! 🍹✨`;
  }
  if (isHot) {
    if (isColdOnlyRecipe(recipeId)) {
      if (language === 'EN') {
        return `${cleanName}: Chilled ${drinkLabel}! 🧊😂`;
      }
      return `${cleanName}: ${drinkLabel} mát lạnh nhé! 🧊😂`;
    }
    if (language === 'EN') {
      return `${cleanName}: Hot ${drinkLabel}! ☕♨️`;
    }
    return `${cleanName}: ${drinkLabel} nóng hổi! ☕♨️`;
  }
  if (isSeparateIce) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (Ice on side)! 🧊🥡`;
    }
    return `${cleanName}: ${drinkLabel} đá riêng mang về! 🧊🥡`;
  }
  if (isExtraBold) {
    if (language === 'EN') {
      return `${cleanName}: Extra bold ${drinkLabel}! 💪☕`;
    }
    return `${cleanName}: ${drinkLabel} siêu đậm đặc! 💪☕`;
  }
  if (isExtraCreamy) {
    if (language === 'EN') {
      return `${cleanName}: Extra creamy ${drinkLabel}! 🥛✨`;
    }
    return `${cleanName}: ${drinkLabel} béo ngậy ngọt ngào! 🥛✨`;
  }
  if (hasChatSizeRequest) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (VIP Large)! ⭐`;
    }
    return `${cleanName}: ${drinkLabel} (Ly Lớn VIP)! ⭐`;
  }
  if (hasChatToppingRequest) {
    if (language === 'EN') {
      return `${cleanName}: ${drinkLabel} (+ Topping)! 🧋✨`;
    }
    return `${cleanName}: ${drinkLabel} (+ Topping)! 🧋✨`;
  }
  if (language === 'EN') {
    return `${cleanName}: ${drinkLabel}! 🚀`;
  }
  return `${cleanName}: ${drinkLabel}! 🚀`;
}

export interface GroupedOrderTtsEntry {
  nickname: string;
  drinkLabel: string;
}

export function formatMultiDrinkLabel(
  drinkLabels: readonly string[],
  language: Language
): string {
  if (drinkLabels.length === 0) return '';
  if (drinkLabels.length === 1) return drinkLabels[0];

  const grouped: { label: string; count: number }[] = [];
  for (const label of drinkLabels) {
    const cleanLabel = label.trim();
    if (!cleanLabel) continue;
    const existing = grouped.find((item) => item.label === cleanLabel);
    if (existing) {
      existing.count += 1;
    } else {
      grouped.push({ label: cleanLabel, count: 1 });
    }
  }

  const parts = grouped.map((item) => {
    if (item.count <= 1) return item.label;
    return language === 'EN' ? `${item.count} ${item.label}` : `${item.count} ly ${item.label}`;
  });

  if (parts.length <= 1) return parts[0] ?? '';
  const connector = language === 'EN' ? ' and ' : ' và ';
  if (parts.length === 2) {
    return `${parts[0]}${connector}${parts[1]}`;
  }
  return `${parts.slice(0, -1).join(', ')}${connector}${parts[parts.length - 1]}`;
}

function resolveTimeOfDayTag(language: Language): string {
  const hour = new Date().getHours();
  if (language === 'EN') {
    if (hour >= 5 && hour < 12) return 'this morning';
    if (hour >= 12 && hour < 18) return 'this afternoon';
    return 'tonight';
  }
  if (hour >= 5 && hour < 12) return 'sáng nay';
  if (hour >= 12 && hour < 18) return 'chiều nay';
  return 'tối nay';
}

export function formatRegularCustomerOrderLine(
  nickname: string,
  drinkLabel: string,
  language: Language,
  isSameRecipe: boolean
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  const timeTag = resolveTimeOfDayTag(language);
  if (language === 'EN') {
    if (isSameRecipe) {
      return pickRandomVariant([
        `Back for your usual ${drinkLabel}, ${cleanName}?`,
        `${cleanName} really loves ${drinkLabel} ${timeTag}!`,
        `Another ${drinkLabel} coming right up for ${cleanName}!`,
      ]);
    }
    return pickRandomVariant([
      `Switching it up to ${drinkLabel} ${timeTag}, ${cleanName}!`,
      `Ooh ${cleanName} is trying ${drinkLabel} ${timeTag}!`,
    ]);
  }
  if (isSameRecipe) {
    return pickRandomVariant([
      `Lại ${drinkLabel} như cũ ha ${cleanName}?`,
      `${cleanName} mê ${drinkLabel} dữ luôn nè!`,
      `${timeTag.charAt(0).toUpperCase() + timeTag.slice(1)} vẫn là ${drinkLabel} cho ${cleanName} nha!`,
    ]);
  }
  return pickRandomVariant([
    `Nay ${cleanName} đổi gió sang ${drinkLabel} nha!`,
    `Ồ ${timeTag} ${cleanName} thử món ${drinkLabel} nè!`,
  ]);
}

export function formatTtsMultiDrinkOrderMessage(
  nickname: string,
  drinkLabels: readonly string[],
  language: Language,
  totalUserCups = 1,
  context?: OrderDialogueContext
): string {
  if (drinkLabels.length <= 1) {
    return formatTtsOrderMessage(nickname, drinkLabels[0] ?? '', language, totalUserCups, context);
  }
  const cleanName = sanitizeTtsNickname(nickname, language);
  const summary = formatMultiDrinkLabel(drinkLabels, language);

  if (totalUserCups >= 3 || drinkLabels.length >= 3) {
    if (language === 'EN') {
      return pickRandomVariant([
        `Whoa ${cleanName}, that's a whole party! Mixing ${summary} for you, but drink slowly!`,
        `Yay ${cleanName}, taking over the drink bar with ${summary}! Remember to drink in moderation!`,
        `${cleanName}, got your big order of ${summary}! Don't drink too fast cutie!`,
      ]);
    }
    return pickRandomVariant([
      `Cảm ơn ${cleanName} nha, mà một mình bạn quất ${summary} luôn á, uống ít thôi coi chừng tiểu đường nha!`,
      `Trời ơi ${cleanName} ơi, uống gì dữ vậy chèn! Lên đơn ${summary} nè, nhớ uống từ từ thôi nha!`,
      `Lên đơn ${summary} cho ${cleanName} rồi nè, uống ít ít thôi nha không là no căng bụng đó!`,
      `${cleanName} bao trọn quán luôn rồi nè! ${summary} tới liền, mà uống vừa vừa thôi nha bạn yêu!`,
    ]);
  }

  if (language === 'EN') {
    return pickRandomVariant([
      `Got ${cleanName}'s order: ${summary} coming right up!`,
      `Yay ${cleanName}, mixing a whole round of ${summary} for you right away!`,
      `Big order alert for ${cleanName}: ${summary}! Mixing up a feast for you right away!`,
      `Whoa ${cleanName}, got your combo ${summary}! Barista hands are flying!`,
    ]);
  }
  return pickRandomVariant([
    `Úi chà ${cleanName} làm combo ${summary} luôn, bao trọn bạn bè hay tính uống cả ngày nè!`,
    `Đơn hoành tráng của ${cleanName} cập bến: ${summary}! Tui múa tay làm thần tốc cho bạn liền!`,
    `Chốt đơn lớn cho ${cleanName} nha: ${summary}, đợi tui chút xíu là lên mâm đủ hết nè!`,
    `Okila ${cleanName} ơi, lên đơn ${summary} liền tay nè!`,
    `Chốt đơn cho ${cleanName} nha: ${summary} ngon xỉu luôn!`,
  ]);
}

export function formatTtsGenericOrderFallback(
  drinkLabels: readonly string[],
  language: Language
): string {
  const summary = formatMultiDrinkLabel(drinkLabels, language);
  if (language === 'EN') {
    return `Got a fresh ${summary} order right away!`;
  }
  return `Chốt đơn ${summary} liền tay nè!`;
}

export function formatTtsGroupedOrderMessage(
  entries: readonly GroupedOrderTtsEntry[],
  language: Language
): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) {
    return formatTtsOrderMessage(entries[0].nickname, entries[0].drinkLabel, language);
  }
  const parts = entries.map((entry) => {
    const cleanName = sanitizeTtsNickname(entry.nickname, language);
    return language === 'EN'
      ? `${entry.drinkLabel} for ${cleanName}`
      : `${entry.drinkLabel} của ${cleanName}`;
  });
  const summary = parts.join(', ');
  if (language === 'EN') {
    return pickRandomVariant([
      `Rush orders up: ${summary}! Shaking them all up!`,
      `Got fresh orders: ${summary}! On it right away!`,
    ]);
  }
  const composedBatchLine = composeDialogue(DIALOGUE_INTENT.ORDER_CONFIRM_BATCH, { orders: summary });
  if (composedBatchLine) return composedBatchLine;
  return pickRandomVariant([
    `Chốt đơn liền một mẻ: ${summary}! Quán pha liền tay nha!`,
    `Lên đơn combo nhiều bạn luôn nè: ${summary}! Đợi quán xíu xiu nha!`,
    `Gom đơn pha nhanh cho cả nhà: ${summary}! Có liền tay nè!`,
  ]);
}

export function formatTtsGroupedReadyMessage(
  entries: readonly { nickname: string; drinkLabel: string }[],
  language: Language
): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) {
    return formatTtsReadyMessage(entries[0].nickname, entries[0].drinkLabel, language);
  }
  const parts = entries.map((entry) => {
    const cleanName = sanitizeTtsNickname(entry.nickname, language);
    return language === 'EN'
      ? `${entry.drinkLabel} for ${cleanName}`
      : `${entry.drinkLabel} của ${cleanName}`;
  });
  const summary = parts.join(', ');
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Ting! Ready for pickup: ${summary}! Enjoy everyone!`,
      `Fresh batch done: ${summary}!`,
      `All set: ${summary}! Come grab them!`,
    ], 'ready_grouped_en');
  }
  return pickNonRepeatingVariant([
    `Xong mẻ nước ngon lành: ${summary}! Mời cả nhà nhận nước nha!`,
    `Đã hoàn thành các món: ${summary}! Nhận nước liền tay thôi các bạn yêu ơi!`,
    `Ting ting, xong cả loạt: ${summary}!`,
    `Lên khay một lượt luôn nè: ${summary}!`,
    `Mẻ này xong rồi nha: ${summary}, uống ngon nha cả nhà!`,
  ], 'ready_grouped_vi');
}

export function formatTtsStartBrewMessage(
  nickname: string,
  drinkLabel: string,
  language: Language
): string {
  const n = sanitizeTtsNickname(nickname, language);
  const d = drinkLabel;
  if (language === 'EN') {
    return pickNonRepeatingVariant([
      `Next up, ${d} for ${n}!`,
      `Making ${n}'s ${d} right now!`,
      `${n}, your ${d} is on the counter now!`,
      `Starting ${d} for ${n}, hang tight!`,
      `Okay ${n}, one ${d} coming up!`,
      `Your turn ${n}! Brewing ${d} now!`,
      `Grabbing a cup for ${n}'s ${d}!`,
      `Let's make that ${d} for ${n}!`,
    ], 'start_brew_en');
  }
  return pickNonRepeatingVariant([
    `Tới lượt ${n}, pha ly ${d} liền nè!`,
    `Tiếp theo là ${d} cho ${n} nha!`,
    `Bắt tay vào pha ${d} cho ${n} đây!`,
    `${n} ơi, ly ${d} của bạn lên quầy rồi nè!`,
    `Giờ tới ${d} của ${n}, mình làm liền nha!`,
    `Okela, pha ${d} cho ${n} ngay đây!`,
    `Ly ${d} cho ${n} bắt đầu pha nè, đợi xíu nha!`,
    `Đến phiên ${n} rồi, ${d} có liền!`,
    `Lấy ly ra pha ${d} cho ${n} nè!`,
    `${n} chờ mình chút nha, ${d} đang lên!`,
    `Nào nào, ${d} cho ${n} vào việc thôi!`,
    `Ly kế tiếp: ${d} của ${n}, pha liền tay nè!`,
  ], 'start_brew_vi');
}

export function formatTtsShortOrderWithNameFallback(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  return language === 'EN'
    ? `Got ${cleanName}'s order!`
    : `Chốt đơn cho ${cleanName} nha!`;
}

export function formatTtsShortReadyWithNameFallback(
  nickname: string,
  language: Language
): string {
  const cleanName = sanitizeTtsNickname(nickname, language);
  return language === 'EN'
    ? `${cleanName}, drink's ready!`
    : `${cleanName} nhận ly nè!`;
}

export function formatTtsReadyMessage(
  nickname: string,
  drinkLabel: string,
  language: Language,
  isFinalBatchCup: boolean = true,
  batchCupsCount: number = 1,
  seedKey?: string
): string {
  const n = sanitizeTtsNickname(nickname, language);
  const d = drinkLabel;
  const c = batchCupsCount;
  if (language === 'EN') {
    if (batchCupsCount > 1 && isFinalBatchCup) {
      return pickStableNonRepeatingVariant([
        `All ${c} drinks for ${n} are ready on the tray! Enjoy!`,
        `${n}'s full order of ${c} drinks is done! Pick up your tray!`,
        `That's all ${c} cups for ${n}, enjoy every sip!`,
        `${n}, your tray of ${c} drinks is ready!`,
      ], 'ready_batch_en', seedKey);
    }
    if (!isFinalBatchCup) {
      return pickStableNonRepeatingVariant([
        `${n}'s ${d} is done, brewing your next cups now!`,
        `One ${d} ready for ${n}, next ones coming right up!`,
        `First up for ${n}: ${d} is ready, more on the way!`,
        `${d} done for ${n}, working on the rest now!`,
      ], 'ready_partial_en', seedKey);
    }
    return pickStableNonRepeatingVariant([
      `${n}, your ${d} is ready!`,
      `${n}'s fresh ${d} is done!`,
      `Ding! One ${d} for ${n}!`,
      `Here you go ${n}, your ${d}!`,
      `${d} for ${n}, all done!`,
      `${n}, come grab your ${d}!`,
      `Fresh off the counter: ${d} for ${n}!`,
      `Enjoy your ${d}, ${n}!`,
    ], 'ready_single_en', seedKey);
  }

  if (batchCupsCount > 1 && isFinalBatchCup) {
    return pickStableNonRepeatingVariant([
      `Xong đủ ${c} ly cho ${n} rồi nè, mời bạn yêu nhận nguyên khay nha!`,
      `Đã xong trọn vẹn ${c} ly của ${n} rồi á, nhận cả khay nước ngon lành liền tay nha!`,
      `Xong đủ các món cho ${n} rồi nè, xách khay về uống từ từ thôi nha bạn ơi!`,
      `${n} ơi, đủ ${c} ly rồi nè, nhận khay giúp mình nha!`,
      `Xong trọn ${c} ly cho ${n}, uống ngon nha!`,
      `Khay ${c} ly của ${n} đã sẵn sàng rồi nè!`,
    ], 'ready_batch_vi', seedKey);
  }
  if (!isFinalBatchCup) {
    return pickStableNonRepeatingVariant([
      `Xong ly ${d} cho ${n} rồi nè, các ly tiếp theo đang hoàn thiện nha!`,
      `Đã xong một ly cho ${n}, quán đang làm nốt các ly còn lại nha!`,
      `Ly ${d} của ${n} xong rồi, ly kế tiếp có liền!`,
      `${n} ơi, xong một ly ${d} rồi nè, đợi mình làm tiếp nha!`,
      `Một ly ${d} cho ${n} đã xong, còn mấy ly nữa thôi!`,
      `Xong ${d} rồi nè ${n}, quán làm tiếp ly sau liền!`,
    ], 'ready_partial_vi', seedKey);
  }
  return pickStableNonRepeatingVariant([
    `Ly ${d} cho ${n} xong rồi nè!`,
    `Xong ngay ly ${d} của ${n} rồi á!`,
    `Mời ${n} nhận ly ${d} nè!`,
    `${n} ơi, ${d} của bạn đây nha!`,
    `Ting ting! ${d} của ${n} đã sẵn sàng!`,
    `${d} cho ${n} hoàn thành rồi, mời bạn nha!`,
    `Ly ${d} của ${n} ra lò rồi nè!`,
    `Xong rồi nè ${n}, ${d} thơm ngon đây!`,
    `${n} nhận nước nha, ly ${d} xong xuôi rồi!`,
    `Đây là ${d} của ${n}, uống ngon nha!`,
    `Phục vụ ${n} một ly ${d} nè!`,
    `${d} của ${n} đã lên khay, mời bạn nhé!`,
  ], 'ready_single_vi', seedKey);
}
