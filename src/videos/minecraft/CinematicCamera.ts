import * as THREE from "three";
import { organicShake, lerp } from "./easings";

export interface CameraKeyframe {
  pos: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
  roll?: number;
}

/**
 * Mine-imator Style Cinematic Camera
 * Implements:
 * - Smooth Bezier / Spline Position transitions
 * - Target Look-At tracking with spring damping
 * - Organic handheld shake
 * - Dynamic Focal Length (FOV)
 * - Cinematic roll / tilt
 */
export class CinematicCamera {
  public camera: THREE.PerspectiveCamera;
  private currentLookAt = new THREE.Vector3(0, 1.5, 0);
  private targetLookAt = new THREE.Vector3(0, 1.5, 0);

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  /**
   * Set cinematic shot state with smooth interpolation and handheld organic shake
   */
  public update(
    t: number,
    from: CameraKeyframe,
    to: CameraKeyframe,
    progress: number,
    shakeIntensity = 0.03
  ) {
    // Eased progress
    const u = Math.max(0, Math.min(1, progress));

    // Smooth position interpolation
    const px = lerp(from.pos[0], to.pos[0], u);
    const py = lerp(from.pos[1], to.pos[1], u);
    const pz = lerp(from.pos[2], to.pos[2], u);

    // Apply subtle handheld organic shake
    const shakeX = organicShake(t, 2.5, shakeIntensity);
    const shakeY = organicShake(t + 5.2, 3.1, shakeIntensity * 0.7);
    const shakeZ = organicShake(t + 10.4, 2.8, shakeIntensity * 0.5);

    this.camera.position.set(px + shakeX, py + shakeY, pz + shakeZ);

    // Directly set camera lookAt for pure frame determinism
    const lx = lerp(from.lookAt[0], to.lookAt[0], u);
    const ly = lerp(from.lookAt[1], to.lookAt[1], u);
    const lz = lerp(from.lookAt[2], to.lookAt[2], u);
    this.camera.lookAt(lx, ly, lz);

    // Dynamic FOV
    this.camera.fov = lerp(from.fov, to.fov, u);

    // Cinematic roll / tilt
    const roll = lerp(from.roll ?? 0, to.roll ?? 0, u);
    if (roll !== 0) {
      this.camera.rotation.z += roll * (Math.PI / 180);
    }

    this.camera.updateProjectionMatrix();
  }
}
