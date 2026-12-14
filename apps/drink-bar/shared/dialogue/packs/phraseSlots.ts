import type { TimeOfDayLines } from './dialogueTypes.js';

/**
 * Opening and closing slots wrapped around a core line. An empty opening is also a choice
 * (the composer adds it), so short lines stay short.
 *
 * Openings with {name}: when one is used, the core's own {name} is spoken as "bạn" so the
 * name is not repeated twice in a row.
 */

/** Named openings, any time of day (used before order confirmations). */
export const NAMED_OPENINGS: readonly string[] = [
  'Dạ chào {name} nha!',
  'Ôi {name} mới ghé nè!',
  'Quán thấy {name} rồi nha!',
  'Chào {name} buổi {timeOfDay} vui vẻ nhé!',
  'Dạ {name} ơi!',
  'A, {name} đây rồi!',
  'Ơi {name}!',
  'Có quán đây {name} ơi!',
  'Nghe rồi nè {name}!',
  'Dạ rõ rồi {name} nha!',
  '{name} ơi, quán nghe nè!',
  'Chào {name}, buổi {timeOfDay} an lành nha!',
  'Úi, {name} gọi quán hả!',
  'Dạ dạ, {name} ơi!',
  'Quán có mặt liền nè {name}!',
  'Á {name} kìa!',
  'Chào bạn hiền {name} nha!',
  'Ơ kìa {name} ghé chơi kìa!',
  'Mừng {name} tới quầy nè!',
  'Quán vẫy tay chào {name} nha!',
  'Có {name} ở đây là vui rồi nè!',
  'Dạ vâng, chào {name} nhé!',
  'Ồ {name} mới vào hả!',
  'Chào mừng {name} nha!',
  'Nè {name} ơi, tới lượt bạn rồi nè!',
  'Thấy {name} ghé là quán mừng liền á!',
  'Chào {name}, ngồi xuống đây với quán nè!',
  'Dạ quán nghe rõ {name} rồi nha!',
];

/** Name-free remarks tied to the real time of day (used before greetings and idle chatter). */
export const AMBIENT_OPENINGS_BY_TIME: TimeOfDayLines = {
  sáng: [
    'Sáng sớm mà quán đã rộn ràng rồi nè!',
    'Buổi sáng mát mẻ ghê!',
    'Sáng nay trời đẹp ghê luôn á!',
    'Mới sáng ra đã có khách ghé, vui quá trời!',
    'Sáng sớm làm một ly cho tỉnh táo cả ngày nha!',
    'Không khí buổi sáng trong lành dễ chịu ghê!',
    'Chào buổi sáng cả nhà yêu của quán nha!',
    'Mở hàng buổi sáng đầy năng lượng luôn nè!',
  ],
  trưa: [
    'Trưa rồi nè cả nhà!',
    'Giờ trưa nắng nóng ghê!',
    'Trưa trưa ghé quán là chuẩn bài luôn!',
    'Buổi trưa mà quán vẫn đông vui nè!',
    'Giữa trưa làm ly nước mát lạnh là hết ý luôn!',
    'Nghỉ trưa xíu rồi ghé quầy pha chế chơi nha!',
    'Trưa nay mọi người ăn cơm chưa nè?',
    'Nắng trưa mà có ly trà giải nhiệt là nhất rồi!',
  ],
  chiều: [
    'Chiều chiều rảnh rỗi nè!',
    'Buổi chiều nhẹ nhàng ghê!',
    'Chiều nay gió mát dễ chịu ghê!',
    'Xế chiều rồi mà quán vẫn rộn ràng nè!',
    'Chiều tà ngồi nhâm nhi ly nước là đúng điệu luôn!',
    'Xế chiều rồi, làm ly gì ngọt ngọt cho đỡ buồn ngủ nha!',
    'Buổi chiều yên bình quá chừng luôn á!',
    'Tan làm tan học ghé quán nghỉ chân chút nè!',
  ],
  tối: [
    'Tối rồi mà quán vẫn đông vui ghê!',
    'Buổi tối thư giãn chút nha!',
    'Tối nay quán lên đèn xinh xỉu luôn!',
    'Tối tối ghé quán ngồi chơi là hết sảy!',
    'Tối mát trời ngồi nghe nhạc cùng quán nha!',
    'Buổi tối ấm áp quá trời luôn nè!',
    'Tối nay cả nhà rảnh rỗi vào trò chuyện với quán nha!',
    'Đèn quán lên rồi, tối nay quầy pha chế phục vụ hết mình!',
  ],
  khuya: [
    'Khuya rồi mà vẫn có người thức cùng quán nè!',
    'Giờ này là giờ của mấy cú đêm nè!',
    'Đêm khuya yên tĩnh ghê!',
    'Khuya khoắt mà quán vẫn sáng đèn nha!',
    'Khuya rồi mà phòng vẫn rôm rả vui ghê á!',
    'Mấy bạn cú đêm còn thức trò chuyện với quán nè!',
    'Đêm muộn nghe nhạc nhẹ nhàng với quán nha!',
    'Khuya rồi nhớ giữ gìn sức khỏe nha cả nhà!',
  ],
};

/** Name-free openings that fit any hour. */
export const AMBIENT_OPENINGS_ANYTIME: readonly string[] = [
  'Ui!',
  'Ồ!',
  'Ơ kìa!',
  'Vui ghê!',
  'A!',
  'Dạ!',
  'Ơi!',
  'Thích ghê!',
  'Quá đã!',
  'Hay quá!',
  'Tuyệt vời!',
  'Dễ thương ghê!',
];

/** Closings: appear with the composer's closing chance after a core line. */
export const CLOSINGS: readonly string[] = [
  'Cứ thoải mái tương tác cùng mọi người nha!',
  'Chúc {name} xem live vui vẻ nhé!',
  'Ngồi chơi với quán lâu lâu nha!',
  'Có gì cần cứ gọi quán nha!',
  'Cả nhà cứ tự nhiên như ở nhà nha!',
  'Quán vui lắm khi có mọi người ở đây!',
  'Chúc cả nhà một buổi {timeOfDay} thật thư giãn nha!',
  'Thích món nào cứ gõ tên món là được nha!',
  'Mọi người trò chuyện với nhau cho vui nha!',
  'Hôm nay quán mở nhạc êm dịu lắm á!',
  'Nghỉ ngơi xíu rồi làm việc tiếp nha!',
  'Nhớ uống đủ nước nha mọi người!',
  'Buổi {timeOfDay} nay vui hơn nhờ có mọi người đó!',
  'Cảm ơn {name} đã ghé chơi với quán nha!',
  'Hẹn gặp mọi người ở quầy nha!',
  'Ở đây có quán bầu bạn cùng nè!',
  'Thả lỏng chút cho đỡ mệt nha!',
  'Cứ ngồi thư giãn với quán nha!',
  'Cần thêm đá hay ít ngọt cứ nhắn quán nha!',
  'Chúc {name} có một ngày thật nhiều niềm vui nhé!',
  'Quầy pha chế lúc nào cũng sẵn sàng phục vụ {name} nè!',
  'Cả nhà nhớ giữ sức khỏe nha!',
  'Vào chơi thường xuyên với quán cho vui nhé!',
  'Ai thích món gì cứ bình luận liền tay nha!',
  'Nghe nhạc chút cho nhẹ đầu nha mọi người!',
  'Quán luôn mở cửa đón cả nhà nè!',
  'Cảm ơn mọi người đã ở lại trò chuyện cùng quán nha!',
  'Chúc {name} mọi chuyện suôn sẻ và may mắn nhé!',
];
