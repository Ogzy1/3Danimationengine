/**
 * CPU Mathematical Motion Engine
 * Procedural bone transformations computed via pure trigonometry & kinematics
 */

export interface JointAngles {
  // Spine & Pelvis
  pelvisY: number;
  pelvisRotY: number;
  chestRotX: number;
  chestRotY: number;

  // Head
  headPitch: number;
  headYaw: number;
  eyeWiden: number; // 0 (normal) to 1 (wide shock)

  // Right Arm (Shoulder -> Elbow)
  rightShoulderPitch: number;
  rightShoulderRoll: number;
  rightShoulderYaw: number;
  rightElbowBend: number;

  // Left Arm (Shoulder -> Elbow)
  leftShoulderPitch: number;
  leftShoulderRoll: number;
  leftShoulderYaw: number;
  leftElbowBend: number;

  // Right Leg (Hip -> Knee)
  rightHipPitch: number;
  rightHipRoll: number;
  rightKneeBend: number;

  // Left Leg (Hip -> Knee)
  leftHipPitch: number;
  leftHipRoll: number;
  leftKneeBend: number;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

export function easeInOutQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : -1 + (4 - 2 * c) * c;
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t)) - 1;
  return c * c * c + 1;
}

export function easeInQuad(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c;
}

/**
 * Head Look-At Inverse Kinematics
 * Computes exact head pitch and yaw to look at a 3D target coordinate
 */
export function calculateHeadLookAt(
  headWorldPos: [number, number, number],
  targetWorldPos: [number, number, number],
  characterBodyYaw = 0
): { pitch: number; yaw: number } {
  const dx = targetWorldPos[0] - headWorldPos[0];
  const dy = targetWorldPos[1] - headWorldPos[1];
  const dz = targetWorldPos[2] - headWorldPos[2];

  const horizontalDist = Math.sqrt(dx * dx + dz * dz);
  const rawYaw = Math.atan2(dx, dz);
  const relativeYaw = rawYaw - characterBodyYaw;

  const pitch = -Math.atan2(dy, Math.max(0.1, horizontalDist));
  // Clamp to human anatomical limits (-75° to +75° yaw, -45° to +45° pitch)
  const maxYaw = 1.3;
  const maxPitch = 0.8;

  return {
    yaw: Math.max(-maxYaw, Math.min(maxYaw, relativeYaw)),
    pitch: Math.max(-maxPitch, Math.min(maxPitch, pitch)),
  };
}

/**
 * Procedural Action State Evaluator
 * Computes all 20+ skeletal joint rotations for any action at time t
 */
export function evaluateMotion(
  action: string,
  t: number,
  speed = 1.0,
  emotion: string = "neutral"
): JointAngles {
  // Base neutral rest pose
  const pose: JointAngles = {
    pelvisY: 0,
    pelvisRotY: 0,
    chestRotX: 0,
    chestRotY: 0,
    headPitch: 0,
    headYaw: 0,
    eyeWiden: 0,
    rightShoulderPitch: 0,
    rightShoulderRoll: -0.1,
    rightShoulderYaw: 0,
    rightElbowBend: 0.15,
    leftShoulderPitch: 0,
    leftShoulderRoll: 0.1,
    leftShoulderYaw: 0,
    leftElbowBend: 0.15,
    rightHipPitch: 0,
    rightHipRoll: 0,
    rightKneeBend: 0,
    leftHipPitch: 0,
    leftHipRoll: 0,
    leftKneeBend: 0,
  };

  // Organic breathing baseline
  const breath = Math.sin(t * 2.2);
  pose.chestRotX = breath * 0.025;
  pose.headPitch = breath * 0.015;

  if (action === "idle") {
    pose.pelvisY = breath * 0.015;
    pose.rightShoulderRoll = -0.08 + breath * 0.02;
    pose.leftShoulderRoll = 0.08 - breath * 0.02;
    pose.rightElbowBend = 0.25;
    pose.leftElbowBend = 0.25;
  } else if (action === "walk") {
    const cycle = t * 6.2 * speed;
    const legSwing = Math.cos(cycle) * 0.65;
    const armSwing = Math.sin(cycle) * 0.55;

    // Legs with knee flexion
    pose.rightHipPitch = legSwing;
    pose.rightKneeBend = legSwing < 0 ? Math.abs(legSwing) * 0.8 : 0.05;

    pose.leftHipPitch = -legSwing;
    pose.leftKneeBend = -legSwing < 0 ? Math.abs(-legSwing) * 0.8 : 0.05;

    // Arms swing opposite with elbow curve
    pose.rightShoulderPitch = -armSwing;
    pose.rightElbowBend = -armSwing > 0 ? 0.35 + -armSwing * 0.5 : 0.15;

    pose.leftShoulderPitch = armSwing;
    pose.leftElbowBend = armSwing > 0 ? 0.35 + armSwing * 0.5 : 0.15;

    // Pelvis & chest sway
    pose.pelvisRotY = Math.sin(cycle) * 0.07;
    pose.chestRotY = -Math.sin(cycle) * 0.07;
    pose.pelvisY = Math.abs(Math.sin(cycle)) * 0.05;
  } else if (action === "sprint") {
    const cycle = t * 11.5 * speed;
    const legSwing = Math.cos(cycle) * 0.95;
    const armSwing = Math.sin(cycle) * 0.85;

    // Forward athletic pitch (16°)
    pose.chestRotX = 0.28;
    pose.pelvisY = Math.abs(Math.sin(cycle)) * 0.09;

    // High knee drive
    pose.rightHipPitch = legSwing;
    pose.rightKneeBend = legSwing < 0 ? Math.abs(legSwing) * 1.15 : 0.1;

    pose.leftHipPitch = -legSwing;
    pose.leftKneeBend = -legSwing < 0 ? Math.abs(-legSwing) * 1.15 : 0.1;

    // Pumped arms with deep elbow flexion (70°)
    pose.rightShoulderPitch = -armSwing;
    pose.rightShoulderRoll = -0.25;
    pose.rightElbowBend = 0.85 + Math.max(0, -armSwing * 0.4);

    pose.leftShoulderPitch = armSwing;
    pose.leftShoulderRoll = 0.25;
    pose.leftElbowBend = 0.85 + Math.max(0, armSwing * 0.4);
  } else if (action === "mine_strike") {
    // Powerful downward strike with arm snap & torso recoil
    const strikeCycle = (t * 11.0 * speed) % (Math.PI * 2);
    const strike = Math.sin(strikeCycle);

    pose.rightShoulderPitch = -0.9 + strike * 0.85;
    pose.rightShoulderYaw = -0.2;
    pose.rightElbowBend = 0.45 + Math.max(0, -strike) * 0.75;

    // Torso recoil
    pose.chestRotY = -0.22 + strike * 0.18;
    pose.chestRotX = strike * 0.12;

    // Braced stance
    pose.rightHipPitch = -0.2;
    pose.leftHipPitch = 0.28;
    pose.leftKneeBend = 0.25;
  } else if (action === "react_fear" || action === "shock") {
    // Defensive flinch & panic reaction
    pose.headPitch = -0.25;
    pose.headYaw = Math.sin(t * 18.0) * 0.08; // jitter
    pose.eyeWiden = 1.0;

    // Torso leans back
    pose.chestRotX = -0.2;
    pose.chestRotY = 0.35;
    pose.pelvisY = -0.08;

    // Defensive arms raised
    pose.rightShoulderPitch = -0.7;
    pose.rightShoulderRoll = -0.6;
    pose.rightElbowBend = 1.25;

    pose.leftShoulderPitch = -0.8;
    pose.leftShoulderRoll = 0.6;
    pose.leftElbowBend = 1.25;

    // Knees bent in fear crouch
    pose.rightKneeBend = 0.45;
    pose.leftKneeBend = 0.45;
  } else if (action === "fall_dive") {
    // Mid-air flailing plunge
    const flail = t * 8.0;
    pose.chestRotX = -0.35;
    pose.headPitch = -0.4;
    pose.eyeWiden = 1.0;

    pose.rightShoulderPitch = -1.9 + Math.sin(flail) * 0.6;
    pose.rightShoulderRoll = -0.6 + Math.cos(flail * 1.3) * 0.4;
    pose.rightElbowBend = 0.6;

    pose.leftShoulderPitch = -1.9 + Math.sin(flail + 1.6) * 0.6;
    pose.leftShoulderRoll = 0.6 + Math.cos(flail * 1.3 + 1.6) * 0.4;
    pose.leftElbowBend = 0.6;

    pose.rightHipPitch = 0.4 + Math.sin(flail) * 0.5;
    pose.rightKneeBend = 0.75;
    pose.leftHipPitch = 0.4 + Math.sin(flail + Math.PI) * 0.5;
    pose.leftKneeBend = 0.75;
  } else if (action === "celebrate") {
    // Victorious hero pose
    pose.rightShoulderPitch = -2.7; // arm held high
    pose.rightShoulderRoll = -0.15;
    pose.rightElbowBend = 0.15;

    pose.leftShoulderPitch = -0.2;
    pose.leftShoulderRoll = 0.65;
    pose.leftElbowBend = 1.4; // hand on waist

    pose.chestRotX = -0.09;
    pose.headPitch = -0.15;
    pose.rightHipRoll = -0.12;
    pose.leftHipRoll = 0.12;
  }

  return pose;
}
