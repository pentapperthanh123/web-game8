import type { CameraSettings, CharacterModelId, StationId } from '../core/types';

type Vec3 = [number, number, number];

const MODEL_CACHE_BUST = typeof window !== 'undefined' ? Date.now() : 1;

export const MODEL_URLS = {
  SALON_INTERIOR: `/assets/models/salon_interior.glb?v=${MODEL_CACHE_BUST}`,
  NAIL_STATION: `/assets/models/nail_station.glb?v=${MODEL_CACHE_BUST}`,
  HAIR_WASH_STATION: `/assets/models/hair_wash_station.glb?v=${MODEL_CACHE_BUST}`,
  /** Two top-level groups: facial_station (bed + steamer) and spa_tools (hand tools + face props). */
  STATION_PROPS: `/assets/models/spa_station_props.glb?v=${MODEL_CACHE_BUST}`,
  TECHNICIAN: `/assets/models/technician_rigged.glb?v=${MODEL_CACHE_BUST}`,
  CUSTOMER: `/assets/models/customer_rigged.glb?v=${MODEL_CACHE_BUST}`,
  DEFAULT_VRM: '/assets/models/characters/spa_tech.vrm',
} as const;

/** Object names shared by the GLB exports and the procedural fallbacks. */
export const MODEL_NODE_NAMES = {
  HAIR_WASH_ROOT: 'hair_wash_station',
  NAIL_ROOT: 'nail_station',
  FACIAL_ROOT: 'facial_station',
  TOOLS_ROOT: 'spa_tools',
  HAIR_WASH_BED: 'hair_wash_bed',
  NECK_PILLOW: 'neck_pillow',
  WATER_HALO_RING: 'water_halo_ring',
  WATER_SURFACE: 'water_surface',
  HAIR_WASH_SHELF: 'hair_wash_shelf',
  WARM_TOWEL: 'prop_warm_towel',
  HERB_BOTTLES: { boket: 'bottle_boket', sachanh: 'bottle_sachanh', hoahong: 'bottle_hoahong' },
  STEAMER_NOZZLE: 'steamer_nozzle',
  NAILS: ['nail_1', 'nail_2', 'nail_3', 'nail_4', 'nail_5'],
  POLISH_BOTTLES: ['polish_1', 'polish_2', 'polish_3', 'polish_4'],
  UV_LAMP_LIGHT: 'uv_lamp_light',
  FAUCET_TIP: 'faucet_tip',
  GUEST_HEAD_ANCHOR: 'guest_head_anchor',
  CUCUMBER_SLICE: 'prop_cucumber',
  FACE_MASK_GOLD: 'prop_gold_mask',
  FLOWER_PETAL: 'flower_petal',
  ANCHOR_CUSTOMER_LIE: 'Anchor_CustomerLie',
  ANCHOR_TECH_STAND: 'Anchor_TechStand',
  ANCHOR_BASIN_CENTER: 'Anchor_BasinCenter',
  ANCHOR_NAIL_HAND_TARGET: 'Anchor_NailHandTarget',
  ANCHOR_CUSTOMER_NAIL_SIT: 'Anchor_CustomerNailSit',
  ANCHOR_TECH_NAIL_STAND: 'Anchor_TechNailStand',
  HAIR_DRYER: 'tool_hair_dryer',
  SHOWER_HEAD: 'tool_shower_head',
  NAIL_FILE: 'tool_nail_file',
  NAIL_BRUSH: 'tool_nail_brush',
} as const;

export type ToolName =
  | typeof MODEL_NODE_NAMES.HAIR_DRYER
  | typeof MODEL_NODE_NAMES.SHOWER_HEAD
  | typeof MODEL_NODE_NAMES.NAIL_FILE
  | typeof MODEL_NODE_NAMES.NAIL_BRUSH;

export const HAND_TOOL_NAMES: ToolName[] = [
  MODEL_NODE_NAMES.HAIR_DRYER,
  MODEL_NODE_NAMES.SHOWER_HEAD,
  MODEL_NODE_NAMES.NAIL_FILE,
  MODEL_NODE_NAMES.NAIL_BRUSH,
];

/**
 * Rig node names as authored (Blender style). three.js strips '.' from node names on load,
 * so look them up through PropertyBinding.sanitizeNodeName (see core/rigNames.ts).
 */
export const RIG_NODE_NAMES = {
  HEAD: 'Head',
  SOCKET_HAND_R: 'Socket_Hand.R',
  UPPER_ARM_R: 'UpperArm.R',
  FOREARM_R: 'Forearm.R',
  HAND_R: 'Hand.R',
  SOCKET_HAND_L: 'Socket_Hand.L',
  ANCHOR_HEAD_TOP: 'Anchor_HeadTop',
  ANCHOR_FACE: 'Anchor_Face',
  ANCHOR_EYE_L: 'Anchor_Eye.L',
  ANCHOR_EYE_R: 'Anchor_Eye.R',
  ANCHOR_NAILS: ['Anchor_Nail_1', 'Anchor_Nail_2', 'Anchor_Nail_3', 'Anchor_Nail_4', 'Anchor_Nail_5'],
  EXPRESSION_MESH: 'face_expressions',
} as const;

/** The 17 work clips of technician_rigged.glb, plus its idle and walk loops. */
export const TECHNICIAN_WORK_CLIPS = [
  'idle_welcome',
  'nail_prep',
  'nail_file',
  'nail_paint',
  'nail_detail',
  'nail_cure',
  'nail_showcase',
  'wash_rinse',
  'wash_massage',
  'wash_acupressure',
  'wash_halo_rinse',
  'wash_warm_towel',
  'wash_dry',
  'spa_steam',
  'spa_mask',
  'spa_massage',
  'spa_finish',
] as const;
/** Seated nail pose: borrowed from customer_rigged.glb (rotation tracks only, see vrmLoader). */
export const TECHNICIAN_SEATED_CLIP = 'sit_nail';
export type TechnicianClipName = (typeof TECHNICIAN_WORK_CLIPS)[number] | 'idle' | 'walk' | typeof TECHNICIAN_SEATED_CLIP;
export type CustomerPoseName = 'pose_recline' | 'pose_nail_sit' | 'pose_stand' | 'pose_sofa_sit' | 'pose_wait_sit' | 'idle_stand' | 'walk';
export type CustomerExpression = 'face_relax' | 'face_smile' | 'face_happy';

/**
 * Station placement. Offsets are in the station's local frame (+Z = towards the viewer);
 * world poses are derived once in scene/stationPoses.ts. The arc layout keeps all three
 * stations inside the narrow horizontal field of view of a 9:16 frame.
 */
export interface StationLayout {
  position: Vec3;
  rotationY: number;
  /** Where the technician stands while working, and which way they face (local yaw). */
  technicianLocal: Vec3;
  technicianFacingLocal: number;
  cameraLocal: Vec3;
  targetLocal: Vec3;
  /** Explicit world-space studio camera framing (overrides cameraLocal when set). */
  worldCameraPosition?: Vec3;
  worldCameraTarget?: Vec3;
}

/**
 * Station-local anchor points, shared by the furniture builders (exported as Anchor_* empties)
 * and the layout below. Customers lie / sit at the station origin unless noted.
 */
export const STATION_ANCHORS = {
  /**
   * Technician beside the basin on the shelf side (+X, away from the camera), level with the guest's head:
   * from behind the basin (z -1.15) the head was 0.78 m away, far beyond the chibi arm (~0.28 m). The bowl
   * rim reaches x 0.315 here but narrows to ~0.27 at hip height, so x 0.38 is as close as she can stand.
   */
  hairWash: {
    technician: [0.38, 0, -0.4] as Vec3,
    basinCenter: [0, 0.54, -0.5] as Vec3,
  },
  /**
   * Manicure station of salon_interior.glb (scripts/blender/build_nail_station.py): customer in the
   * shell armchair facing the mirror wall (+X), technician on the swivel stool in the table cut-out.
   * Floor positions of the character groups; the seat heights are in NAIL_SEATING.
   */
  nail: {
    customer: [-0.346, 0, -0.008] as Vec3,
    technician: [0.27, 0, 0.101] as Vec3,
    /** Centre of the customer's left-hand nails resting on the cushion (Anchor_NailHandTarget). */
    handTarget: [-0.048, 0.818, 0] as Vec3,
  },
  /**
   * Beside the guest's head, just outside the bed plinth (x ±0.32): the chibi arm (~0.28 m from a 0.63 m
   * shoulder) can only reach the face (~0.80 m up, z ≈ -0.27) from here, right shoulder in line with it.
   */
  facial: {
    technician: [-0.4, 0, -0.38] as Vec3,
  },
  /**
   * Pedicure corner of salon_interior.glb (scripts/blender/build_salon_decor.py): leather armchair on the
   * oak plinth facing the room (-X), foot basin in front of it, low stool for the technician.
   * Floor positions of the character groups; the seat heights are in PEDICURE_SEATING.
   */
  pedicure: {
    customer: [0.25, 0, 0] as Vec3,
    technician: [-0.4, 0, 0] as Vec3,
    /** Water surface centre of the porcelain foot basin (Anchor_PedicureBasin). */
    basin: [0.04, 0.345, 0] as Vec3,
  },
} as const;

export const STATION_LAYOUT: Record<StationId, StationLayout> = {
  hairWash: {
    position: [2.0, 0, -2.65],
    rotationY: 0,
    technicianLocal: STATION_ANCHORS.hairWash.technician,
    technicianFacingLocal: -Math.PI / 2,
    // Camera stays on the wash side of wood_slat_partition (x 0.76..3.92, z -0.89..-0.81) so its end post never fills the frame.
    cameraLocal: [-2.35, 2.45, 1.65],
    targetLocal: [-0.1, 0.8, 0.15],
    worldCameraPosition: [-0.35, 2.45, -1.0],
    worldCameraTarget: [1.9, 0.8, -2.5],
  },
  nail: {
    position: [2.8, 0, 1.2],
    rotationY: 0,
    technicianLocal: STATION_ANCHORS.nail.technician,
    technicianFacingLocal: -Math.PI / 2,
    cameraLocal: [-1.25, 1.6, 1.3],
    targetLocal: [0, 0.88, -0.05],
    worldCameraPosition: [1.55, 1.6, 2.5],
    worldCameraTarget: [2.8, 0.88, 1.15],
  },
  facial: {
    position: [-2.2, 0, -2.65],
    rotationY: 0,
    technicianLocal: STATION_ANCHORS.facial.technician,
    technicianFacingLocal: Math.PI / 2,
    cameraLocal: [2.6, 2.5, 2.85],
    targetLocal: [0.1, 0.85, 0.05],
    worldCameraPosition: [0.4, 2.5, 0.2],
    worldCameraTarget: [-2.1, 0.85, -2.6],
  },
  pedicure: {
    position: [3.2, 0, 3.2],
    rotationY: 0,
    technicianLocal: STATION_ANCHORS.pedicure.technician,
    technicianFacingLocal: Math.PI / 2,
    // High from the room side, looking down ~40°: the guest (facing -X) in three-quarter view, the
    // technician in profile beside the basin, the feet in the water in the middle band of the 9:16 frame.
    cameraLocal: [-1.2, 2.2, -1.6],
    targetLocal: [-0.05, 0.32, 0],
    worldCameraPosition: [2.0, 2.2, 1.6],
    worldCameraTarget: [3.15, 0.32, 3.2],
  },
};

/**
 * Seat heights at the manicure station, measured in Blender (scripts/blender/audit_salon.py):
 * sit_nail puts the customer's seat 0.23 m and the technician's 0.258 m above the feet, so the
 * groups are lifted onto the 0.44 m shell armchair and the 0.42 m swivel stool.
 */
export const NAIL_SEATING = {
  CUSTOMER_LIFT_M: 0.225,
  TECH_LIFT_M: 0.165,
  /** How fast the technician settles onto / rises from the stool (1/s). */
  SEAT_BLEND_SPEED: 7,
} as const;

/**
 * Seat heights at the pedicure corner (same sit_nail offsets as NAIL_SEATING): armchair seat 0.42 m,
 * stool 0.34 m. The customer's feet then rest 0.33 m up, just under the basin water (0.345 m).
 */
export const PEDICURE_SEATING = {
  CUSTOMER_LIFT_M: 0.205,
  TECH_LIFT_M: 0.085,
} as const;

/**
 * Reclined customer fit on the visible station beds, solved in Blender (audit_salon.py):
 * extra head-up tilt over lying flat, and the CustomerAvatar base offset along the bed (+Z = feet).
 */
export const RECLINE_FIT: Record<'wash' | 'spa', { TILT_RAD: number; BASE_Z: number; BASE_Y?: number }> = {
  wash: { TILT_RAD: (2 * Math.PI) / 180, BASE_Z: 0.31 },
  /**
   * Fitted by ray-casting the guest's underside against the visible facial_station bed (station GLB, not the
   * hidden spa_bed of salon_interior.glb): back on the inclined backrest, head over the headrest, no clipping.
   * BASE_Y is the holder height itself, so it does not depend on the hidden mattress measurement.
   */
  spa: { TILT_RAD: (6 * Math.PI) / 180, BASE_Z: 0.38, BASE_Y: 0.416 },
};

/**
 * Whole-room view: vertical FOV 74°, camera high in the free front-right corner. salon_interior has
 * no ceiling, so the view is pitched down by half the FOV plus a margin: the top edge of the frame
 * stays below the horizon and never shows the wall tops. The yaw points between the facial bed
 * and the manicure corner so that the three stations fit in the 9:16 frame.
 */
export const OVERVIEW_FRAMING = {
  FOV_DEG: 74,
  PITCH_MARGIN_DEG: 1.5,
  /** Camera inset from the room's inner bounds (x from maxX, y from maxY, z from maxZ). */
  INSET: [0.25, 0.1, 0.25] as Vec3,
  /** Floor point (x, z) the camera yaws toward. */
  LOOK_TOWARD_XZ: [0.8, -1.3] as [number, number],
  TARGET_Y: 0.9,
} as const;

export const OVERVIEW_CAMERA = {
  position: [-0.85, 2.45, 4.15] as Vec3,
  target: [0.35, 0.92, -0.65] as Vec3,
  orbitRadius: 0.14,
  orbitSpeed: 0.08,
} as const;

export const WAITING_LOUNGE_CAMERA = {
  position: [2.1, 2.55, 4.25] as Vec3,
  target: [-2.4, 0.85, 1.0] as Vec3,
} as const;

export const INTERIOR_CAMERA_BOUNDS = {
  MIN_X: -3.7,
  MAX_X: 3.7,
  MIN_Y: 0.9,
  MAX_Y: 3.15,
  MIN_Z: -4.65,
  MAX_Z: 4.35,
} as const;

/** Receptionist spot behind reception_counter (Anchor_Reception), facing the room (+X). */
export const RECEPTION_SPOT: Vec3 = [-3.62, 0, -0.8];
export const RECEPTION_FACING_Y = Math.PI / 2;
export const ENTRANCE_SPOT: Vec3 = [0, 0, 4.1];
export const RECEPTION_WAYPOINT: Vec3 = [-1.3, 0, 3.2];
export const HALLWAY_WAYPOINT: Vec3 = [-0.2, 0, 1.8];
export const WAITING_SPOTS: readonly { position: Vec3; rotationY: number }[] = [
  { position: [-2.95, 0, 1.55], rotationY: Math.PI / 2 },
  { position: [-2.95, 0, 1.05], rotationY: Math.PI / 2 },
  { position: [-2.95, 0, 0.55], rotationY: Math.PI / 2 },
  { position: [-2.6, 0, 0.15], rotationY: 0 },
  { position: [-1.85, 0, 0.2], rotationY: -Math.PI * 0.25 },
  { position: [-1.85, 0, 1.55], rotationY: -Math.PI * 0.75 },
] as const;
export const MAX_WAITING_CUSTOMERS = 6;

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  mode: 'auto',
  fov: 55,
  zoomScale: 1.0,
  distanceScale: 1,
  heightOffset: 0,
  isSwayEnabled: true,
  transitionSpeed: 1.6,
  isManualOrbit: false,
};

export const CAMERA_LIMITS = {
  /** Station FOV slider range of the "Góc Quay 3D" tab. */
  FOV_MIN: 55,
  FOV_MAX: 80,
  ZOOM_MIN: 0.75,
  ZOOM_MAX: 1.45,
  ZOOM_STEP: 0.06,
  ZOOM_PRESETS: [
    { id: 'wide', value: 0.8 },
    { id: 'medium', value: 1.0 },
    { id: 'near', value: 1.25 },
  ] as const,
  DISTANCE_MIN: 0.6,
  DISTANCE_MAX: 1.8,
  HEIGHT_MIN: -1,
  HEIGHT_MAX: 1.5,
  SPEED_MIN: 0.4,
  SPEED_MAX: 4,
  SWAY_AMPLITUDE: 0.06,
  SWAY_SPEED: 0.45,
} as const;

export const CHARACTER_MODEL_ORDER: CharacterModelId[] = ['chibiRigged', 'chibiProcedural', 'chibiVrm', 'customUpload'];

export const CHARACTER_TUNING = {
  WALK_SPEED: 2.4,
  TURN_SPEED: 6,
  VRM_TARGET_HEIGHT: 1.15,
  IDLE_BOB_SPEED: 2.2,
  WORK_ARM_SPEED: 6,
  /** Cross-fade between technician clips (seconds). */
  CLIP_FADE_S: 0.35,
} as const;

export const ACCEPTED_MODEL_EXTENSIONS = '.vrm,.glb';

export const ROOM_SIZE = {
  WIDTH: 8,
  DEPTH: 10,
  HEIGHT: 3.4,
  BACK_WALL_Z: -5.0,
} as const;

export const VFX_LIMITS = {
  FOAM_BUBBLES: 48,
  STEAM_PUFFS: 18,
  PETALS: 36,
  HALO_STREAMS: 18,
  FLOATING_PETALS: 14,
  NAIL_SPARKLES: 24,
  SNOW_FLAKES: 120,
  RAIN_DROPS: 90,
} as const;

/** One shadow-casting sun; biases from the art brief stop acne on the glossy chibi skin. */
export const SHADOW_SETTINGS = {
  MAP_SIZE: 1024,
  BIAS: -0.0005,
  NORMAL_BIAS: 0.025,
  /** Orthographic shadow camera half-extent: covers the three stations and reception. */
  CAMERA_HALF_SIZE: 3,
  NEAR: 0.5,
  FAR: 16,
} as const;

/** Eased camera glide between stations (seconds at the default transition speed). */
export const CAMERA_TRANSITION = {
  DURATION_S: 1.2,
  /** Follow smoothing once a glide has finished (distance / height slider changes). */
  SETTLE_SPEED: 8,
} as const;

export const CELEBRATION_DURATION_S = 2.6;

/**
 * Floor layering against z-fighting. Every flat layer gets its own height band so no two visible
 * faces share a plane: floor slabs top at 0.000, terrazzo joints at ~0.002, rugs at 0.005, blob
 * shadows / rings at 0.008 and above. The authored rugs are 1 cm slabs, so they are flattened to
 * 5 mm (a shadow standing on a rug used to vanish into it).
 */
export const FLOOR_LAYER_Y = {
  FLOOR: 0,
  TERRAZZO: 0.002,
  RUG: 0.005,
  SELECTION_RING: 0.008,
} as const;
