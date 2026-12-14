import { DRINK_BAR_PALETTE } from '@shared/config';
import { getMessages } from '@shared/i18n';
import { HOUSE_PICK_BADGE } from '@shared/quickOrder';
import { formatBrewStepBadge } from '@shared/recipes';
import type { ActiveDrink, Language } from '@shared/types';
import { CUP_BOTTOM_Y } from '../brewEffects';
import { drawUnderCupNamePill } from '../cupNameSticker';
import { roundedRectPath } from '../scene/sceneConstants';

const VIP_BADGE_W = 46;
const VIP_BADGE_H = 13;

/** Gold "★ VIP" tag (top edge at topY), drawn under the cup so it never covers the drink. */
export function drawVipCupBadge(ctx: CanvasRenderingContext2D, cupCx: number, topY: number): void {
  ctx.save();
  roundedRectPath(ctx, cupCx - VIP_BADGE_W * 0.5, topY, VIP_BADGE_W, VIP_BADGE_H, VIP_BADGE_H * 0.5);
  ctx.fillStyle = '#FFF1C2';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 7px "Nunito", sans-serif';
  ctx.fillStyle = '#8A5200';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ VIP', cupCx, topY + VIP_BADGE_H * 0.5 + 0.5);
  ctx.restore();
}

/**
 * Labels under the cup: the "done" pill (served cups only: the stage shows no step / percent while brewing) with the
 * VIP tag on its left and the bar's-pick tag on its right, then the funny mishap tag below. While brewing the VIP tag
 * stacks under the cup instead.
 */
export function drawUnderCupLabels(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  drink: ActiveDrink,
  language: Language
): void {
  let nextTopY = CUP_BOTTOM_Y + UNDER_CUP_FIRST_GAP_Y;
  if (drink.phase === 'SHOWCASE') {
    drawReadyPill(ctx, cupCx, nextTopY, drink, language);
    // Quick random order: "🎲 Quán chọn giúp" rides on the ready pill's row (right side) so the stack stays short
    if (drink.isHousePick) {
      drawServeTagAt(
        ctx,
        cupCx + READY_PILL_W * 0.5 + HOUSE_PICK_TAG_GAP_X,
        nextTopY + (READY_PILL_H - MISHAP_TAG_HEIGHT) * 0.5,
        HOUSE_PICK_BADGE[language],
        HOUSE_PICK_TAG_FILL,
        HOUSE_PICK_TAG_TEXT,
        'left'
      );
    }
    // VIP tag rides on the ready pill's row too (left side): a served cup never stacks more than two rows,
    // so the labels stay clear of the counter bulletin
    if (drink.isSignature) {
      drawVipCupBadge(
        ctx,
        cupCx - READY_PILL_W * 0.5 - HOUSE_PICK_TAG_GAP_X - VIP_BADGE_W * 0.5,
        nextTopY + (READY_PILL_H - VIP_BADGE_H) * 0.5
      );
    }
    nextTopY += READY_PILL_H + UNDER_CUP_STACK_GAP_Y;
  } else {
    const namePillH = drawUnderCupNamePill(ctx, cupCx, nextTopY, drink, language);
    if (namePillH > 0) {
      nextTopY += namePillH + UNDER_CUP_STACK_GAP_Y;
    } else if (drink.isSignature) {
      drawVipCupBadge(ctx, cupCx, nextTopY);
      nextTopY += VIP_BADGE_H + UNDER_CUP_STACK_GAP_Y;
    }
  }
  // Funny mishap tag on the served cup (e.g. "✨ Quên topping -> Bù x2")
  const servedMishap = drink.mishap;
  if (drink.phase === 'SHOWCASE' && servedMishap?.startedAt !== undefined) {
    const msg = getMessages(language);
    drawMishapServeTag(ctx, cupCx, nextTopY, `✨ ${msg.mishapTags[servedMishap.kind]}`);
  }
}

const UNDER_CUP_FIRST_GAP_Y = 7;
const UNDER_CUP_STACK_GAP_Y = 4;
const READY_PILL_W = 122;
const READY_PILL_H = 22;

function drawReadyPill(
  ctx: CanvasRenderingContext2D,
  cupCx: number,
  py: number,
  drink: ActiveDrink,
  language: Language
): void {
  const msg = getMessages(language);
  const badge = formatBrewStepBadge(drink, language, msg.readyLabel);
  const pillW = READY_PILL_W;
  const pillH = READY_PILL_H;
  const px = cupCx - pillW * 0.5;

  roundedRectPath(ctx, px, py, pillW, pillH, 11);
  ctx.fillStyle = '#FFF1C2';
  ctx.fill();
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();

  ctx.font = '900 10.5px "Fredoka", "Nunito", sans-serif';
  ctx.fillStyle = DRINK_BAR_PALETTE.TEXT_PRIMARY;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.pillText, cupCx, py + pillH * 0.5 + 0.5);
}

const MISHAP_TAG_HEIGHT = 18;
const MISHAP_TAG_PAD_X = 9;
const MISHAP_TAG_FILL = '#E3F6EC';
const MISHAP_TAG_TEXT = '#1E6A54';

const HOUSE_PICK_TAG_FILL = '#E6EEFF';
const HOUSE_PICK_TAG_TEXT = '#2F4A8A';
const HOUSE_PICK_TAG_GAP_X = 5;

/** Small pastel pill under the ready badge naming the mishap that happened while brewing. */
function drawMishapServeTag(ctx: CanvasRenderingContext2D, cupCx: number, topY: number, text: string): void {
  drawServeTagAt(ctx, cupCx, topY, text, MISHAP_TAG_FILL, MISHAP_TAG_TEXT, 'center');
}

/** Pastel tag pill; `anchorX` is its center ('center') or its left edge ('left'). */
function drawServeTagAt(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  topY: number,
  text: string,
  fill: string,
  textColor: string,
  align: 'center' | 'left'
): void {
  ctx.save();
  ctx.font = '800 9.5px "Nunito", "Fredoka", sans-serif';
  const w = ctx.measureText(text).width + MISHAP_TAG_PAD_X * 2;
  const cupCx = align === 'center' ? anchorX : anchorX + w * 0.5;
  roundedRectPath(ctx, cupCx - w * 0.5, topY, w, MISHAP_TAG_HEIGHT, MISHAP_TAG_HEIGHT * 0.5);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = DRINK_BAR_PALETTE.OUTLINE;
  ctx.stroke();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cupCx, topY + MISHAP_TAG_HEIGHT * 0.5 + 0.5);
  ctx.restore();
}
