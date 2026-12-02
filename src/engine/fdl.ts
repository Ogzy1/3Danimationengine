/**
 * Film Description Language (FDL) Specification - Parametric v3
 * 100% story-agnostic Intermediate Representation for AI-directed 3D films.
 * Zero hardcoded movie titles, props, locations, or plot logic.
 */

export type ShotType =
  | "LOCKED"
  | "ESTABLISHING_WIDE"
  | "OVER_THE_SHOULDER"
  | "CLOSE_REACTION"
  | "POINT_OF_VIEW"
  | "ACTION_CHASE"
  | "HERO_PUSH_IN"
  | "LOW_ANGLE_POWER"
  | "DUTCH_TILT_TENSION"
  | "OVERHEAD";

export type EmotionState =
  | "neutral"
  | "cautious"
  | "suspicious"
  | "frightened"
  | "shocked"
  | "excited"
  | "exhausted"
  | "triumphant"
  | "confident"
  | "happy"
  | "sad"
  | "crying"
  | "worried"
  | "despair"
  | "deadpan";

export type CharacterActionType =
  | "idle"
  | "stand"
  | "walk"
  | "sprint"
  | "run"
  | "stop"
  | "sit"
  | "aim_gun"
  | "fire_recoil"
  | "talk"
  | "look_at"
  | "gesture"
  | "inspect"
  | "inspect_gauge"
  | "inspect_ground"
  | "work_hammer"
  | "turn_wheel"
  | "drink"
  | "panic_flail"
  | "react_fear"
  | "react_surprise"
  | "cry"
  | "sob"
  | "despair"
  | "head_in_hands"
  | "cover_ears"
  | "shield_eyes"
  | "shiver"
  | "write_notes"
  | "shrug"
  | "collapse_kneel"
  | "stagger"
  | "mine_strike"
  | "combat_swing"
  | "fall_dive"
  | "celebrate"
  | "shock"
  | "point"
  | string;

export type BiomeType =
  | "urban_street"
  | "harbor_waterfront"
  | "industrial_yard"
  | "bridge_crossing"
  | "workshop_lab"
  | "office_court"
  | "cavern_mine"
  | "arctic_outpost"
  | "desert_canyon"
  | "countryside"
  | "rail_yard"
  | "space_orbit";

export type TimeOfDay = "day" | "dusk" | "night" | "storm" | "dawn";

export type WeatherType =
  | "none"
  | "snow"
  | "rain"
  | "embers"
  | "dust"
  | "smoke"
  | "stars"
  | "confetti";

export type StructureKind =
  | "cylindrical_tank"
  | "wooden_vat"
  | "factory_building"
  | "brick_rowhouse"
  | "suspension_bridge"
  | "stone_dam"
  | "dock_pier"
  | "ship_hull"
  | "locomotive"
  | "spacecraft"
  | "vault_door"
  | "monolith_mesa"
  | "watchtower"
  | "console_bank"
  | "archway_gate"
  | "warehouse"
  | "tree_cluster"
  | "pillar_hall"
  | "clock_tower"
  | "furnace_stack"
  | "desk_counter";

export type StructureState =
  | "intact"
  | "strained"
  | "leaking"
  | "cracked"
  | "ruptured"
  | "collapsed"
  | "burning"
  | "frozen";

export interface ProceduralPrimitiveSpec {
  shape: "box" | "cylinder" | "sphere" | "cone" | "torus" | "lathe";
  profile?: [number, number][]; // radius and height in local units
  position: [number, number, number];
  rotation?: [number, number, number];
  scale: [number, number, number];
  color: string;
  materialStyle?: "steel" | "brick" | "wood" | "stone" | "glass" | "concrete" | "solid" | "emissive" | "metal";
  animate?: "none" | "spin_y" | "spin_z" | "bob" | "sway" | "tilt";
  motion?: { startFraction: number; endFraction: number; offset: [number, number, number] };
  oscillation?: { startFraction: number; endFraction: number; rotation: [number, number, number]; cycles: number };
}

export interface WorldStructureSpec {
  id?: string;
  kind: StructureKind | "custom_compound" | string;
  label?: string;
  position: [number, number, number];
  scale?: [number, number, number];
  rotationY?: number;
  color?: string;
  accentColor?: string;
  materialStyle?: ProceduralPrimitiveSpec["materialStyle"];
  state?: StructureState;
  stateProgress?: number;
  /** Dynamic AI-composed multi-part geometry assembled directly from JSON with zero preset hardcoding */
  primitives?: ProceduralPrimitiveSpec[];
}

export type WorldSignStyle =
  | "wooden_board"
  | "street_sign"
  | "brass_plaque"
  | "hazard_placard"
  | "gauge_dial"
  | "blueprint_chart"
  | "newspaper_headline"
  | "warning_banner";

export interface WorldSignSpec {
  text: string;
  subtext?: string;
  style?: WorldSignStyle;
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  /** Normalized 0..1 reading for gauge_dial / blueprint_chart meters */
  value?: number;
  dangerThreshold?: number;
}

export type SceneEffectKind =
  | "fluid_surge"
  | "rising_flood"
  | "debris_burst"
  | "structural_collapse"
  | "fire_plume"
  | "steam_vent"
  | "smoke_billow"
  | "spark_shower"
  | "freeze_frost"
  | "liquid_leak"
  | "shockwave_ring"
  | "sound_rings"
  | "falling_snow"
  | "cash_shower"
  | "projectile_arc";

export interface SceneEffectSpec {
  kind: SceneEffectKind | string;
  color?: string;
  secondaryColor?: string;
  origin?: [number, number, number];
  direction?: [number, number, number];
  scale?: number;
  startFraction?: number;
  endFraction?: number;
  holdEnd?: boolean;
  intensity?: number;
}

export interface TransitionSpec {
  type: "cut" | "dissolve" | "whip_pan" | "zoom_punch" | "smoke_wipe" | "flash";
  durationSeconds?: number;
}

export interface LightingSpec {
  ambientColor: string;
  ambientIntensity: number;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  accentPointLight?: {
    position: [number, number, number];
    color: string;
    intensity: number;
    distance: number;
  };
}

export interface EnvironmentFeaturesSpec {
  authoredScenery?: boolean;
  groundFinish?: "cobblestone" | "powder" | "none";
  hasCounter?: boolean;
  counterType?: "teller" | "jewelry" | "desk" | "bar";
  hasPillars?: boolean;
  hasWindows?: boolean;
  hasWallDecor?: boolean;
  hasShelves?: boolean;
  hasChandelier?: boolean;
  hasMesas?: boolean;
  hasCacti?: boolean;
  isNight?: boolean;
  hasSignpost?: { text: string };
  [key: string]: unknown;
}

export interface EnvironmentDef {
  theme: string;
  biome?: BiomeType | string;
  setting?: "interior" | "exterior";
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  skyColor: string;
  horizonColor?: string;
  fogNear: number;
  fogFar: number;
  groundColor: string;
  wallColor?: string;
  lighting: LightingSpec;
  heroProps?: string[];
  setPieces?: WorldStructureSpec[];
  worldSigns?: WorldSignSpec[];
}

export interface SceneEnvironmentDef {
  setting?: "interior" | "exterior";
  biome?: BiomeType | string;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  theme?: string;
  skyColor?: string;
  horizonColor?: string;
  groundColor?: string;
  wallColor?: string;
  fogNear?: number;
  fogFar?: number;
  lighting?: Partial<LightingSpec>;
  props?: string[];
  features?: EnvironmentFeaturesSpec;
  setPieces?: WorldStructureSpec[];
  worldSigns?: WorldSignSpec[];
}

export interface CharacterDef {
  id: string;
  name: string;
  archetype: "stikman_hybrid" | "human_cartoon" | "blocky_voxel" | "miner" | string;
  headwear?:
    | "flat_cap"
    | "bowler_hat"
    | "top_hat"
    | "fedora"
    | "beanie"
    | "hard_hat"
    | "pilot_cap"
    | "miner_slouch"
    | "captain_cap"
    | "none"
    | string;
  outfit?:
    | "victorian_vest"
    | "dark_coat"
    | "trench_coat"
    | "plaid_miner"
    | "teal_henley"
    | "parka_vest"
    | "overalls"
    | "lab_coat"
    | "suit_tie"
    | string;
  heldProp?: string;
  colors: {
    skin: string;
    shirt: string;
    pants: string;
    hair?: string;
    vest?: string;
    hat?: string;
    scarf?: string;
  };
  initialPosition: [number, number, number];
  initialRotationY?: number;
  scale?: number;
  role?: string;
}

export interface JointPoseSpec {
  torsoPitch?: number;
  torsoRoll?: number;
  headPitch?: number;
  headYaw?: number;
  headRoll?: number;
  rightArm?: [number, number, number];
  leftArm?: [number, number, number];
  crouch?: number;
  tears?: boolean;
  sweatDrop?: boolean;
}

export interface ActionBeat {
  start: number; // fraction of the parent actor event, not the whole film
  end: number;
  action: CharacterActionType;
  actionDetail?: string;
  speed?: number;
  contactWord?: string; // land the pose's first contact on this spoken word within the beat
  emotion?: EmotionState | string;
  startPos?: [number, number, number];
  targetPos?: [number, number, number];
  lookAtPos?: [number, number, number];
  lookAtTargetId?: string;
  equippedItem?: string;
  leftEquippedItem?: string;
  /** Optional direct AI-authored joint pose angles & facial FX (e.g. crying, facepalm, slumping) */
  pose?: JointPoseSpec;
}

export interface ActorEvent {
  actorId: string;
  action: CharacterActionType;
  actionDetail?: string;
  actionBeats?: ActionBeat[];
  contactWord?: string;
  startTime: number; // absolute film seconds; active on [startTime, endTime)
  endTime: number;
  startPos?: [number, number, number];
  targetPos?: [number, number, number];
  speed?: number;
  lookAtTargetId?: string;
  lookAtPos?: [number, number, number];
  equippedItem?: string;
  leftEquippedItem?: string;
  emotion?: EmotionState | string;
  mouthIntensity?: number;
  pose?: JointPoseSpec;
}

export interface CameraKeyframe {
  /** Normalized scene time 0..1 */
  t: number;
  pos: [number, number, number];
  lookAt?: [number, number, number] | string;
  fov?: number;
  dutchTilt?: number;
}

export interface CameraCue {
  startTime: number;
  endTime: number;
  shotType: ShotType | string;
  framing?: "authored"; // honor camera coordinates without automatic cast reframing
  startPos: [number, number, number];
  endPos: [number, number, number];
  lookAtTarget: [number, number, number] | string;
  fovStart: number;
  fovEnd: number;
  dutchTilt?: number;
  shakeIntensity?: number;
  ease?: "smooth" | "whip" | "snap_settle";
  keyframes?: CameraKeyframe[];
}

export interface SceneDef {
  id: string;
  title: string;
  startTime: number;
  endTime: number;
  camera: CameraCue;
  actorEvents: ActorEvent[];
  visualAction?: string;
  heroProps?: string[];
  setPieces?: WorldStructureSpec[];
  worldSigns?: WorldSignSpec[];
  sceneEffects?: SceneEffectSpec[];
  transition?: TransitionSpec;
  audioCue?: string;
  narrationLine?: string;
  spokenLine?: string;
  speakerId?: string;
  theme?: string;
  biome?: BiomeType | string;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  environment?: SceneEnvironmentDef;
  soundDesign?: {
    foleySfx?: string;
    musicMood?: string;
  };
}

export interface FilmProject {
  id: string;
  title: string;
  fps: number;
  totalDurationSeconds: number;
  renderStyle?: "smooth_cartoon" | "faceted";
  environment: EnvironmentDef;
  characters: CharacterDef[];
  scenes: SceneDef[];
  audioTrack?: string;
  wordsTimeline?: { word: string; s: number; e: number }[];
}
