import type { TechnicianClipName } from '../constants/scene';
export type Language = 'vi' | 'en';

/** `herbal` = gội đầu dưỡng sinh (same wash station as `hair`, longer herbal flow). */
export type ServiceCategory = 'nail' | 'hair' | 'herbal' | 'facial' | 'pedicure';
export type ServiceCategoryFilter = ServiceCategory | 'all';
export type StationId = 'hairWash' | 'nail' | 'facial' | 'pedicure';

export type ThemeId = 'pastel' | 'noel' | 'tet';
export type AmbianceId = 'auto' | 'day' | 'sunset' | 'night' | 'rain';
export type ResolvedAmbianceId = Exclude<AmbianceId, 'auto'>;

export type CharacterModelId = 'chibiRigged' | 'chibiProcedural' | 'chibiVrm' | 'customUpload';
export type OutfitId = 'concept' | 'spaRobe' | 'noel' | 'tet';

export type CameraMode = 'auto' | 'overview' | 'waitingLounge' | StationId;
export type BotPace = 'slow' | 'normal' | 'fast';

export type ServiceStepId =
  // Làm nail nghệ thuật (32 s)
  | 'nailPrep'
  | 'nailFile'
  | 'nailPaint'
  | 'nailCharm'
  | 'nailCure'
  | 'nailShowcase'
  // Gội đầu thường (22 s)
  | 'hairWet'
  | 'hairFoam'
  | 'hairRinse'
  | 'hairDry'
  // Gội đầu dưỡng sinh (35 s)
  | 'herbalOpen'
  | 'herbalHalo'
  | 'herbalAcupressure'
  | 'herbalTowel'
  | 'herbalFinish'
  // Chăm sóc da mặt (26 s)
  | 'faceSteam'
  | 'faceMask'
  | 'faceMassage'
  | 'faceGlow'
  // Làm móng chân & ngâm chân thảo dược (29 s)
  | 'pediSoak'
  | 'pediScrub'
  | 'pediPaint'
  | 'pediMassage';

/** Herbal shampoo bottles on the wash-station shelf (mesh names bottle_<id>). */
export type HerbBottleId = 'boket' | 'sachanh' | 'hoahong';

export interface ServiceStep {
  id: ServiceStepId;
  /** Relative share of the service duration (authored in seconds of the default flow). */
  weight: number;
}

export interface SpaService {
  id: string;
  category: ServiceCategory;
  station: StationId;
  /** Free comment keywords, written without diacritics (matching strips accents). */
  keywords: string[];
  /** One colour per nail (5), or the mask / foam tint for other stations. */
  colors: string[];
  durationMs: number;
  steps: ServiceStep[];
  emoji: string;
  /** Herbal wash only: which shelf bottle glows while its water flows. */
  herbBottle?: HerbBottleId;
}

export interface Viewer {
  id: string;
  nickname: string;
  avatarUrl?: string;
}

export interface Customer {
  ticketId: string;
  viewer: Viewer;
  serviceId: string;
  isVirtual: boolean;
  isVip?: boolean;
  queuedAt: number;
}

export interface ActiveSession {
  customer: Customer;
  startedAt: number;
  durationMs: number;
}

export interface LeavingGuest {
  ticketId: string;
  viewer: Viewer;
  serviceId: string;
  station: StationId;
  finishedAt: number;
}

export interface CompletedCard {
  ticketId: string;
  nickname: string;
  avatarUrl?: string;
  serviceId: string;
  finishedAt: number;
}

export type SpeechKind = 'greeting' | 'chatbot' | 'order' | 'done' | 'system';

export interface SpeechBubble {
  id: string;
  kind: SpeechKind;
  text: string;
  createdAt: number;
}

export interface CommentLogEntry {
  id: string;
  nickname: string;
  text: string;
  matchedServiceId: string | null;
  createdAt: number;
}

export interface CameraSettings {
  mode: CameraMode;
  fov: number;
  zoomScale: number;
  distanceScale: number;
  heightOffset: number;
  isSwayEnabled: boolean;
  transitionSpeed: number;
  isManualOrbit?: boolean;
  manualPosition?: [number, number, number];
  manualTarget?: [number, number, number];
}

export interface ChatbotFaq {
  id: string;
  keyword: string;
  reply: string;
}

export interface ChatbotSettings {
  personaName: string;
  replyCooldownMs: number;
  faqs: ChatbotFaq[];
}

export type GraphicsLevel = 'eco' | 'high';

export interface SpaSettings {
  language: Language;
  themeId: ThemeId;
  ambianceId: AmbianceId;
  characterId: CharacterModelId;
  outfitId: OutfitId;
  customModelUrl: string | null;
  customModelName: string | null;
  isDebug3d: boolean;
  /** Nav debug overlay on the floor: furniture boxes (red), Approach_* points (teal), A* routes (yellow). */
  isNavDebugVisible: boolean;
  isChatbotEnabled: boolean;
  isGreetingEnabled: boolean;
  isVirtualGuestsEnabled: boolean;
  isOrdersPaused: boolean;
  isSfxEnabled: boolean;
  isTtsEnabled: boolean;
  sfxVolume: number;
  /** Per-service ASMR step cues and nail tings ("Âm Thanh ASMR" tab). */
  isServiceAsmrEnabled: boolean;
  /** Synthesised lo-fi background loop. */
  isLofiMusicEnabled: boolean;
  /** eco = 30 FPS at 1x pixel ratio (saves GPU next to OBS); high = 30 FPS up to 1.5x pixel ratio. */
  graphicsLevel: GraphicsLevel;
  isStageHudVisible: boolean;
  isStageGuideVisible: boolean;
  camera: CameraSettings;
  chatbot: ChatbotSettings;
}

export interface TechnicianClipTest {
  clip: TechnicianClipName;
  startedAt: number;
}

export interface SpaSnapshot {
  queue: Customer[];
  active: ActiveSession | null;
  completed: CompletedCard[];
  leavingQueue: LeavingGuest[];
  /** "Kệ Mẫu Nail Hôm Nay": today's finished nail designs (persisted per day). */
  nailShelf: CompletedCard[];
  servedCount: number;
  happyHourProgress: number;
  happyHourEndsAt: number;
  speech: SpeechBubble | null;
  commentLog: CommentLogEntry[];
  chatbotLog: SpeechBubble[];
  /** Bumped on every finished session, drives the petal burst in the scene. */
  celebrationSeq: number;
  /** Admin quick-test of one technician clip (expires after CLIP_TEST_DURATION_MS). */
  clipTest: TechnicianClipTest | null;
  settings: SpaSettings;
  updatedAt: number;
}

export type LiveConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'ERROR';

export interface LiveStatus {
  status: LiveConnectionStatus;
  username: string;
  error?: string;
}
