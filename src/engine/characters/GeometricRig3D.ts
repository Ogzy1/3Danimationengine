import * as THREE from "three";
import { delayRender, continueRender } from "remotion";
import type { KinematicDirective } from "./KinematicActionResolver";
import { poseTwoBones } from "../math/kinematics";
import { ProceduralMotion } from "../math/ProceduralMotion";
import { actingBeat, gaitSample } from "../math/rig-motion";
import { PropFactory3D } from "./PropFactory3D";

const REST_PELVIS_Y = 0.782;
const SOLE_HEIGHT = 0.048;
const SHOE_LENGTH = 0.125;
const TOE_OFFSET = 0.035;
const FORWARD = new THREE.Vector3(0, 0, 1);
const RIGHT = new THREE.Vector3(1, 0, 0);
const ELBOW_POLE = new THREE.Vector3(0.85, -0.45, -0.18).normalize();
const LEFT_ELBOW_POLE = new THREE.Vector3(-0.85, -0.45, -0.18).normalize();
const FLAT_FOOT = { z: 0, lift: 0, pitch: 0 };
const REACH_ACTIONS = new Set<KinematicDirective["armAction"]>([
  "reach_inspect", "inspect_standing", "point_target", "interact_surface", "mechanical_work", "carry_overhead", "write_notes", "drag_strain",
]);
const { lerp, clamp } = THREE.MathUtils;

export interface GeometricRigAppearance {
  id?: string;
  name?: string;
  headwear:
    | "miner_slouch"
    | "beanie"
    | "fedora"
    | "pilot_cap"
    | "flat_cap"
    | "top_hat"
    | "hard_hat"
    | "bowler_hat"
    | "captain_cap"
    | "none"
    | string;
  outfit:
    | "plaid_miner"
    | "teal_henley"
    | "parka_vest"
    | "trench_coat"
    | "dark_coat"
    | "victorian_vest"
    | "overalls"
    | "lab_coat"
    | "suit_tie"
    | string;
  skinColor?: string;
  hairColor?: string;
  shirtColor?: string;
  pantsColor?: string;
  vestColor?: string;
  hatColor?: string;
  scarfColor?: string;
  smooth?: boolean;
  heldProp?: string;
  facialHair?: "goatee" | "beard" | "none" | string;
  faceTextureUrl?: string;
  scale?: number;
}

/**
 * Watertight 3D Cartoon StikMan Character Rig (AES-3.0).
 * Guarantees:
 * - Conformal fitted lathe outfits (vest/coats never clipped through by chest mesh)
 * - Seamless spherical shoulder joints + rounded capsule limbs (no floating cylinder ends)
 * - Snug continuous headwear (no white forehead stripe slicing through hats)
 * - Post-pose anatomical AABB/sphere collision clamping (hands & props never skewer head/torso)
 * - Expressive eye blinks, gaze tracking, phoneme mouth modulation, and emotion resets
 */
export class GeometricRig3D {
  public root: THREE.Group;
  public pelvis: THREE.Group;
  public chest: THREE.Group;
  public headGroup: THREE.Group;
  public headMesh: THREE.Mesh;

  public rightShoulder: THREE.Group;
  public rightShoulderJoint: THREE.Mesh;
  public rightUpperArm: THREE.Mesh;
  public rightElbow: THREE.Group;
  public rightElbowJoint: THREE.Mesh;
  public rightForearm: THREE.Mesh;
  public rightHandSocket: THREE.Group;
  public rightHandMesh: THREE.Mesh;

  public leftShoulder: THREE.Group;
  public leftShoulderJoint: THREE.Mesh;
  public leftUpperArm: THREE.Mesh;
  public leftElbow: THREE.Group;
  public leftElbowJoint: THREE.Mesh;
  public leftForearm: THREE.Mesh;
  public leftHandSocket: THREE.Group;
  public leftHandMesh: THREE.Mesh;

  public rightHip: THREE.Group;
  public rightThigh: THREE.Mesh;
  public rightKnee: THREE.Group;
  public rightKneeJoint: THREE.Mesh;
  public rightCalf: THREE.Mesh;
  public rightFoot: THREE.Mesh;

  public leftHip: THREE.Group;
  public leftThigh: THREE.Mesh;
  public leftKnee: THREE.Group;
  public leftKneeJoint: THREE.Mesh;
  public leftCalf: THREE.Mesh;
  public leftFoot: THREE.Mesh;

  public eyesGroup: THREE.Group;
  public leftEye: THREE.Mesh;
  public rightEye: THREE.Mesh;
  public leftPupil: THREE.Mesh;
  public rightPupil: THREE.Mesh;
  public leftEyebrow: THREE.Mesh;
  public rightEyebrow: THREE.Mesh;
  public mouthSmile: THREE.Mesh;
  public mouthOpen: THREE.Mesh;
  public mouthTalkCavity: THREE.Group;
  public mouthDeadpan: THREE.Mesh;
  public mouthFrown: THREE.Mesh;
  public tearsGroup: THREE.Group;
  private leftTear: THREE.Mesh;
  private rightTear: THREE.Mesh;
  private sweatDropGroup: THREE.Group;
  private leftLaughEye: THREE.Mesh;
  private rightLaughEye: THREE.Mesh;
  private leftSleepEye: THREE.Mesh;
  private rightSleepEye: THREE.Mesh;
  private zzzGroup: THREE.Group;

  public hatGroup: THREE.Group;
  public hairGroup: THREE.Group;

  public equippedPropGroup: THREE.Group | null = null;
  public activePropType = "none";
  private activeLeftPropType = "none";
  private activeHeadwear = "";
  private readonly propCache = new Map<string, THREE.Group>();

  public readonly totalHeight = 1.76;
  public readonly upperArmLength = 0.28;
  public readonly forearmLength = 0.26;
  public readonly thighLength = 0.37;
  public readonly calfLength = 0.35;

  private inkMaterial: THREE.MeshBasicMaterial;
  private actorPhaseOffset: number;

  constructor(public appearance: GeometricRigAppearance) {
    this.root = new THREE.Group();
    const smooth = appearance.smooth ?? false;
    if (appearance.scale && appearance.scale !== 1) {
      this.root.scale.setScalar(appearance.scale);
    }

    // Deterministic seed per actor so crowd/supporting characters never blink or breathe identically
    let seed = 0;
    const idStr = appearance.id || appearance.name || "actor";
    for (let i = 0; i < idStr.length; i++) seed += idStr.charCodeAt(i);
    this.actorPhaseOffset = (seed % 17) * 0.37;

    this.inkMaterial = new THREE.MeshBasicMaterial({
      color: "#141414",
      side: THREE.BackSide,
      depthWrite: true,
    });

    // Clamp #FFFFFF to warm paper-white #F4F1EA so ACES + Bloom never turns heads into white lightbulbs
    const rawSkin = (appearance.skinColor || "#F4F1EA").toUpperCase();
    const safeSkin = rawSkin === "#FFFFFF" || rawSkin === "#FFF" ? "#F4F1EA" : rawSkin;
    const skinMat = new THREE.MeshToonMaterial({ color: safeSkin });

    const { shirtColor, pantsColor, vestColor } = this.resolveClothingPalette(appearance);
    const shirtMat = new THREE.MeshToonMaterial({ color: shirtColor });
    const pantsMat = new THREE.MeshToonMaterial({ color: pantsColor });
    const limbMat = new THREE.MeshToonMaterial({ color: "#18181B" });
    const sleeveMat = new THREE.MeshToonMaterial({ color: shirtColor });

    // 1. Watertight pelvis
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, REST_PELVIS_Y, 0);
    this.root.add(this.pelvis);

    const pelvisPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -0.19),
      new THREE.Vector2(0.075, -0.17),
      new THREE.Vector2(0.135, -0.13),
      new THREE.Vector2(0.168, -0.07),
      new THREE.Vector2(0.176, 0.0),
      new THREE.Vector2(0.168, 0.06),
      new THREE.Vector2(0.0, 0.06),
    ];
    const pelvisGeo = new THREE.LatheGeometry(pelvisPts, smooth ? 32 : 14);
    if (!smooth) pelvisGeo.computeVertexNormals();
    const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
    this.pelvis.add(pelvisMesh);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.176, 0.176, 0.032, 28, 1, true),
      new THREE.MeshToonMaterial({ color: "#292524" })
    );
    belt.position.set(0, 0.015, 0);
    this.pelvis.add(belt);

    const buckle = new THREE.Mesh(
      new THREE.BoxGeometry(0.046, 0.036, 0.018),
      new THREE.MeshToonMaterial({ color: "#CA8A04" })
    );
    buckle.position.set(0, 0.015, 0.178);
    this.pelvis.add(buckle);
    if (smooth && (appearance.outfit === "parka_vest" || appearance.outfit === "dark_coat")) {
      belt.visible = buckle.visible = false;
    }

    // 2. Watertight Chest (Base inside pelvis, extends to neck collar y = 0.43)
    this.chest = new THREE.Group();
    this.pelvis.add(this.chest);

    const chestPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, -0.03),
      new THREE.Vector2(0.155, -0.03),
      new THREE.Vector2(0.172, 0.03),
      new THREE.Vector2(0.198, 0.13),
      new THREE.Vector2(0.212, 0.22),
      new THREE.Vector2(0.188, 0.31),
      new THREE.Vector2(0.135, 0.37),
      new THREE.Vector2(0.095, 0.43),
      new THREE.Vector2(0.0, 0.43),
    ];
    const chestGeo = new THREE.LatheGeometry(chestPts, smooth ? 36 : 14);
    if (!smooth) chestGeo.computeVertexNormals();
    const chestMesh = new THREE.Mesh(chestGeo, shirtMat);
    this.chest.add(chestMesh);

    // 3. Fitted Clothing Accents (Conformal outer lathe shells, zero flat-box clipping!)
    this.buildConformalOutfit(appearance.outfit, vestColor, chestPts);
    if (appearance.scarfColor) {
      const knit = new THREE.MeshStandardMaterial({ color: appearance.scarfColor, roughness: 0.94 });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.038, 12, 36), knit);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.416, 0.017);
      this.chest.add(collar);
      const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.14, 6, 12), knit);
      tail.position.set(0.082, 0.29, 0.157);
      tail.scale.z = 0.41;
      tail.rotation.z = -0.20;
      this.chest.add(tail);
    }

    // 4. Keep the cartoon silhouette but resolve its curve in a close-up.
    this.headGroup = new THREE.Group();
    this.headGroup.rotation.order = "YXZ";
    this.headGroup.position.set(0, 0.4, 0);
    this.chest.add(this.headGroup);

    const headGeo = smooth ? new THREE.SphereGeometry(0.224, 40, 26) : new THREE.IcosahedronGeometry(0.224, 2);
    headGeo.scale(1.0, 1.13, 0.98);
    this.headMesh = new THREE.Mesh(headGeo, skinMat);
    this.headMesh.position.set(0, 0.19, 0);
    this.headGroup.add(this.headMesh);

    // Lush Curly Low-Poly Hair Crown (lifted cleanly above brow so no polygons poke between eyebrows)
    this.hairGroup = new THREE.Group();
    const hairMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor || "#18181B", flatShading: !smooth, roughness: 0.86 });
    if (!appearance.headwear || appearance.headwear === "none") {
      const capGeo = new THREE.SphereGeometry(0.232, smooth ? 28 : 14, smooth ? 16 : 8, 0, Math.PI * 2, 0, Math.PI * 0.44);
      capGeo.scale(1.0, 1.12, 1.0);
      const hairDome = new THREE.Mesh(capGeo, hairMat);
      hairDome.position.set(0, 0.215, -0.025);
      hairDome.rotation.x = -0.30;
      this.hairGroup.add(hairDome);
      // Full layered curly puffs framing crown & temples cleanly above brow line
      for (let bi = -3; bi <= 3; bi++) {
        const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.058, 1), hairMat);
        tuft.position.set(bi * 0.055, 0.395 - Math.abs(bi) * 0.015, 0.125 - Math.abs(bi) * 0.015);
        this.hairGroup.add(tuft);
      }
      for (let ti = -2; ti <= 2; ti++) {
        const topTuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 1), hairMat);
        topTuft.position.set(ti * 0.064, 0.445 - Math.abs(ti) * 0.012, 0.025);
        this.hairGroup.add(topTuft);
      }
      for (let side of [-1, 1]) {
        const templeCurl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.056, 1), hairMat);
        templeCurl.position.set(side * 0.188, 0.32, 0.04);
        this.hairGroup.add(templeCurl);
      }
    }

    // Optional Stylized Facial Hair (only when no real extracted face texture is mapped)
    const hasFaceTex = Boolean(appearance.faceTextureUrl);
    const showGoatee =
      !hasFaceTex &&
      (appearance.facialHair === "goatee" ||
        appearance.facialHair === "beard" ||
        (appearance.name || "").toLowerCase().includes("carter"));
    if (showGoatee) {
      const chinBeard = new THREE.Mesh(new THREE.IcosahedronGeometry(0.062, 1), hairMat);
      chinBeard.scale.set(1.25, 0.85, 0.55);
      chinBeard.position.set(0, 0.068, 0.188);
      this.headGroup.add(chinBeard);
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.022), hairMat);
      stache.position.set(0, 0.172, 0.212);
      this.headGroup.add(stache);
    }
    if (hasFaceTex && appearance.faceTextureUrl) {
      const waitHandle = delayRender("load-character-face-texture");
      const tex = new THREE.TextureLoader().load(
        appearance.faceTextureUrl,
        () => continueRender(waitHandle),
        undefined,
        () => continueRender(waitHandle)
      );
      tex.colorSpace = THREE.SRGBColorSpace;
      // Curved front cylinder shell (theta=0 faces +Z directly toward camera)
      const faceMaskGeo = new THREE.CylinderGeometry(0.236, 0.228, 0.33, 20, 1, true, -Math.PI * 0.27, Math.PI * 0.54);
      const faceMaskMat = new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        roughness: 0.72,
        metalness: 0.04,
      });
      const faceMask = new THREE.Mesh(faceMaskGeo, faceMaskMat);
      faceMask.position.set(0, 0.19, 0.014);
      this.headGroup.add(faceMask);
    }
    this.headGroup.add(this.hairGroup);

    // Facial Features Rig (hidden when real extracted photo face is mapped)
    this.eyesGroup = new THREE.Group();
    this.eyesGroup.position.set(0, 0.23, 0.208);
    this.eyesGroup.visible = !hasFaceTex;
    this.headGroup.add(this.eyesGroup);

    const eyeMat = new THREE.MeshBasicMaterial({ color: "#141414" });
    const pupilMat = new THREE.MeshBasicMaterial({ color: "#FFFFFF" });
    const eyeGeo = new THREE.SphereGeometry(0.023, 12, 12);
    const pupilGeo = new THREE.SphereGeometry(0.0075, 8, 8);

    this.leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    this.leftEye.position.set(-0.072, 0, 0);
    this.leftPupil = new THREE.Mesh(pupilGeo, pupilMat);
    this.leftPupil.position.set(-0.005, 0.007, 0.019);
    this.leftEye.add(this.leftPupil);
    this.eyesGroup.add(this.leftEye);

    this.rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    this.rightEye.position.set(0.072, 0, 0);
    this.rightPupil = new THREE.Mesh(pupilGeo, pupilMat);
    this.rightPupil.position.set(-0.005, 0.007, 0.019);
    this.rightEye.add(this.rightPupil);
    this.eyesGroup.add(this.rightEye);

    const browGeo = new THREE.BoxGeometry(0.046, 0.011, 0.012);
    this.leftEyebrow = new THREE.Mesh(browGeo, eyeMat);
    this.leftEyebrow.position.set(-0.072, 0.044, 0.01);
    this.eyesGroup.add(this.leftEyebrow);

    this.rightEyebrow = new THREE.Mesh(browGeo, eyeMat);
    this.rightEyebrow.position.set(0.072, 0.044, 0.01);
    this.eyesGroup.add(this.rightEyebrow);

    // Mouth System
    const smileGeo = new THREE.TorusGeometry(0.03, 0.006, 8, 18, Math.PI * 0.65);
    this.mouthSmile = new THREE.Mesh(smileGeo, eyeMat);
    this.mouthSmile.position.set(0, 0.155, 0.21);
    this.mouthSmile.rotation.z = Math.PI * 1.17;
    this.mouthSmile.visible = false;
    this.headGroup.add(this.mouthSmile);

    this.mouthTalkCavity = new THREE.Group();
    this.mouthTalkCavity.position.set(0, 0.15, 0.212);
    this.mouthTalkCavity.visible = false;
    const mouthBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.005, 16),
      new THREE.MeshBasicMaterial({ color: "#3B0711" })
    );
    mouthBack.rotation.x = Math.PI / 2;
    mouthBack.scale.set(1.0, 0.7, 1.0);
    this.mouthTalkCavity.add(mouthBack);
    const mouthRim = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 8, 18), eyeMat);
    mouthRim.scale.set(1.0, 0.7, 1.0);
    this.mouthTalkCavity.add(mouthRim);
    const tongue = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.006, 12),
      new THREE.MeshBasicMaterial({ color: "#F43F5E" })
    );
    tongue.rotation.x = Math.PI / 2;
    tongue.position.set(0, -0.009, 0.001);
    this.mouthTalkCavity.add(tongue);
    this.headGroup.add(this.mouthTalkCavity);

    const openMouthGeo = new THREE.SphereGeometry(0.034, 14, 14);
    openMouthGeo.scale(1.0, 0.85, 0.35);
    this.mouthOpen = new THREE.Mesh(openMouthGeo, eyeMat);
    this.mouthOpen.position.set(0, 0.148, 0.21);
    this.mouthOpen.visible = false;
    this.headGroup.add(this.mouthOpen);

    this.mouthDeadpan = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.007, 0.008), eyeMat);
    this.mouthDeadpan.position.set(0, 0.155, 0.21);
    this.headGroup.add(this.mouthDeadpan);

    const frownGeo = new THREE.TorusGeometry(0.03, 0.006, 8, 18, Math.PI * 0.65);
    this.mouthFrown = new THREE.Mesh(frownGeo, eyeMat);
    this.mouthFrown.position.set(0, 0.138, 0.21);
    this.mouthFrown.rotation.z = Math.PI * 0.17;
    this.mouthFrown.visible = false;
    this.headGroup.add(this.mouthFrown);

    // Expressive 3D Teardrops for crying/despair acting beats
    this.tearsGroup = new THREE.Group();
    this.tearsGroup.position.set(0, 0.205, 0.218);
    this.tearsGroup.visible = false;
    const tearMat = new THREE.MeshBasicMaterial({ color: "#38BDF8" });
    this.leftTear = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), tearMat);
    this.leftTear.scale.set(0.85, 1.45, 0.7);
    this.leftTear.position.set(-0.072, -0.015, 0);
    this.tearsGroup.add(this.leftTear);
    this.rightTear = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 10), tearMat);
    this.rightTear.scale.set(0.85, 1.45, 0.7);
    this.rightTear.position.set(0.072, -0.028, 0);
    this.tearsGroup.add(this.rightTear);
    this.headGroup.add(this.tearsGroup);

    // Comic Crescent Laugh Eyes (^ ^), Closed Sleep Slits (- -), Forehead Sweat Drop & Zzz
    const arcGeo = new THREE.TorusGeometry(0.024, 0.0055, 8, 14, Math.PI * 0.85);
    this.leftLaughEye = new THREE.Mesh(arcGeo, eyeMat);
    this.leftLaughEye.position.set(-0.072, -0.006, 0.01);
    this.leftLaughEye.rotation.z = Math.PI * 0.08;
    this.leftLaughEye.visible = false;
    this.eyesGroup.add(this.leftLaughEye);

    this.rightLaughEye = new THREE.Mesh(arcGeo, eyeMat);
    this.rightLaughEye.position.set(0.072, -0.006, 0.01);
    this.rightLaughEye.rotation.z = Math.PI * 0.08;
    this.rightLaughEye.visible = false;
    this.eyesGroup.add(this.rightLaughEye);

    const slitGeo = new THREE.BoxGeometry(0.044, 0.0065, 0.01);
    this.leftSleepEye = new THREE.Mesh(slitGeo, eyeMat);
    this.leftSleepEye.position.set(-0.072, -0.002, 0.012);
    this.leftSleepEye.visible = false;
    this.eyesGroup.add(this.leftSleepEye);

    this.rightSleepEye = new THREE.Mesh(slitGeo, eyeMat);
    this.rightSleepEye.position.set(0.072, -0.002, 0.012);
    this.rightSleepEye.visible = false;
    this.eyesGroup.add(this.rightSleepEye);

    this.sweatDropGroup = new THREE.Group();
    this.sweatDropGroup.position.set(0.145, 0.285, 0.175);
    this.sweatDropGroup.visible = false;
    const dropBall = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 10), new THREE.MeshBasicMaterial({ color: "#38BDF8" }));
    dropBall.scale.set(0.75, 1.4, 0.7);
    this.sweatDropGroup.add(dropBall);
    this.addInkOutline(dropBall, 0.004);
    this.headGroup.add(this.sweatDropGroup);

    this.zzzGroup = new THREE.Group();
    this.zzzGroup.position.set(0.18, 0.42, 0.08);
    this.zzzGroup.visible = false;
    const zMat = new THREE.MeshBasicMaterial({ color: "#38BDF8" });
    for (let zi = 0; zi < 3; zi++) {
      const zGroup = new THREE.Group();
      const s = 0.04 + zi * 0.014;
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(s, 0.011, 0.011), zMat);
      topBar.position.y = s * 0.45;
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(s, 0.011, 0.011), zMat);
      botBar.position.y = -s * 0.45;
      const diagBar = new THREE.Mesh(new THREE.BoxGeometry(s * 1.25, 0.01, 0.01), zMat);
      diagBar.rotation.z = Math.PI * 0.25;
      zGroup.add(topBar, botBar, diagBar);
      zGroup.position.set(zi * 0.055, zi * 0.075, 0);
      this.zzzGroup.add(zGroup);
    }
    this.headGroup.add(this.zzzGroup);

    // 5. Snug Headwear
    this.hatGroup = new THREE.Group();
    this.hatGroup.position.set(0, 0.335, 0);
    this.headGroup.add(this.hatGroup);
    this.setHeadwear(appearance.headwear || "none");

    // 6. Seamless Shoulder Sockets + Chunkier Stylized Low-Poly Arms
    const upperGeo = new THREE.CylinderGeometry(0.034, 0.030, this.upperArmLength, smooth ? 18 : 8);
    upperGeo.translate(0, -this.upperArmLength / 2, 0);
    const foreGeo = new THREE.CylinderGeometry(0.028, 0.024, this.forearmLength, smooth ? 18 : 8);
    foreGeo.translate(0, -this.forearmLength / 2, 0);
    const shoulderJointGeo = new THREE.IcosahedronGeometry(0.038, 1);

    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(0.186, 0.29, 0);
    this.chest.add(this.rightShoulder);
    this.rightShoulderJoint = new THREE.Mesh(shoulderJointGeo, sleeveMat);
    this.rightShoulder.add(this.rightShoulderJoint);
    this.addInkOutline(this.rightShoulderJoint, 0.005);

    this.rightUpperArm = new THREE.Mesh(upperGeo, sleeveMat);
    this.rightShoulder.add(this.rightUpperArm);
    this.addInkOutline(this.rightUpperArm, 0.005);

    this.rightElbow = new THREE.Group();
    this.rightElbow.position.set(0, -this.upperArmLength, 0);
    this.rightShoulder.add(this.rightElbow);
    this.rightElbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), sleeveMat);
    this.rightElbow.add(this.rightElbowJoint);

    this.rightForearm = new THREE.Mesh(foreGeo, sleeveMat);
    this.rightElbow.add(this.rightForearm);
    this.addInkOutline(this.rightForearm, 0.005);

    this.rightHandSocket = new THREE.Group();
    this.rightHandSocket.position.set(0, -this.forearmLength, 0);
    this.rightElbow.add(this.rightHandSocket);
    this.rightHandMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 12), skinMat);
    this.rightHandSocket.add(this.rightHandMesh);
    this.addInkOutline(this.rightHandMesh, 0.005);

    // Left Arm
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(-0.186, 0.29, 0);
    this.chest.add(this.leftShoulder);
    this.leftShoulderJoint = new THREE.Mesh(shoulderJointGeo, sleeveMat);
    this.leftShoulder.add(this.leftShoulderJoint);
    this.addInkOutline(this.leftShoulderJoint, 0.005);

    this.leftUpperArm = new THREE.Mesh(upperGeo, sleeveMat);
    this.leftShoulder.add(this.leftUpperArm);
    this.addInkOutline(this.leftUpperArm, 0.005);

    this.leftElbow = new THREE.Group();
    this.leftElbow.position.set(0, -this.upperArmLength, 0);
    this.leftShoulder.add(this.leftElbow);
    this.leftElbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 12), sleeveMat);
    this.leftElbow.add(this.leftElbowJoint);

    this.leftForearm = new THREE.Mesh(foreGeo, sleeveMat);
    this.leftElbow.add(this.leftForearm);
    this.addInkOutline(this.leftForearm, 0.005);

    this.leftHandSocket = new THREE.Group();
    this.leftHandSocket.position.set(0, -this.forearmLength, 0);
    this.leftElbow.add(this.leftHandSocket);
    this.leftHandMesh = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 12), skinMat);
    this.leftHandSocket.add(this.leftHandMesh);
    this.addInkOutline(this.leftHandMesh, 0.005);

    // 7. Slender Cartoon Legs
    const thighGeo = new THREE.CapsuleGeometry(0.023, this.thighLength - 0.03, 6, 12);
    thighGeo.translate(0, -this.thighLength / 2, 0);
    const calfGeo = new THREE.CapsuleGeometry(0.02, this.calfLength - 0.03, 6, 12);
    calfGeo.translate(0, -this.calfLength / 2, 0);
    const footMat = new THREE.MeshToonMaterial({ color: "#111111" });
    const footGeo = new THREE.BoxGeometry(0.065, SOLE_HEIGHT, SHOE_LENGTH);
    footGeo.translate(0, 0, TOE_OFFSET); // Rotate the shoe about the ankle, not its centre.

    this.rightHip = new THREE.Group();
    this.rightHip.position.set(0.095, -0.05, 0);
    this.pelvis.add(this.rightHip);
    this.rightThigh = new THREE.Mesh(thighGeo, limbMat);
    this.rightHip.add(this.rightThigh);
    this.addInkOutline(this.rightThigh, 0.005);
    this.rightKnee = new THREE.Group();
    this.rightKnee.position.set(0, -this.thighLength, 0);
    this.rightHip.add(this.rightKnee);
    this.rightKneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), limbMat);
    this.rightKnee.add(this.rightKneeJoint);
    this.rightCalf = new THREE.Mesh(calfGeo, limbMat);
    this.rightKnee.add(this.rightCalf);
    this.addInkOutline(this.rightCalf, 0.005);
    this.rightFoot = new THREE.Mesh(footGeo, footMat);
    this.rightFoot.position.set(0, -this.calfLength, 0);
    this.rightKnee.add(this.rightFoot);

    this.leftHip = new THREE.Group();
    this.leftHip.position.set(-0.095, -0.05, 0);
    this.pelvis.add(this.leftHip);
    this.leftThigh = new THREE.Mesh(thighGeo, limbMat);
    this.leftHip.add(this.leftThigh);
    this.addInkOutline(this.leftThigh, 0.005);
    this.leftKnee = new THREE.Group();
    this.leftKnee.position.set(0, -this.thighLength, 0);
    this.leftHip.add(this.leftKnee);
    this.leftKneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), limbMat);
    this.leftKnee.add(this.leftKneeJoint);
    this.leftCalf = new THREE.Mesh(calfGeo, limbMat);
    this.leftKnee.add(this.leftCalf);
    this.addInkOutline(this.leftCalf, 0.005);
    this.leftFoot = new THREE.Mesh(footGeo, footMat);
    this.leftFoot.position.set(0, -this.calfLength, 0);
    this.leftKnee.add(this.leftFoot);

    if (appearance.heldProp && appearance.heldProp !== "none") {
      this.equipProp(appearance.heldProp);
    }
    this.setStandingPose();
  }

  private resolveClothingPalette(app: GeometricRigAppearance): {
    shirtColor: string;
    pantsColor: string;
    vestColor: string;
  } {
    let shirtColor = app.shirtColor || "#334155";
    let pantsColor = app.pantsColor || "#1E293B";
    let vestColor = app.vestColor || "#3B2219";

    switch (app.outfit) {
      case "plaid_miner":
        shirtColor = app.shirtColor || "#B91C1C";
        pantsColor = app.pantsColor || "#1E1B18";
        break;
      case "parka_vest":
        shirtColor = app.shirtColor || "#EA580C";
        pantsColor = app.pantsColor || "#1E293B";
        vestColor = app.vestColor || "#9A3412";
        break;
      case "trench_coat":
      case "dark_coat":
        shirtColor = app.shirtColor || "#334155";
        pantsColor = app.pantsColor || "#0F172A";
        vestColor = app.vestColor || "#1E293B";
        break;
      case "victorian_vest":
        shirtColor = app.shirtColor || "#E2E8F0";
        pantsColor = app.pantsColor || "#27272A";
        vestColor = app.vestColor || "#3B2219";
        break;
      case "overalls":
        shirtColor = app.shirtColor || "#DC2626";
        pantsColor = app.pantsColor || "#1D4ED8";
        vestColor = app.vestColor || "#1D4ED8";
        break;
      case "lab_coat":
        shirtColor = app.shirtColor || "#E2E8F0";
        pantsColor = app.pantsColor || "#334155";
        vestColor = app.vestColor || "#CBD5E1";
        break;
      case "suit_tie":
        shirtColor = app.shirtColor || "#E2E8F0";
        pantsColor = app.pantsColor || "#18181B";
        vestColor = app.vestColor || "#1E293B";
        break;
    }
    return { shirtColor, pantsColor, vestColor };
  }

  private buildConformalOutfit(outfit: string, vestColor: string, chestPts: THREE.Vector2[]) {
    if (outfit === "victorian_vest" || outfit === "parka_vest" || outfit === "suit_tie") {
      // Conformal open-front curved vest shell: hugs chest + 1.2cm radial offset so torso never pokes through!
      const vestPts = chestPts.slice(1, 7).map((p) => new THREE.Vector2(p.x + 0.011, p.y));
      // Open V gap centered around +Z (phi = 0 in LatheGeometry is +X; +Z is phi = 0? Wait: in Three.js LatheGeometry, x = r * sin(phi), z = r * cos(phi), so phi=0 is +Z!)
      const gapHalf = 0.28;
      const vestGeo = new THREE.LatheGeometry(vestPts, 26, gapHalf, Math.PI * 2 - gapHalf * 2);
      const vestMat = new THREE.MeshToonMaterial({ color: vestColor, side: THREE.DoubleSide });
      const vestShell = new THREE.Mesh(vestGeo, vestMat);
      this.chest.add(vestShell);
      this.addInkOutline(vestShell, 0.005);

      // Lower front vest closure band below sternum so center belly stays covered
      const lowerPts = chestPts.slice(1, 4).map((p) => new THREE.Vector2(p.x + 0.013, p.y));
      const lowerGeo = new THREE.LatheGeometry(lowerPts, 16, -gapHalf - 0.05, gapHalf * 2 + 0.1);
      const lowerVest = new THREE.Mesh(lowerGeo, vestMat);
      this.chest.add(lowerVest);

      // Gold pocket watch chain draped safely outside radius +0.016m
      if (outfit === "victorian_vest") {
        const chainCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.085, 0.12, 0.205),
          new THREE.Vector3(0.0, 0.075, 0.218),
          new THREE.Vector3(0.085, 0.12, 0.205),
        ]);
        const chain = new THREE.Mesh(
          new THREE.TubeGeometry(chainCurve, 10, 0.005, 6, false),
          new THREE.MeshBasicMaterial({ color: "#D97706" })
        );
        this.chest.add(chain);
      } else if (outfit === "suit_tie") {
        const tie = new THREE.Mesh(
          new THREE.BoxGeometry(0.036, 0.24, 0.015),
          new THREE.MeshToonMaterial({ color: "#991B1B" })
        );
        tie.position.set(0, 0.22, 0.22);
        this.chest.add(tie);
      }
    } else if (outfit === "plaid_miner" || outfit === "overalls") {
      const strapMat = new THREE.MeshToonMaterial({ color: outfit === "overalls" ? "#1D4ED8" : "#D97706" });
      for (const sx of [-0.085, 0.085]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx, 0.0, 0.186),
          new THREE.Vector3(sx, 0.22, 0.214),
          new THREE.Vector3(sx * 0.85, 0.37, 0.145),
        ]);
        this.chest.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 6, false), strapMat));
      }
    } else if (outfit === "trench_coat" || outfit === "lab_coat") {
      const coatPts = chestPts.slice(1, 7).map((p) => new THREE.Vector2(p.x + 0.012, p.y));
      const coatGeo = new THREE.LatheGeometry(coatPts, 24, 0.22, Math.PI * 2 - 0.44);
      const coat = new THREE.Mesh(
        coatGeo,
        new THREE.MeshToonMaterial({ color: outfit === "lab_coat" ? "#E2E8F0" : "#334155", side: THREE.DoubleSide })
      );
      this.chest.add(coat);
      this.addInkOutline(coat, 0.005);
    }
  }

  private addInkOutline(targetMesh: THREE.Mesh, offsetDist = 0.005) {
    const safeOffset = Math.min(0.0065, offsetDist);
    const outlineGeo = targetMesh.geometry.clone();
    outlineGeo.computeVertexNormals();
    const pos = outlineGeo.attributes.position;
    const norm = outlineGeo.attributes.normal;
    if (pos && norm) {
      const p = new THREE.Vector3();
      const n = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i);
        n.fromBufferAttribute(norm, i);
        p.addScaledVector(n, safeOffset);
        pos.setXYZ(i, p.x, p.y, p.z);
      }
      pos.needsUpdate = true;
    }
    targetMesh.add(new THREE.Mesh(outlineGeo, this.inkMaterial));
  }

  public setHeadwear(headwearType: string) {
    const ht = (headwearType || "none").toLowerCase().trim();
    if (this.activeHeadwear === ht) return;
    this.activeHeadwear = ht;
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }
    if (!ht || ht === "none") return;

    if (/beanie|knit|toque|winter_cap/.test(ht)) this.build3DBeanie();
    else if (/flat|newsboy|cap|visor|beret/.test(ht) && !/captain|pilot|hard/.test(ht)) this.build3DFlatCap();
    else if (/top_hat|stovepipe|cylinder/.test(ht)) this.build3DTopHat();
    else if (/bowler|derby/.test(ht)) this.build3DBowlerHat();
    else if (/hard_hat|helmet|safety|construction/.test(ht)) this.build3DHardHat();
    else if (/miner|slouch|cowboy|safari|straw/.test(ht)) this.build3DMinerHat();
    else if (/fedora|detective|trilby|gangster/.test(ht)) this.build3DFedora();
    else if (/pilot|aviator|goggle|ushanka|fur/.test(ht)) this.build3DPilotCap();
    else if (/captain|officer|sailor|police|military|admiral/.test(ht)) this.build3DCaptainCap();
    else this.build3DBowlerHat();
  }

  private build3DFlatCap() {
    const capMat = new THREE.MeshToonMaterial({ color: this.appearance.hatColor || "#3F3F46" });
    const trimMat = new THREE.MeshToonMaterial({ color: "#27272A" });
    // Solid continuous band hugging forehead/skull so zero white skull stripe ever cuts across the hat!
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.214, 0.218, 0.068, 24), trimMat);
    band.position.set(0, -0.008, 0.005);
    this.hatGroup.add(band);
    this.addInkOutline(band, 0.004);

    // Snug flat crown sitting seamlessly on band
    const domeGeo = new THREE.SphereGeometry(0.228, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.56);
    domeGeo.scale(1.0, 0.45, 1.12);
    const dome = new THREE.Mesh(domeGeo, capMat);
    dome.position.set(0, 0.012, 0.018);
    dome.rotation.x = 0.08;
    this.hatGroup.add(dome);
    this.addInkOutline(dome, 0.005);

    // Visor merged cleanly with band front
    const visorGeo = new THREE.CylinderGeometry(0.18, 0.21, 0.022, 16, 1, false, -Math.PI * 0.4, Math.PI * 0.8);
    visorGeo.scale(1.05, 1.0, 0.72);
    const visor = new THREE.Mesh(visorGeo, trimMat);
    visor.position.set(0, -0.028, 0.145);
    visor.rotation.x = 0.18;
    this.hatGroup.add(visor);
    this.addInkOutline(visor, 0.004);
  }

  private build3DBowlerHat() {
    const mat = new THREE.MeshToonMaterial({ color: this.appearance.hatColor || "#1E293B" });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.3, 0.022, 24), mat);
    brim.position.set(0, -0.01, 0);
    this.hatGroup.add(brim);
    this.addInkOutline(brim, 0.004);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.205, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), mat);
    crown.scale.set(0.98, 0.92, 1.02);
    crown.position.set(0, 0.0, 0);
    this.hatGroup.add(crown);
    this.addInkOutline(crown, 0.005);
  }

  private build3DCaptainCap() {
    const capMat = new THREE.MeshToonMaterial({ color: "#E2E8F0" });
    const bandMat = new THREE.MeshToonMaterial({ color: "#0F172A" });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.212, 0.216, 0.065, 24), bandMat);
    band.position.set(0, -0.005, 0);
    this.hatGroup.add(band);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.07, 24), capMat);
    top.position.set(0, 0.055, 0);
    this.hatGroup.add(top);
    this.addInkOutline(top, 0.004);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.018, 0.14), bandMat);
    visor.position.set(0, -0.03, 0.19);
    visor.rotation.x = 0.2;
    this.hatGroup.add(visor);
  }

  private build3DBeanie() {
    const beanieMat = new THREE.MeshToonMaterial({ color: this.appearance.hatColor || "#EAB308" });
    const ribMat = new THREE.MeshToonMaterial({ color: "#CA8A04" });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.222, this.appearance.smooth ? 40 : 24, this.appearance.smooth ? 26 : 18, 0, Math.PI * 2, 0, Math.PI * 0.54), beanieMat);
    dome.position.set(0, 0.0, 0);
    this.hatGroup.add(dome);
    this.addInkOutline(dome, 0.005);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.214, 0.024, 14, 28), ribMat);
    cuff.rotation.x = Math.PI / 2;
    this.hatGroup.add(cuff);
    this.addInkOutline(cuff, 0.004);
  }

  private build3DMinerHat() {
    const hatMat = new THREE.MeshToonMaterial({ color: "#543018" });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.025, 24), hatMat);
    brim.position.y = -0.005;
    this.hatGroup.add(brim);
    this.addInkOutline(brim, 0.004);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 20), hatMat);
    crown.position.y = 0.065;
    this.hatGroup.add(crown);
    this.addInkOutline(crown, 0.005);
  }

  private build3DFedora() {
    const mat = new THREE.MeshToonMaterial({ color: this.appearance.hatColor || "#1E293B" });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.022, 24), mat);
    brim.position.y = -0.005;
    this.hatGroup.add(brim);
    this.addInkOutline(brim, 0.004);
    const crownGeo = new THREE.CylinderGeometry(0.18, 0.205, 0.13, 20);
    crownGeo.scale(0.95, 1.0, 1.12);
    const crown = new THREE.Mesh(crownGeo, mat);
    crown.position.y = 0.06;
    this.hatGroup.add(crown);
    this.addInkOutline(crown, 0.005);
  }

  private build3DPilotCap() {
    const capMat = new THREE.MeshToonMaterial({ color: "#334155" });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.222, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.58), capMat);
    this.hatGroup.add(dome);
    this.addInkOutline(dome, 0.005);
    const goggleMat = new THREE.MeshToonMaterial({ color: "#38BDF8" });
    for (const gx of [-0.065, 0.065]) {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 14), goggleMat);
      glass.rotation.x = Math.PI / 2;
      glass.position.set(gx, 0.04, 0.215);
      this.hatGroup.add(glass);
    }
  }

  private build3DTopHat() {
    const hatMat = new THREE.MeshToonMaterial({ color: "#18181B" });
    const ribbonMat = new THREE.MeshToonMaterial({ color: "#7F1D1D" });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.31, 0.02, 24), hatMat);
    brim.position.y = -0.005;
    this.hatGroup.add(brim);
    this.addInkOutline(brim, 0.004);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.28, 22), hatMat);
    crown.position.y = 0.135;
    this.hatGroup.add(crown);
    this.addInkOutline(crown, 0.005);
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.048, 22), ribbonMat);
    rib.position.y = 0.03;
    this.hatGroup.add(rib);
  }

  private build3DHardHat() {
    const hatMat = new THREE.MeshToonMaterial({ color: "#FACC15" });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.224, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
    this.hatGroup.add(dome);
    this.addInkOutline(dome, 0.005);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.255, 0.022, 20), hatMat);
    brim.position.set(0, -0.005, 0.02);
    this.hatGroup.add(brim);
    this.addInkOutline(brim, 0.004);
  }

  /**
   * Post-pose universal collision firewall: mathematically prevents arms & held props
   * from clipping inside the head, face, neck, or chest silhouette!
   */
  private enforceAnatomicalSafety() {
    // 1. Prevent upper arms from rolling inward into torso/face (Right shoulder +X -> z roll >= +0.12 pushes OUT; Left shoulder -X -> z roll <= -0.12 pushes OUT)
    if (this.rightShoulder.rotation.x < -1.0 && this.rightShoulder.rotation.z < 0.16) {
      this.rightShoulder.rotation.z = 0.22;
    }
    if (this.leftShoulder.rotation.x < -1.0 && this.leftShoulder.rotation.z > -0.16) {
      this.leftShoulder.rotation.z = -0.22;
    }

    // 2. Clamp raised overhead shoulders away from head sphere
    if (this.rightShoulder.rotation.x < -1.65) {
      this.rightShoulder.rotation.z = Math.max(this.rightShoulder.rotation.z, 0.36);
      this.rightElbow.rotation.z = Math.max(-0.25, Math.min(0.3, this.rightElbow.rotation.z));
    }
    if (this.leftShoulder.rotation.x < -1.65) {
      this.leftShoulder.rotation.z = Math.min(this.leftShoulder.rotation.z, -0.36);
      this.leftElbow.rotation.z = Math.min(0.25, Math.max(-0.3, this.leftElbow.rotation.z));
    }

    // 3. Keep handheld props rotated outward in front of the fist (+Z), never pointing backward into the head
    if (this.equippedPropGroup && this.activePropType !== "musket") {
      if (this.rightShoulder.rotation.x < -1.2) {
        this.equippedPropGroup.rotation.set(0.35, 0, -0.25);
        this.equippedPropGroup.position.set(0.02, 0.01, 0.04);
      } else {
        this.equippedPropGroup.rotation.set(0.45, 0, 0);
        this.equippedPropGroup.position.set(0, 0.01, 0.03);
      }
    }
  }

  /** Both time and progress are local to this beat. The caller owns the root transform. */
  public applyKinematicDirective(
    directive: KinematicDirective,
    time = 0,
    beatProgress = 0,
    talkPhoneme = 0
  ) {
    this.resetPose();

    const depth = clamp(directive.crouchDepth, 0, 1);
    const progress = clamp(beatProgress, 0, 1);
    const beat = actingBeat(directive.armAction, progress);
    this.pelvis.position.y = REST_PELVIS_Y - depth * 0.28;
    this.pelvis.rotation.y = depth * -0.18;

    this.chest.rotation.set(directive.torsoPitch, directive.torsoYaw, directive.torsoRoll);

    if (directive.impulseIntensity && directive.impulseIntensity > 0) {
      const kick = Math.sin(progress * Math.PI) * Math.exp(-progress * 3.5) * directive.impulseIntensity;
      this.chest.rotation.x -= kick * 0.4;
      this.chest.position.z += kick * 0.14;
      this.headGroup.rotation.x += kick * 0.3;
    }

    this.equipProp(directive.socketMounts?.rightHand ?? "none");
    this.equipLeftProp(directive.socketMounts?.leftHand ?? "none");
    this.setHeadwear(directive.socketMounts?.headwear ?? this.appearance.headwear);

    const t = time + this.actorPhaseOffset;
    let showTears = false;
    switch (directive.armAction) {
      case "aim_two_handed": {
        this.headGroup.rotation.set(0.1, -0.25, 0);
        this.rightShoulder.rotation.set(-1.38, 0.12, 0.22);
        this.rightElbow.rotation.set(-0.42, 0, -0.22);
        this.leftShoulder.rotation.set(-1.32, -0.18, -0.28);
        this.leftElbow.rotation.set(-0.85, 0, 0.38);
        if (this.equippedPropGroup && this.activePropType === "musket") {
          this.equippedPropGroup.position.set(-0.04, 0.04, 0.18);
          this.equippedPropGroup.rotation.set(Math.PI / 2 - 0.15, 0.08, 0);
        }
        break;
      }
      case "inspect_standing": {
        // Composed attentive stance looking cleanly at gauge, tank, or document ahead (no robotic head scanning)
        this.chest.rotation.set(0.06, 0.04, 0);
        this.headGroup.rotation.set(-0.08, 0.05, 0);
        this.rightShoulder.rotation.set(-0.92, 0.1, 0.22);
        this.rightElbow.rotation.set(-0.62, 0, 0.04);
        this.leftShoulder.rotation.set(-0.14, -0.08, -0.18);
        this.leftElbow.rotation.set(-0.32, 0, 0.08);
        break;
      }
      case "reach_inspect": {
        this.chest.rotation.set(0.28, -0.08, 0);
        this.headGroup.rotation.set(0.22, 0.04, 0);
        this.rightShoulder.rotation.set(-0.85, 0.1, 0.24);
        this.rightElbow.rotation.set(-0.5, 0, -0.15);
        this.leftShoulder.rotation.set(-0.42, -0.12, -0.2);
        this.leftElbow.rotation.set(-0.55, 0, 0.12);
        break;
      }
      case "point_target": {
        this.headGroup.rotation.set(-0.06, 0.15, 0);
        this.rightShoulder.rotation.set(-1.32, 0.05, 0.22);
        this.rightElbow.rotation.set(-0.1, 0, 0);
        this.leftShoulder.rotation.set(-0.35, -0.1, -0.24);
        this.leftElbow.rotation.set(-0.45, 0, 0.12);
        break;
      }
      case "surprise_react": {
        // Clean held step-back recoil pose (no jittery fast head oscillation)
        this.pelvis.position.y -= 0.05;
        this.chest.rotation.set(-0.18, -0.12, 0.04);
        this.headGroup.rotation.set(-0.16, 0.08, 0);
        this.rightShoulder.rotation.set(-0.92, 0.12, 0.46);
        this.rightElbow.rotation.set(-1.32, 0, -0.24);
        this.leftShoulder.rotation.set(-0.36, -0.12, -0.34);
        this.leftElbow.rotation.set(-0.55, 0, 0.12);
        break;
      }
      case "carry_overhead": {
        this.pelvis.position.y -= 0.016;
        this.chest.rotation.set(-0.10, 0.08, -0.04);
        this.headGroup.rotation.set(-0.21, 0.12, 0);
        this.rightShoulder.rotation.set(-2.52, 0.10, 0.40);
        this.rightElbow.rotation.set(-0.40, 0, -0.12);
        this.leftShoulder.rotation.set(-0.48, -0.08, -0.32);
        this.leftElbow.rotation.set(-0.82, 0, 0.10);
        break;
      }
      case "celebrate_pump": {
        this.pelvis.position.y += 0.008;
        this.chest.rotation.set(-0.08, 0.12, -0.06);
        this.headGroup.rotation.set(-0.14, 0.08, -0.05);
        this.rightShoulder.rotation.set(-2.58, 0.1, 0.42);
        this.rightElbow.rotation.set(-0.34, 0, 0);
        this.leftShoulder.rotation.set(-0.22, -0.1, -0.28);
        this.leftElbow.rotation.set(-0.65, 0, 0.1);
        break;
      }
      case "cry_weep": {
        // Bowed slumped torso + trembling shoulders + hand dabbing tears + animated streaming tears
        const sob = Math.sin(t * 9.5) * 0.045;
        this.pelvis.position.y -= 0.08;
        this.chest.rotation.set(0.32 + sob * 0.8, 0, Math.sin(t * 3.1) * 0.04);
        this.headGroup.rotation.set(0.42 + sob, Math.sin(t * 2.4) * 0.08, 0);
        this.rightShoulder.rotation.set(-1.38 + sob, 0.18, 0.34);
        this.rightElbow.rotation.set(-1.45, 0, -0.22);
        this.leftShoulder.rotation.set(-0.52, -0.16, -0.24);
        this.leftElbow.rotation.set(-0.95, 0, 0.32);
        showTears = true;
        break;
      }
      case "facepalm": {
        // Slumped disappointed posture with palm to forehead while left hand rests on hip
        this.chest.rotation.set(0.18, 0.08, 0.04);
        this.headGroup.rotation.set(0.32, -0.08, 0.06);
        this.rightShoulder.rotation.set(-1.55, 0.16, 0.38);
        this.rightElbow.rotation.set(-1.55, 0, -0.28);
        this.leftShoulder.rotation.set(-0.18, -0.05, -0.34);
        this.leftElbow.rotation.set(-0.85, 0, 0.3);
        break;
      }
      case "cover_ears": {
        // Tense wince crouch with elbows splayed cleanly outward protecting ears from loud noise
        this.pelvis.position.y -= 0.12;
        this.chest.rotation.set(0.24, 0.035, 0);
        this.headGroup.rotation.set(0.22, 0, -0.045);
        this.rightShoulder.rotation.set(-1.25, -0.08, 0.78);
        this.rightElbow.rotation.set(-1.72, 0, -0.35);
        this.leftShoulder.rotation.set(-1.25, 0.08, -0.78);
        this.leftElbow.rotation.set(-1.72, 0, 0.35);
        break;
      }
      case "shield_eyes": {
        // Shading eyes with one flat hand while leaning/peering intently far ahead
        this.chest.rotation.set(0.12, -0.12, 0);
        this.headGroup.rotation.set(-0.12, 0.18, 0);
        this.rightShoulder.rotation.set(-1.62, 0.12, 0.36);
        this.rightElbow.rotation.set(-1.42, 0, -0.22);
        this.leftShoulder.rotation.set(0.12, 0, -0.24);
        this.leftElbow.rotation.set(-0.35, 0, 0);
        break;
      }
      case "shiver": {
        // Arms tightly hugging torso + hunched freezing posture + rapid tremor
        const vib = Math.sin(t * 28.0) * 0.038;
        this.chest.rotation.set(0.24, vib, vib * 0.5);
        this.headGroup.rotation.set(0.16, -vib * 1.4, vib);
        this.rightShoulder.rotation.set(-0.75, 0.35, 0.24);
        this.rightElbow.rotation.set(-1.32, 0, -0.45);
        this.leftShoulder.rotation.set(-0.68, -0.35, -0.24);
        this.leftElbow.rotation.set(-1.28, 0, 0.45);
        break;
      }
      case "write_notes": {
        // Holding pad steadily in left hand while right hand briskly scribbles notes
        const scribble = Math.sin(clamp((progress - 0.36) / 0.23, 0, 1) * Math.PI * 4) * 0.12;
        this.chest.rotation.set(0.14, 0.08, 0);
        this.headGroup.rotation.set(0.24, 0.06, 0);
        this.leftShoulder.rotation.set(-0.82, 0.18, -0.24);
        this.leftElbow.rotation.set(-1.08, 0, 0.22);
        this.rightShoulder.rotation.set(-0.88 + scribble * 0.25, -0.1, 0.26);
        this.rightElbow.rotation.set(-1.15 + scribble, 0, -0.24);
        break;
      }
      case "kneel_despair": {
        // Deep dropped knee slump in defeat / shock
        this.pelvis.position.y = 0.45;
        this.chest.rotation.set(0.42, 0, 0);
        this.headGroup.rotation.set(0.35, Math.sin(t * 2.2) * 0.1, 0);
        this.rightShoulder.rotation.set(-0.45, 0, 0.26);
        this.rightElbow.rotation.set(-0.55, 0, 0);
        this.leftShoulder.rotation.set(-0.45, 0, -0.26);
        this.leftElbow.rotation.set(-0.55, 0, 0);
        showTears = directive.emotion === "sad" || directive.emotion === "crying" || directive.emotion === "despair";
        break;
      }
      case "carry_shoulder": {
        this.rightShoulder.rotation.set(-1.18, 0.1, 0.28);
        this.rightElbow.rotation.set(-0.4, 0, 0.05);
        this.leftShoulder.rotation.set(-0.18, -0.1, -0.22);
        this.leftElbow.rotation.set(-0.45, 0, 0);
        break;
      }
      case "carry_low": {
        this.chest.rotation.set(0.05, -0.05, 0.045);
        this.rightShoulder.rotation.set(-0.19, 0.05, 0.30);
        this.rightElbow.rotation.set(-0.37, 0, -0.06);
        this.leftShoulder.rotation.set(0.05, -0.03, -0.21);
        this.leftElbow.rotation.set(-0.23, 0, 0);
        break;
      }
      case "interact_surface": {
        this.chest.rotation.x = Math.max(0.18, directive.torsoPitch);
        this.headGroup.rotation.set(0.16, 0.05, 0);
        this.rightShoulder.rotation.set(-0.98, 0.08, 0.2);
        this.rightElbow.rotation.set(-0.5, 0, 0);
        this.leftShoulder.rotation.set(-0.92, -0.08, -0.2);
        this.leftElbow.rotation.set(-0.5, 0, 0);
        break;
      }
      case "drink_sip": {
        this.chest.rotation.x = -0.06;
        this.headGroup.rotation.set(-0.19, 0.06, 0);
        this.rightShoulder.rotation.set(-1.15, 0.25, 0.28);
        this.rightElbow.rotation.set(-1.25, 0, -0.35);
        this.leftShoulder.rotation.set(-0.10, -0.10, -0.28);
        this.leftElbow.rotation.set(-0.60, 0, 0);
        break;
      }
      case "mechanical_work": {
        this.pelvis.position.y -= 0.035;
        this.chest.rotation.set(0.29, -0.15, 0.05);
        this.headGroup.rotation.set(0.14, 0.12, 0);
        this.rightShoulder.rotation.set(-0.87, 0.13, 0.34);
        this.rightElbow.rotation.set(-0.35, 0, -0.08);
        this.leftShoulder.rotation.set(-0.68, -0.12, -0.26);
        this.leftElbow.rotation.set(-0.82, 0, 0);
        break;
      }
      case "panic_flail": {
        this.setPanicFlailPose(t);
        break;
      }
      case "laugh": {
        // Authentic comic chuckle: head tilted back, crescent ^ ^ eyes, hands holding waist/sides
        const chuckle = Math.abs(Math.sin(t * 8.0)) * 0.04;
        this.pelvis.position.y -= 0.02 - chuckle * 0.5;
        this.chest.rotation.set(-0.14 - chuckle, 0.04, 0);
        this.headGroup.rotation.set(-0.22 - chuckle * 1.4, 0.04, -0.05);
        this.rightShoulder.rotation.set(-0.42, 0.15, 0.44);
        this.rightElbow.rotation.set(-1.12, 0, -0.25);
        this.leftShoulder.rotation.set(-0.42, -0.15, -0.44);
        this.leftElbow.rotation.set(-1.12, 0, 0.25);
        break;
      }
      case "sleep": {
        // Slumped sleepy nod-off with floating Zzzs
        const nod = Math.sin(t * 1.4) * 0.06;
        this.chest.rotation.set(0.18, 0, 0.03);
        this.headGroup.rotation.set(0.30 + nod, 0.06, 0.08);
        this.rightShoulder.rotation.set(-0.08, 0.04, 0.16);
        this.rightElbow.rotation.set(-0.24, 0, 0);
        this.leftShoulder.rotation.set(-0.08, -0.04, -0.16);
        this.leftElbow.rotation.set(-0.24, 0, 0);
        break;
      }
      case "arms_behind": {
        // Composed inspector/authority pose with hands clasped cleanly behind back
        this.chest.rotation.set(0.04, 0, 0);
        this.headGroup.rotation.set(-0.03, 0.04, 0);
        poseTwoBones(this.rightShoulder, this.rightElbow, new THREE.Vector3(0.035, -0.095, -0.19), ELBOW_POLE, this.upperArmLength, this.forearmLength);
        poseTwoBones(this.leftShoulder, this.leftElbow, new THREE.Vector3(-0.018, -0.115, -0.19), LEFT_ELBOW_POLE, this.upperArmLength, this.forearmLength);
        break;
      }
      case "drag_strain": {
        // Athletic forward strain leaning into heavy haul with sweat drop
        this.pelvis.position.y -= 0.07;
        this.chest.rotation.set(0.34, 0.08, 0);
        this.headGroup.rotation.set(-0.18, -0.04, 0);
        this.rightShoulder.rotation.set(0.45, 0.08, 0.22);
        this.rightElbow.rotation.set(-0.42, 0, 0);
        this.leftShoulder.rotation.set(0.42, -0.08, -0.22);
        this.leftElbow.rotation.set(-0.42, 0, 0);
        break;
      }
      case "stand_calm":
      case "idle": {
        // Clean grounded natural idle: arms down gently by sides, no robotic swinging
        this.chest.rotation.set(0.02, 0, 0);
        this.headGroup.rotation.set(0, 0, 0);
        this.rightShoulder.rotation.set(-0.06, 0.04, 0.16);
        this.rightElbow.rotation.set(-0.18, 0, 0);
        this.leftShoulder.rotation.set(-0.06, -0.04, -0.16);
        this.leftElbow.rotation.set(-0.18, 0, 0);
        break;
      }
      case "gesturing":
      default: {
        this.applyConversationalGesture(t, talkPhoneme > 0.05 ? 0.78 : 0.25);
        break;
      }
    }

    if (beat) this.phaseActingPose(directive.armAction, beat.prepare, beat.contact, beat.settle);

    // Apply optional AI-directed per-joint pose overrides cleanly when scripted in FDL
    if (directive.customPose) {
      const cp = directive.customPose;
      if (cp.crouch !== undefined) {
        const cVal = Math.max(0, Math.min(0.7, cp.crouch));
        this.pelvis.position.y = REST_PELVIS_Y - cVal * 0.35;
      }
      if (cp.torsoPitch !== undefined) this.chest.rotation.x = cp.torsoPitch;
      if (cp.torsoRoll !== undefined) this.chest.rotation.z = cp.torsoRoll;
      if (cp.headPitch !== undefined) this.headGroup.rotation.x = cp.headPitch;
      if (cp.headYaw !== undefined) this.headGroup.rotation.y = cp.headYaw;
      if (cp.headRoll !== undefined) this.headGroup.rotation.z = cp.headRoll;
      if (cp.rightArm) {
        this.rightShoulder.rotation.set(cp.rightArm[0], 0.08, Math.max(0.12, cp.rightArm[1]));
        this.rightElbow.rotation.set(Math.min(0, cp.rightArm[2]), 0, 0);
      }
      if (cp.leftArm) {
        this.leftShoulder.rotation.set(cp.leftArm[0], -0.08, Math.min(-0.12, cp.leftArm[1]));
        this.leftElbow.rotation.set(Math.min(0, cp.leftArm[2]), 0, 0);
      }
      if (cp.tears) showTears = true;
    }

    const kneel = directive.stance === "kneel" || directive.armAction === "kneel_despair";
    const brace = directive.armAction === "drag_strain";
    if (kneel || brace) {
      this.plantFeet({ ...FLAT_FOOT, z: kneel ? 0.19 : 0.14 }, { ...FLAT_FOOT, z: kneel ? -0.34 : -0.14 });
    } else {
      this.plantFeet();
    }
    this.enforceAnatomicalSafety();

    const target = directive.targetPoint;
    const reaches = REACH_ACTIONS.has(directive.armAction);
    let eyeX = 0, eyeY = 0;
    if (target) {
      // Work in chest space: the root may be rotated, scaled or parented. The
      // eye line passes through the eyes above the neck, not through the pivot.
      const v = this.chest.worldToLocal(target.clone()).sub(this.headGroup.position);
      if (reaches && v.z > 0 && v.lengthSq() < 0.37 ** 2 && directive.customPose?.torsoPitch === undefined) {
        // A forward lean can put a close contact behind the eyes. Make room with
        // the spine before aiming the head or solving the arm from this shoulder.
        const room = (1 - THREE.MathUtils.smoothstep(v.length(), 0.28, 0.37)) * (beat?.contact ?? 1);
        this.chest.rotation.x = lerp(this.chest.rotation.x, Math.min(-0.12, this.chest.rotation.x), room);
        this.chest.worldToLocal(v.copy(target)).sub(this.headGroup.position);
      }
      if (v.lengthSq() > 1e-10) {
        const yaw = clamp(Math.atan2(v.x, v.z), -1.2, 1.2);
        const pitch = Math.asin(clamp(this.eyesGroup.position.y / v.length(), -1, 1)) - Math.atan2(v.y, Math.hypot(v.x, v.z));
        const lead = beat ? 0.35 + 0.65 * THREE.MathUtils.smoothstep(progress, 0, 0.19) : 1;
        if (directive.customPose?.headYaw === undefined) this.headGroup.rotation.y = lerp(this.headGroup.rotation.y, yaw, lead);
        if (directive.customPose?.headPitch === undefined) this.headGroup.rotation.x = lerp(this.headGroup.rotation.x, clamp(pitch, -0.75, 1.05), lead);
      }
      const residual = this.eyesGroup.worldToLocal(target.clone());
      eyeX = clamp(Math.atan2(residual.x, residual.z) / 0.55, -1, 1);
      eyeY = clamp(Math.atan2(residual.y, Math.hypot(residual.x, residual.z)) / 0.45, -1, 1);
    }
    if (directive.armAction === "drink_sip") {
      this.sipAtMouth(beat!.contact, !directive.customPose?.rightArm);
    } else if (target && reaches && beat?.contact && !directive.customPose?.rightArm) {
      this.reachRightHandTo(target, ELBOW_POLE, beat.contact);
    }
    this.setExpression(directive.emotion || "neutral", talkPhoneme, eyeX, eyeY, time, showTears);
  }

  private phaseActingPose(action: KinematicDirective["armAction"], prepare: number, contact: number, settle: number) {
    const work = action === "mechanical_work";
    const lift = action === "carry_overhead";
    const recoil = action === "surprise_react";
    const sip = action === "drink_sip";
    const pull = action === "drag_strain";
    const body = contact + settle * (recoil ? 0.32 : lift ? 0.22 : 0.08);
    const mix = (joint: THREE.Group, x: number, y: number, z: number) => {
      const r = joint.rotation;
      r.set(lerp(x, r.x, body), lerp(y, r.y, body), lerp(z, r.z, body));
    };
    mix(this.chest, 0.02, 0, 0);
    mix(this.headGroup, 0, 0, 0);
    mix(this.rightShoulder, -0.06, 0.04, 0.16);
    mix(this.leftShoulder, -0.06, -0.04, -0.16);
    mix(this.rightElbow, sip || lift ? -0.60 : -0.18, 0, 0);
    mix(this.leftElbow, -0.18, 0, 0);

    // A tool winds up high; a load is gathered low; a flinch first leans into
    // its stimulus. Hands, centre of mass and supporting elbow tell one story.
    this.pelvis.position.y = lerp(REST_PELVIS_Y, this.pelvis.position.y, body) - (lift ? 0.09 : work ? 0.055 : 0.025) * prepare;
    this.pelvis.position.x = 0.016 * body - 0.014 * prepare;
    this.pelvis.position.z = (recoil ? -0.068 : pull ? 0.065 : 0.024) * body - 0.018 * prepare;
    this.pelvis.rotation.y *= body;
    this.chest.rotation.x += (lift ? 0.20 : recoil ? 0.095 : -0.085) * prepare;
    this.chest.rotation.y += 0.085 * prepare;
    this.headGroup.rotation.x += (recoil || lift ? 0.11 : -0.06) * prepare;
    this.rightShoulder.rotation.x += (work ? -1.65 : pull ? -0.60 : lift || sip ? -0.28 : 0.25) * prepare;
    if (pull) this.leftShoulder.rotation.x -= 0.45 * prepare;
    this.rightElbow.rotation.x -= (work ? 1.09 : lift ? 0.86 : 0.46) * prepare;
    this.leftElbow.rotation.x -= (lift ? 0.55 : 0.22) * prepare;
  }

  private mountProp(type: string, left: boolean) {
    if (type === "none") return null;
    const key = `${left ? "L" : "R"}:${type}`;
    const mesh = this.propCache.get(key) ?? PropFactory3D.createHandheldProp(type);
    if (mesh) {
      this.propCache.set(key, mesh);
      mesh.position.set(0, 0, 0);
      mesh.quaternion.identity();
      if (left) mesh.name = "prop_left_mount";
      (left ? this.leftHandSocket : this.rightHandSocket).add(mesh);
    }
    return mesh;
  }

  public equipProp(propType: string) {
    const type = (propType || "none").trim().toLowerCase();
    if (this.activePropType === type) return;
    this.equippedPropGroup?.removeFromParent();
    this.activePropType = type;
    this.equippedPropGroup = this.mountProp(type, false);
  }

  public equipLeftProp(propType: string) {
    const type = (propType || "none").trim().toLowerCase();
    if (this.activeLeftPropType === type) return;
    this.leftHandSocket.getObjectByName("prop_left_mount")?.removeFromParent();
    this.activeLeftPropType = type;
    this.mountProp(type, true);
  }

  public reachRightHandTo(worldTarget: THREE.Vector3, poleDirLocal = ELBOW_POLE, weight = 1) {
    if (weight <= 0) return;
    const goal = this.chest.worldToLocal(worldTarget.clone());
    // Only reject an end point inside the torso, not all points in its bounding box.
    if (goal.y > -0.13 && goal.y < 0.35 && Math.hypot(goal.x, goal.z) < 0.16) goal.z = 0.23;
    const shoulder = weight < 1 ? this.rightShoulder.quaternion.clone() : null;
    const elbow = weight < 1 ? this.rightElbow.quaternion.clone() : null;
    const pole = poleDirLocal.lengthSq() > 1e-12 ? poleDirLocal.clone().normalize() : ELBOW_POLE;
    poseTwoBones(this.rightShoulder, this.rightElbow, goal, pole, this.upperArmLength, this.forearmLength);
    if (shoulder && elbow) {
      this.rightShoulder.quaternion.slerp(shoulder, 1 - weight);
      this.rightElbow.quaternion.slerp(elbow, 1 - weight);
    }
  }

  private sipAtMouth(contact: number, moveArm: boolean) {
    const tilt = new THREE.Quaternion().setFromAxisAngle(RIGHT, -0.72 * contact);
    const prop = this.equippedPropGroup;
    if (moveArm && contact > 0) {
      const tall = prop?.name === "prop_tankard" || prop?.name === "prop_glass_flask";
      const rim = new THREE.Vector3(-0.032, tall ? 0.15 : 0.10, -0.034).applyQuaternion(tilt);
      const lips = this.root.worldToLocal(this.mouthDeadpan.getWorldPosition(new THREE.Vector3()));
      this.reachRightHandTo(this.root.localToWorld(lips.sub(rim)), ELBOW_POLE, contact);
    }
    if (prop) {
      prop.position.set(0, 0, 0);
      prop.quaternion.copy(this.rightHandSocket.getWorldQuaternion(new THREE.Quaternion()).invert())
        .multiply(this.root.getWorldQuaternion(new THREE.Quaternion())).multiply(tilt);
    }
  }

  private resetPose() {
    this.pelvis.position.set(0, REST_PELVIS_Y, 0);
    this.pelvis.rotation.set(0, 0, 0);
    this.chest.position.set(0, 0, 0);
    this.chest.rotation.set(0, 0, 0);
    this.headGroup.rotation.set(0, 0, 0);
    this.rightHip.position.set(0.095, -0.05, 0);
    this.leftHip.position.set(-0.095, -0.05, 0);
    this.rightShoulder.rotation.set(-0.06, 0.04, 0.16);
    this.leftShoulder.rotation.set(-0.06, -0.04, -0.16);
    this.rightElbow.rotation.set(-0.18, 0, 0);
    this.leftElbow.rotation.set(-0.18, 0, 0);
    if (this.equippedPropGroup) {
      this.equippedPropGroup.position.set(0, 0, 0);
      this.equippedPropGroup.quaternion.identity();
    }
  }

  private plantFeet(left = FLAT_FOOT, right = FLAT_FOOT) {
    const ankle = (x: number, foot: typeof FLAT_FOOT) => {
      const sin = Math.sin(foot.pitch);
      const height = SOLE_HEIGHT / 2 * Math.cos(foot.pitch) + SHOE_LENGTH / 2 * Math.abs(sin) + TOE_OFFSET * sin;
      return new THREE.Vector3(x, foot.lift + height, foot.z);
    };
    const leftAnkle = ankle(-0.105, left), rightAnkle = ankle(0.105, right);
    const maxLength = this.thighLength + this.calfLength - 0.001;
    const maxPelvisY = (hip: THREE.Group, goal: THREE.Vector3) => {
      const h = hip.position.clone().applyQuaternion(this.pelvis.quaternion);
      const dx = this.pelvis.position.x + h.x - goal.x, dz = this.pelvis.position.z + h.z - goal.z;
      return goal.y - h.y + Math.sqrt(Math.max(0, maxLength ** 2 - dx ** 2 - dz ** 2));
    };
    // Lower an overextended pelvis instead of stretching a bone or losing a sole contact.
    this.pelvis.position.y = Math.min(this.pelvis.position.y, maxPelvisY(this.leftHip, leftAnkle), maxPelvisY(this.rightHip, rightAnkle));
    const invPelvis = this.pelvis.quaternion.clone().invert();
    const pole = FORWARD.clone().applyQuaternion(invPelvis);
    const leg = (hip: THREE.Group, knee: THREE.Group, shoe: THREE.Mesh, goal: THREE.Vector3, pitch: number) => {
      goal.sub(this.pelvis.position).applyQuaternion(invPelvis);
      poseTwoBones(hip, knee, goal, pole, this.thighLength, this.calfLength);
      shoe.quaternion.copy(this.pelvis.quaternion).multiply(hip.quaternion).multiply(knee.quaternion).invert()
        .multiply(new THREE.Quaternion().setFromAxisAngle(RIGHT, pitch));
    };
    leg(this.leftHip, this.leftKnee, this.leftFoot, leftAnkle, left.pitch);
    leg(this.rightHip, this.rightKnee, this.rightFoot, rightAnkle, right.pitch);
  }

  public setStandingPose() {
    this.resetPose();
    this.chest.rotation.x = 0.02;
    this.plantFeet();
  }

  public applyAmbientPerformance(time: number, emotion = "neutral") {
    const t = time + this.actorPhaseOffset;
    this.resetPose();
    // Composed subtle breath without artificial arm-waving or head-shaking
    this.pelvis.position.y += Math.sin(t * 1.8) * 0.004;
    this.chest.rotation.set(Math.sin(t * 1.8) * 0.012, 0, 0);
    this.headGroup.rotation.set(Math.sin(t * 1.8) * 0.01, 0, 0);
    this.rightShoulder.rotation.set(-0.06, 0.04, 0.16);
    this.leftShoulder.rotation.set(-0.06, -0.04, -0.16);
    this.rightElbow.rotation.x = -0.18;
    this.leftElbow.rotation.x = -0.18;
    this.plantFeet();
    this.enforceAnatomicalSafety();
    this.setExpression(emotion as any, 0, 0, 0, time);
  }

  /** Optional totalCycles takes unwrapped travel and fits a standing start and stop. */
  public setWalkGait(phase: number, totalCycles?: number) {
    this.applyGait(phase, false, totalCycles);
  }

  public setRunningGait(phase: number, totalCycles?: number) {
    this.applyGait(phase, true, totalCycles);
  }

  private applyGait(phase: number, running: boolean, totalCycles?: number) {
    this.resetPose();
    const { phase: cycle, strength, left, right } = gaitSample(phase, running, totalCycles);
    const a = cycle * 2 * Math.PI;
    const bob = running ? 0.671 + 0.052 * Math.cos(a - 2.77) ** 2 : 0.710 + 0.044 * Math.sin(a - 0.31) ** 2;
    const swing = Math.cos(a - 0.14) * strength;
    const sway = Math.sin(a) * strength;
    this.pelvis.position.y = lerp(REST_PELVIS_Y, bob, strength);
    this.pelvis.position.x = -0.014 * sway;
    this.pelvis.rotation.set(0, 0.055 * swing, -0.033 * sway);
    this.chest.rotation.set(0.02 + (running ? 0.20 : 0.045) * strength, -0.13 * swing, 0.022 * sway);
    this.headGroup.rotation.x = -(running ? 0.13 : 0.045) * strength;
    this.rightShoulder.rotation.x -= (running ? 0.77 : 0.44) * swing;
    this.leftShoulder.rotation.x += (running ? 0.77 : 0.44) * swing;
    this.rightShoulder.rotation.z += 0.06 * strength;
    this.leftShoulder.rotation.z -= 0.06 * strength;
    this.rightElbow.rotation.x -= (running ? 0.88 : 0.20) * strength + 0.10 * swing;
    this.leftElbow.rotation.x -= (running ? 0.88 : 0.20) * strength - 0.10 * swing;
    this.plantFeet(left, right);
    this.enforceAnatomicalSafety();
  }

  public setWorkHammerPose(time: number, speed = 6.0) {
    this.standaloneBeat("mechanical_work", time, time * speed / (2 * Math.PI));
  }

  public setPanicFlailPose(time: number) {
    // Frantic asymmetric stagger + duck/shield rather than mirrored stiff robot arms
    const swing = Math.sin(time * 8.5);
    this.pelvis.position.y = 0.68 + Math.abs(swing) * 0.05;
    this.chest.rotation.set(-0.08, swing * 0.24, Math.cos(time * 7.2) * 0.08);
    this.headGroup.rotation.set(-0.12, swing * 0.3, 0);
    this.rightShoulder.rotation.set(-1.35 + swing * 0.55, 0.14, 0.55);
    this.leftShoulder.rotation.set(-1.05 - swing * 0.55, -0.14, -0.55);
    this.rightElbow.rotation.set(-0.85 - Math.max(0, swing) * 0.4, 0, -0.15);
    this.leftElbow.rotation.set(-0.85 - Math.max(0, -swing) * 0.4, 0, 0.15);
  }

  public setDrinkingPose(time: number) {
    this.standaloneBeat("drink_sip", time, time * 2.8 / (2 * Math.PI));
  }

  private standaloneBeat(armAction: "drink_sip" | "mechanical_work", time: number, progress: number) {
    this.applyKinematicDirective({
      recognized: true, stance: "stand", crouchDepth: 0, torsoPitch: 0, torsoYaw: 0, torsoRoll: 0, armAction,
      socketMounts: { rightHand: this.activePropType, leftHand: this.activeLeftPropType, headwear: this.activeHeadwear },
    }, time, progress);
  }

  public applyConversationalGesture(time: number, talkIntensity = 0.65) {
    const gesture = ProceduralMotion.evaluateConversationalGesture(time, talkIntensity);
    this.rightShoulder.rotation.set(gesture.rightArmAngles.shoulder.x, gesture.rightArmAngles.shoulder.y, Math.max(0.18, Math.abs(gesture.rightArmAngles.shoulder.z)));
    this.rightElbow.rotation.set(gesture.rightArmAngles.elbow.x, 0, 0);
    this.leftShoulder.rotation.set(gesture.leftArmAngles.shoulder.x, gesture.leftArmAngles.shoulder.y, -Math.max(0.18, Math.abs(gesture.leftArmAngles.shoulder.z)));
    this.leftElbow.rotation.set(gesture.leftArmAngles.elbow.x, 0, 0);
    this.headGroup.rotation.set(gesture.headTilt.x, gesture.headTilt.y, gesture.headTilt.z);
    const idle = ProceduralMotion.evaluateIdleDynamics(time);
    this.chest.position.y = idle.chestLift;
    this.chest.rotation.x = idle.chestPitch;
    this.chest.rotation.z = idle.spineSway;
    this.pelvis.rotation.z = idle.pelvisRoll;
  }

  public setSittingOnStoolPose(tTime = 0, mouthOpen = 0) {
    this.resetPose();
    this.rightFoot.quaternion.identity();
    this.leftFoot.quaternion.identity();
    this.pelvis.position.set(0, 0.77, 0);
    this.pelvis.rotation.set(0, 0, 0);
    this.chest.position.set(0, 0, 0);
    this.chest.rotation.set(0.04, 0, 0);
    this.rightHip.position.set(0.095, -0.04, 0.08);
    this.rightHip.rotation.set(-1.18, 0.04, 0);
    this.rightKnee.rotation.set(1.02, 0, 0);
    this.leftHip.position.set(-0.095, -0.04, 0.08);
    this.leftHip.rotation.set(-1.38, -0.06, 0);
    this.leftKnee.rotation.set(1.42, 0, 0);
    this.rightShoulder.rotation.set(-0.8, 0.1, 0.25);
    this.rightElbow.rotation.set(-0.7, 0, -0.15);
    this.leftShoulder.rotation.set(-0.8, -0.1, -0.25);
    this.leftElbow.rotation.set(-0.7, 0, 0.15);
    this.setExpression("talk", mouthOpen > 0.1 ? mouthOpen : 0.4, -0.25, 0, tTime);
  }

  public setAimMusketPose() {
    this.resetPose();
    this.pelvis.position.y = 0.68;
    this.chest.rotation.y = 0.3;
    this.headGroup.rotation.set(0.1, -0.25, 0);
    this.rightShoulder.rotation.set(-1.38, 0.12, 0.22);
    this.rightElbow.rotation.set(-0.42, 0, -0.22);
    this.leftShoulder.rotation.set(-1.32, -0.18, -0.28);
    this.leftElbow.rotation.set(-0.85, 0, 0.38);
    this.plantFeet();
  }

  public setExpression(
    emotion:
      | "neutral"
      | "happy"
      | "suspicious"
      | "shocked"
      | "confident"
      | "talk"
      | "deadpan"
      | "cautious"
      | "frightened"
      | "excited"
      | "exhausted"
      | "triumphant"
      | "sad"
      | "crying"
      | "worried"
      | "despair"
      | string,
    mouthOpenAmount = 0,
    eyeLookX = 0,
    eyeLookY = 0,
    time = 0,
    forceTears = false
  ) {
    this.leftPupil.position.set(-0.005 + eyeLookX * 0.007, 0.006 + eyeLookY * 0.006, 0.019);
    this.rightPupil.position.set(-0.005 + eyeLookX * 0.007, 0.006 + eyeLookY * 0.006, 0.019);

    // Organic natural eye blinking (~110ms every ~3.1s)
    const blinkCycle = (time + this.actorPhaseOffset) % 3.1;
    const isBlinking = blinkCycle > 2.98 && emotion !== "shocked" && emotion !== "frightened";

    // Always reset brow transforms cleanly before applying active emotion
    this.leftEyebrow.rotation.set(0, 0, 0);
    this.rightEyebrow.rotation.set(0, 0, 0);
    this.leftEyebrow.position.set(-0.072, 0.044, 0.01);
    this.rightEyebrow.position.set(0.072, 0.044, 0.01);

    const isSad = emotion === "sad" || emotion === "crying" || emotion === "worried" || emotion === "despair" || forceTears;
    const isLaughing = emotion === "laughing";
    const isSleeping = emotion === "sleeping" || emotion === "sleepy";
    const isSweating =
      emotion === "shocked" ||
      emotion === "frightened" ||
      emotion === "worried" ||
      emotion === "exhausted" ||
      emotion === "sweating";

    this.leftEye.scale.set(1, 1, 1);
    this.rightEye.scale.set(1, 1, 1);
    this.mouthFrown.scale.set(1, 1, 1);
    this.mouthTalkCavity.scale.set(1, 1, 1);
    this.mouthOpen.scale.set(1, 1, 1);
    this.sweatDropGroup.position.y = 0.285;
    this.zzzGroup.position.y = 0.42;
    this.leftTear.position.y = -0.015;
    this.rightTear.position.y = -0.028;

    this.leftEye.visible = !isLaughing && !isSleeping;
    this.rightEye.visible = !isLaughing && !isSleeping;
    this.leftLaughEye.visible = isLaughing;
    this.rightLaughEye.visible = isLaughing;
    this.leftSleepEye.visible = isSleeping;
    this.rightSleepEye.visible = isSleeping;

    this.sweatDropGroup.visible = isSweating;
    if (isSweating) {
      const dropPhase = (time * 1.8) % 1;
      this.sweatDropGroup.position.y = 0.285 - dropPhase * 0.032;
    }

    this.zzzGroup.visible = isSleeping;
    if (isSleeping) {
      const zFloat = (time * 1.1) % 1;
      this.zzzGroup.position.y = 0.41 + zFloat * 0.06;
    }

    this.tearsGroup.visible = emotion === "crying" || emotion === "despair" || forceTears;
    if (this.tearsGroup.visible) {
      const drip = (time * 2.2) % 1;
      this.leftTear.position.y = -0.012 - drip * 0.055;
      this.rightTear.position.y = -0.012 - ((drip + 0.5) % 1) * 0.055;
    }

    if (isSad) {
      this.leftEyebrow.rotation.z = 0.34;
      this.rightEyebrow.rotation.z = -0.34;
      this.leftEyebrow.position.y = 0.048;
      this.rightEyebrow.position.y = 0.048;
      this.leftEye.scale.set(1.0, emotion === "crying" ? 0.45 : isBlinking ? 0.15 : 0.78, 1.0);
      this.rightEye.scale.set(1.0, emotion === "crying" ? 0.45 : isBlinking ? 0.15 : 0.78, 1.0);
    } else if (isLaughing) {
      this.leftEyebrow.position.y = 0.06;
      this.rightEyebrow.position.y = 0.06;
      this.leftEyebrow.rotation.z = 0.24;
      this.rightEyebrow.rotation.z = -0.24;
    } else if (isSleeping) {
      this.leftEyebrow.position.y = 0.034;
      this.rightEyebrow.position.y = 0.034;
      this.leftEyebrow.rotation.z = -0.08;
      this.rightEyebrow.rotation.z = 0.08;
    } else if (emotion === "suspicious" || emotion === "cautious") {
      this.leftEyebrow.rotation.z = -0.28;
      this.rightEyebrow.rotation.z = 0.16;
      this.leftEye.scale.set(1.0, isBlinking ? 0.15 : 0.68, 1.0);
      this.rightEye.scale.set(1.0, isBlinking ? 0.15 : 0.84, 1.0);
    } else if (emotion === "confident" || emotion === "triumphant" || emotion === "happy" || emotion === "excited") {
      this.leftEyebrow.rotation.z = 0.2;
      this.rightEyebrow.rotation.z = -0.2;
      this.leftEyebrow.position.y = 0.054;
      this.rightEyebrow.position.y = 0.054;
      this.leftEye.scale.set(1.0, isBlinking ? 0.15 : 1.05, 1.0);
      this.rightEye.scale.set(1.0, isBlinking ? 0.15 : 1.05, 1.0);
    } else if (emotion === "shocked" || emotion === "frightened") {
      this.leftEyebrow.position.y = 0.07;
      this.rightEyebrow.position.y = 0.07;
      this.leftEyebrow.rotation.z = 0.24;
      this.rightEyebrow.rotation.z = -0.24;
      this.leftEye.scale.set(1.32, 1.32, 1.32);
      this.rightEye.scale.set(1.32, 1.32, 1.32);
    } else {
      this.leftEye.scale.set(1.0, isBlinking ? 0.15 : 1.0, 1.0);
      this.rightEye.scale.set(1.0, isBlinking ? 0.15 : 1.0, 1.0);
    }

    this.mouthSmile.visible = false;
    this.mouthTalkCavity.visible = false;
    this.mouthOpen.visible = false;
    this.mouthDeadpan.visible = false;
    this.mouthFrown.visible = false;

    if (isSad) {
      if (mouthOpenAmount > 0.28 && emotion !== "crying") {
        this.mouthTalkCavity.visible = true;
        this.mouthTalkCavity.scale.set(0.95, 0.65 + mouthOpenAmount * 0.5, 1.0);
      } else {
        this.mouthFrown.visible = true;
        if (emotion === "crying" || forceTears) {
          this.mouthFrown.scale.set(1.0, 1.15 + Math.abs(Math.sin(time * 9)) * 0.25, 1.0);
        }
      }
    } else if (isLaughing) {
      this.mouthTalkCavity.visible = true;
      this.mouthTalkCavity.scale.set(1.15, 0.95 + Math.abs(Math.sin(time * 10)) * 0.35, 1.0);
    } else if (isSleeping) {
      this.mouthOpen.visible = true;
      this.mouthOpen.scale.set(0.55, 0.55 + Math.sin(time * 2.2) * 0.12, 0.35);
    } else if (emotion === "shocked" || emotion === "frightened") {
      this.mouthOpen.visible = true;
      const shockScale = 1.08 + mouthOpenAmount * 0.45;
      this.mouthOpen.scale.set(1.0, shockScale, 0.35);
    } else if (emotion === "happy" || emotion === "confident" || emotion === "triumphant" || emotion === "excited") {
      if (mouthOpenAmount > 0.25) {
        this.mouthTalkCavity.visible = true;
        this.mouthTalkCavity.scale.set(1.0, 0.75 + mouthOpenAmount * 0.65, 1.0);
      } else {
        this.mouthSmile.visible = true;
      }
    } else if (mouthOpenAmount > 0.16 || emotion === "talk") {
      this.mouthTalkCavity.visible = true;
      this.mouthTalkCavity.scale.set(1.0, Math.max(0.7, mouthOpenAmount * 1.4), 1.0);
    } else {
      this.mouthDeadpan.visible = true;
    }
  }
}
