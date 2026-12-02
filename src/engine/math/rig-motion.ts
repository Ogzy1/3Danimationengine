// Local +Z travel between consecutive contacts of the same foot, before actor scale.
export const WALK_CYCLE_DISTANCE = 1.0;
export const RUN_CYCLE_DISTANCE = 1.6;

// End of preparation, first contact, release, end of recovery. A beat is not a loop.
const timing: Record<string, readonly [number, number, number, number]> = {
  inspect_standing: [0.14, 0.38, 0.80, 0.98],
  reach_inspect: [0.18, 0.46, 0.72, 0.98],
  point_target: [0.12, 0.29, 0.75, 0.95],
  interact_surface: [0.16, 0.43, 0.70, 0.97],
  drink_sip: [0.13, 0.48, 0.78, 0.99],
  carry_overhead: [0.24, 0.54, 0.84, 1.0],
  surprise_react: [0.07, 0.20, 0.53, 0.91],
  mechanical_work: [0.29, 0.41, 0.65, 0.94],
  drag_strain: [0.20, 0.47, 0.76, 0.98],
  celebrate_pump: [0.17, 0.34, 0.66, 0.96],
  cover_ears: [0.08, 0.23, 0.70, 0.97],
  facepalm: [0.13, 0.39, 0.79, 0.98],
  shield_eyes: [0.12, 0.36, 0.80, 0.98],
  write_notes: [0.12, 0.35, 0.74, 0.96],
};

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

export function contactPhase(action: string): number | undefined {
  return timing[action]?.[1];
}

export function actingBeat(action: string, progress: number) {
  const keys = Object.hasOwn(timing, action) ? timing[action] : undefined;
  if (!keys) return undefined;
  const [ready, hit, release, end] = keys;
  const enter = ease((progress - ready) / (hit - ready));
  const settle = ease((progress - release) / (end - release));
  return {
    prepare: ease(progress / ready) * (1 - enter),
    contact: enter * (1 - settle),
    settle,
  };
}

export function gaitSample(travel: number, running: boolean, totalCycles?: number) {
  const stance = running ? 0.38 : 0.60; // Flight in a run, double support in a walk.
  // A finite path has whole half-steps. Shorten the stride, never stretch a leg
  // to make the finish, and clip the first/last swing to the actual footprints.
  const finite = totalCycles !== undefined;
  const end = finite ? Math.max(0.5, Math.ceil(totalCycles * 2) / 2) : Infinity;
  const scale = finite ? Math.max(0, totalCycles) / end : 1;
  const bound = (v: number) => finite ? Math.max(0, Math.min(end, v)) : v;
  const t = scale > 0 ? bound(travel / scale) : 0;
  const offset = finite ? stance / 2 : 0;
  const distance = (running ? RUN_CYCLE_DISTANCE : WALK_CYCLE_DISTANCE) * scale;

  function foot(shift: number) {
    const land = Math.floor(t + shift) - shift;
    const from = bound(land + stance / 2);
    const to = bound(land + stance / 2 + 1);
    const leave = bound(land + stance);
    if (t <= leave || from === to) return { z: (from - t) * distance, lift: 0, pitch: 0 };

    const u = Math.min(1, (t - leave) / (bound(land + 1) - leave));
    // Zero world velocity at lift-off and touchdown, even when the root eases.
    const swing = u * u * u * (u * (6 * u - 15) + 10);
    const arc = 16 * u * u * (1 - u) * (1 - u) * (to - from) * scale;
    return {
      z: (from + (to - from) * swing - t) * distance,
      lift: (running ? 0.20 : 0.095) * arc,
      pitch: (running ? 0.9 : 0.6) * (1 - 2 * u) * arc,
    };
  }

  const strength = finite ? ease(Math.min(t, end - t) / 0.26) * scale : 1;
  return { phase: t + offset, strength, left: foot(offset), right: foot(offset + 0.5) };
}
