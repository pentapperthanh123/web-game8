import { getRecipeCreamSpec, SYRUP_INGREDIENTS } from '@shared/ingredients';
import { RECIPE_MAP } from '@shared/recipes';
import { getDrinkBarTheme } from '@shared/themes';
import type { WeatherKind } from '@shared/types';
import {
  drawThemeCornerProp,
  drawThemeForegroundLights,
  drawThemeSurfaceCap,
  drawThemeWallRight,
  drawThemeWallTop,
  drawThemeWindowMullions,
  drawThemeWindowScene,
  drawThemeWindowSkyLife,
  stepThemeAmbientParticles,
} from '../themeDecorRegistry';
import { getWindowTimeScene, getWindowWeatherMode } from '../windowTimeState';
import {
  BAR_STATION_COORDS,
  COUNTER_TOP_Y,
  createOffscreenLayer,
  FRIDGE_WIDTH,
  HEIGHT,
  IDLE_EQUIPMENT_STATE,
  roundedRectPath,
  sceneCacheRuntime,
  SYRUP_BOTTLE_POSITIONS,
  TEA_URN_LAYOUT,
  teaUrnX,
  WIDTH,
  type BarEquipmentState,
} from './sceneConstants';
import { drawBackCornerFridge } from './sceneJuicerAndFridge';
import { drawLikePartyWallLights, drawVipLeaderboard } from './sceneLeaderboard';
import {
  drawBackEquipmentShelf,
  drawPendantLamp,
  drawShelfMatchaTin,
  drawShelfOatsideCarton,
  drawShelfSodaBottle,
  drawSoftArchSparkle,
  drawStainlessTeaUrn,
  drawSyrupShelfBottle,
  drawUpperShelfDecor,
  PENDANT_LAMPS,
  SYRUP_BOTTLE_W,
} from './sceneShelvesAndProps';
function renderStaticWallBase(
  ctx: CanvasRenderingContext2D,
  theme: ReturnType<typeof getDrinkBarTheme>,
  windowScene: ReturnType<typeof getWindowTimeScene>
): void {
  const { palette, slots } = theme;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Soft themed café wall gradient
  const wallGrad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  wallGrad.addColorStop(0, palette.wallTop);
  wallGrad.addColorStop(0.74, palette.wallBottom);
  wallGrad.addColorStop(1, palette.wallEdge);
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Tall, airy panoramic warm pastel café arch alcove (y: 196 -> COUNTER_TOP_Y, centered at x = 360)
  const archGrad = ctx.createLinearGradient(360, 196, 360, COUNTER_TOP_Y);
  archGrad.addColorStop(0, palette.archTop);
  archGrad.addColorStop(0.58, palette.archMid);
  archGrad.addColorStop(1, palette.archBottom);
  ctx.fillStyle = archGrad;
  ctx.beginPath();
  ctx.ellipse(360, 344, 272, 148, 0, Math.PI, 0, false);
  ctx.lineTo(632, COUNTER_TOP_Y);
  ctx.lineTo(88, COUNTER_TOP_Y);
  ctx.closePath();
  ctx.fill();

  // Theme hero wall anchors + static shelf planks + wainscot
  drawThemeWindowScene(ctx, slots.windowScene, windowScene);
  drawThemeCornerProp(ctx, slots.cornerProp, 166, 638);
  drawThemeWallRight(ctx, slots.wallRight, 548, 486);
  drawBackEquipmentShelf(ctx, 222, 282, 276, theme);
  drawThemeWallTop(ctx, slots.wallTop, 222, 282, 276);
  drawBackEquipmentShelf(ctx, 158, BAR_STATION_COORDS.SHELF_Y, 404, theme);

  const wainscotGrad = ctx.createLinearGradient(0, 558, 0, COUNTER_TOP_Y);
  wainscotGrad.addColorStop(0, palette.wainscotTop);
  wainscotGrad.addColorStop(1, palette.wainscotBottom);
  ctx.fillStyle = wainscotGrad;
  ctx.fillRect(0, 558, WIDTH, COUNTER_TOP_Y - 558);
}

function renderBackdropInternal(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  equip: BarEquipmentState,
  includeTwinkleSparkles: boolean,
  skipVipLeaderboard = false,
  useStaticWallCache = true
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  const { slots } = theme;
  const windowScene = getWindowTimeScene();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();

  if (useStaticWallCache) {
    if (!sceneCacheRuntime.staticWallCanvas) {
      const wallOff = createOffscreenLayer();
      const wallCtx = wallOff?.getContext('2d');
      if (wallOff && wallCtx) {
        renderStaticWallBase(wallCtx, theme, windowScene);
        sceneCacheRuntime.staticWallCanvas = wallOff;
      }
    }
    if (sceneCacheRuntime.staticWallCanvas) {
      ctx.drawImage(sceneCacheRuntime.staticWallCanvas, 0, 0);
    } else {
      renderStaticWallBase(ctx, theme, windowScene);
    }
  } else {
    renderStaticWallBase(ctx, theme, windowScene);
  }

  const archBeat = equip.danceStyle ? equip.danceBeatPulse : 0;

  // Soft warm ambient light halo behind back shelves (syncs gently to beat during Quẩy Nhiệt / Vũ Đạo Idol)
  const isHighEnergyDance = equip.danceStyle === 'party_hype' || equip.danceStyle === 'super_spin';
  const haloBoost = isHighEnergyDance ? archBeat * 0.28 : archBeat * 0.1;
  const archGlow = ctx.createRadialGradient(360, 326, 28, 360, 326, 210);
  if (equip.danceStyle === 'super_spin') {
    archGlow.addColorStop(0, `rgba(255, 240, 180, ${(0.6 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.5, `rgba(255, 140, 200, ${(0.28 + haloBoost * 0.8).toFixed(2)})`);
  } else if (equip.danceStyle === 'party_hype') {
    archGlow.addColorStop(0, `rgba(255, 234, 175, ${(0.5 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.6, `rgba(244, 166, 190, ${(0.18 + haloBoost * 0.7).toFixed(2)})`);
  } else {
    archGlow.addColorStop(0, `rgba(255, 246, 224, ${(0.52 + haloBoost).toFixed(2)})`);
    archGlow.addColorStop(0.6, 'rgba(255, 236, 240, 0.18)');
  }
  archGlow.addColorStop(1, 'rgba(255, 236, 240, 0)');
  ctx.fillStyle = archGlow;
  ctx.beginPath();
  ctx.arc(360, 326, 210, 0, Math.PI * 2);
  ctx.fill();

  if (includeTwinkleSparkles) {
    const twinkleA = 0.52 + Math.sin(elapsedSec * 2.2) * 0.35;
    const twinkleB = 0.52 + Math.cos(elapsedSec * 2.5 + 1.1) * 0.35;
    drawSoftArchSparkle(ctx, 210, 238, 5.2, twinkleA, '#F7C95B');
    drawSoftArchSparkle(ctx, 510, 238, 4.8, twinkleB, '#F4A6BE');
    drawSoftArchSparkle(ctx, 360, 210, 4.4, twinkleA, '#FFFDF9');
  }

  // 2.5 VIP Leaderboard (Drawn dynamically in drawBarBackdrop or by caller after spotlights)
  if (includeTwinkleSparkles) {
    if (!skipVipLeaderboard) {
      drawVipLeaderboard(ctx, equip.vipLeaderboard, equip.showVipLeaderboard, elapsedSec, equip.language, theme);
    }
    if (equip.isLikePartyLights) {
      drawLikePartyWallLights(ctx, elapsedSec);
    }
  }

  // 3. Upper Decorative Cafe Shelf props + CACAO canister
  drawUpperShelfDecor(ctx, 236, 282, equip.isTakingCacaoFromShelf, theme);

  const activeRecipe = equip.activeRecipeId ? RECIPE_MAP[equip.activeRecipeId] : null;
  const activePipeline = activeRecipe?.recipeType ?? null;
  const isDispensingReady =
    equip.activeAction === 'dispense' &&
    !equip.isPickingCup &&
    !equip.isPressingSugarButton;
  const isDispensingThaiMilkTea =
    isDispensingReady &&
    (activeRecipe?.id === 'thai_tea' ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress < 0.52));
  const isDispensingThaiGreenTea = activeRecipe?.id === 'thai_green_tea' && isDispensingReady;
  const isDispensingThaiRedTea = activeRecipe?.id === 'thai_red_tea' && isDispensingReady;
  const isTeaBaseRecipe = activePipeline === 'fruit_tea';
  const isDispensingTeaBase =
    isTeaBaseRecipe && isDispensingReady && equip.stepProgress < 0.575;
  const isSyrupStepReady =
    isDispensingReady &&
    (activePipeline === 'soda' ||
      (isTeaBaseRecipe && equip.stepProgress >= 0.575) ||
      (activeRecipe?.id === 'taro_milk_tea' && equip.stepProgress >= 0.52) ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress >= 0.52));
  const activeSyrupSlot = isSyrupStepReady ? activeRecipe?.syrupSlot ?? null : null;

  const teaUrnConfigs: readonly {
    lines: readonly [string, string];
    isDispensing: boolean;
    streamColor: string;
  }[] = [
    { lines: ['TRÀ', 'SỮA'], isDispensing: isDispensingThaiMilkTea, streamColor: '#D89E68' },
    { lines: ['THÁI', 'XANH'], isDispensing: isDispensingThaiGreenTea, streamColor: '#6DC698' },
    { lines: ['THÁI', 'ĐỎ'], isDispensing: isDispensingThaiRedTea, streamColor: '#E56D3B' },
    { lines: ['TRÀ', 'NỀN'], isDispensing: isDispensingTeaBase, streamColor: '#C98A4B' },
  ];
  teaUrnConfigs.forEach((urn, idx) => {
    drawStainlessTeaUrn(
      ctx,
      teaUrnX(idx),
      TEA_URN_LAYOUT.Y,
      urn.lines,
      urn.isDispensing,
      urn.streamColor
    );
  });

  // 5 labelled syrup pump bottles beside the tea urns; bottle centers sit on BAR_STATION_COORDS.SYRUP_n_X
  // so the barista's pump hand lands on the right bottle. The bottle in use glows and lifts.
  const pumpPress = Math.abs(Math.sin(elapsedSec * 8)) * 4;
  for (const syrup of SYRUP_INGREDIENTS) {
    const isActive = activeSyrupSlot === syrup.slot;
    const pos = SYRUP_BOTTLE_POSITIONS[syrup.slot];
    ctx.save();
    if (pos.scale !== 1) {
      ctx.translate(pos.x, pos.shelfY);
      ctx.scale(pos.scale, pos.scale);
      ctx.translate(-pos.x, -pos.shelfY);
    }
    drawSyrupShelfBottle(
      ctx,
      pos.x - SYRUP_BOTTLE_W / 2,
      pos.shelfY,
      syrup,
      isActive ? pumpPress : 0,
      isActive,
      elapsedSec
    );
    ctx.restore();
  }

  // Prominent Shelf Matcha Tin ("MATCHA" ceramic canister with bamboo lid — hides while barista lifts it!)
  if (!equip.isTakingMatchaFromShelf) {
    drawShelfMatchaTin(ctx, 458, 348);
  } else {
    roundedRectPath(ctx, 462, 394, 28, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // Cute resting OATSIDE milk carton on lower shelf (hides when barista is pouring/holding it!)
  if (!equip.isHoldingOatside) {
    drawShelfOatsideCarton(ctx, 496, 354);
  } else {
    roundedRectPath(ctx, 499, 394, 22, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // Refreshing sparkling SODA bottle on lower shelf (hides when barista is pouring/holding it!)
  if (!equip.isHoldingSodaBottle) {
    drawShelfSodaBottle(ctx, 532, 352, elapsedSec);
  } else {
    roundedRectPath(ctx, 534, 394, 18, 4, 2);
    ctx.fillStyle = 'rgba(133, 94, 104, 0.22)';
    ctx.fill();
  }

  // 5. Two balanced warm pastel pendant lamps centered symmetrically between left/right boards & above shelf
  const glowPulse = includeTwinkleSparkles ? 0.92 + Math.sin(elapsedSec * 1.8) * 0.08 : 0.96;
  drawPendantLamp(ctx, PENDANT_LAMPS.LEFT_X, PENDANT_LAMPS.ANCHOR_Y, PENDANT_LAMPS.CORD_LEN, glowPulse, theme, windowScene.lampLevel, windowScene.lampWarmth);
  drawPendantLamp(ctx, PENDANT_LAMPS.RIGHT_X, PENDANT_LAMPS.ANCHOR_Y, PENDANT_LAMPS.CORD_LEN, glowPulse, theme, windowScene.lampLevel, windowScene.lampWarmth);

  // Subtle warm pastel wainscot accent near counter top (drawn in staticWallCanvas)

  // 6. Right-Corner Glass-Door Chiller Fridge ("TỦ LẠNH"): stores fresh oranges, watermelon, avocado, strawberry, mango & chilled reserve
  drawBackCornerFridge(
    ctx,
    BAR_STATION_COORDS.FRIDGE_X,
    BAR_STATION_COORDS.FRIDGE_TOP_Y,
    equip.isOpeningFridge,
    activeRecipe,
    elapsedSec,
    equip.activeCreamIngredient,
    equip.isCreamContainerAway && activeRecipe ? getRecipeCreamSpec(activeRecipe.id)?.ingredient ?? null : null,
    equip.isFetchingFlan,
    equip.isFlanTaken
  );
  drawThemeSurfaceCap(ctx, slots.surfaceCap, BAR_STATION_COORDS.FRIDGE_X, BAR_STATION_COORDS.FRIDGE_TOP_Y, FRIDGE_WIDTH, 10);
  ctx.restore();
}

const WEATHER_ORDER: readonly WeatherKind[] = ['clear', 'sunset', 'rain', 'cozy_night'];
const WEATHER_MIN_SEC = 150;
const WEATHER_MAX_SEC = 240;

const weatherCycleState: {
  index: number;
  phaseStartSec: number;
  phaseDurationSec: number;
} = {
  index: 0,
  phaseStartSec: 0,
  phaseDurationSec: WEATHER_MIN_SEC + Math.random() * (WEATHER_MAX_SEC - WEATHER_MIN_SEC),
};

export function resolveCurrentWeatherKind(elapsedSec: number): WeatherKind {
  const override = getWindowWeatherMode();
  if (override !== 'auto') {
    return override;
  }
  if (elapsedSec - weatherCycleState.phaseStartSec >= weatherCycleState.phaseDurationSec) {
    weatherCycleState.index = (weatherCycleState.index + 1) % WEATHER_ORDER.length;
    weatherCycleState.phaseStartSec = elapsedSec;
    weatherCycleState.phaseDurationSec =
      WEATHER_MIN_SEC + Math.random() * (WEATHER_MAX_SEC - WEATHER_MIN_SEC);
  }
  return WEATHER_ORDER[weatherCycleState.index];
}

// Pre-allocated zero-GC rain streaks & window glass droplets
const RAIN_COUNT = 28;
const RAIN_FIELDS = 4; // x, y, speed, len
const RAIN_DATA = new Float32Array(RAIN_COUNT * RAIN_FIELDS);
for (let i = 0; i < RAIN_COUNT; i += 1) {
  const base = i * RAIN_FIELDS;
  RAIN_DATA[base] = 92 + ((i * 53) % 536);
  RAIN_DATA[base + 1] = 196 + ((i * 37) % 240);
  RAIN_DATA[base + 2] = 220 + (i % 5) * 35;
  RAIN_DATA[base + 3] = 10 + (i % 4) * 3;
}

const GLASS_DROP_COUNT = 6;
const GLASS_DROP_X = new Float32Array([148, 224, 312, 418, 492, 578]);
const GLASS_DROP_Y = new Float32Array([230, 290, 250, 310, 240, 275]);
const GLASS_DROP_SPEED = new Float32Array([14, 18, 12, 16, 15, 13]);

type AmbientPasserbyKind = 0 | 1 | 2 | 3;

interface OutdoorViewportBounds {
  glassX: number;
  glassY: number;
  glassW: number;
  glassH: number;
  glassR: number;
  leftEdgeX: number;
  rightEdgeX: number;
  skyMinY: number;
  skySpanY: number;
  sillY: number;
  scale: number;
  sunbeamXs: readonly number[];
  sunbeamTopY: number;
  sunbeamBotY: number;
  fireflyXMin: number;
  fireflyXSpan: number;
  fireflyYMin: number;
  fireflyYSpan: number;
  rainXMin: number;
  rainXSpan: number;
  rainTopY: number;
  rainBotY: number;
}

const FRAMED_OUTDOOR_BOUNDS: OutdoorViewportBounds = {
  glassX: 231,
  glassY: 437,
  glassW: 258,
  glassH: 190,
  glassR: 23,
  leftEdgeX: 204,
  rightEdgeX: 516,
  skyMinY: 454,
  skySpanY: 44,
  sillY: 622,
  scale: 0.86,
  sunbeamXs: [284, 360, 434],
  sunbeamTopY: 437,
  sunbeamBotY: 627,
  fireflyXMin: 242,
  fireflyXSpan: 236,
  fireflyYMin: 448,
  fireflyYSpan: 162,
  rainXMin: 232,
  rainXSpan: 256,
  rainTopY: 437,
  rainBotY: 627,
};

const OPEN_ARCH_OUTDOOR_BOUNDS: OutdoorViewportBounds = {
  glassX: 92,
  glassY: 196,
  glassW: 536,
  glassH: COUNTER_TOP_Y - 196,
  glassR: 0,
  leftEdgeX: 70,
  rightEdgeX: 650,
  skyMinY: 235,
  skySpanY: 55,
  sillY: 444,
  scale: 1,
  sunbeamXs: [185, 340, 485],
  sunbeamTopY: 196,
  sunbeamBotY: COUNTER_TOP_Y,
  fireflyXMin: 135,
  fireflyXSpan: 450,
  fireflyYMin: 265,
  fireflyYSpan: 150,
  rainXMin: 100,
  rainXSpan: 520,
  rainTopY: 192,
  rainBotY: COUNTER_TOP_Y,
};

const AMBIENT_PASSERBY_RULES = {
  MIN_DURATION_SEC: 5.5,
  DURATION_SPAN_SEC: 3.5,
  MIN_PAUSE_SEC: 10,
  PAUSE_SPAN_SEC: 14,
  FIREFLY_COUNT: 5,
  SUNBEAM_COLOR: 'rgba(255, 245, 200, 0.09)',
} as const;

interface AmbientDriftState {
  active: boolean;
  startSec: number;
  durationSec: number;
  nextTriggerSec: number;
  kind: AmbientPasserbyKind;
  direction: 1 | -1;
  yOffset: number;
}

const ambientDriftState: AmbientDriftState = {
  active: false,
  startSec: 0,
  durationSec: 6.5,
  nextTriggerSec: 3 + Math.random() * 6,
  kind: 0,
  direction: 1,
  yOffset: 280,
};

function drawPasserbyCloud(ctx: CanvasRenderingContext2D, x: number, y: number, fade: number): void {
  ctx.fillStyle = `rgba(255, 253, 245, ${(0.22 * fade).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, 24, 0, Math.PI * 2);
  ctx.arc(x + 20, y - 6, 18, 0, Math.PI * 2);
  ctx.arc(x - 18, y + 2, 16, 0, Math.PI * 2);
  ctx.fill();
}

function drawPasserbyBirds(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  direction: 1 | -1,
  fade: number,
  elapsedSec: number
): void {
  ctx.save();
  ctx.globalAlpha *= fade * 0.72;
  ctx.strokeStyle = '#53414B';
  ctx.lineWidth = 1.9;
  for (let i = 0; i < 3; i += 1) {
    const bx = x - direction * i * 19;
    const by = y + (i === 1 ? -11 : i * 7) + Math.sin(elapsedSec * 4.2 + i * 1.3) * 3.5;
    const flap = Math.sin(elapsedSec * 11.5 + i * 1.8) * 3.6;
    ctx.beginPath();
    ctx.moveTo(bx - 6.5, by - flap);
    ctx.quadraticCurveTo(bx - 3, by - 3.5, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 3.5, bx + 6.5, by - flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPasserbyWindowCat(
  ctx: CanvasRenderingContext2D,
  x: number,
  sillY: number,
  scale: number,
  direction: 1 | -1,
  fade: number,
  elapsedSec: number
): void {
  const walkBob = Math.abs(Math.sin(elapsedSec * 7.5)) * 2.5 * scale;
  ctx.save();
  ctx.translate(x, sillY - walkBob);
  ctx.scale(direction * scale, scale);
  ctx.globalAlpha *= fade * 0.85;
  ctx.fillStyle = '#5C444E';
  ctx.strokeStyle = '#3B2820';
  ctx.lineWidth = 1.6;
  // Silhouette cat strolling on outer window sill
  ctx.beginPath();
  ctx.ellipse(0, -7, 11, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(9.5, -13, 6, 0, Math.PI * 2);
  ctx.fill();
  // Pointed cat ears
  ctx.beginPath();
  ctx.moveTo(5.5, -17);
  ctx.lineTo(7, -23);
  ctx.lineTo(10.5, -18);
  ctx.lineTo(13, -23);
  ctx.lineTo(14.5, -17);
  ctx.fill();
  // Curled tail wagging gently
  const tailSway = Math.sin(elapsedSec * 5.2) * 3;
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#5C444E';
  ctx.beginPath();
  ctx.moveTo(-10, -8);
  ctx.quadraticCurveTo(-17, -18 + tailSway, -12, -23 + tailSway);
  ctx.stroke();
  ctx.restore();
}

function drawPasserbyUmbrellaWalker(
  ctx: CanvasRenderingContext2D,
  x: number,
  sillY: number,
  scale: number,
  direction: 1 | -1,
  fade: number,
  isRaining: boolean,
  elapsedSec: number
): void {
  const pathY = sillY - 2;
  const strideBob = Math.abs(Math.sin(elapsedSec * 6.2)) * 2.8 * scale;
  ctx.save();
  ctx.translate(x, pathY - strideBob);
  ctx.scale(direction * scale, scale);
  ctx.globalAlpha *= fade * 0.56;
  // Silhouette head + coat gliding outside window
  ctx.fillStyle = '#4B3E52';
  ctx.beginPath();
  ctx.arc(0, -24, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.lineTo(-5, -18);
  ctx.lineTo(5, -18);
  ctx.lineTo(7, 0);
  ctx.closePath();
  ctx.fill();
  if (isRaining) {
    // Open pastel umbrella over walker during rain
    ctx.beginPath();
    ctx.arc(1, -29, 15, Math.PI, 0, false);
    ctx.closePath();
    ctx.fillStyle = '#F28B9E';
    ctx.fill();
    ctx.strokeStyle = '#4B3E52';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(1, -29);
    ctx.lineTo(1, -17);
    ctx.stroke();
  }
  ctx.restore();
}

function pickNextPasserbyKind(weather: WeatherKind): AmbientPasserbyKind {
  const roll = Math.random();
  if (weather === 'rain') {
    if (roll < 0.48) return 3;
    if (roll < 0.78) return 2;
    return 0;
  }
  if (roll < 0.34) return 1;
  if (roll < 0.64) return 2;
  if (roll < 0.85) return 3;
  return 0;
}

function drawWindowSunbeamsAndFireflies(
  ctx: CanvasRenderingContext2D,
  weather: WeatherKind,
  hour: number,
  elapsedSec: number,
  bounds: OutdoorViewportBounds
): void {
  if (weather === 'clear' && hour >= 6 && hour < 17) {
    // Subtle diagonal warm sunbeams gently swaying strictly within the outdoor glass area
    const sway = Math.sin(elapsedSec * 0.55) * 10;
    ctx.save();
    ctx.fillStyle = AMBIENT_PASSERBY_RULES.SUNBEAM_COLOR;
    for (let i = 0; i < bounds.sunbeamXs.length; i += 1) {
      const baseX = bounds.sunbeamXs[i];
      ctx.beginPath();
      ctx.moveTo(baseX + sway, bounds.sunbeamTopY);
      ctx.lineTo(baseX + 36 + sway, bounds.sunbeamTopY);
      ctx.lineTo(baseX - 28 + sway * 0.7, bounds.sunbeamBotY);
      ctx.lineTo(baseX - 64 + sway * 0.7, bounds.sunbeamBotY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  if (weather === 'cozy_night' || hour >= 19 || hour < 5) {
    // Soft glowing fireflies drifting asynchronously outside the window
    ctx.save();
    for (let i = 0; i < AMBIENT_PASSERBY_RULES.FIREFLY_COUNT; i += 1) {
      const fx =
        bounds.fireflyXMin +
        ((i * 97) % bounds.fireflyXSpan) +
        Math.sin(elapsedSec * (0.9 + i * 0.17) + i) * 18;
      const fy =
        bounds.fireflyYMin +
        ((i * 53) % bounds.fireflyYSpan) +
        Math.cos(elapsedSec * (1.1 + i * 0.13) + i * 2) * 12;
      const glow = 0.25 + 0.55 * Math.max(0, Math.sin(elapsedSec * 2.4 + i * 1.7));
      ctx.fillStyle = `rgba(255, 240, 150, ${glow.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

let cachedClockHour = new Date().getHours();
let lastHourCheckMs = Date.now();

function resolveCurrentHourCached(): number {
  const now = Date.now();
  if (now - lastHourCheckMs >= 15000) {
    lastHourCheckMs = now;
    cachedClockHour = new Date(now).getHours();
  }
  return cachedClockHour;
}

function clipOutdoorWindowPane(
  ctx: CanvasRenderingContext2D,
  hasFramedWindow: boolean,
  bounds: OutdoorViewportBounds
): void {
  ctx.beginPath();
  if (hasFramedWindow) {
    ctx.roundRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH, bounds.glassR);
  } else {
    ctx.ellipse(360, 344, 268, 144, 0, Math.PI, 0, false);
    ctx.lineTo(628, COUNTER_TOP_Y);
    ctx.lineTo(92, COUNTER_TOP_Y);
    ctx.closePath();
  }
  ctx.clip();
}

function drawNonLoopingAmbientVariation(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  dtSec = 1 / 30,
  hasFramedWindow = false
): void {
  const hour = resolveCurrentHourCached();
  const weather = resolveCurrentWeatherKind(elapsedSec);
  const bounds = hasFramedWindow ? FRAMED_OUTDOOR_BOUNDS : OPEN_ARCH_OUTDOOR_BOUNDS;
  // Incommensurate frequencies prevent short-cycle AI loop detection
  const lampPulse =
    0.5 +
    0.25 * Math.sin(elapsedSec * 1.13) +
    0.25 * Math.sin(elapsedSec * 1.79 + 0.85);

  ctx.save();
  // Clip ambient outdoor sky, weather, sunbeams, birds, cat & walkers strictly inside the window glass
  clipOutdoorWindowPane(ctx, hasFramedWindow, bounds);

  // 1. Real-time hour + weather ambient tone inside the outdoor window glass
  if (weather === 'sunset') {
    ctx.fillStyle = `rgba(255, 196, 124, ${(0.11 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (weather === 'rain') {
    ctx.fillStyle = `rgba(118, 148, 188, ${(0.11 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (weather === 'cozy_night') {
    ctx.fillStyle = `rgba(56, 46, 102, ${(0.12 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (hour >= 5 && hour < 12) {
    ctx.fillStyle = `rgba(255, 248, 220, ${(0.05 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else if (hour >= 12 && hour < 18) {
    ctx.fillStyle = `rgba(255, 218, 165, ${(0.06 + lampPulse * 0.03).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  } else {
    ctx.fillStyle = `rgba(74, 58, 118, ${(0.06 + (1 - lampPulse) * 0.02).toFixed(3)})`;
    ctx.fillRect(bounds.glassX, bounds.glassY, bounds.glassW, bounds.glassH);
  }

  // 1b. Soft sunbeams/fireflies & gentle rain streaks locked inside outdoor window
  drawWindowSunbeamsAndFireflies(ctx, weather, hour, elapsedSec, bounds);

  if (weather === 'rain') {
    const rainOpacity = hasFramedWindow ? 0.24 : 0.38;
    ctx.strokeStyle = `rgba(224, 240, 255, ${rainOpacity.toFixed(2)})`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < RAIN_COUNT; i += 1) {
      const base = i * RAIN_FIELDS;
      RAIN_DATA[base] -= RAIN_DATA[base + 2] * 0.16 * dtSec;
      RAIN_DATA[base + 1] += RAIN_DATA[base + 2] * dtSec;
      if (
        RAIN_DATA[base + 1] > bounds.rainBotY ||
        RAIN_DATA[base] < bounds.rainXMin - 8 ||
        RAIN_DATA[base] > bounds.rainXMin + bounds.rainXSpan + 8
      ) {
        RAIN_DATA[base + 1] = bounds.rainTopY + ((i * 19) % 24);
        RAIN_DATA[base] = bounds.rainXMin + ((i * 61 + elapsedSec * 19) % bounds.rainXSpan);
      }
      const rx = RAIN_DATA[base];
      const ry = RAIN_DATA[base + 1];
      const rlen = RAIN_DATA[base + 3];
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - rlen * 0.18, ry + rlen);
    }
    ctx.stroke();

    if (!hasFramedWindow) {
      ctx.fillStyle = 'rgba(235, 246, 255, 0.45)';
      for (let i = 0; i < GLASS_DROP_COUNT; i += 1) {
        GLASS_DROP_Y[i] += GLASS_DROP_SPEED[i] * dtSec;
        if (GLASS_DROP_Y[i] > COUNTER_TOP_Y - 10) {
          GLASS_DROP_Y[i] = 204 + (i % 3) * 14;
        }
        ctx.beginPath();
        ctx.arc(GLASS_DROP_X[i], GLASS_DROP_Y[i], 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 2. Living passerby outside window (clouds, birds, strolling neighbor cat, umbrella walker)
  if (!ambientDriftState.active && elapsedSec >= ambientDriftState.nextTriggerSec) {
    ambientDriftState.active = true;
    ambientDriftState.startSec = elapsedSec;
    ambientDriftState.durationSec =
      AMBIENT_PASSERBY_RULES.MIN_DURATION_SEC +
      Math.random() * AMBIENT_PASSERBY_RULES.DURATION_SPAN_SEC;
    ambientDriftState.kind = pickNextPasserbyKind(weather);
    ambientDriftState.direction = Math.random() < 0.5 ? 1 : -1;
    ambientDriftState.yOffset = bounds.skyMinY + Math.random() * bounds.skySpanY;
  }

  if (ambientDriftState.active) {
    const progress =
      (elapsedSec - ambientDriftState.startSec) / ambientDriftState.durationSec;
    if (progress >= 1) {
      ambientDriftState.active = false;
      ambientDriftState.nextTriggerSec =
        elapsedSec +
        AMBIENT_PASSERBY_RULES.MIN_PAUSE_SEC +
        Math.random() * AMBIENT_PASSERBY_RULES.PAUSE_SPAN_SEC;
    } else {
      const startX =
        ambientDriftState.direction > 0 ? bounds.leftEdgeX : bounds.rightEdgeX;
      const endX =
        ambientDriftState.direction > 0 ? bounds.rightEdgeX : bounds.leftEdgeX;
      const x = startX + (endX - startX) * progress;
      const fade = Math.sin(progress * Math.PI);
      // Clamp airborne y inside current viewport bounds (handles theme switches smoothly)
      const skyY = Math.max(
        bounds.skyMinY,
        Math.min(bounds.skyMinY + bounds.skySpanY, ambientDriftState.yOffset)
      );

      if (ambientDriftState.kind === 1) {
        drawPasserbyBirds(ctx, x, skyY, ambientDriftState.direction, fade, elapsedSec);
      } else if (ambientDriftState.kind === 2) {
        drawPasserbyWindowCat(
          ctx,
          x,
          bounds.sillY,
          bounds.scale,
          ambientDriftState.direction,
          fade,
          elapsedSec
        );
      } else if (ambientDriftState.kind === 3) {
        drawPasserbyUmbrellaWalker(
          ctx,
          x,
          bounds.sillY,
          bounds.scale,
          ambientDriftState.direction,
          fade,
          weather === 'rain',
          elapsedSec
        );
      } else {
        drawPasserbyCloud(ctx, x, skyY, fade);
      }
    }
  }

  ctx.restore();

  // 3. Soft warm non-periodic lamp breathing halos indoors centered on the two pendant bulbs
  ctx.save();
  const lampBoost = weather === 'rain' || weather === 'cozy_night' ? 0.05 : 0;
  const lampAlpha = (0.08 + lampBoost + lampPulse * 0.07).toFixed(3);
  const haloRadius = 54 + lampPulse * 6;
  ctx.fillStyle = `rgba(255, 232, 168, ${lampAlpha})`;
  ctx.beginPath();
  ctx.arc(PENDANT_LAMPS.LEFT_X, PENDANT_LAMPS.BULB_CENTER_Y, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(PENDANT_LAMPS.RIGHT_X, PENDANT_LAMPS.BULB_CENTER_Y, haloRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderLiveBackdropOverlays(
  ctx: CanvasRenderingContext2D,
  theme: ReturnType<typeof getDrinkBarTheme>,
  windowScene: ReturnType<typeof getWindowTimeScene>,
  ambientParticle: ReturnType<typeof getDrinkBarTheme>['slots']['ambientParticle'],
  elapsedSec: number,
  dtSec: number
): void {
  const hasFramedWindow = theme.slots.windowScene !== 'none';
  const isWeatherRaining = resolveCurrentWeatherKind(elapsedSec) === 'rain';
  drawNonLoopingAmbientVariation(ctx, elapsedSec, dtSec, hasFramedWindow);
  drawThemeWindowSkyLife(ctx, theme.slots.windowScene, windowScene, elapsedSec, dtSec, isWeatherRaining);
  stepThemeAmbientParticles(ctx, ambientParticle, dtSec, elapsedSec);
  if (hasFramedWindow) {
    drawThemeWindowMullions(ctx, theme.slots.windowScene);
  }
  drawThemeForegroundLights(ctx, theme.slots.foregroundLights, elapsedSec, windowScene.lampWarmth);
}

export function drawBarBackdrop(
  ctx: CanvasRenderingContext2D,
  elapsedSec: number,
  equip: BarEquipmentState = IDLE_EQUIPMENT_STATE,
  dtSec = 1 / 30,
  skipVipLeaderboard = false
): void {
  const theme = getDrinkBarTheme(equip.themeId);
  const windowScene = getWindowTimeScene();
  if (sceneCacheRuntime.backdropThemeId !== theme.id || sceneCacheRuntime.backdropWindowKey !== windowScene.key) {
    sceneCacheRuntime.restingBackdropCanvas = null;
    sceneCacheRuntime.staticWallCanvas = null;
    sceneCacheRuntime.backdropThemeId = theme.id;
    sceneCacheRuntime.backdropWindowKey = windowScene.key;
  }
  // Noel snow falls from the night sky only; the clouds / stars of the other phases move instead
  const ambientParticle =
    theme.slots.ambientParticle === 'snow' && !windowScene.isSnowing ? 'none' : theme.slots.ambientParticle;
  const activeRecipe = equip.activeRecipeId ? RECIPE_MAP[equip.activeRecipeId] : null;
  const activePipeline = activeRecipe?.recipeType ?? null;
  const isDispensingReady =
    equip.activeAction === 'dispense' &&
    !equip.isPickingCup &&
    !equip.isPressingSugarButton;
  const isTeaOrSyrupActive =
    isDispensingReady &&
    (activeRecipe?.id === 'thai_tea' ||
      activeRecipe?.id === 'thai_green_tea' ||
      activeRecipe?.id === 'thai_red_tea' ||
      activePipeline === 'fruit_tea' ||
      activePipeline === 'soda' ||
      (activeRecipe?.id === 'taro_milk_tea' && equip.stepProgress >= 0.52) ||
      (activeRecipe?.id === 'strawberry_milk_tea' && equip.stepProgress >= 0.52));

  const isShelfAtRest =
    !equip.danceStyle &&
    !isTeaOrSyrupActive &&
    !equip.isTakingCacaoFromShelf &&
    !equip.isTakingMatchaFromShelf &&
    !equip.isHoldingOatside &&
    !equip.isHoldingSodaBottle &&
    !equip.isOpeningFridge &&
    !equip.isCreamContainerAway &&
    equip.activeCreamIngredient === null &&
    !equip.isFetchingFlan &&
    !equip.isFlanTaken;

  if (isShelfAtRest) {
    if (!sceneCacheRuntime.restingBackdropCanvas) {
      const off = createOffscreenLayer();
      const offCtx = off?.getContext('2d');
      if (off && offCtx) {
        renderBackdropInternal(
          offCtx,
          0,
          { ...IDLE_EQUIPMENT_STATE, themeId: theme.id },
          false
        );
        sceneCacheRuntime.restingBackdropCanvas = off;
      }
    }
    if (sceneCacheRuntime.restingBackdropCanvas) {
      ctx.drawImage(sceneCacheRuntime.restingBackdropCanvas, 0, 0);
      const twinkleA = 0.52 + Math.sin(elapsedSec * 2.2) * 0.35;
      const twinkleB = 0.52 + Math.cos(elapsedSec * 2.5 + 1.1) * 0.35;
      drawSoftArchSparkle(ctx, 210, 238, 5.2, twinkleA, '#F7C95B');
      drawSoftArchSparkle(ctx, 510, 238, 4.8, twinkleB, '#F4A6BE');
      drawSoftArchSparkle(ctx, 360, 210, 4.4, twinkleA, '#FFFDF9');
      // Draw live VIP leaderboard on top of cached resting backdrop
      if (!skipVipLeaderboard) {
        drawVipLeaderboard(ctx, equip.vipLeaderboard, equip.showVipLeaderboard, elapsedSec, equip.language, theme);
      }
      if (equip.isLikePartyLights) {
        drawLikePartyWallLights(ctx, elapsedSec);
      }
      renderLiveBackdropOverlays(ctx, theme, windowScene, ambientParticle, elapsedSec, dtSec);
      return;
    }
  }

  renderBackdropInternal(ctx, elapsedSec, equip, true, skipVipLeaderboard);
  renderLiveBackdropOverlays(ctx, theme, windowScene, ambientParticle, elapsedSec, dtSec);
}

// Café-menu styled VIP podium board (rank 2 | rank 1 | rank 3), tuned to the pastel bar palette
