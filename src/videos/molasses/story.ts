// 1919 Boston Molasses Disaster Short — Story Timeline & Camera Choreography
// Master duration: 1722 frames @ 30fps (57.4s), synchronized to the BrianNeural narration.
export const FPS = 30;
export const TOTAL = 1722;
export const D0 = 6.0; // Street level height (m)

export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// ---------------- shots definition (8 cinematic story beats) ----------------
export type Light = "day" | "golden";
export type Crowd = "street" | "look_up" | "inspect_leak" | "painter" | "ferment" | "tsunami_flee" | "trapped" | "pancake";

export type ShotDef = {
  id: number;
  a: number;
  b: number;
  light: Light;
  crowd: Crowd;
  towns?: boolean;
  tau?: (t: number) => number;
};

export const SHOTS: ShotDef[] = [
  // Shot 1: Street scene & looming tank (0s - 4.5s)
  { id: 1, a: 0, b: 135, light: "day", crowd: "street", towns: true, tau: (t) => t },
  // Shot 2: Heroic look up at the 50-ft colossus (4.5s - 9.8s)
  { id: 2, a: 135, b: 295, light: "day", crowd: "look_up", towns: true, tau: (t) => t },
  // Shot 3: Creaking seams & dripping brown syrup (9.8s - 16.2s)
  { id: 3, a: 295, b: 486, light: "day", crowd: "inspect_leak", towns: true, tau: (t) => t },
  // Shot 4: The ridiculous brown paint cover-up (16.2s - 23.5s)
  { id: 4, a: 486, b: 705, light: "day", crowd: "painter", towns: true, tau: (t) => t },
  // Shot 5: Unusually warm day, pressure rises, rivets POP! (23.5s - 28.5s)
  { id: 5, a: 705, b: 855, light: "golden", crowd: "ferment", towns: true, tau: (t) => t },
  // Shot 6: THE 25-FT MOLASSES TSUNAMI SURGE! (28.5s - 35.0s)
  { id: 6, a: 855, b: 1050, light: "day", crowd: "tsunami_flee", towns: true, tau: (t) => t },
  // Shot 7: Trapped in sticky molasses quicksand (35.0s - 42.0s)
  { id: 7, a: 1050, b: 1260, light: "day", crowd: "trapped", towns: true, tau: (t) => t },
  // Shot 8: Boston smells like pancakes! (42.0s - 57.4s)
  { id: 8, a: 1260, b: TOTAL, light: "golden", crowd: "pancake", towns: true, tau: (t) => t },
];

export const XFADE: Record<number, number> = {};
export const FLASH_AT = 855; // White flash on explosive rupture

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];

export const layersAt = (f: number): { id: number; alpha: number }[] => {
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera grammar & mathematics ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };

export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };

const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Cam => ({
  pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k],
  look,
  fov: 40,
  roll: 0,
  ...rest,
});

const pushK = (f: number, f0: number, rate: number) => Math.exp(-rate * Math.max(0, f - f0));

// ---------------- camera choreography per shot ----------------
export const camAt = (id: number, f: number): Cam => {
  switch (id) {
    case 1: {
      // Shot 1: Wide cobblestone street, bustling workers, giant tank towering in background
      const k = pushK(f, 0, 0.0016);
      return dolly([4.0, D0 + 3.0, 42.0], [0.0, D0 + 4.5, -10.0], k, { fov: 42 });
    }
    case 2: {
      // Shot 2: Heroic perspective showing workers looking up at the 50-ft colossus
      const k = pushK(f, 135, 0.0014);
      return dolly([4.5, D0 + 2.8, 36.0], [0.0, D0 + 6.0, -10.0], k, { fov: 44 });
    }
    case 3: {
      // Shot 3: Close inspection of the leaking lower seams and dark syrup puddles
      const k = pushK(f, 295, 0.0018);
      return dolly([-4.5, D0 + 2.6, 26.0], [-1.0, D0 + 3.2, -10.0], k, { fov: 40 });
    }
    case 4: {
      // Shot 4: The ridiculous brown paint cover-up (painter at the tank wall)
      const k = pushK(f, 486, 0.0016);
      return dolly([4.5, D0 + 2.6, 28.0], [0.5, D0 + 3.2, -10.0], k, { fov: 40 });
    }
    case 5: {
      // Shot 5: Unusually warm day, tank groans, rivets pop with BANG!
      const k = pushK(f, 705, 0.002);
      const shake = f >= 838 ? (Math.sin(f * 2.8) * 0.22) : 0;
      return dolly([0.0 + shake, D0 + 2.8, 32.0], [0.0, D0 + 6.5, -10.0], k, { fov: 42, roll: shake * 0.04 });
    }
    case 6: {
      // Shot 6: THE 25-FT WAVE SURGES FORWARD! Smooth tracking camera pulling backward ahead of the wave!
      const u = clamp01((f - 855) / 195);
      const camZ = 34.0 + u * 10.0;
      const lookZ = 10.0 + u * 10.0;
      return {
        pos: [0.0, D0 + 3.5, camZ],
        look: [0.0, D0 + 4.2, lookZ],
        fov: 46,
        roll: Math.sin(f * 0.3) * 0.015,
      };
    }
    case 7: {
      // Shot 7: Sticky molasses quicksand aftermath, workers trapped in deep syrup
      const k = pushK(f, 1050, 0.0014);
      return dolly([-3.0, D0 + 2.2, 24.0], [0.0, D0 + 1.2, 10.0], k, { fov: 40 });
    }
    case 8: {
      // Shot 8: time-jump to a recovered street, away from the tank, for the pancake-smell callback.
      const k = pushK(f, 1260, 0.0012);
      return dolly([2.0, D0 + 2.4, 8.0], [0.0, D0 + 2.0, 27.0], k, { fov: 38 });
    }
    default:
      return { pos: [0, D0 + 3, 30], look: [0, D0 + 3, 0], fov: 40, roll: 0 };
  }
};

// ---------------- depth of field (sharp, clear cartoon focus) ----------------
export const dofAt = (f: number): { cInf: number; focus?: (f: number) => V3 } => {
  // cInf = 0 gives pristine, razor-sharp focus across characters and environment
  return { cInf: 0 };
};

// Bridge compatibility stubs
export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const bridgeState = (id: number, t: number): BridgeState => ({ bounce: 0, drop: 0, snap: 0, collapsed: false });
export const ANCHOR: V3 = [0, D0, 0];
export const SNAP = 999;
export const DROP0 = 999;
export const DROP1 = 999;
export const DROP_H = 0;
export const FILES = [-1.5, -0.5, 0.5, 1.5];
export const ROW_GAP = 1.3;
export const COUNT = 16;
export const PARK: V3 = [70, D0, -75];
export const front = (tau: number) => 0;
export const marchPhase = (tau: number) => 0;
export const stomp = (tau: number) => 1;
export const shapeZ = (z: number) => 0;
export const dropW = (z: number) => 0;
export const dropU = (tau: number) => 0;
export const snapEnd = (snap: number): V3 => [0, 0, 0];
export const deckY = (z: number, b: BridgeState) => D0;
export const FOREGROUND: { kit: string; pos: V3; yaw?: number; s?: number; a: number; b: number }[] = [];
