import * as THREE from "three";
import { CharacterDef } from "../fdl";
import { evaluateMotion, JointAngles } from "../math/motion";
import type { ActorSample } from "../director/ActorPerformance";
import { actingBeat } from "../math/rig-motion";
import { poseTwoBones } from "../math/kinematics";

const U = 0.0625; // 1/16 meter scale
const ELBOW_POLE = new THREE.Vector3(-0.85, -0.45, -0.18).normalize();
const CONTACT_ACTIONS = new Set(["point_target", "reach_inspect", "inspect_standing", "interact_surface", "mechanical_work", "drag_strain", "write_notes"]);

/**
 * Universal Parametric 3D Character Rig
 * Renders on CPU with zero draw-call lag & executes procedural mathematical motion
 */
export class UniversalRig {
  public id: string;
  public root: THREE.Group;

  // Skeletal Hierarchy
  public pelvis: THREE.Group;
  public chest: THREE.Group;
  public head: THREE.Group;
  public eyesMesh: THREE.Mesh;

  public rightShoulder: THREE.Group;
  public rightElbow: THREE.Group;
  public leftShoulder: THREE.Group;
  public leftElbow: THREE.Group;

  public rightHip: THREE.Group;
  public rightKnee: THREE.Group;
  public leftHip: THREE.Group;
  public leftKnee: THREE.Group;

  // Equipment Socket
  public itemSocket: THREE.Group;
  public pickaxe: THREE.Group;
  public sword: THREE.Group;
  public torch: THREE.Group;
  public gem: THREE.Mesh;

  private skinMat: THREE.MeshLambertMaterial;
  private shirtMat: THREE.MeshLambertMaterial;
  private pantsMat: THREE.MeshLambertMaterial;

  constructor(def: CharacterDef) {
    this.id = def.id;
    this.root = new THREE.Group();
    this.root.position.set(...def.initialPosition);
    this.root.scale.setScalar(def.scale ?? 1);
    if (def.initialRotationY) {
      this.root.rotation.y = def.initialRotationY;
    }

    // 1. Materials
    this.skinMat = new THREE.MeshLambertMaterial({ color: def.colors.skin });
    this.shirtMat = new THREE.MeshLambertMaterial({ color: def.colors.shirt });
    this.pantsMat = new THREE.MeshLambertMaterial({ color: def.colors.pants });
    const hairMat = new THREE.MeshLambertMaterial({ color: def.colors.hair ?? "#3d2314" });
    const eyeMat = new THREE.MeshBasicMaterial({ color: "#111827" });

    // 2. Pelvis / Hips (y = 12 * U)
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 12 * U, 0);
    this.root.add(this.pelvis);

    const pelvisGeo = new THREE.BoxGeometry(8 * U, 4 * U, 4 * U);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, this.pantsMat);
    pelvisMesh.position.set(0, 2 * U, 0);
    this.pelvis.add(pelvisMesh);

    // 3. Chest (y = 4 * U above pelvis)
    this.chest = new THREE.Group();
    this.chest.position.set(0, 4 * U, 0);
    this.pelvis.add(this.chest);

    const chestGeo = new THREE.BoxGeometry(8 * U, 8 * U, 4 * U);
    const chestMesh = new THREE.Mesh(chestGeo, this.shirtMat);
    chestMesh.position.set(0, 4 * U, 0);
    this.chest.add(chestMesh);

    // 4. Head & Neck (y = 8 * U above chest)
    this.head = new THREE.Group();
    this.head.position.set(0, 8 * U, 0);
    this.chest.add(this.head);

    const headGeo = new THREE.BoxGeometry(8 * U, 8 * U, 8 * U);
    const headMesh = new THREE.Mesh(headGeo, this.skinMat);
    headMesh.position.set(0, 4 * U, 0);
    this.head.add(headMesh);

    // Hair Cap
    const hairGeo = new THREE.BoxGeometry(8.4 * U, 3 * U, 8.4 * U);
    const hairMesh = new THREE.Mesh(hairGeo, hairMat);
    hairMesh.position.set(0, 6.8 * U, 0);
    this.head.add(hairMesh);

    // Expressive Eyes (can widen or squint)
    const eyesGeo = new THREE.BoxGeometry(4.8 * U, 1.2 * U, 0.1 * U);
    this.eyesMesh = new THREE.Mesh(eyesGeo, eyeMat);
    this.eyesMesh.position.set(0, 4.2 * U, 4.05 * U);
    this.head.add(this.eyesMesh);

    // 5. Bendable Right Arm (Shoulder -> Forearm -> Socket)
    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(-6 * U, 6 * U, 0);
    this.chest.add(this.rightShoulder);

    const armGeo = new THREE.BoxGeometry(4 * U, 6 * U, 4 * U);
    const rUpperArm = new THREE.Mesh(armGeo, this.shirtMat);
    rUpperArm.position.set(0, -3 * U, 0);
    this.rightShoulder.add(rUpperArm);

    this.rightElbow = new THREE.Group();
    this.rightElbow.position.set(0, -6 * U, 0);
    this.rightShoulder.add(this.rightElbow);

    const rForearm = new THREE.Mesh(armGeo, this.skinMat);
    rForearm.position.set(0, -3 * U, 0);
    this.rightElbow.add(rForearm);

    // Item Socket
    this.itemSocket = new THREE.Group();
    this.itemSocket.position.set(0, -5 * U, 2 * U);
    this.rightElbow.add(this.itemSocket);

    // Tools & Weapons
    this.pickaxe = this.createPickaxeMesh();
    this.itemSocket.add(this.pickaxe);

    this.sword = this.createSwordMesh();
    this.itemSocket.add(this.sword);

    this.torch = this.createTorchMesh();
    this.itemSocket.add(this.torch);

    const gemGeo = new THREE.OctahedronGeometry(2.5 * U);
    const gemMat = new THREE.MeshLambertMaterial({ color: "#22D3EE", emissive: "#0891B2" });
    this.gem = new THREE.Mesh(gemGeo, gemMat);
    this.gem.visible = false;
    this.itemSocket.add(this.gem);

    // 6. Bendable Left Arm
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(6 * U, 6 * U, 0);
    this.chest.add(this.leftShoulder);

    const lUpperArm = new THREE.Mesh(armGeo, this.shirtMat);
    lUpperArm.position.set(0, -3 * U, 0);
    this.leftShoulder.add(lUpperArm);

    this.leftElbow = new THREE.Group();
    this.leftElbow.position.set(0, -6 * U, 0);
    this.leftShoulder.add(this.leftElbow);

    const lForearm = new THREE.Mesh(armGeo, this.skinMat);
    lForearm.position.set(0, -3 * U, 0);
    this.leftElbow.add(lForearm);

    // 7. Bendable Right Leg (Thigh -> Calf)
    this.rightHip = new THREE.Group();
    this.rightHip.position.set(-2 * U, 0, 0);
    this.pelvis.add(this.rightHip);

    const legGeo = new THREE.BoxGeometry(4 * U, 6 * U, 4 * U);
    const rThigh = new THREE.Mesh(legGeo, this.pantsMat);
    rThigh.position.set(0, -3 * U, 0);
    this.rightHip.add(rThigh);

    this.rightKnee = new THREE.Group();
    this.rightKnee.position.set(0, -6 * U, 0);
    this.rightHip.add(this.rightKnee);

    const rCalf = new THREE.Mesh(legGeo, this.pantsMat);
    rCalf.position.set(0, -3 * U, 0);
    this.rightKnee.add(rCalf);

    // 8. Bendable Left Leg
    this.leftHip = new THREE.Group();
    this.leftHip.position.set(2 * U, 0, 0);
    this.pelvis.add(this.leftHip);

    const lThigh = new THREE.Mesh(legGeo, this.pantsMat);
    lThigh.position.set(0, -3 * U, 0);
    this.leftHip.add(lThigh);

    this.leftKnee = new THREE.Group();
    this.leftKnee.position.set(0, -6 * U, 0);
    this.leftHip.add(this.leftKnee);

    const lCalf = new THREE.Mesh(legGeo, this.pantsMat);
    lCalf.position.set(0, -3 * U, 0);
    this.leftKnee.add(lCalf);
  }

  private createPickaxeMesh(): THREE.Group {
    const g = new THREE.Group();
    const handleGeo = new THREE.CylinderGeometry(0.5 * U, 0.5 * U, 14 * U);
    const handleMat = new THREE.MeshLambertMaterial({ color: "#78350F" });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.rotation.x = Math.PI / 4;
    g.add(handle);

    const headGeo = new THREE.BoxGeometry(10 * U, 2 * U, 1.5 * U);
    const headMat = new THREE.MeshLambertMaterial({ color: "#38BDF8" });
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, 5 * U, 5 * U);
    head.rotation.x = Math.PI / 4;
    g.add(head);

    g.visible = false;
    return g;
  }

  private createSwordMesh(): THREE.Group {
    const g = new THREE.Group();
    const bladeGeo = new THREE.BoxGeometry(2 * U, 16 * U, 0.6 * U);
    const bladeMat = new THREE.MeshLambertMaterial({ color: "#22D3EE" });
    const blade = new THREE.Mesh(bladeGeo, bladeMat);
    blade.position.set(0, 8 * U, 0);
    blade.rotation.x = Math.PI / 4;
    g.add(blade);

    g.visible = false;
    return g;
  }

  private createTorchMesh(): THREE.Group {
    const g = new THREE.Group();
    const postGeo = new THREE.BoxGeometry(1.2 * U, 8 * U, 1.2 * U);
    const postMat = new THREE.MeshLambertMaterial({ color: "#78350F" });
    const post = new THREE.Mesh(postGeo, postMat);
    g.add(post);

    const flameGeo = new THREE.BoxGeometry(1.6 * U, 2.5 * U, 1.6 * U);
    const flameMat = new THREE.MeshBasicMaterial({ color: "#FBBF24" });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(0, 4.5 * U, 0);
    g.add(flame);

    g.visible = false;
    return g;
  }

  public setEquipped(item?: string) {
    this.pickaxe.visible = item === "pickaxe";
    this.sword.visible = item === "sword";
    this.torch.visible = item === "torch";
    this.gem.visible = item === "gem";
  }

  /**
   * Apply calculated joint angles to Three.js transforms
   */
  public applyPose(angles: JointAngles) {
    this.pelvis.position.y = 12 * U + angles.pelvisY;
    this.pelvis.rotation.y = angles.pelvisRotY;

    this.chest.rotation.x = angles.chestRotX;
    this.chest.rotation.y = angles.chestRotY;

    this.head.rotation.x = angles.headPitch;
    this.head.rotation.y = angles.headYaw;

    // Eye expression scaling (widen on fear)
    const eyeScaleY = 1.0 + angles.eyeWiden * 1.6;
    this.eyesMesh.scale.set(1.0, eyeScaleY, 1.0);

    // Arms
    this.rightShoulder.rotation.x = angles.rightShoulderPitch;
    this.rightShoulder.rotation.z = angles.rightShoulderRoll;
    this.rightShoulder.rotation.y = angles.rightShoulderYaw;
    this.rightElbow.rotation.set(angles.rightElbowBend, 0, 0);

    this.leftShoulder.rotation.x = angles.leftShoulderPitch;
    this.leftShoulder.rotation.z = angles.leftShoulderRoll;
    this.leftShoulder.rotation.y = angles.leftShoulderYaw;
    this.leftElbow.rotation.x = angles.leftElbowBend;

    // Legs
    this.rightHip.rotation.x = angles.rightHipPitch;
    this.rightHip.rotation.z = angles.rightHipRoll;
    this.rightKnee.rotation.x = angles.rightKneeBend;

    this.leftHip.rotation.x = angles.leftHipPitch;
    this.leftHip.rotation.z = angles.leftHipRoll;
    this.leftKnee.rotation.x = angles.leftKneeBend;
  }

  public perform({ beat, directive, progress, elapsed, phase }: ActorSample) {
    const kind = directive.armAction, run = directive.locomotion === "run";
    const action = beat.cycles ? run ? "sprint" : "walk" : kind === "stand_calm" ? "stand_calm" : beat.action;
    const keys = actingBeat(kind, progress);
    const t = beat.cycles ? phase * 2 * Math.PI / (run ? 11.5 : 6.2) : keys ? 0 : elapsed * beat.speed;
    const angles = evaluateMotion(action, t, 1, directive.emotion);
    if (keys) {
      const { prepare, contact } = keys;
      const overhead = kind === "carry_overhead" || kind === "celebrate_pump";
      const flinch = kind === "surprise_react", sip = kind === "drink_sip";
      angles.rightShoulderPitch = 0.2 * prepare - (overhead ? 2.6 : kind === "drag_strain" ? -0.4 : 1.05) * contact;
      angles.rightElbowBend = -0.12 - (sip || flinch || kind === "facepalm" ? 1.4 : 0.38) * contact;
      angles.leftShoulderPitch = -(flinch ? 0.95 : 0.32) * contact;
      angles.leftElbowBend = -(flinch ? 1.1 : 0.25) * contact;
      angles.chestRotX = (flinch ? -0.22 : directive.torsoPitch) * contact - 0.05 * prepare;
      angles.eyeWiden = flinch ? contact : 0;
    } else if (kind === "gesturing") {
      const lift = Math.sin(progress * Math.PI) ** 2;
      angles.rightShoulderPitch = -0.62 * lift;
      angles.rightElbowBend = -0.85 * lift;
    }
    this.applyPose(angles);
    const cp = directive.customPose;
    this.chest.rotation.z = cp?.torsoRoll ?? 0;
    this.head.rotation.z = cp?.headRoll ?? 0;
    if (cp?.torsoPitch !== undefined) this.chest.rotation.x = cp.torsoPitch;
    if (cp?.rightArm) { this.rightShoulder.rotation.set(cp.rightArm[0], 0, cp.rightArm[1]); this.rightElbow.rotation.x = cp.rightArm[2]; }
    if (cp?.leftArm) { this.leftShoulder.rotation.set(cp.leftArm[0], 0, cp.leftArm[1]); this.leftElbow.rotation.x = cp.leftArm[2]; }
    this.setEquipped(directive.socketMounts?.rightHand);
    if (directive.targetPoint) {
      const point = this.chest.worldToLocal(directive.targetPoint.clone());
      if (keys?.contact && CONTACT_ACTIONS.has(kind) && !cp?.rightArm) {
        const palm = this.chest.worldToLocal(this.itemSocket.getWorldPosition(new THREE.Vector3()));
        poseTwoBones(this.rightShoulder, this.rightElbow, palm.lerp(point, keys.contact), ELBOW_POLE,
          6 * U, this.itemSocket.position.length(), this.itemSocket.position.clone().normalize());
      }
      const dir = point.sub(this.head.position);
      this.head.rotation.y = THREE.MathUtils.clamp(Math.atan2(dir.x, dir.z), -1.3, 1.3);
      this.head.rotation.x = THREE.MathUtils.clamp(-Math.atan2(dir.y - this.eyesMesh.position.y, Math.hypot(dir.x, dir.z)), -0.8, 0.8);
    }
    if (cp?.headPitch !== undefined) this.head.rotation.x = cp.headPitch;
    if (cp?.headYaw !== undefined) this.head.rotation.y = cp.headYaw;
  }
}
