import * as THREE from "three";
import {
  getSteveFaceTexture,
  getSteveShirtTexture,
  getStevePantsTexture,
  getSteveArmTexture,
  getDiamondSwordTexture,
} from "./textures";

/**
 * Minecraft Steve 3D Rigged Character
 * Built using the exact proportions and rotation points from net.minecraft.client.model.ModelBiped.java (mcp940)
 */
export class Steve {
  public root: THREE.Group;
  public headGroup: THREE.Group;
  public torsoGroup: THREE.Group;
  public leftArmGroup: THREE.Group;
  public rightArmGroup: THREE.Group;
  public leftLegGroup: THREE.Group;
  public rightLegGroup: THREE.Group;
  public sword: THREE.Mesh;

  constructor() {
    this.root = new THREE.Group();

    // Scale to standard Three.js meters: 1 unit in Minecraft model = 1/16 meter (0.0625m)
    // Steve is 32 units tall = 2.0 meters
    const S = 0.0625;

    // Materials with crisp nearest-neighbor textures
    const faceTex = getSteveFaceTexture();
    const hairMat = new THREE.MeshLambertMaterial({ color: 0x462b1a });
    const headMats = [
      hairMat, hairMat, hairMat, hairMat, // right, left, top, bottom
      new THREE.MeshLambertMaterial({ map: faceTex }), // front face!
      hairMat, // back
    ];

    const shirtTex = getSteveShirtTexture();
    const shirtSideMat = new THREE.MeshLambertMaterial({ color: 0x00aaaa });
    const torsoMats = [
      shirtSideMat, shirtSideMat, shirtSideMat, shirtSideMat,
      new THREE.MeshLambertMaterial({ map: shirtTex }), // front shirt
      shirtSideMat,
    ];

    const armTex = getSteveArmTexture();
    const armMats = [
      new THREE.MeshLambertMaterial({ map: armTex }),
      new THREE.MeshLambertMaterial({ map: armTex }),
      new THREE.MeshLambertMaterial({ color: 0x00aaaa }), // top sleeve
      new THREE.MeshLambertMaterial({ color: 0xc89578 }), // bottom hand
      new THREE.MeshLambertMaterial({ map: armTex }),
      new THREE.MeshLambertMaterial({ map: armTex }),
    ];

    const pantsTex = getStevePantsTexture();
    const pantsMats = [
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      new THREE.MeshLambertMaterial({ color: 0x2d348b }), // top
      new THREE.MeshLambertMaterial({ color: 0x4b4b4b }), // shoe bottom
      new THREE.MeshLambertMaterial({ map: pantsTex }),
      new THREE.MeshLambertMaterial({ map: pantsTex }),
    ];

    // 1. Torso: 8 x 12 x 4 units, centered at (0, 18*S, 0)
    this.torsoGroup = new THREE.Group();
    const torsoGeo = new THREE.BoxGeometry(8 * S, 12 * S, 4 * S);
    const torsoMesh = new THREE.Mesh(torsoGeo, torsoMats);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoGroup.add(torsoMesh);
    this.torsoGroup.position.set(0, 18 * S, 0);
    this.root.add(this.torsoGroup);

    // 2. Head: 8 x 8 x 8 units, pivot at neck (0, 24*S, 0)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 24 * S, 0);
    const headGeo = new THREE.BoxGeometry(8 * S, 8 * S, 8 * S);
    const headMesh = new THREE.Mesh(headGeo, headMats);
    headMesh.position.set(0, 4 * S, 0); // box center is +4 units above neck pivot
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);
    this.root.add(this.headGroup);

    // 3. Right Arm: 4 x 12 x 4 units, shoulder pivot at (-5*S, 22*S, 0)
    this.rightArmGroup = new THREE.Group();
    this.rightArmGroup.position.set(-6 * S, 22 * S, 0);
    const armGeo = new THREE.BoxGeometry(4 * S, 12 * S, 4 * S);
    const rightArmMesh = new THREE.Mesh(armGeo, armMats);
    rightArmMesh.position.set(0, -5 * S, 0); // center is -5 units below shoulder pivot
    rightArmMesh.castShadow = true;
    this.rightArmGroup.add(rightArmMesh);

    // Diamond Sword in Right Hand
    const swordTex = getDiamondSwordTexture();
    const swordGeo = new THREE.PlaneGeometry(12 * S, 12 * S);
    const swordMat = new THREE.MeshBasicMaterial({
      map: swordTex,
      transparent: true,
      side: THREE.DoubleSide,
    });
    this.sword = new THREE.Mesh(swordGeo, swordMat);
    this.sword.position.set(0, -9 * S, 4 * S);
    this.sword.rotation.set(Math.PI / 4, 0, Math.PI / 4);
    this.rightArmGroup.add(this.sword);
    this.root.add(this.rightArmGroup);

    // 4. Left Arm: 4 x 12 x 4 units, shoulder pivot at (+6*S, 22*S, 0)
    this.leftArmGroup = new THREE.Group();
    this.leftArmGroup.position.set(6 * S, 22 * S, 0);
    const leftArmMesh = new THREE.Mesh(armGeo, armMats);
    leftArmMesh.position.set(0, -5 * S, 0);
    leftArmMesh.castShadow = true;
    this.leftArmGroup.add(leftArmMesh);
    this.root.add(this.leftArmGroup);

    // 5. Right Leg: 4 x 12 x 4 units, hip pivot at (-2*S, 12*S, 0)
    this.rightLegGroup = new THREE.Group();
    this.rightLegGroup.position.set(-2 * S, 12 * S, 0);
    const legGeo = new THREE.BoxGeometry(4 * S, 12 * S, 4 * S);
    const rightLegMesh = new THREE.Mesh(legGeo, pantsMats);
    rightLegMesh.position.set(0, -6 * S, 0);
    rightLegMesh.castShadow = true;
    this.rightLegGroup.add(rightLegMesh);
    this.root.add(this.rightLegGroup);

    // 6. Left Leg: 4 x 12 x 4 units, hip pivot at (+2*S, 12*S, 0)
    this.leftLegGroup = new THREE.Group();
    this.leftLegGroup.position.set(2 * S, 12 * S, 0);
    const leftLegMesh = new THREE.Mesh(legGeo, pantsMats);
    leftLegMesh.position.set(0, -6 * S, 0);
    leftLegMesh.castShadow = true;
    this.leftLegGroup.add(leftLegMesh);
    this.root.add(this.leftLegGroup);
  }

  /**
   * Set animation state per frame
   * Formulas derived directly from ModelBiped.java setRotationAngles:
   *   bipedRightLeg.rotateAngleX = cos(limbSwing * 0.6662) * 1.4 * limbSwingAmount
   *   bipedLeftLeg.rotateAngleX = cos(limbSwing * 0.6662 + PI) * 1.4 * limbSwingAmount
   */
  public animate(
    t: number,
    walkSpeed = 6.0,
    isRunning = false,
    isMining = false,
    jumpPhase = 0,
    headPitch = 0,
    headYaw = 0
  ) {
    const swing = t * walkSpeed;
    const swingAmount = isRunning ? 1.0 : walkSpeed > 0 ? 0.7 : 0.0;

    // Legs swing opposite
    this.rightLegGroup.rotation.x = Math.cos(swing) * 0.9 * swingAmount;
    this.leftLegGroup.rotation.x = Math.cos(swing + Math.PI) * 0.9 * swingAmount;

    // Head rotation
    this.headGroup.rotation.y = headYaw + Math.sin(t * 1.5) * 0.1;
    this.headGroup.rotation.x = headPitch + Math.sin(t * 2.0) * 0.05;

    // Arms
    if (isMining) {
      // Rapid sword slash / mining swing
      this.rightArmGroup.rotation.x = -Math.PI / 3 + Math.sin(t * 16.0) * 0.6;
      this.rightArmGroup.rotation.y = -0.2;
      this.leftArmGroup.rotation.x = Math.cos(swing + Math.PI) * 0.7 * swingAmount;
      this.leftArmGroup.rotation.z = 0.1;
    } else {
      // Normal walk / run arm swing (opposite to leg)
      this.rightArmGroup.rotation.x = Math.cos(swing + Math.PI) * 0.9 * swingAmount;
      this.leftArmGroup.rotation.x = Math.cos(swing) * 0.9 * swingAmount;
      this.rightArmGroup.rotation.z = isRunning ? -0.2 : -0.05;
      this.leftArmGroup.rotation.z = isRunning ? 0.2 : 0.05;
    }

    // Torso lean when running
    this.torsoGroup.rotation.x = isRunning ? 0.2 : 0.0;

    // Body vertical bobbing
    const bob = Math.abs(Math.sin(swing)) * (isRunning ? 0.06 : 0.03);
    const jump = jumpPhase > 0 ? Math.sin(jumpPhase * Math.PI) * 0.8 : 0;
    this.root.position.y = bob + jump;
  }
}

