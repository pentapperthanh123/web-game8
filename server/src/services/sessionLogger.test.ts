import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';

import { SESSION_END_REASON } from '../constants/sessionLog.js';
import { TIKTOK_PIPELINE_CONSTANTS } from '../constants/tiktok.js';
import { SessionLogger, buildSessionFileBaseName, isFinalGiftEvent } from './sessionLogger.js';

const COMBO = TIKTOK_PIPELINE_CONSTANTS.STREAK_GIFT_TYPE;
const NON_COMBO = 2;
const START = new Date(2026, 11, 9, 20, 30, 0);
const BOM = '﻿';

describe('SessionLogger', () => {
  let tempRoot = '';
  let directory = '';
  let clock = START;
  let logger: SessionLogger;

  const readLog = (): string => {
    const [fileName] = fs.readdirSync(directory);
    return fs.readFileSync(path.join(directory, fileName), 'utf8');
  };

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'session-log-'));
    // A missing nested folder checks that the logger creates it
    directory = path.join(tempRoot, 'nested');
    clock = START;
    logger = new SessionLogger(directory, () => clock);
  });

  afterEach(() => {
    logger.endSession(SESSION_END_REASON.SERVER_SHUTDOWN);
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('names the file after the session start and writes a UTF-8 BOM', () => {
    logger.startSession({ username: 'streamer', roomId: '123' });
    assert.deepEqual(fs.readdirSync(directory), ['live_2026-12-09_20-30-00.txt']);
    assert.ok(readLog().startsWith(BOM));
    assert.equal(buildSessionFileBaseName(START), 'live_2026-12-09_20-30-00');
  });

  it('logs a combo gift once, on repeatEnd, with diamondCount * repeatCount coins', () => {
    logger.startSession({ username: 'streamer' });
    for (let tick = 1; tick < 10; tick += 1) {
      logger.logGift({ uniqueId: 'bunbun99', nickname: 'Bun Bun', giftName: 'Rose', diamondCount: 1, repeatCount: tick, giftType: COMBO, repeatEnd: false });
    }
    clock = new Date(2026, 11, 9, 20, 35, 12);
    logger.logGift({ uniqueId: 'bunbun99', nickname: 'Bun Bun', giftName: 'Rose', diamondCount: 1, repeatCount: 10, giftType: COMBO, repeatEnd: true });

    const donateLines = readLog().split('\r\n').filter((line) => line.includes('| DONATE |'));
    assert.deepEqual(donateLines, ['[20:35:12] | DONATE | @bunbun99 | Bun Bun | Rose x10 | 10 coins']);
  });

  it('logs a non-combo gift immediately', () => {
    assert.equal(isFinalGiftEvent(NON_COMBO, false), true);
    assert.equal(isFinalGiftEvent(COMBO, false), false);
    assert.equal(isFinalGiftEvent(undefined, undefined), true);
  });

  it('writes each line before the session ends (no buffering)', () => {
    logger.startSession({ username: 'streamer' });
    logger.logFollow({ uniqueId: 'minhanh_01', nickname: 'Minh Anh' });
    assert.match(readLog(), /\[20:30:00\] \| FOLLOW \| @minhanh_01 \| Minh Anh\r\n/);
  });

  it('tags a repeat follow and counts each follower once', () => {
    logger.startSession({ username: 'streamer' });
    logger.logFollow({ uniqueId: 'minhanh_01', nickname: 'Minh Anh' });
    logger.logFollow({ uniqueId: 'minhanh_01', nickname: 'Minh Anh' });
    logger.endSession(SESSION_END_REASON.MANUAL_DISCONNECT);

    const log = readLog();
    assert.match(log, /\| RE-FOLLOW \| @minhanh_01 \| Minh Anh/);
    assert.match(log, /- Tổng Follow mới: 1\r\n/);
  });

  it('writes the ranked summary at the end of the file', () => {
    logger.startSession({ username: 'streamer' });
    logger.logGift({ uniqueId: 'hoangnam2k', nickname: 'Hoàng Nam', giftName: 'Galaxy', diamondCount: 1000, repeatCount: 1, giftType: NON_COMBO });
    logger.logGift({ uniqueId: 'bunbun99', nickname: 'Bun Bun', giftName: 'Rose', diamondCount: 1, repeatCount: 5, giftType: COMBO, repeatEnd: true });
    logger.logGift({ uniqueId: 'bunbun99', nickname: 'Bun Bun', giftName: 'Rose', diamondCount: 1, repeatCount: 7, giftType: COMBO, repeatEnd: true });
    logger.logFollow({ uniqueId: 'tuan_anh', nickname: 'Tuấn Anh' });
    clock = new Date(2026, 11, 9, 23, 15, 40);
    logger.endSession(SESSION_END_REASON.STREAM_END);

    const log = readLog();
    assert.match(log, /- Bắt đầu: 2026-12-09 20:30:00\r\n- Kết thúc: 2026-12-09 23:15:40\r\n/);
    assert.match(log, /- Tổng Donate: 1,012 coins \(từ 2 người tặng\)/);
    assert.match(log, /1\. @hoangnam2k \(Hoàng Nam\) - 1,000 coins \(1 lần tặng\)\r\n2\. @bunbun99 \(Bun Bun\) - 12 coins \(2 lần tặng\)/);
    assert.match(log, /DANH SÁCH USER FOLLOW:\r\n@tuan_anh \(Tuấn Anh\)\r\n=+\r\n$/);
    assert.equal(logger.isSessionActive(), false);
  });

  it('keeps one file across reconnects and adds a suffix for a same-second session', () => {
    logger.startSession({ username: 'streamer' });
    logger.startSession({ username: 'streamer' });
    logger.endSession(SESSION_END_REASON.ROOM_SWITCH);
    logger.startSession({ username: 'streamer' });
    assert.deepEqual(fs.readdirSync(directory).sort(), ['live_2026-12-09_20-30-00.txt', 'live_2026-12-09_20-30-00_2.txt']);
  });

  it('ignores events when no session is open', () => {
    logger.logFollow({ uniqueId: 'ghost', nickname: 'Ghost' });
    logger.endSession(SESSION_END_REASON.MANUAL_DISCONNECT);
    assert.equal(fs.existsSync(directory), false);
  });
});
