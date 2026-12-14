import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  AMBIENT_OPENINGS_ANYTIME,
  AMBIENT_OPENINGS_BY_TIME,
  CLOSINGS,
  DIALOGUE_INTENT,
  DIALOGUE_PACKS,
  NAMED_OPENINGS,
  TIME_OF_DAY,
  type DialogueIntent,
} from './packs/index.js';
import { validateTtsText } from '../../../../server/src/moderation/ttsSafety/ttsSafetyFilter.js';
import {
  AntiRepetitionTracker,
  DIALOGUE_COMPOSER_LIMITS,
  DialogueComposer,
  formatSpokenTime,
  getTimeOfDay,
  joinSpokenNames,
  shuffleInPlace,
} from './dialogueComposer.js';

const CALLS = 50;
const MAX_DUPLICATE_RATE = 0.05;
const MIN_CORES = 30;
const MAX_CORES = 50;
const SAMPLE_VALUES: Readonly<Record<string, string>> = {
  name: 'Minh Anh',
  names: 'Minh Anh, Hoàng với bạn yêu',
  item: 'Trà đào',
  orders: 'trà đào của Lan, matcha của Huy',
  time: '21 giờ 30',
  timeOfDay: 'tối',
};
/** Gift / heart / follow solicitation and off-platform words must never appear in the bar's own lines. */
const FORBIDDEN_PHRASES = ['tặng quà', 'quà', 'thả tim', 'follow', 'theo dõi', 'share', 'donate', 'xu', 'nhắn tin', 'link'];

const at = (hours: number, minutes = 0): Date => new Date(2026, 11, 4, hours, minutes);
const fill = (template: string): string => template.replace(/\{(\w+)\}/g, (_match, key: string) => SAMPLE_VALUES[key] ?? '');
const allTemplates = (): string[] => [
  ...Object.values(DIALOGUE_PACKS).flatMap((pack) => pack.cores),
  ...NAMED_OPENINGS,
  ...Object.values(AMBIENT_OPENINGS_BY_TIME).flat(),
  ...AMBIENT_OPENINGS_ANYTIME,
  ...CLOSINGS,
];

const runIntent = (intent: DialogueIntent, params = {}): string[] => {
  const composer = new DialogueComposer();
  return Array.from({ length: CALLS }, () => composer.compose(intent, { now: at(20), ...params }) ?? '');
};

const assertVaried = (lines: readonly string[]): void => {
  assert.ok(lines.every((line) => line.length > 0), 'every call produced a line');
  for (let index = 1; index < lines.length; index += 1) {
    assert.notEqual(lines[index], lines[index - 1], `line ${index} repeats the previous one`);
  }
  const duplicateRate = (lines.length - new Set(lines).size) / lines.length;
  assert.ok(duplicateRate < MAX_DUPLICATE_RATE, `duplicate rate ${duplicateRate}`);
};

describe('knowledge packs', () => {
  for (const [intent, pack] of Object.entries(DIALOGUE_PACKS)) {
    it(`${intent} has ${MIN_CORES}–${MAX_CORES} distinct cores`, () => {
      assert.ok(pack.cores.length >= MIN_CORES && pack.cores.length <= MAX_CORES, `${pack.cores.length} cores`);
      assert.equal(new Set(pack.cores).size, pack.cores.length, 'duplicate core');
    });
  }

  it('every template passes validateTtsText once filled', () => {
    const failures = allTemplates()
      .map((template) => ({ template, verdict: validateTtsText(fill(template), { maxChars: 500 }) }))
      .filter(({ verdict }) => !verdict.allowed)
      .map(({ template, verdict }) => `${verdict.reason}: ${template}`);
    assert.deepEqual(failures, []);
  });

  it('no template asks for gifts, hearts or follows, or points off-platform', () => {
    const offenders = allTemplates().filter((template) =>
      FORBIDDEN_PHRASES.some((phrase) => new RegExp(`(^|[^\\p{L}])${phrase}([^\\p{L}]|$)`, 'iu').test(template))
    );
    assert.deepEqual(offenders, []);
  });

});

describe('composeDialogue anti-repetition', () => {
  it('50 greetings: no line twice in a row, under 5% duplicates', () => {
    assertVaried(runIntent(DIALOGUE_INTENT.GREETING_SINGLE, { name: 'Minh Anh' }));
  });

  it('50 order confirmations: no line twice in a row, under 5% duplicates', () => {
    assertVaried(runIntent(DIALOGUE_INTENT.ORDER_CONFIRM_SINGLE, { name: 'Hoàng Phúc', item: 'Trà đào' }));
  });

  it('50 idle lines: no line twice in a row, under 5% duplicates', () => {
    assertVaried(runIntent(DIALOGUE_INTENT.IDLE_AMBIENT));
  });

  it('a shuffle bag uses every core once per cycle', () => {
    const tracker = new AntiRepetitionTracker();
    const poolSize = 40;
    const firstCycle = Array.from({ length: poolSize }, () => tracker.pick('slot', poolSize));
    assert.equal(new Set(firstCycle).size, poolSize);
  });

  it('a new cycle never starts with one of the previous cycle’s last variants', () => {
    for (let seed = 0; seed < 30; seed += 1) {
      const tracker = new AntiRepetitionTracker();
      const poolSize = 5;
      const firstCycle = Array.from({ length: poolSize }, () => tracker.pick('slot', poolSize));
      const nextHead = tracker.pick('slot', poolSize);
      assert.ok(!firstCycle.slice(-DIALOGUE_COMPOSER_LIMITS.CYCLE_BOUNDARY_GUARD).includes(nextHead));
    }
  });

  it('Fisher-Yates keeps every element', () => {
    const items = Array.from({ length: 20 }, (_unused, index) => index);
    assert.deepEqual([...shuffleInPlace([...items], Math.random)].sort((a, b) => a - b), items);
  });
});

describe('time of day and {time}', () => {
  const cases: [number, string][] = [
    [6, TIME_OF_DAY.MORNING],
    [11, TIME_OF_DAY.NOON],
    [15, TIME_OF_DAY.AFTERNOON],
    [20, TIME_OF_DAY.EVENING],
    [23, TIME_OF_DAY.LATE_NIGHT],
    [2, TIME_OF_DAY.LATE_NIGHT],
  ];
  for (const [hour, expected] of cases) {
    it(`${hour}h is "${expected}"`, () => assert.equal(getTimeOfDay(at(hour)), expected));
  }

  it('speaks the clock naturally', () => {
    assert.equal(formatSpokenTime(at(21, 30)), '21 giờ 30');
    assert.equal(formatSpokenTime(at(7, 0)), '7 giờ đúng');
  });

  it('idle lines insert the real time', () => {
    const composer = new DialogueComposer();
    const lines = Array.from({ length: CALLS }, () => composer.compose(DIALOGUE_INTENT.IDLE_AMBIENT, { now: at(21, 30) }));
    assert.ok(lines.some((line) => line?.includes('21 giờ 30')));
    assert.ok(lines.every((line) => line !== null && !line.includes('{')));
  });

  it('ambient openings follow the real time of day', () => {
    const morningOnly = new Set(AMBIENT_OPENINGS_BY_TIME[TIME_OF_DAY.MORNING]);
    const nightOnly = AMBIENT_OPENINGS_BY_TIME[TIME_OF_DAY.LATE_NIGHT];
    const composer = new DialogueComposer();
    const nightLines = Array.from({ length: CALLS }, () =>
      composer.compose(DIALOGUE_INTENT.IDLE_AMBIENT, { now: at(23, 15) }) ?? ''
    );
    assert.ok(nightLines.some((line) => nightOnly.some((opening) => line.startsWith(opening))));
    assert.ok(nightLines.every((line) => ![...morningOnly].some((opening) => line.startsWith(opening))));
  });
});

describe('names and safety', () => {
  it('sanitizes names before speaking them', () => {
    const line = new DialogueComposer().compose(DIALOGUE_INTENT.GREETING_SINGLE, { name: 'shop_z.a.l.o 0912345678' });
    assert.ok(line && !/zalo|0912/i.test(line));
    assert.ok(line.includes('bạn yêu') || line.includes('bạn'));
  });

  it('joins batch names naturally and safely', () => {
    assert.equal(joinSpokenNames(['Minh Anh', 'Hoàng', 'd.m.bạn']), 'Minh Anh, Hoàng với bạn yêu');
    assert.equal(joinSpokenNames(['Lan', 'Huy']), 'Lan với Huy');
  });

  it('returns null when a required value is missing', () => {
    assert.equal(new DialogueComposer().compose(DIALOGUE_INTENT.ORDER_CONFIRM_SINGLE, { name: 'Lan' }), null);
  });
});
