import * as THREE from "three";
import {
  getSteveFaceTexture,
  getSteveShirtTexture,
  getStevePantsTexture,
  getSteveArmTexture,
  getDiamondSwordTexture,
  getDiamondPickaxeTexture,
} from "./textures";
import { lerp, easeInOutQuad, easeOutCubic } from "./easings";

const S = 0.0625; // Minecraft 1/16 meter scale

/**
 * Mine-imator + GeckoLib Bendable Steve Rig
 * Features:
 * - 2-Segment Bendable Arms (Shoulder + Elbow)
 * - 2-Segment Bendable Legs (Hip + Knee)
 * - Flexible Chest / Spine Pivot
 * - Dynamic Item Sockets (Diamond Pickaxe, Diamond Sword, Diamond Gem)
 * - GeckoLib Multi-Track State Machine
 */
export class SteveRig {
  public root: THREE.Group;

  // Body Bone Hierarchy
  public pelvis: THREE.Group;
  public chest: THREE.Group;
  public head: THREE.Group;

  // Left & Right Arm Chains (Upper Arm -> Forearm -> Hand Item Socket)
  public rightShoulder: THREE.Group;
  public rightElbow: THREE.Group;
  public leftShoulder: THREE.Group;
  public leftElbow: THREE.Group;

  // Left & Right Leg Chains (Hip -> Knee)
  public rightHip: THREE.Group;
  public rightKnee: THREE.Group;
  public leftHip: THREE.Group;
  public leftKnee: THREE.Group;

  // Equipment Meshes
  public sword: THREE.Mesh;
  public pickaxe: THREE.Mesh;
  public diamondGem: THREE.Mesh;
  public itemSocket: THREE.Group;

  constructor() {
    this.root = new THREE.Group();

    // 1. Textures & Materials
    const faceTex = getSteveFaceTexture();
    const shirtTex = getSteveShirtTexture();
    const pantsTex = getStevePantsTexture();
    const armTex = getSteveArmTexture();

    const hairMat = new THREE.MeshLambertMaterial({ color: 0x462b1a });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xc89578 });
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x00aaaa });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x2d348b });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x4b4b4b });

    const headMats = [
      hairMat, hairMat, hairMat, hairMat,
      new THREE.MeshLambertMaterial({ map: faceTex }),
      hairMat,
    ];

    const chestMats = [
      shirtMat, shirtMat, shirtMat, shirtMat,
      new THREE.MeshLambertMaterial({ map: shirtTex }),
      shirtMat,
    ];

    const armMats = [
      new THREE.MeshLambertMaterial({ map: armTex }),
      new THREE.MeshLambertMaterial({ map: armTex }),
      shirtMat,
      skinMat,
      new THREE.MeshLambertMaterial({ map: armTex }),
      new THREE.MeshLambertMaterial({ map: armTex }),
    ];

    const pantsCubeMats = [
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      pantsMat,
      shoeMat,
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      new THREE.MeshLambertMaterial({ map: pantsTex }),
    ];

    // 2. Pelvis / Hips (y = 12*S)
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 12 * S, 0);
    this.root.add(this.pelvis);

    const pelvisGeo = new THREE.BoxGeometry(8 * S, 4 * S, 4 * S);
    const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsCubeMats);
    pelvisMesh.position.set(0, 2 * S, 0);
    this.pelvis.add(pelvisMesh);

    // 3. Chest / Spine (y = 4*S above pelvis)
    this.chest = new THREE.Group();
    this.chest.position.set(0, 4 * S, 0);
    this.pelvis.add(this.chest);

    const chestGeo = new THREE.BoxGeometry(8 * S, 8 * S, 4 * S);
    const chestMesh = new THREE.Mesh(chestGeo, chestMats);
    chestMesh.position.set(0, 4 * S, 0);
    this.chest.add(chestMesh);

    // 4. Head & Neck Pivot (y = 8*S above chest)
    this.head = new THREE.Group();
    this.head.position.set(0, 8 * S, 0);
    this.chest.add(this.head);

    const headGeo = new THREE.BoxGeometry(8 * S, 8 * S, 8 * S);
    const headMesh = new THREE.Mesh(headGeo, headMats);
    headMesh.position.set(0, 4 * S, 0);
    this.head.add(headMesh);

    // 3D 3D Hair Extrusion / Hat Layer (Classic Minecraft 2nd layer)
    const hairBrimGeo = new THREE.BoxGeometry(8.5 * S, 2.5 * S, 8.5 * S);
    const hairBrimMesh = new THREE.Mesh(hairBrimGeo, hairMat);
    hairBrimMesh.position.set(0, 7.2 * S, 0);
    this.head.add(hairBrimMesh);

    // 5. BENDABLE RIGHT ARM (2 Segments)
    // Shoulder Pivot
    this.rightShoulder = new THREE.Group();
    this.rightShoulder.position.set(-6 * S, 6 * S, 0);
    this.chest.add(this.rightShoulder);

    // Upper Arm (4 x 6 x 4 units)
    const upperArmGeo = new THREE.BoxGeometry(4 * S, 6 * S, 4 * S);
    const rightUpperArmMesh = new THREE.Mesh(upperArmGeo, armMats);
    rightUpperArmMesh.position.set(0, -3 * S, 0);
    this.rightShoulder.add(rightUpperArmMesh);

    // Elbow Pivot
    this.rightElbow = new THREE.Group();
    this.rightElbow.position.set(0, -6 * S, 0);
    this.rightShoulder.add(this.rightElbow);

    // Forearm (4 x 6 x 4 units)
    const forearmGeo = new THREE.BoxGeometry(4 * S, 6 * S, 4 * S);
    const rightForearmMesh = new THREE.Mesh(forearmGeo, armMats);
    rightForearmMesh.position.set(0, -3 * S, 0);
    this.rightElbow.add(rightForearmMesh);

    // Item Socket at Hand
    this.itemSocket = new THREE.Group();
    this.itemSocket.position.set(0, -5 * S, 2 * S);
    this.rightElbow.add(this.itemSocket);

    // Diamond Sword in Socket
    const swordTex = getDiamondSwordTexture();
    const swordGeo = new THREE.PlaneGeometry(12 * S, 12 * S);
    const swordMat = new THREE.MeshBasicMaterial({
      map: swordTex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.sword = new THREE.Mesh(swordGeo, swordMat);
    this.sword.position.set(0, 0, 0);
    this.sword.rotation.set(Math.PI / 4, 0, Math.PI / 4);
    this.sword.visible = false;
    this.itemSocket.add(this.sword);

    // Diamond Pickaxe in Socket
    const pickaxeTex = getDiamondPickaxeTexture();
    const pickaxeGeo = new THREE.PlaneGeometry(13 * S, 13 * S);
    const pickaxeMat = new THREE.MeshBasicMaterial({
      map: pickaxeTex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.pickaxe = new THREE.Mesh(pickaxeGeo, pickaxeMat);
    this.pickaxe.position.set(0, 0, 0);
    this.pickaxe.rotation.set(Math.PI / 4, 0, Math.PI / 4);
    this.pickaxe.visible = true; // default holding pickaxe!
    this.itemSocket.add(this.pickaxe);

    // Diamond Gem Item
    const gemGeo = new THREE.OctahedronGeometry(2.5 * S);
    const gemMat = new THREE.MeshLambertMaterial({
      color: 0x55ffff,
      emissive: new THREE.Color(0x116666),
    });
    this.diamondGem = new THREE.Mesh(gemGeo, gemMat);
    this.diamondGem.position.set(0, 0, 1 * S);
    this.diamondGem.visible = false;
    this.itemSocket.add(this.diamondGem);

    // 6. BENDABLE LEFT ARM (2 Segments)
    this.leftShoulder = new THREE.Group();
    this.leftShoulder.position.set(6 * S, 6 * S, 0);
    this.chest.add(this.leftShoulder);

    const leftUpperArmMesh = new THREE.Mesh(upperArmGeo, armMats);
    leftUpperArmMesh.position.set(0, -3 * S, 0);
    this.leftShoulder.add(leftUpperArmMesh);

    this.leftElbow = new THREE.Group();
    this.leftElbow.position.set(0, -6 * S, 0);
    this.leftShoulder.add(this.leftElbow);

    const leftForearmMesh = new THREE.Mesh(forearmGeo, armMats);
    leftForearmMesh.position.set(0, -3 * S, 0);
    this.leftElbow.add(leftForearmMesh);

    // 7. BENDABLE RIGHT LEG (2 Segments)
    this.rightHip = new THREE.Group();
    this.rightHip.position.set(-2 * S, 0, 0);
    this.pelvis.add(this.rightHip);

    const thighGeo = new THREE.BoxGeometry(4 * S, 6 * S, 4 * S);
    const rightThighMesh = new THREE.Mesh(thighGeo, pantsCubeMats);
    rightThighMesh.position.set(0, -3 * S, 0);
    this.rightHip.add(rightThighMesh);

    this.rightKnee = new THREE.Group();
    this.rightKnee.position.set(0, -6 * S, 0);
    this.rightHip.add(this.rightKnee);

    const calfGeo = new THREE.BoxGeometry(4 * S, 6 * S, 4 * S);
    const rightCalfMesh = new THREE.Mesh(calfGeo, pantsCubeMats);
    rightCalfMesh.position.set(0, -3 * S, 0);
    this.rightKnee.add(rightCalfMesh);

    // 8. BENDABLE LEFT LEG (2 Segments)
    this.leftHip = new THREE.Group();
    this.leftHip.position.set(2 * S, 0, 0);
    this.pelvis.add(this.leftHip);

    const leftThighMesh = new THREE.Mesh(thighGeo, pantsCubeMats);
    leftThighMesh.position.set(0, -3 * S, 0);
    this.leftHip.add(leftThighMesh);

    this.leftKnee = new THREE.Group();
    this.leftKnee.position.set(0, -6 * S, 0);
    this.leftHip.add(this.leftKnee);

    const leftCalfMesh = new THREE.Mesh(calfGeo, pantsCubeMats);
    leftCalfMesh.position.set(0, -3 * S, 0);
    this.leftKnee.add(leftCalfMesh);
  }

  /** Set active item in hand */
  public setItem(item: "pickaxe" | "sword" | "diamond" | "none") {
    this.pickaxe.visible = item === "pickaxe";
    this.sword.visible = item === "sword";
    this.diamondGem.visible = item === "diamond";
  }

  /** Reset all bone rotations to base rest pose */
  public resetPose() {
    this.pelvis.rotation.set(0, 0, 0);
    this.chest.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.rightShoulder.rotation.set(0, 0, 0);
    this.rightElbow.rotation.set(0, 0, 0);
    this.leftShoulder.rotation.set(0, 0, 0);
    this.leftElbow.rotation.set(0, 0, 0);
    this.rightHip.rotation.set(0, 0, 0);
    this.rightKnee.rotation.set(0, 0, 0);
    this.leftHip.rotation.set(0, 0, 0);
    this.leftKnee.rotation.set(0, 0, 0);
    this.root.position.y = 0;
  }

  /**
   * GeckoLib-Style Multi-Channel Animation Engine
   */
  public animate(
    t: number,
    state: "idle" | "walk" | "sprint" | "mine" | "shock" | "fall" | "victory",
    params: {
      speed?: number;
      headLookX?: number;
      headLookY?: number;
      progress?: number;
    } = {}
  ) {
    this.resetPose();
    const speed = params.speed ?? 1.0;
    const lookX = params.headLookX ?? 0;
    const lookY = params.headLookY ?? 0;
    const p = params.progress ?? 0;

    // Head subtle micro-movements
    this.head.rotation.y = lookY + Math.sin(t * 1.8) * 0.04;
    this.head.rotation.x = lookX + Math.sin(t * 2.4) * 0.03;

    if (state === "idle") {
      // Natural organic breathing & slight weight shifts
      const breath = Math.sin(t * 2.0);
      this.chest.rotation.x = breath * 0.03;
      this.chest.position.y = 4 * S + breath * 0.05 * S;

      // Relaxed arms with slight elbow bend
      this.rightShoulder.rotation.z = -0.08 + breath * 0.02;
      this.rightElbow.rotation.x = 0.25; // 14° natural elbow curve
      this.leftShoulder.rotation.z = 0.08 - breath * 0.02;
      this.leftElbow.rotation.x = 0.25;

      this.root.position.y = Math.sin(t * 2.0) * 0.01;
    } else if (state === "walk") {
      // Humanoid gait with knee & elbow flexion
      const cycle = t * 6.5 * speed;
      const legSwing = Math.cos(cycle) * 0.65;
      const armSwing = Math.sin(cycle) * 0.55;

      // Legs: thigh swings, and knee flexes on back-swing!
      this.rightHip.rotation.x = legSwing;
      this.rightKnee.rotation.x = legSwing < 0 ? Math.abs(legSwing) * 0.75 : 0;

      this.leftHip.rotation.x = -legSwing;
      this.leftKnee.rotation.x = -legSwing < 0 ? Math.abs(-legSwing) * 0.75 : 0;

      // Arms: upper arm swings opposite to leg, elbow flexes on forward swing
      this.rightShoulder.rotation.x = -armSwing;
      this.rightElbow.rotation.x = -armSwing > 0 ? 0.35 + -armSwing * 0.5 : 0.15;

      this.leftShoulder.rotation.x = armSwing;
      this.leftElbow.rotation.x = armSwing > 0 ? 0.35 + armSwing * 0.5 : 0.15;

      // Torso bobbing & subtle sway
      this.pelvis.rotation.y = Math.sin(cycle) * 0.08;
      this.chest.rotation.y = -Math.sin(cycle) * 0.08;
      this.root.position.y = Math.abs(Math.sin(cycle)) * 0.05;
    } else if (state === "sprint") {
      // Athletic sprint: forward lean, high knee drive, vigorous arm pumping
      const cycle = t * 11.0 * speed;
      const legSwing = Math.cos(cycle) * 0.95;
      const armSwing = Math.sin(cycle) * 0.85;

      // Forward torso lean (15 degrees)
      this.chest.rotation.x = 0.26;
      this.pelvis.rotation.x = 0.12;

      // High knee drive
      this.rightHip.rotation.x = legSwing;
      this.rightKnee.rotation.x = legSwing < 0 ? Math.abs(legSwing) * 1.1 : 0.1;

      this.leftHip.rotation.x = -legSwing;
      this.leftKnee.rotation.x = -legSwing < 0 ? Math.abs(-legSwing) * 1.1 : 0.1;

      // Pumped arms with 60° elbow bend
      this.rightShoulder.rotation.x = -armSwing;
      this.rightShoulder.rotation.z = -0.2;
      this.rightElbow.rotation.x = 0.85 + Math.max(0, -armSwing * 0.4);

      this.leftShoulder.rotation.x = armSwing;
      this.leftShoulder.rotation.z = 0.2;
      this.leftElbow.rotation.x = 0.85 + Math.max(0, armSwing * 0.4);

      this.root.position.y = Math.abs(Math.sin(cycle)) * 0.09;
    } else if (state === "mine") {
      // Powerful pickaxe mining strike (0.35s cycle)
      const mineCycle = (t * 12.0) % (Math.PI * 2);
      const strike = Math.sin(mineCycle);

      // Arm raises then strikes down with snap
      this.rightShoulder.rotation.x = -0.9 + strike * 0.8;
      this.rightShoulder.rotation.y = -0.25;
      this.rightElbow.rotation.x = 0.5 + Math.max(0, -strike) * 0.8; // elbow snaps on impact

      // Chest recoil & counter-twist
      this.chest.rotation.y = -0.2 + strike * 0.15;
      this.chest.rotation.x = strike * 0.1;

      // Stable mining stance
      this.rightHip.rotation.x = -0.2;
      this.leftHip.rotation.x = 0.3;
      this.leftKnee.rotation.x = 0.25;
      this.leftShoulder.rotation.x = 0.2;
      this.leftElbow.rotation.x = 0.4;
    } else if (state === "shock") {
      // Creeper Shock / Sudden Jolt
      // Head snaps around to look behind, eyes wide, body flinches
      this.head.rotation.y = 2.4 + Math.sin(t * 15.0) * 0.08; // looking backward over shoulder
      this.head.rotation.x = -0.2;

      this.chest.rotation.y = 0.5;
      this.chest.rotation.x = -0.15; // flinch backward

      // Arms raised defensively
      this.rightShoulder.rotation.x = -0.6;
      this.rightShoulder.rotation.z = -0.5;
      this.rightElbow.rotation.x = 1.2;

      this.leftShoulder.rotation.x = -0.7;
      this.leftShoulder.rotation.z = 0.5;
      this.leftElbow.rotation.x = 1.2;

      // Knees bent in defensive crouch
      this.rightKnee.rotation.x = 0.4;
      this.leftKnee.rotation.x = 0.4;
      this.root.position.y = -0.06;
    } else if (state === "fall") {
      // Trap collapse / mid-air fall
      const fallTime = t * 8.0;
      this.chest.rotation.x = -0.3; // tilting backward
      this.head.rotation.x = -0.4; // looking up

      // Arms flailing wildly in air
      this.rightShoulder.rotation.x = -1.8 + Math.sin(fallTime) * 0.6;
      this.rightShoulder.rotation.z = -0.6 + Math.cos(fallTime * 1.3) * 0.4;
      this.rightElbow.rotation.x = 0.5;

      this.leftShoulder.rotation.x = -1.8 + Math.sin(fallTime + 1.5) * 0.6;
      this.leftShoulder.rotation.z = 0.6 + Math.cos(fallTime * 1.3 + 1.5) * 0.4;
      this.leftElbow.rotation.x = 0.5;

      // Legs kicking
      this.rightHip.rotation.x = 0.4 + Math.sin(fallTime) * 0.5;
      this.rightKnee.rotation.x = 0.7;
      this.leftHip.rotation.x = 0.4 + Math.sin(fallTime + Math.PI) * 0.5;
      this.leftKnee.rotation.x = 0.7;
    } else if (state === "victory") {
      // Golden Victory Pose
      // Right arm raises Diamond high to the sky
      this.rightShoulder.rotation.x = -2.6; // straight up!
      this.rightShoulder.rotation.z = -0.2;
      this.rightElbow.rotation.x = 0.15;

      // Left hand rests on hip
      this.leftShoulder.rotation.x = -0.2;
      this.leftShoulder.rotation.z = 0.6;
      this.leftElbow.rotation.x = 1.4; // hand on waist

      // Chest puffed proudly, head looking up slightly
      this.chest.rotation.x = -0.08;
      this.head.rotation.x = -0.15;
      this.head.rotation.y = Math.sin(t * 1.5) * 0.1;

      // Confident wide stance
      this.rightHip.rotation.z = -0.12;
      this.leftHip.rotation.z = 0.12;
    }
  }
}

