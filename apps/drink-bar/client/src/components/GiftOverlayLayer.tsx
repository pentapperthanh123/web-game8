import React, { useEffect, useRef } from 'react';
import { DANCE_TEST_TEMPO, GIFT_OVERLAY_RULES, STAGE_METRICS } from '@shared/config';
import { DANCE_CATALOG_MAP } from '@shared/danceCatalog';
import { getDanceDisplayName, getMessages, type DrinkBarMessages } from '@shared/i18n';
import { resolveGiftAssetUrl } from '../engine/giftIconRain';
import { GIFT_CARD_LAYOUT, GIFT_RIBBON_LAYOUT, GIFT_THANKS_LAYOUT } from '../engine/giftOverlayLayout';
import { giftOverlayVfx } from '../engine/giftOverlayVfx';
import { startGiftOverlayDirector } from '../services/giftOverlayDirector';
import {
  GIFT_TEST_STYLES,
  getTestGiftName,
  simulateComboSpam,
  simulateCrowdGifts,
  simulateSingleGift,
} from '../services/giftOverlayTestMode';
import { useDrinkBarStore } from '../store/drinkBarStore';
import { useGiftOverlayStore } from '../store/giftOverlayStore';
import { GiftAlertCard } from './GiftAlertCard';
import './giftOverlay.css';

/** `?giftTest=1` shows the test buttons (never put it in the OBS URL). */
const GIFT_TEST_URL_PARAM = 'giftTest';
const TEST_SHORTCUT_COMBO = 'Digit7';
const TEST_SHORTCUT_CROWD = 'Digit8';
const TEST_SHORTCUT_GIFTS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'] as const;
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
/** Shift+N / Shift+M: Ảo thuật Ninja alone at each test tempo preset (music sync / 30 FPS check). */
const TEMPO_TEST_DANCE = DANCE_CATALOG_MAP.lang_la;

function isGiftTestUrlEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get(GIFT_TEST_URL_PARAM) === '1';
}

function truncateName(name: string, maxChars: number): string {
  return name.length > maxChars ? `${name.slice(0, maxChars - 1)}…` : name;
}

function runTempoTestShortcut(code: string): boolean {
  const presetIndex = DANCE_TEST_TEMPO.NINJA_HOTKEYS.indexOf(
    code as (typeof DANCE_TEST_TEMPO.NINJA_HOTKEYS)[number]
  );
  const tempoScale = DANCE_TEST_TEMPO.PRESETS[presetIndex];
  if (tempoScale === undefined) return false;
  useDrinkBarStore
    .getState()
    .triggerTikTokDance(TEMPO_TEST_DANCE.manualTier, TEMPO_TEST_DANCE.style, tempoScale);
  return true;
}

function runTestShortcut(code: string): boolean {
  if (runTempoTestShortcut(code)) return true;
  if (code === TEST_SHORTCUT_COMBO) {
    simulateComboSpam();
    return true;
  }
  if (code === TEST_SHORTCUT_CROWD) {
    simulateCrowdGifts();
    return true;
  }
  const giftIndex = TEST_SHORTCUT_GIFTS.indexOf(code as (typeof TEST_SHORTCUT_GIFTS)[number]);
  if (giftIndex < 0) return false;
  simulateSingleGift(giftIndex);
  return true;
}

/**
 * Hidden test shortcuts (Shift+1..8 gifts, Shift+N / Shift+M Ninja tempo test); off for the rest of the
 * session once a real TikTok event arrives.
 */
function useGiftTestShortcuts(): void {
  const isLiveDetected = useGiftOverlayStore((s) => s.isLiveDetected);

  useEffect(() => {
    if (isLiveDetected) return undefined;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (TYPING_TAGS.has(target.tagName) || target.isContentEditable)) return;
      if (runTestShortcut(event.code)) event.preventDefault();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLiveDetected]);
}

const GiftAlertStack: React.FC<{ msg: DrinkBarMessages }> = ({ msg }) => {
  const visibleCards = useGiftOverlayStore((s) => s.visibleCards);
  if (visibleCards.length === 0) return null;
  return (
    <div
      className="absolute z-[45] pointer-events-none"
      style={{
        left: GIFT_CARD_LAYOUT.CENTER_X - GIFT_CARD_LAYOUT.WIDTH * 0.5,
        top: GIFT_CARD_LAYOUT.TOP_Y,
        width: GIFT_CARD_LAYOUT.WIDTH,
      }}
    >
      {visibleCards.map((card, slot) => (
        <GiftAlertCard key={card.id} card={card} slot={slot} msg={msg} />
      ))}
    </div>
  );
};

/** Ribbon hanging on the shelf edge above the barista: "🎵 KÍCH HOẠT: Bắn Tim". */
const GiftDanceRibbonView: React.FC<{ msg: DrinkBarMessages }> = ({ msg }) => {
  const ribbon = useGiftOverlayStore((s) => s.ribbon);
  const language = useDrinkBarStore((s) => s.config.language);
  if (!ribbon) return null;
  const danceName = getDanceDisplayName(ribbon.danceStyle, language);
  return (
    <div
      className="absolute left-1/2 -translate-x-1/2 z-[45] pointer-events-none"
      style={{ top: GIFT_RIBBON_LAYOUT.TOP_Y }}
    >
      <div
        key={ribbon.id}
        className="gift-tag-life relative flex items-center"
        style={{ animationDuration: `${GIFT_OVERLAY_RULES.DANCE_RIBBON_MS}ms` }}
      >
        <RibbonTail side="left" />
        <div className="relative z-10 h-[28px] px-3.5 flex items-center rounded-[8px] border-[2.5px] border-[#4A3525] bg-gradient-to-b from-[#FFE3EC] to-[#FFB8CF] shadow-[0_3px_0_rgba(74,53,37,0.35)] whitespace-nowrap">
          <span className="text-[13px] font-black leading-[1.3] tracking-wide text-[#4A3525]">
            🎵 {msg.giftDanceRibbon.replace('{dance}', danceName)}
          </span>
        </div>
        <RibbonTail side="right" />
      </div>
    </div>
  );
};

const RibbonTail: React.FC<{ side: 'left' | 'right' }> = ({ side }) => (
  <svg
    width="18"
    height="24"
    viewBox="0 0 18 24"
    aria-hidden="true"
    className={`relative top-[5px] ${side === 'left' ? '-mr-[6px]' : '-ml-[6px] -scale-x-100'}`}
  >
    <path d="M18 2 L2 2 L8 12 L2 22 L18 22 Z" fill="#F48BA3" stroke="#4A3525" strokeWidth="2.5" strokeLinejoin="round" />
  </svg>
);

/** "Cảm ơn Lan đã tặng quà!" bubble right of the barista's head, tail pointing at her. */
const GiftThanksBubbleView: React.FC<{ msg: DrinkBarMessages }> = ({ msg }) => {
  const thanks = useGiftOverlayStore((s) => s.thanks);
  if (!thanks) return null;
  const name = truncateName(thanks.nickname, GIFT_THANKS_LAYOUT.NAME_MAX_CHARS);
  return (
    <div
      className="absolute z-[45] pointer-events-none"
      style={{ left: GIFT_THANKS_LAYOUT.LEFT_X, top: GIFT_THANKS_LAYOUT.TOP_Y, maxWidth: GIFT_THANKS_LAYOUT.MAX_WIDTH }}
    >
      <div
        key={thanks.id}
        className="gift-tag-life relative"
        style={{ animationDuration: `${GIFT_OVERLAY_RULES.THANKS_BUBBLE_MS}ms`, transformOrigin: 'left bottom' }}
      >
        <div className="relative rounded-[14px] border-[2.5px] border-[#4A3525] bg-[#FFFDF9] px-2.5 py-[5px] shadow-[0_3px_0_rgba(74,53,37,0.3)]">
          <p className="text-[12.5px] font-black leading-[1.3] text-[#7A2340]">
            {msg.giftThanksBubble.replace('{name}', name)}
          </p>
        </div>
        <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden="true" className="absolute -left-[11px] bottom-[6px]">
          <path d="M14 1 L1 11 L14 9 Z" fill="#FFFDF9" stroke="#4A3525" strokeWidth="2.4" strokeLinejoin="round" />
          <path d="M14.5 2.5 L14.5 8" stroke="#FFFDF9" strokeWidth="3" />
        </svg>
      </div>
    </div>
  );
};

/** Small test pad (only with ?giftTest=1, hidden once live): one button per board gift + combo + crowd. */
const GiftOverlayTestPanel: React.FC<{ msg: DrinkBarMessages }> = ({ msg }) => {
  const isLiveDetected = useGiftOverlayStore((s) => s.isLiveDetected);
  if (isLiveDetected || !isGiftTestUrlEnabled()) return null;
  const buttonClass =
    'h-[26px] rounded-full border-[1.8px] border-[#4A3525] bg-[#FFFDF9] hover:bg-[#FFE3EC] text-[10px] font-black text-[#4A3525] cursor-pointer flex items-center justify-center gap-1 px-1.5';
  return (
    <div
      className="absolute right-[10px] z-50 w-[196px] rounded-[12px] border-[2px] border-[#4A3525] bg-[#FFF5E6]/95 p-1.5 shadow-[0_3px_0_#4A3525] pointer-events-auto"
      style={{ bottom: STAGE_METRICS.HEIGHT - STAGE_METRICS.SAFE_CHAT_START_Y + 12 }}
    >
      <p className="mb-1 text-center text-[10.5px] font-black leading-[1.3] text-[#4A3525]">🎁 {msg.giftOverlayTestTitle}</p>
      <div className="grid grid-cols-6 gap-1">
        {GIFT_TEST_STYLES.map((style, index) => (
          <button key={style} type="button" title={`Shift+${index + 1}`} className={buttonClass} onClick={() => simulateSingleGift(index)}>
            <img src={resolveGiftAssetUrl(getTestGiftName(style), 1)} alt="" draggable={false} className="w-[16px] h-[16px] object-contain" />
          </button>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-2 gap-1">
        <button type="button" title="Shift+7" className={buttonClass} onClick={simulateComboSpam}>
          {msg.giftOverlayTestCombo}
        </button>
        <button type="button" title="Shift+8" className={buttonClass} onClick={simulateCrowdGifts}>
          {msg.giftOverlayTestCrowd}
        </button>
      </div>
      <p className="mt-1 text-center text-[8.5px] font-bold leading-[1.25] text-[#8C6D60]">{msg.giftOverlayTestHint}</p>
    </div>
  );
};

/**
 * Gift overlay on top of the stage: particle canvas (z-35, never catches the mouse), alert cards,
 * dance ribbon and thank-you bubble (z-45), and the test pad. Mounting it starts the gift director.
 */
export const GiftOverlayLayer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const language = useDrinkBarStore((s) => s.config.language);
  const msg = getMessages(language);
  useGiftTestShortcuts();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    giftOverlayVfx.attach(canvas);
    return () => giftOverlayVfx.detach(canvas);
  }, []);

  useEffect(() => startGiftOverlayDirector(), []);

  return (
    <>
      <canvas
        ref={canvasRef}
        width={STAGE_METRICS.WIDTH}
        height={STAGE_METRICS.HEIGHT}
        className="absolute inset-0 w-full h-full block z-[35] pointer-events-none"
      />
      <GiftAlertStack msg={msg} />
      <GiftDanceRibbonView msg={msg} />
      <GiftThanksBubbleView msg={msg} />
      <GiftOverlayTestPanel msg={msg} />
    </>
  );
};
