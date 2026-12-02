import { Vector3 } from "three";
import type { ActionBeat, FilmProject } from "../fdl";
import { KinematicActionResolver, type KinematicDirective } from "../characters/KinematicActionResolver";
import { contactPhase, RUN_CYCLE_DISTANCE, WALK_CYCLE_DISTANCE } from "../math/rig-motion";

type Mark = [number, number, number];
type Beat = {
  start: number; end: number; from: Mark; to: Mark; fromYaw: number; yaw: number;
  cycles: number; action: string; speed: number; directive: KinematicDirective; lookAtId?: string;
  cue?: { at: number; phase: number };
  phrase?: { start: number; end: number };
};
type Track = { id: string; scale: number; beats: Beat[] };
export type ScenePerformance = { tracks: Track[]; dressingCenter: Mark; issues: string[] };
export type ActorSample = {
  beat: Beat; position: Mark; yaw: number; progress: number; elapsed: number;
  phase: number; scale: number; directive: KinematicDirective;
};

const clamp = (x: number) => Math.max(0, Math.min(1, x));
const along = (a: Mark, b: Mark, u: number): Mark => [
  a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u,
];
const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const wordKey = (s: string) => s.trim().toLowerCase().replace(/^\W+|\W+$/g, "");
const heading = (from: Mark, to: Mark, fallback: number) =>
  Math.hypot(to[0] - from[0], to[2] - from[2]) < 0.001 ? fallback : Math.atan2(to[0] - from[0], to[2] - from[2]);

// Compile once, carrying the last landed mark forward. Sampling never reads last frame's rig or camera.
export function compilePerformances(project: FilmProject): ScenePerformance[] {
  const marks = new Map(project.characters.map(c => [c.id, c.initialPosition]));
  const headings = new Map(project.characters.map(c => [c.id, c.initialRotationY ?? 0]));
  const hands = new Map(project.characters.map(c => [c.id, { right: c.heldProp ?? "none", left: "none" }]));
  return project.scenes.map(scene => {
    const tracks: Track[] = [];
    const issues: string[] = [];
    const dressingCenter: Mark = [0, 0, 0];
    for (const event of scene.actorEvents) {
      if (!marks.has(event.actorId)) issues.push(`${scene.id}: undeclared actor ${event.actorId}`);
    }
    for (const actor of project.characters) {
      const events = scene.actorEvents.filter(e => e.actorId === actor.id).sort((a, b) => a.startTime - b.startTime);
      if (!events.length) continue;
      const beats: Beat[] = [];
      const scale = Math.max(0.01, actor.scale ?? 1);
      const hand = hands.get(actor.id)!;
      // Only a clause naming this actor can fill a weak/missing action, never the narrator's prose.
      const names = [actor.name, actor.id.replace(/_/g, " ")].filter(Boolean).map(n => n.toLowerCase() + " ");
      const clauses = (scene.visualAction ?? "").toLowerCase().split(/[;.!?,]|\b(?:while|then)\b/).map(s => s.trim().replace(/^the /, ""));
      const subject = clauses.find(c => names.some(n => c.startsWith(n)));
      const stageDirection = subject?.slice(names.find(n => subject.startsWith(n))!.length);
      let mark = marks.get(actor.id)!;
      let yaw = headings.get(actor.id)!;
      const report = (t: number, message: string) => issues.push(`${scene.id}/${actor.id} @ ${t.toFixed(2)}s: ${message}`);
      for (const [i, event] of events.entries()) {
        const firstBeat = beats.length;
        const start = Math.max(scene.startTime, event.startTime ?? scene.startTime);
        const end = Math.min(scene.endTime, event.endTime ?? scene.endTime, events[i + 1]?.startTime ?? Infinity);
        if (event.endTime > events[i + 1]?.startTime) report(start, "actor events overlap; the later event takes over");
        if (!(end > start)) { report(start, "empty event window"); continue; }
        const prev = beats[beats.length - 1];
        const onMark = (requested: Mark | undefined, at: number, continuous: boolean) => {
          if (!requested) return;
          if (continuous && Math.hypot(...requested.map((n, j) => n - mark[j])) > 0.025) {
            report(at, "start mark jumps during a shot; retaining the landed mark (add a travel beat or cut)");
          } else mark = requested;
        };
        onMark(event.startPos, start, Boolean(prev && prev.end === start));
        const authored: ActionBeat[] = event.actionBeats?.length ? [...event.actionBeats].sort((a, b) => a.start - b.start)
          : [{ start: 0, end: 1, action: event.action }];
        const intervals: ActionBeat[] = [];
        let cursor = 0;
        for (const [j, b] of authored.entries()) {
          const a = clamp(b.start), z = Math.min(clamp(b.end), clamp(authored[j + 1]?.start ?? 1));
          if (a !== b.start || z !== b.end || !(z > a)) report(start, "invalid or overlapping beat window");
          if (!(z > a)) continue;
          if (a > cursor) intervals.push({ start: cursor, end: a, action: "stand_calm" });
          intervals.push({ ...b, start: a, end: z });
          cursor = z;
        }
        if (cursor < 1) intervals.push({ start: cursor, end: 1, action: "stand_calm" });
        hand.right = event.equippedItem ?? hand.right;
        hand.left = event.leftEquippedItem ?? hand.left;
        const resolved = intervals.map(b => {
          const action = b.action || event.action;
          const gaze = b.lookAtPos ?? (b.lookAtTargetId ? undefined : event.lookAtPos);
          const lookAtId = b.lookAtTargetId ?? (b.lookAtPos ? undefined : event.lookAtTargetId);
          const speed = Math.max(0, b.speed ?? event.speed ?? 1);
          hand.right = b.equippedItem ?? hand.right;
          hand.left = b.leftEquippedItem ?? hand.left;
          const directive = KinematicActionResolver.resolve(action, b.emotion ?? event.emotion ?? "neutral", gaze,
            hand.right, hand.left, b.pose ?? event.pose, b.actionDetail || event.actionDetail || stageDirection);
          return { b, action, directive, gaze, lookAtId, speed };
        });
        for (const [j, { b, action, directive, gaze, lookAtId, speed }] of resolved.entries()) {
          const a = b.start === 0 ? start : start + b.start * (end - start);
          const z = b.end === 1 ? end : start + b.end * (end - start);
          onMark(b.startPos, a, j > 0 || Boolean(prev && prev.end === start));
          if (!directive.recognized && !directive.customPose) report(a, `unsupported action '${action}'; using a quiet hold`);
          if (lookAtId && !scene.actorEvents.some(e => e.actorId === lookAtId)) report(a, `missing gaze target '${lookAtId}'`);
          let cue: Beat["cue"];
          const word = b.contactWord ?? (!event.actionBeats?.length ? event.contactWord : undefined);
          if (word) {
            const hit = contactPhase(directive.armAction);
            const match = project.wordsTimeline?.find(w => w.s > a && w.s < z && wordKey(w.word) === wordKey(word));
            if (hit === undefined || !match) report(a, `cannot pin '${word}': need a timed word inside this beat and an action with a contact phase`);
            else cue = { at: (match.s - a) / (z - a), phase: hit };
          }
          if (gaze && ["interact_surface", "mechanical_work", "reach_inspect"].includes(directive.armAction) &&
              (Math.hypot(gaze[0] - mark[0], gaze[2] - mark[2]) > 0.95 * scale || gaze[1] - mark[1] > 1.95 * scale)) {
            report(a, "hand target beyond reach; add an approach beat or move the contact point to the near surface");
          }
          let to = mark;
          let cycles = 0;
          if (directive.locomotion) {
            // Distribute travel up to the next authored waypoint, or the final event mark.
            const next = resolved.findIndex((r, k) => k >= j && r.directive.locomotion && r.b.targetPos);
            const goal = next < 0 ? event.targetPos : resolved[next].b.targetPos;
            if (speed === 0) to = mark;
            else if (b.targetPos) to = b.targetPos;
            else if (goal) {
              const remaining = resolved.slice(j, next < 0 ? undefined : next + 1).filter(r => r.directive.locomotion);
              const weight = remaining.reduce((sum, r) => sum + (r.b.end - r.b.start) * r.speed, 0);
              to = along(mark, goal, weight ? (b.end - b.start) * speed / weight : 0);
            } else {
              const d = Math.min(2.4, (z - a) * (directive.locomotion === "run" ? 2.5 : 1.1) * speed) * scale;
              to = [mark[0] + d * Math.sin(yaw), mark[1], mark[2] + d * Math.cos(yaw)];
              report(a, `no destination for '${action}'; using a short forward path`);
            }
            const distance = Math.hypot(to[0] - mark[0], to[2] - mark[2]);
            if (distance < 0.001) { to = mark; report(a, `'${action}' has no ground travel; holding instead of walking in place`); }
            else if (distance / (z - a) > scale * (directive.locomotion === "run" ? 8 : 3)) report(a, `travel too fast for '${action}'; move the mark closer or lengthen the beat`);
            cycles = distance / (scale * (directive.locomotion === "run" ? RUN_CYCLE_DISTANCE : WALK_CYCLE_DISTANCE));
          }
          // Look with the head before turning the feet. Face actual work surfaces for arm reach.
          const bearing = gaze ? turn(yaw, heading(mark, gaze, yaw)) : 0;
          const contact = ["interact_surface", "reach_inspect", "mechanical_work", "drag_strain"].includes(directive.armAction);
          const nextYaw = cycles ? heading(mark, to, yaw) : yaw + (contact ? bearing : bearing - Math.max(-0.95, Math.min(0.95, bearing)));
          beats.push({ start: a, end: z, from: mark, to, fromYaw: yaw, yaw: nextYaw, cycles, action, speed, directive, lookAtId, cue });
          mark = to;
          yaw = nextYaw;
        }
        // Pose trackers may emit the same held gesture many times, with only the face changing.
        // Keep the face samples but do not restart the shoulder wind-up at every sample boundary.
        for (let j = firstBeat; j < beats.length;) {
          const first = beats[j], b = intervals[j - firstBeat];
          let k = j + 1;
          if (["celebrate_pump", "point_target", "inspect_standing", "shield_eyes"].includes(first.directive.armAction) && !b.pose && !b.contactWord) {
            const signature = ({ start: _s, end: _e, emotion: _m, ...body }: ActionBeat) => JSON.stringify(body);
            const key = signature(b);
            while (k < beats.length && signature(intervals[k - firstBeat]) === key) k++;
          }
          if (k - j >= 3) {
            const span = { start: first.start, end: beats[k - 1].end };
            for (let n = j; n < k; n++) beats[n].phrase = span;
            if (k - j >= 4) report(first.start, `${k - j} repeated '${first.action}' samples share one gesture; author a distinct beat if the story changes`);
          }
          j = k;
        }
      }
      if (!beats.length) continue;
      marks.set(actor.id, mark);
      headings.set(actor.id, yaw);
      tracks.push({ id: actor.id, scale, beats });
      beats[0].from.forEach((v, k) => { dressingCenter[k] += v; });
    }
    if (tracks.length) dressingCenter.forEach((v, k) => { dressingCenter[k] = v / tracks.length; });
    return { tracks, issues, dressingCenter };
  });
}

export function samplePerformance(scene: ScenePerformance, time: number) {
  const cast = new Map<string, ActorSample>();
  for (const { id, scale, beats } of scene.tracks) {
    const beat = beats.find(b => b.start <= time && time < b.end);
    if (!beat) continue;
    const elapsed = time - beat.start, duration = beat.end - beat.start;
    const angle = turn(beat.fromYaw, beat.yaw);
    const turnTime = Math.min(duration * 0.18, Math.abs(angle) / 6);
    const facing = turnTime ? clamp(elapsed / turnTime) : 1;
    // Pivot before travel, accelerate briefly, cruise, then brake onto the final mark.
    const u = clamp((elapsed - turnTime) / (duration - turnTime));
    const r = 0.14;
    const travel = (u < r ? u * u / (2 * r) : u > 1 - r ? 1 - r - (1 - u) ** 2 / (2 * r) : u - r / 2) / (1 - r);
    const bodyAge = beat.phrase ? time - beat.phrase.start : elapsed;
    const p = clamp(beat.phrase ? bodyAge / (beat.phrase.end - beat.phrase.start) : elapsed / duration), cue = beat.cue;
    const progress = !cue ? p : p <= cue.at ? p * cue.phase / cue.at : cue.phase + (p - cue.at) * (1 - cue.phase) / (1 - cue.at);
    cast.set(id, { beat, position: along(beat.from, beat.to, travel), yaw: beat.fromYaw + angle * facing * facing * (3 - 2 * facing),
      progress, elapsed: bodyAge, phase: beat.cycles * travel, scale, directive: beat.directive });
  }
  // Partner gaze uses this frame's marks regardless of actor order or the previous render worker.
  for (const actor of cast.values()) {
    const partner = actor.beat.lookAtId && cast.get(actor.beat.lookAtId);
    if (!partner) continue;
    const target = new Vector3(...partner.position);
    target.y += 1.34 * partner.scale;
    actor.directive = { ...actor.directive, targetPoint: target };
  }
  return cast;
}
