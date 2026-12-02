import * as THREE from "three";
import { CameraCue } from "../fdl";
import { lerp, easeInOutQuad, easeOutCubic } from "../math/motion";

function organicCameraDrift(t: number, amplitude = 0.055): { x: number; y: number; z: number } {
  const x = (Math.sin(t * 2.1) * 0.6 + Math.cos(t * 4.1 + 1.1) * 0.4) * amplitude;
  const y = (Math.sin(t * 2.6 + 0.7) * 0.55 + Math.sin(t * 4.7 + 2.0) * 0.45) * amplitude * 0.58;
  const z = Math.sin(t * 1.9 + 1.4) * amplitude * 0.55;
  return { x, y, z };
}

/**
 * Dynamic Virtual Director Cinematography Engine (AES-3.0).
 * Supports keyframed camera moves, fast whip/snap motions that settle,
 * close reaction framing, locked shots and optional handheld motion.
 */
export class DirectorCamera {
  public camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  public applyCue(
    cue: CameraCue,
    currentTime: number,
    actorPositions: Record<string, [number, number, number]>,
    transitionWhipOffset = 0
  ) {
    const duration = Math.max(0.05, cue.endTime - cue.startTime);
    const rawProgress = (currentTime - cue.startTime) / duration;
    const progress = Math.max(0, Math.min(1, rawProgress));

    let easedProgress: number;
    if (cue.ease === "snap_settle") {
      // Fast snap move early in shot while preserving 24% continuous glide through shot tail (0 frozen frames)
      const k = 1 - Math.pow(1 - progress, 4);
      easedProgress = k * 0.76 + progress * 0.24;
    } else if (cue.ease === "whip") {
      const k = 1 - Math.pow(1 - progress, 5);
      easedProgress = k * 0.8 + progress * 0.2;
    } else if (cue.shotType === "CLOSE_REACTION" || cue.shotType === "POINT_OF_VIEW") {
      easedProgress = easeOutCubic(progress) * 0.78 + progress * 0.22;
    } else {
      easedProgress = easeInOutQuad(progress);
    }

    // 1. Position Interpolation (multi-keyframe or start->end)
    let px: number;
    let py: number;
    let pz: number;
    let fovVal = lerp(cue.fovStart ?? 46, cue.fovEnd ?? 40, easedProgress);
    let rollDeg = cue.dutchTilt ?? 0;

    if (cue.keyframes && cue.keyframes.length >= 2) {
      const sorted = [...cue.keyframes].sort((a, b) => a.t - b.t);
      let k0 = sorted[0];
      let k1 = sorted[sorted.length - 1];
      for (let i = 0; i < sorted.length - 1; i++) {
        if (progress >= sorted[i].t && progress <= sorted[i + 1].t) {
          k0 = sorted[i];
          k1 = sorted[i + 1];
          break;
        }
      }
      const span = Math.max(0.001, k1.t - k0.t);
      const u = easeInOutQuad((progress - k0.t) / span);
      px = lerp(k0.pos[0], k1.pos[0], u);
      py = lerp(k0.pos[1], k1.pos[1], u);
      pz = lerp(k0.pos[2], k1.pos[2], u);
      if (k0.fov !== undefined || k1.fov !== undefined) {
        fovVal = lerp(k0.fov ?? fovVal, k1.fov ?? fovVal, u);
      }
      if (k0.dutchTilt !== undefined || k1.dutchTilt !== undefined) {
        rollDeg = lerp(k0.dutchTilt ?? rollDeg, k1.dutchTilt ?? rollDeg, u);
      }
    } else {
      px = lerp(cue.startPos[0], cue.endPos[0], easedProgress);
      py = lerp(cue.startPos[1], cue.endPos[1], easedProgress);
      pz = lerp(cue.startPos[2], cue.endPos[2], easedProgress);
    }

    const locked = cue.framing === "authored" || cue.shotType === "LOCKED" || (!cue.keyframes?.length &&
      cue.startPos.every((v, i) => v === cue.endPos[i]) && cue.fovStart === cue.fovEnd);
    if (!locked) py = Math.max(1.42, Math.min(4.85, py));

    // 2. Resolve Look-At Target anchored toward active cast (no empty streets or head-cropped torsos)
    let tx = 0;
    let ty = 1.15;
    let tz = 0;

    if (typeof cue.lookAtTarget === "string") {
      const actorPos = actorPositions[cue.lookAtTarget];
      if (actorPos) {
        tx = actorPos[0];
        ty = actorPos[1] + 1.18;
        tz = actorPos[2];
      }
    } else if (Array.isArray(cue.lookAtTarget)) {
      tx = cue.lookAtTarget[0];
      ty = cue.lookAtTarget[1];
      tz = cue.lookAtTarget[2];
    }

    const castPositions = Object.values(actorPositions);
    const isClose = cue.shotType === "CLOSE_REACTION" || cue.shotType === "POINT_OF_VIEW";
    if (!locked && castPositions.length >= 1 && typeof cue.lookAtTarget !== "string") {
      const cx = castPositions.reduce((s, p) => s + p[0], 0) / castPositions.length;
      const cy = castPositions.reduce((s, p) => s + p[1], 0) / castPositions.length + (isClose ? 1.32 : 1.12);
      const cz = castPositions.reduce((s, p) => s + p[2], 0) / castPositions.length;

      tx = cx * (isClose ? 0.85 : 0.48) + tx * (isClose ? 0.15 : 0.52);
      ty = cy * 0.72 + Math.max(1.05, Math.min(2.15, ty)) * 0.28;
      tz = cz * 0.65 + tz * 0.35;
      tx = cx + Math.max(-0.85, Math.min(0.85, tx - cx));
      ty = Math.max(1.02, Math.min(2.1, ty));
    }

    // 3. Sane 9:16 Framing Distance Guardrails (generous width margin so actors & signs never crop)
    const dx = px - tx;
    const dy = py - ty;
    const dz = pz - tz;
    const currentDist = Math.sqrt(dx * dx + dy * dy + dz * dz);

    let minDistance = 4.45;
    if (cue.shotType === "ESTABLISHING_WIDE") {
      minDistance = 5.35;
    } else if (cue.shotType === "CLOSE_REACTION" || cue.shotType === "POINT_OF_VIEW") {
      minDistance = 3.45;
    } else if (cue.shotType === "OVER_THE_SHOULDER") {
      minDistance = 3.95;
    }

    if (!locked && currentDist < minDistance && currentDist > 0.01) {
      const scale = minDistance / currentDist;
      px = tx + dx * scale;
      py = Math.max(1.4, Math.min(4.8, ty + dy * scale));
      pz = tz + dz * scale;
    }
    if (!locked && pz < tz + 1.8) {
      pz = tz + 2.6;
    }

    // A zero-amplitude shot stays on the tripod. The actor, not a mandatory camera wobble, carries it.
    const shakeAmp = Math.max(0, cue.shakeIntensity ?? 0);
    const shake = organicCameraDrift(currentTime, shakeAmp);

    this.camera.position.set(px + shake.x + transitionWhipOffset * 2.4, py + shake.y, pz + shake.z);
    this.camera.lookAt(tx + transitionWhipOffset * 3.8, ty, tz);

    // 5. Continuous Focal Length Dynamics within [30, 62]
    this.camera.fov = Math.max(30, Math.min(62, fovVal));

    // 6. Dutch Tilt + Whip roll accent
    this.camera.rotateZ(((rollDeg + transitionWhipOffset * 6.0) * Math.PI) / 180);
    this.camera.updateProjectionMatrix();
  }
}
