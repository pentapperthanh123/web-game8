import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SESSION_END_REASON_LABEL,
  SESSION_LOG_CONSTANTS,
  SESSION_LOG_EVENT_TAG,
  SESSION_LOG_TEXT,
  SessionEndReason,
} from '../constants/sessionLog.js';
import { TIKTOK_PIPELINE_CONSTANTS } from '../constants/tiktok.js';
import { getErrorMessage } from '../utils/payloadSanitizers.js';

const LOG_PREFIX = '[SessionLog]';
const LINE_BREAKS_PATTERN = /[\r\n]+/g;
const SINGLE_SPACE = ' ';
const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** `server/logs/sessions` (same from `src/services` under tsx and from `dist/services`). */
export const DEFAULT_SESSION_LOG_DIRECTORY = path.join(SERVER_ROOT, ...SESSION_LOG_CONSTANTS.DIRECTORY_SEGMENTS);

export interface SessionStartInfo {
  username: string;
  roomId?: string;
}

export interface SessionGiftEvent {
  uniqueId: string;
  nickname: string;
  giftName: string;
  diamondCount: number;
  repeatCount?: number;
  giftType?: number;
  repeatEnd?: boolean;
}

export interface SessionFollowEvent {
  uniqueId: string;
  nickname: string;
}

export interface DonorTally {
  uniqueId: string;
  nickname: string;
  totalCoins: number;
  giftCount: number;
}

export interface SessionTally {
  startedAt: Date;
  totalCoins: number;
  /** Insertion order = first donation order (tie-break for the ranking). */
  donors: Map<string, DonorTally>;
  /** uniqueId → nickname, in follow order. */
  followers: Map<string, string>;
}

interface ActiveSession extends SessionTally {
  fileDescriptor: number;
  filePath: string;
  hasReportedWriteError: boolean;
}

function padTwoDigits(value: number): string {
  return String(value).padStart(SESSION_LOG_CONSTANTS.PAD_LENGTH, SESSION_LOG_CONSTANTS.PAD_CHAR);
}

function formatDateParts(date: Date): string[] {
  return [
    String(date.getFullYear()),
    padTwoDigits(date.getMonth() + SESSION_LOG_CONSTANTS.MONTH_OFFSET),
    padTwoDigits(date.getDate()),
  ];
}

function formatTimeParts(date: Date): string[] {
  return [padTwoDigits(date.getHours()), padTwoDigits(date.getMinutes()), padTwoDigits(date.getSeconds())];
}

/** `20:35:12` (server local time). */
export function formatClockTime(date: Date): string {
  return formatTimeParts(date).join(SESSION_LOG_CONSTANTS.TIME_SEPARATOR);
}

/** `2026-12-09 20:30:00` (server local time). */
export function formatDateTime(date: Date): string {
  return [
    formatDateParts(date).join(SESSION_LOG_CONSTANTS.DATE_SEPARATOR),
    formatClockTime(date),
  ].join(SESSION_LOG_CONSTANTS.DATE_TIME_SEPARATOR);
}

/** `live_2026-12-09_20-30-00` (no extension). */
export function buildSessionFileBaseName(date: Date): string {
  const datePart = formatDateParts(date).join(SESSION_LOG_CONSTANTS.DATE_SEPARATOR);
  const timePart = formatTimeParts(date).join(SESSION_LOG_CONSTANTS.FILE_TIME_SEPARATOR);
  return `${SESSION_LOG_CONSTANTS.FILE_PREFIX}${datePart}${SESSION_LOG_CONSTANTS.FILE_DATE_TIME_SEPARATOR}${timePart}`;
}

/** A combo gift (giftType 1) reports every tick; only its `repeatEnd` tick carries the final count. */
export function isFinalGiftEvent(giftType: number | undefined, repeatEnd: boolean | undefined): boolean {
  if (giftType !== TIKTOK_PIPELINE_CONSTANTS.STREAK_GIFT_TYPE) return true;
  return repeatEnd === true;
}

export function computeGiftCoins(diamondCount: number, repeatCount: number | undefined): number {
  const safeDiamonds = Math.max(SESSION_LOG_CONSTANTS.MIN_GIFT_DIAMOND_COUNT, diamondCount || 0);
  return safeDiamonds * resolveRepeatCount(repeatCount);
}

function resolveRepeatCount(repeatCount: number | undefined): number {
  if (typeof repeatCount !== 'number' || !Number.isFinite(repeatCount)) {
    return SESSION_LOG_CONSTANTS.MIN_GIFT_REPEAT_COUNT;
  }
  return Math.max(SESSION_LOG_CONSTANTS.MIN_GIFT_REPEAT_COUNT, Math.floor(repeatCount));
}

/** Keeps one event on one line, whatever the viewer put in their nickname. */
function toSingleLine(text: string): string {
  return text.replace(LINE_BREAKS_PATTERN, SINGLE_SPACE).trim();
}

function formatNumber(value: number): string {
  return value.toLocaleString(SESSION_LOG_CONSTANTS.NUMBER_LOCALE);
}

function formatUserWithNickname(uniqueId: string, nickname: string): string {
  return `${SESSION_LOG_TEXT.USER_PREFIX}${uniqueId}${SESSION_LOG_TEXT.NICKNAME_OPEN}${nickname}${SESSION_LOG_TEXT.NICKNAME_CLOSE}`;
}

function buildEventLine(at: Date, fields: readonly string[]): string {
  const timeField = `${SESSION_LOG_TEXT.TIME_OPEN}${formatClockTime(at)}${SESSION_LOG_TEXT.TIME_CLOSE}`;
  return [timeField, ...fields].join(SESSION_LOG_CONSTANTS.FIELD_SEPARATOR);
}

/** `[20:35:12] | DONATE | @bunbun99 | Bun Bun | Rose x10 | 10 coins` */
export function buildGiftLine(at: Date, event: SessionGiftEvent, coins: number): string {
  return buildEventLine(at, [
    SESSION_LOG_EVENT_TAG.DONATE,
    `${SESSION_LOG_TEXT.USER_PREFIX}${event.uniqueId}`,
    event.nickname,
    `${event.giftName}${SESSION_LOG_TEXT.QUANTITY_PREFIX}${resolveRepeatCount(event.repeatCount)}`,
    `${formatNumber(coins)}${SESSION_LOG_TEXT.COINS_UNIT}`,
  ]);
}

/** `[20:36:05] | FOLLOW | @minhanh_01 | Minh Anh` (tag RE-FOLLOW for a repeat in the same session). */
export function buildFollowLine(at: Date, event: SessionFollowEvent, isRepeatFollow: boolean): string {
  const tag = isRepeatFollow ? SESSION_LOG_EVENT_TAG.RE_FOLLOW : SESSION_LOG_EVENT_TAG.FOLLOW;
  return buildEventLine(at, [tag, `${SESSION_LOG_TEXT.USER_PREFIX}${event.uniqueId}`, event.nickname]);
}

export function buildHeaderLines(info: SessionStartInfo, startedAt: Date): string[] {
  const lines = [
    SESSION_LOG_CONSTANTS.SECTION_RULE,
    SESSION_LOG_TEXT.HEADER_TITLE,
    `${SESSION_LOG_TEXT.HEADER_CHANNEL}${info.username}`,
  ];
  if (info.roomId) lines.push(`${SESSION_LOG_TEXT.HEADER_ROOM}${info.roomId}`);
  lines.push(`${SESSION_LOG_TEXT.HEADER_STARTED}${formatDateTime(startedAt)}`, SESSION_LOG_CONSTANTS.SECTION_RULE);
  return lines;
}

/** Highest total first; equal totals keep first-donation order (Array.prototype.sort is stable). */
export function rankDonors(donors: Iterable<DonorTally>): DonorTally[] {
  return [...donors].sort((left, right) => right.totalCoins - left.totalCoins);
}

function buildTopDonorLines(tally: SessionTally): string[] {
  const topDonors = rankDonors(tally.donors.values()).slice(0, SESSION_LOG_CONSTANTS.TOP_DONOR_LIMIT);
  if (topDonors.length === 0) return [SESSION_LOG_TEXT.EMPTY_LIST];
  return topDonors.map(
    (donor, index) =>
      `${index + 1}${SESSION_LOG_TEXT.RANK_SUFFIX}${formatUserWithNickname(donor.uniqueId, donor.nickname)}` +
      `${SESSION_LOG_TEXT.DONOR_AMOUNT_SEPARATOR}${formatNumber(donor.totalCoins)}${SESSION_LOG_TEXT.COINS_UNIT}` +
      `${SESSION_LOG_TEXT.GIFT_COUNT_OPEN}${formatNumber(donor.giftCount)}${SESSION_LOG_TEXT.GIFT_COUNT_CLOSE}`
  );
}

function buildFollowerListLine(tally: SessionTally): string {
  if (tally.followers.size === 0) return SESSION_LOG_TEXT.EMPTY_LIST;
  return [...tally.followers]
    .map(([uniqueId, nickname]) => formatUserWithNickname(uniqueId, nickname))
    .join(SESSION_LOG_CONSTANTS.LIST_SEPARATOR);
}

export function buildSummaryLines(tally: SessionTally, endedAt: Date, reason: SessionEndReason): string[] {
  return [
    '',
    SESSION_LOG_CONSTANTS.SECTION_RULE,
    SESSION_LOG_TEXT.SUMMARY_TITLE,
    `${SESSION_LOG_TEXT.SUMMARY_STARTED}${formatDateTime(tally.startedAt)}`,
    `${SESSION_LOG_TEXT.SUMMARY_ENDED}${formatDateTime(endedAt)}`,
    `${SESSION_LOG_TEXT.SUMMARY_END_REASON}${SESSION_END_REASON_LABEL[reason]}`,
    `${SESSION_LOG_TEXT.SUMMARY_FOLLOW_TOTAL}${formatNumber(tally.followers.size)}`,
    `${SESSION_LOG_TEXT.SUMMARY_DONATE_TOTAL}${formatNumber(tally.totalCoins)}${SESSION_LOG_TEXT.COINS_UNIT}` +
      `${SESSION_LOG_TEXT.SUMMARY_DONOR_COUNT_OPEN}${formatNumber(tally.donors.size)}${SESSION_LOG_TEXT.SUMMARY_DONOR_COUNT_CLOSE}`,
    '',
    SESSION_LOG_TEXT.TOP_DONORS_TITLE,
    ...buildTopDonorLines(tally),
    '',
    SESSION_LOG_TEXT.FOLLOWERS_TITLE,
    buildFollowerListLine(tally),
    SESSION_LOG_CONSTANTS.SECTION_RULE,
  ];
}

function resolveUniqueFilePath(directory: string, baseName: string): string {
  const extension = SESSION_LOG_CONSTANTS.FILE_EXTENSION;
  let candidate = path.join(directory, `${baseName}${extension}`);
  let suffix: number = SESSION_LOG_CONSTANTS.FIRST_DUPLICATE_SUFFIX;
  while (fs.existsSync(candidate)) {
    candidate = path.join(
      directory,
      `${baseName}${SESSION_LOG_CONSTANTS.DUPLICATE_FILE_SUFFIX_SEPARATOR}${suffix}${extension}`
    );
    suffix += 1;
  }
  return candidate;
}

/**
 * One `.txt` file per LIVE session with every donate / follow, plus a ranking summary when the session ends.
 * Every line is written synchronously to an append-mode file as the event arrives, so a crash or power cut
 * keeps everything logged so far; nothing waits in memory for the end of the session except the summary tally.
 */
export class SessionLogger {
  private session: ActiveSession | null = null;

  constructor(
    private readonly directory: string,
    private readonly now: () => Date = () => new Date()
  ) {}

  isSessionActive(): boolean {
    return this.session !== null;
  }

  getActiveFilePath(): string | null {
    return this.session?.filePath ?? null;
  }

  /** Opens a new log file; a session already open (e.g. after a reconnect) keeps its file. */
  startSession(info: SessionStartInfo): void {
    if (this.session) return;
    const startedAt = this.now();
    try {
      fs.mkdirSync(this.directory, { recursive: true });
      const filePath = resolveUniqueFilePath(this.directory, buildSessionFileBaseName(startedAt));
      const fileDescriptor = fs.openSync(filePath, SESSION_LOG_CONSTANTS.FILE_OPEN_FLAG);
      this.session = {
        fileDescriptor,
        filePath,
        startedAt,
        totalCoins: 0,
        donors: new Map(),
        followers: new Map(),
        hasReportedWriteError: false,
      };
      fs.writeSync(fileDescriptor, SESSION_LOG_CONSTANTS.UTF8_BOM, null, SESSION_LOG_CONSTANTS.FILE_ENCODING);
      this.writeLines(buildHeaderLines(info, startedAt));
      console.log(`${LOG_PREFIX} Recording LIVE session to ${filePath}`);
    } catch (err: unknown) {
      console.error(`${LOG_PREFIX} Could not create session log file:`, getErrorMessage(err, 'unknown'));
      this.closeFile();
    }
  }

  logGift(event: SessionGiftEvent): void {
    const session = this.session;
    if (!session || !isFinalGiftEvent(event.giftType, event.repeatEnd)) return;

    const uniqueId = toSingleLine(event.uniqueId) || SESSION_LOG_CONSTANTS.FALLBACK_USER_ID;
    const nickname = toSingleLine(event.nickname) || uniqueId;
    const giftName = toSingleLine(event.giftName) || SESSION_LOG_CONSTANTS.FALLBACK_GIFT_NAME;
    const coins = computeGiftCoins(event.diamondCount, event.repeatCount);

    session.totalCoins += coins;
    const donor = session.donors.get(uniqueId);
    if (donor) {
      donor.nickname = nickname;
      donor.totalCoins += coins;
      donor.giftCount += 1;
    } else {
      session.donors.set(uniqueId, { uniqueId, nickname, totalCoins: coins, giftCount: 1 });
    }
    this.writeLines([buildGiftLine(this.now(), { ...event, uniqueId, nickname, giftName }, coins)]);
  }

  logFollow(event: SessionFollowEvent): void {
    const session = this.session;
    if (!session) return;

    const uniqueId = toSingleLine(event.uniqueId) || SESSION_LOG_CONSTANTS.FALLBACK_USER_ID;
    const nickname = toSingleLine(event.nickname) || uniqueId;
    const isRepeatFollow = session.followers.has(uniqueId);
    if (!isRepeatFollow) session.followers.set(uniqueId, nickname);
    this.writeLines([buildFollowLine(this.now(), { uniqueId, nickname }, isRepeatFollow)]);
  }

  /** Appends the summary block and closes the file. No-op when no session is open. */
  endSession(reason: SessionEndReason): void {
    const session = this.session;
    if (!session) return;
    this.writeLines(buildSummaryLines(session, this.now(), reason));
    console.log(`${LOG_PREFIX} Session log closed: ${session.filePath}`);
    this.closeFile();
  }

  private writeLines(lines: readonly string[]): void {
    const session = this.session;
    if (!session) return;
    const lineBreak = SESSION_LOG_CONSTANTS.LINE_BREAK;
    try {
      fs.writeSync(session.fileDescriptor, `${lines.join(lineBreak)}${lineBreak}`, null, SESSION_LOG_CONSTANTS.FILE_ENCODING);
    } catch (err: unknown) {
      if (session.hasReportedWriteError) return;
      session.hasReportedWriteError = true;
      console.error(`${LOG_PREFIX} Write failed for ${session.filePath}:`, getErrorMessage(err, 'unknown'));
    }
  }

  private closeFile(): void {
    const session = this.session;
    this.session = null;
    if (!session) return;
    try {
      fs.fsyncSync(session.fileDescriptor);
      fs.closeSync(session.fileDescriptor);
    } catch (err: unknown) {
      console.error(`${LOG_PREFIX} Could not close ${session.filePath}:`, getErrorMessage(err, 'unknown'));
    }
  }
}
