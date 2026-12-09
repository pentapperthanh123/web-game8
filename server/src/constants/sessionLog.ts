/** Per-LIVE-session donate/follow log written to `server/logs/sessions/live_<timestamp>.txt`. */
export const SESSION_LOG_CONSTANTS = {
  /** Relative to the server package root. */
  DIRECTORY_SEGMENTS: ['logs', 'sessions'],
  FILE_PREFIX: 'live_',
  FILE_EXTENSION: '.txt',
  /** Notepad on Windows needs the BOM to read the file as UTF-8 (Vietnamese + emoji). */
  UTF8_BOM: '﻿',
  FILE_ENCODING: 'utf8',
  /** Open for appending only; every line is written as soon as the event arrives. */
  FILE_OPEN_FLAG: 'a',
  LINE_BREAK: '\r\n',
  FIELD_SEPARATOR: ' | ',
  LIST_SEPARATOR: ', ',
  SECTION_RULE: '='.repeat(50),
  TOP_DONOR_LIMIT: 10,
  NUMBER_LOCALE: 'en-US',
  /** Suffix added when two sessions start within the same second. */
  DUPLICATE_FILE_SUFFIX_SEPARATOR: '_',
  FIRST_DUPLICATE_SUFFIX: 2,
  PAD_LENGTH: 2,
  PAD_CHAR: '0',
  DATE_SEPARATOR: '-',
  TIME_SEPARATOR: ':',
  FILE_TIME_SEPARATOR: '-',
  FILE_DATE_TIME_SEPARATOR: '_',
  DATE_TIME_SEPARATOR: ' ',
  MONTH_OFFSET: 1,
  FALLBACK_USER_ID: 'anonymous',
  FALLBACK_GIFT_NAME: 'Gift',
  MIN_GIFT_REPEAT_COUNT: 1,
  MIN_GIFT_DIAMOND_COUNT: 0,
} as const;

export const SESSION_LOG_EVENT_TAG = {
  DONATE: 'DONATE',
  FOLLOW: 'FOLLOW',
  RE_FOLLOW: 'RE-FOLLOW',
} as const;

export const SESSION_END_REASON = {
  STREAM_END: 'STREAM_END',
  MANUAL_DISCONNECT: 'MANUAL_DISCONNECT',
  SERVER_SHUTDOWN: 'SERVER_SHUTDOWN',
  ROOM_SWITCH: 'ROOM_SWITCH',
  OFFLINE_TIMEOUT: 'OFFLINE_TIMEOUT',
} as const;

export type SessionEndReason = (typeof SESSION_END_REASON)[keyof typeof SESSION_END_REASON];

/** Text written into the .txt file (operator-facing, Vietnamese like the rest of the server logs). */
export const SESSION_LOG_TEXT = {
  HEADER_TITLE: 'NHẬT KÝ PHIÊN LIVE',
  HEADER_CHANNEL: '- Kênh: @',
  HEADER_ROOM: '- Room ID: ',
  HEADER_STARTED: '- Bắt đầu: ',
  SUMMARY_TITLE: 'TỔNG KẾT PHIÊN LIVE',
  SUMMARY_STARTED: '- Bắt đầu: ',
  SUMMARY_ENDED: '- Kết thúc: ',
  SUMMARY_END_REASON: '- Lý do kết thúc: ',
  SUMMARY_FOLLOW_TOTAL: '- Tổng Follow mới: ',
  SUMMARY_DONATE_TOTAL: '- Tổng Donate: ',
  SUMMARY_DONOR_COUNT_OPEN: ' (từ ',
  SUMMARY_DONOR_COUNT_CLOSE: ' người tặng)',
  TOP_DONORS_TITLE: 'TOP DONATE TRONG PHIÊN:',
  FOLLOWERS_TITLE: 'DANH SÁCH USER FOLLOW:',
  EMPTY_LIST: '(không có)',
  COINS_UNIT: ' coins',
  GIFT_COUNT_OPEN: ' (',
  GIFT_COUNT_CLOSE: ' lần tặng)',
  RANK_SUFFIX: '. ',
  DONOR_AMOUNT_SEPARATOR: ' - ',
  QUANTITY_PREFIX: ' x',
  USER_PREFIX: '@',
  NICKNAME_OPEN: ' (',
  NICKNAME_CLOSE: ')',
  TIME_OPEN: '[',
  TIME_CLOSE: ']',
} as const;

export const SESSION_END_REASON_LABEL: Readonly<Record<SessionEndReason, string>> = {
  [SESSION_END_REASON.STREAM_END]: 'Phiên LIVE kết thúc (streamEnd)',
  [SESSION_END_REASON.MANUAL_DISCONNECT]: 'Bấm Ngắt kết nối',
  [SESSION_END_REASON.SERVER_SHUTDOWN]: 'Server tắt (SIGINT/SIGTERM)',
  [SESSION_END_REASON.ROOM_SWITCH]: 'Bấm Kết nối lại / chuyển phòng LIVE',
  [SESSION_END_REASON.OFFLINE_TIMEOUT]: 'Mất kết nối và kênh không lên sóng lại',
};
