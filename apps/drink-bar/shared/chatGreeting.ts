import type { Language } from './types';

export interface ChatGreetingMatch {
  /** Viewer addressed the barista as "chị" (e.g. "chào chị", "em chào chị"). */
  isSisterGreeting: boolean;
}

const SISTER_GREETING_PATTERN =
  /^(?:(?:e|em)\s*chao|hi+|he+l+o+|hey+|chao)\s+(?:c|chi|chi\s+bap|co\s+chu)(?:\s+(?:bap|chu|yeu|oi|a|nha|nhe|ne))*\s*$/i;

const GENERAL_GREETING_PATTERN =
  /^(?:(?:hi+|hii+|he+l+o+|hey+|alo+|2{1,4}|gm|ge|good\s+(?:morning|afternoon|evening)|(?:xin\s+)?chao)(?:\s+(?:bap|ban|shop|quan|chu\s+quan|ad|anh|em|ca\s+nha|moi\s+nguoi|buoi\s+(?:sang|trua|chieu|toi)|ngay\s+moi|a|nha|nhe|ne|oi|cu))*)\s*$/i;

/** Strip Vietnamese accents, punctuation, and extra spaces for greeting matching. */
function normalizeGreetingInput(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns a match when the chat line is purely a greeting ("hi", "chào chị", "em chào chị"...),
 * or null for normal chat / questions / drink orders.
 */
export function matchChatGreeting(rawText: string): ChatGreetingMatch | null {
  const normalized = normalizeGreetingInput(rawText);
  if (!normalized || normalized.length > 48) return null;
  if (SISTER_GREETING_PATTERN.test(normalized)) {
    return { isSisterGreeting: true };
  }
  if (GENERAL_GREETING_PATTERN.test(normalized)) {
    return { isSisterGreeting: false };
  }
  return null;
}

/** Pure Vietnamese warm replies when a viewer greets the barista as "chị". */
export function buildSisterGreetingVariants(name: string): readonly string[] {
  return [
    `Chào em ${name} nha! Hôm nay em muốn uống món gì để chị pha liền nè!`,
    `Ơi chị chào ${name} nha! Em mới ghé quán hả, ngồi chơi với chị cho vui nè!`,
    `Dạ chào em ${name} nhé! Chị đang rảnh tay lắm, em thích uống gì cứ nhắn nha!`,
    `A ${name} ơi, chị chào em nha! Chúc em xem live thật vui vẻ nhé!`,
    `Chị chào em ${name} nha, em thích trà sữa hay nước trái cây để chị làm cho nè!`,
    `Úi chào em ${name} nha! Hôm nay em có mệt không, làm một ly mát lạnh cho tỉnh táo nè!`,
    `Chào em ${name} ghé quầy pha chế của chị nha! Cần ít đá hay ít đường cứ dặn chị nhé!`,
    `Ơi ${name} ơi, chị thấy em chào rồi nè! Chúc em một ngày thật nhiều niềm vui nha!`,
    `Chị vẫy tay chào em ${name} nè! Ở đây nghe nhạc thư giãn rồi chọn món em thích nha!`,
    `Dạ chị chào em ${name} nha, có chuyện gì vui kể chị với cả nhà nghe cùng nhé!`,
  ];
}

/** Short speech-bubble text when replying to a viewer's chat greeting. */
export function formatChatGreetingBubble(
  nickname: string,
  language: Language,
  isSisterGreeting: boolean,
  maxChars: number
): string {
  const cleanName = nickname.trim() || (language === 'EN' ? 'friend' : 'bạn');
  let raw = `Chào ${cleanName} nha! ♡`;
  if (language === 'EN') {
    raw = `Hey ${cleanName}!`;
  } else if (isSisterGreeting) {
    raw = `Chào em ${cleanName} nha! ♡`;
  }
  return raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}…` : raw;
}
