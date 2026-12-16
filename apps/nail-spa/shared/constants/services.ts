import type {
  HerbBottleId,
  ServiceCategory,
  ServiceCategoryFilter,
  ServiceStep,
  SpaService,
  StationId,
} from '../core/types';

/*
 * Step weights are the step lengths in seconds of each flow, so a flow's duration is the sum
 * of its weights (resolveStep spreads progress by weight).
 */

/** Làm Nail Nghệ Thuật — 32 s. */
const NAIL_STEPS: ServiceStep[] = [
  { id: 'nailPrep', weight: 3 },
  { id: 'nailFile', weight: 6 },
  { id: 'nailPaint', weight: 9 },
  { id: 'nailCharm', weight: 6 },
  { id: 'nailCure', weight: 5 },
  { id: 'nailShowcase', weight: 3 },
];

/** Gội Đầu Thường — 22 s. */
const HAIR_STEPS: ServiceStep[] = [
  { id: 'hairWet', weight: 4 },
  { id: 'hairFoam', weight: 9 },
  { id: 'hairRinse', weight: 4 },
  { id: 'hairDry', weight: 5 },
];

/** Gội Đầu Dưỡng Sinh — 35 s. */
const HERBAL_STEPS: ServiceStep[] = [
  { id: 'herbalOpen', weight: 5 },
  { id: 'herbalHalo', weight: 6 },
  { id: 'herbalAcupressure', weight: 10 },
  { id: 'herbalTowel', weight: 5 },
  { id: 'herbalFinish', weight: 9 },
];

/** Chăm Sóc Da Mặt Spa — 26 s. */
const FACIAL_STEPS: ServiceStep[] = [
  { id: 'faceSteam', weight: 6 },
  { id: 'faceMask', weight: 7 },
  { id: 'faceMassage', weight: 8 },
  { id: 'faceGlow', weight: 5 },
];

/** Làm Móng Chân & Ngâm Chân Thảo Dược — 29 s. */
const PEDI_STEPS: ServiceStep[] = [
  { id: 'pediSoak', weight: 7 },
  { id: 'pediScrub', weight: 7 },
  { id: 'pediPaint', weight: 9 },
  { id: 'pediMassage', weight: 6 },
];

const MS_PER_SECOND = 1000;
const flowDurationMs = (steps: ServiceStep[]) => steps.reduce((sum, step) => sum + step.weight, 0) * MS_PER_SECOND;

const nailService = (id: string, keywords: string[], colors: string[], emoji: string): SpaService => ({
  id,
  category: 'nail',
  station: 'nail',
  keywords,
  colors,
  durationMs: flowDurationMs(NAIL_STEPS),
  steps: NAIL_STEPS,
  emoji,
});

const hairService = (id: string, keywords: string[], foamColor: string, emoji: string): SpaService => ({
  id,
  category: 'hair',
  station: 'hairWash',
  keywords,
  colors: [foamColor],
  durationMs: flowDurationMs(HAIR_STEPS),
  steps: HAIR_STEPS,
  emoji,
});

/** colors[0] = herbal water / foam tint. */
const herbalService = (id: string, keywords: string[], waterColor: string, emoji: string, herbBottle?: HerbBottleId): SpaService => ({
  id,
  category: 'herbal',
  station: 'hairWash',
  keywords,
  colors: [waterColor],
  durationMs: flowDurationMs(HERBAL_STEPS),
  steps: HERBAL_STEPS,
  emoji,
  herbBottle,
});

const facialService = (id: string, keywords: string[], maskColor: string, emoji: string): SpaService => ({
  id,
  category: 'facial',
  station: 'facial',
  keywords,
  colors: [maskColor],
  durationMs: flowDurationMs(FACIAL_STEPS),
  steps: FACIAL_STEPS,
  emoji,
});

/** colors = toe polish (5 toes); the soak water is tinted by the first herb color. */
const pedicureService = (id: string, keywords: string[], colors: string[], emoji: string): SpaService => ({
  id,
  category: 'pedicure',
  station: 'pedicure',
  keywords,
  colors,
  durationMs: flowDurationMs(PEDI_STEPS),
  steps: PEDI_STEPS,
  emoji,
});

const five = (color: string) => [color, color, color, color, color];

/**
 * Every service is booked with a FREE comment keyword (TikTok LIVE compliant):
 * no coin prices, no gift icons are tied to any entry.
 */
export const SPA_SERVICES: SpaService[] = [
  nailService('nailPink', ['nail hong', 'pink nail', 'pink nails'], five('#F7A1C4'), '💅'),
  nailService('nailPeach', ['nail dao', 'peach nail', 'peach nails'], five('#FFB39B'), '🍑'),
  nailService('nailRed', ['nail do', 'red nail', 'red nails'], five('#E0344B'), '💋'),
  nailService('nailLilac', ['nail tim', 'purple nail', 'lilac nail'], five('#B79CED'), '🔮'),
  nailService('nailMint', ['nail xanh', 'mint nail', 'green nail'], five('#8FD8C0'), '🌿'),
  nailService('nailNoel', ['nail noel', 'christmas nail', 'xmas nail'], ['#C8102E', '#FFFFFF', '#1F7A4D', '#FFFFFF', '#C8102E'], '🎄'),
  nailService('nailTet', ['nail tet', 'lunar nail', 'tet nail'], ['#D7263D', '#F2C14E', '#D7263D', '#F2C14E', '#D7263D'], '🧧'),
  pedicureService('pediPink', ['nail chan', 'mong chan', 'pedicure', 'toe nail'], five('#F49AB8'), '🦶'),
  pedicureService('pediSoak', ['ngam chan', 'ngam chan thao duoc', 'foot soak', 'foot spa'], five('#F3D3C2'), '🌸'),
  hairService('hairBasic', ['goi dau', 'goi dau bot', 'hair wash', 'shampoo'], '#FFFFFF', '🧼'),
  herbalService('herbalClassic', ['goi dau duong sinh', 'duong sinh', 'herbal wash'], '#E6D3A3', '🌿'),
  herbalService('herbalBoKet', ['goi dau bo ket', 'bo ket', 'soapberry'], '#B9772F', '🌰', 'boket'),
  herbalService('herbalSaChanh', ['goi dau sa chanh', 'sa chanh', 'lemongrass'], '#C8D65A', '🍋', 'sachanh'),
  herbalService('herbalHoaHong', ['goi dau hoa hong', 'hoa hong', 'rose wash'], '#F5A9C4', '🌺', 'hoahong'),
  facialService('facialBasic', ['spa mat na', 'mat na', 'face mask', 'spa'], '#F9D7E4', '🧖'),
  facialService('facialCucumber', ['mat na dua leo', 'dua leo', 'cucumber mask'], '#BFE3B4', '🥒'),
  facialService('facialGold', ['mat na vang', 'gold mask'], '#E8C26A', '✨'),
];

export const SPA_SERVICE_BY_ID: Record<string, SpaService> = Object.fromEntries(
  SPA_SERVICES.map((service) => [service.id, service])
);

export const DEFAULT_SERVICE_ID = 'nailPink';

export const SERVICE_CATEGORY_FILTERS: ServiceCategoryFilter[] = ['all', 'nail', 'pedicure', 'hair', 'herbal', 'facial'];

export const STATION_BY_CATEGORY: Record<ServiceCategory, StationId> = {
  nail: 'nail',
  hair: 'hairWash',
  herbal: 'hairWash',
  facial: 'facial',
  pedicure: 'pedicure',
};

export const STATION_ORDER: StationId[] = ['hairWash', 'nail', 'pedicure', 'facial'];

/** Categories whose finished sets go on the stage nail showcase (hand and toe nails). */
export const NAIL_SHOWCASE_CATEGORIES: ReadonlySet<ServiceCategory> = new Set<ServiceCategory>(['nail', 'pedicure']);

/** Facial services that lay cucumber slices instead of a mask. */
export const CUCUMBER_SERVICE_IDS = new Set(['facialCucumber']);
export const GOLD_MASK_SERVICE_ID = 'facialGold';

/**
 * Numbered keywords on the collapsible board of the stage brand card (2 rows x 3): a viewer books
 * by commenting the keyword or just its number (1-based order of this list, see commentParser).
 * Every keyword books a real service; there is no eyelash service, so "noi mi" is not offered.
 */
export const STAGE_GUIDE_KEYWORDS: { keyword: string; serviceId: string }[] = [
  { keyword: 'nail hong', serviceId: 'nailPink' },
  { keyword: 'nail chan', serviceId: 'pediPink' },
  { keyword: 'goi dau', serviceId: 'hairBasic' },
  { keyword: 'duong sinh', serviceId: 'herbalClassic' },
  { keyword: 'spa mat na', serviceId: 'facialBasic' },
  { keyword: 'ngam chan', serviceId: 'pediSoak' },
];

/** Quick syntax chips under the comment test bar. */
export const TEST_COMMENT_SAMPLES = [
  '1',
  '2',
  'nail hong',
  'nail tim',
  'nail chan',
  'ngam chan',
  'goi dau',
  'duong sinh',
  'bo ket',
  'hoa hong',
  'spa mat na',
  'dua leo',
  'mat na vang',
  'xin chao',
  'menu',
];
