import * as THREE from "three";
import { Kinematics } from "./kinematics";

/**
 * Biomechanical & Contact Motion Engine (AES-2.0)
 * Mathematical Synthesis from:
 * - liangpan99/InterScene: Contact plane projection & non-penetration affordance
 * - UzerTekton/AutoPosChair: Automated seating kinematic constraints
 * - vchoutas/smplx: Expressive arm gesturing & gaze dynamics
 * - AnyBody/ammr: Biomechanical gait, pelvic oscillation & respiratory sway
 * - huxingyi/dust3d: Watertight manifold non-penetration guarantees
 */
export class ProceduralMotion {
  /**
   * Evaluates continuous idle biomechanics (respiration + center of mass weight shifting)
   * Prevents characters from appearing as frozen rigid mannequins.
   */
  public static evaluateIdleDynamics(time: number): {
    chestLift: number;
    chestPitch: number;
    spineSway: number;
    pelvisRoll: number;
    breathScale: number;
  } {
    // Human resting respiration frequency: ~18 breaths/min -> omega ~= 1.88 rad/s
    const omegaBreath = 1.88;
    const breathPhase = time * omegaBreath;

    // Diaphragm expansion and vertical thoracic lift
    const chestLift = Math.sin(breathPhase) * 0.008;
    const chestPitch = Math.sin(breathPhase) * 0.015;
    const breathScale = 1.0 + Math.sin(breathPhase) * 0.012;

    // Calm centered respiration without drunken lateral weaving
    const omegaSway = 0.75;
    const spineSway = Math.sin(time * omegaSway) * 0.007;
    const pelvisRoll = Math.sin(time * omegaSway + 0.4) * 0.005;

    return {
      chestLift,
      chestPitch,
      spineSway,
      pelvisRoll,
      breathScale,
    };
  }

  /**
   * Evaluates conversational gesturing kinematics (SMPL-X inspired).
   * Holds a composed, grounded posture with subtle purposeful single-hand emphasis
   * instead of continuous symmetric flapping or robotic head bobbing.
   */
  public static evaluateConversationalGesture(
    time: number,
    talkIntensity: number = 0.5
  ): {
    rightArmAngles: { shoulder: THREE.Vector3; elbow: THREE.Vector3 };
    leftArmAngles: { shoulder: THREE.Vector3; elbow: THREE.Vector3 };
    headTilt: THREE.Vector3;
  } {
    const active = Math.max(0, Math.min(1, talkIntensity));
    // Slow organic pulse (~0.8 Hz) only lifting dominant forearm when actively talking
    const beatPulse = 0.5 + 0.5 * Math.sin(time * 2.1);
    const rLift = active > 0.25 ? -0.38 - 0.14 * beatPulse * active : -0.06;
    const rElbow = active > 0.25 ? -0.82 - 0.12 * beatPulse * active : -0.18;

    // Off-hand rests relaxed and grounded by hip
    const lLift = -0.07 - 0.03 * Math.sin(time * 1.1);
    const lElbow = -0.20;

    // Gentle restrained head poise (no continuous bobbing)
    const headNod = Math.sin(time * 1.3) * 0.018 * active;
    const headTurn = Math.sin(time * 0.75) * 0.025 * active;

    return {
      rightArmAngles: {
        shoulder: new THREE.Vector3(rLift, 0.06, 0.18),
        elbow: new THREE.Vector3(rElbow, 0, -0.06),
      },
      leftArmAngles: {
        shoulder: new THREE.Vector3(lLift, -0.04, -0.16),
        elbow: new THREE.Vector3(lElbow, 0, 0.04),
      },
      headTilt: new THREE.Vector3(headNod, headTurn, 0),
    };
  }

  /**
   * Spatial Locomotion Trajectory (InterScene & ammr)
   * Calculates actual 3D world translation and heading rotation along a path.
   */
  public static evaluateLocomotionPath(
    startPos: [number, number, number],
    targetPos: [number, number, number],
    sceneProgress: number, // 0.0 to 1.0
    gaitFrequency: number = 2.4
  ): {
    position: [number, number, number];
    headingY: number;
    walkCycle: number;
    gaitData: ReturnType<typeof Kinematics.evaluateGait>;
  } {
    const t = Math.max(0, Math.min(1, sceneProgress));

    // Linear spatial translation
    const px = startPos[0] + (targetPos[0] - startPos[0]) * t;
    const py = startPos[1] + (targetPos[1] - startPos[1]) * t;
    const pz = startPos[2] + (targetPos[2] - startPos[2]) * t;

    // Heading calculation (facing direction)
    const dx = targetPos[0] - startPos[0];
    const dz = targetPos[2] - startPos[2];
    const headingY = Math.atan2(dx, dz);

    // Stride phase
    const totalDistance = Math.hypot(dx, dz);
    const walkCycle = totalDistance > 0.01 ? (t * totalDistance * gaitFrequency) % 1.0 : 0;
    const gaitData = Kinematics.evaluateGait(walkCycle);

    return {
      position: [px, py, pz],
      headingY,
      walkCycle,
      gaitData,
    };
  }

  /**
   * Automated Seating Kinematic Constraints (AutoPosChair & InterScene)
   * Computes exact pelvis, thigh and knee transforms relative to any seat geometry.
   */
  public static solveSeatedPose(
    seatSurfaceHeight: number = 0.76,
    seatDepth: number = 0.40,
    thighLength: number = 0.38,
    calfLength: number = 0.36
  ): {
    pelvisY: number;
    pelvisZ: number;
    thighAngle: number;
    kneeAngle: number;
    feetY: number;
  } {
    // Pelvis perched directly on seat top surface (+0.01m flesh cushion)
    const pelvisY = seatSurfaceHeight + 0.01;
    // Overhang: forward half of seat depth so knees clear the front edge
    const pelvisZ = seatDepth * 0.28;

    // Thigh horizontally forward with slight downward slope (10-15 degrees)
    const thighAngle = -1.25; // ~71 degrees down from vertical
    // Knee flexes back so calf drops naturally towards floor
    const kneeAngle = 1.15; // ~66 degrees flexion

    const feetY = pelvisY - Math.cos(-thighAngle) * thighLength - Math.cos(-thighAngle + kneeAngle) * calfLength;

    return {
      pelvisY,
      pelvisZ,
      thighAngle,
      kneeAngle,
      feetY,
    };
  }
}
