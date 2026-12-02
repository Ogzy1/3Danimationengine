import * as THREE from "three";
import { getCreeperFaceTexture, getCreeperBodyTexture } from "./textures";

/**
 * Minecraft Creeper 3D Model
 * Built with standard 4-legged quadruped structure from Minecraft client model
 */
export class Creeper {
  public root: THREE.Group;
  public headGroup: THREE.Group;
  public torsoGroup: THREE.Group;
  public legFL: THREE.Group; // Front Left
  public legFR: THREE.Group; // Front Right
  public legBL: THREE.Group; // Back Left
  public legBR: THREE.Group; // Back Right
  private mats: THREE.MeshLambertMaterial[];

  constructor() {
    this.root = new THREE.Group();
    const S = 0.0625; // 1 unit = 1/16 meter

    const faceTex = getCreeperFaceTexture();
    const bodyTex = getCreeperBodyTexture();

    const bodyMat = new THREE.MeshLambertMaterial({ map: bodyTex });
    this.mats = [bodyMat];

    const headMats = [
      bodyMat, bodyMat, bodyMat, bodyMat,
      new THREE.MeshLambertMaterial({ map: faceTex }), // iconic frowning face
      bodyMat,
    ];
    this.mats.push(...headMats);

    // 1. Torso: 8 x 12 x 4 units
    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 12 * S, 0);
    const torsoGeo = new THREE.BoxGeometry(8 * S, 12 * S, 4 * S);
    const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    this.torsoGroup.add(torsoMesh);
    this.root.add(this.torsoGroup);

    // 2. Head: 8 x 8 x 8 units at (0, 18*S, 0)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 18 * S, 0);
    const headGeo = new THREE.BoxGeometry(8 * S, 8 * S, 8 * S);
    const headMesh = new THREE.Mesh(headGeo, headMats);
    headMesh.position.set(0, 4 * S, 0);
    headMesh.castShadow = true;
    this.headGroup.add(headMesh);
    this.root.add(this.headGroup);

    // 3. 4 Legs: 4 x 6 x 4 units each
    const legGeo = new THREE.BoxGeometry(4 * S, 6 * S, 4 * S);

    // Front Right
    this.legFR = new THREE.Group();
    this.legFR.position.set(-2 * S, 6 * S, 2.5 * S);
    const mFR = new THREE.Mesh(legGeo, bodyMat);
    mFR.position.set(0, -3 * S, 0);
    mFR.castShadow = true;
    this.legFR.add(mFR);
    this.root.add(this.legFR);

    // Front Left
    this.legFL = new THREE.Group();
    this.legFL.position.set(2 * S, 6 * S, 2.5 * S);
    const mFL = new THREE.Mesh(legGeo, bodyMat);
    mFL.position.set(0, -3 * S, 0);
    mFL.castShadow = true;
    this.legFL.add(mFL);
    this.root.add(this.legFL);

    // Back Right
    this.legBR = new THREE.Group();
    this.legBR.position.set(-2 * S, 6 * S, -2.5 * S);
    const mBR = new THREE.Mesh(legGeo, bodyMat);
    mBR.position.set(0, -3 * S, 0);
    mBR.castShadow = true;
    this.legBR.add(mBR);
    this.root.add(this.legBR);

    // Back Left
    this.legBL = new THREE.Group();
    this.legBL.position.set(2 * S, 6 * S, -2.5 * S);
    const mBL = new THREE.Mesh(legGeo, bodyMat);
    mBL.position.set(0, -3 * S, 0);
    mBL.castShadow = true;
    this.legBL.add(mBL);
    this.root.add(this.legBL);
  }

  public animate(t: number, walkSpeed = 4.0, hissFlash = false) {
    const swing = t * walkSpeed;
    const amp = walkSpeed > 0 ? 0.7 : 0.0;

    // 4-legged walk cycle: front right + back left in phase; front left + back right in phase
    this.legFR.rotation.x = Math.cos(swing) * amp;
    this.legBL.rotation.x = Math.cos(swing) * amp;
    this.legFL.rotation.x = Math.cos(swing + Math.PI) * amp;
    this.legBR.rotation.x = Math.cos(swing + Math.PI) * amp;

    // Slight ominous head twitch
    this.headGroup.rotation.y = Math.sin(t * 1.8) * 0.2;
    this.headGroup.rotation.z = Math.sin(t * 2.2) * 0.08;

    // Expanding hiss swelling if preparing to explode
    if (hissFlash) {
      const flash = (Math.sin(t * 25.0) + 1) * 0.5;
      const s = 1.0 + flash * 0.18;
      this.root.scale.set(s, s, s);
      for (const m of this.mats) {
        m.emissive = new THREE.Color(flash, flash, flash);
      }
    } else {
      this.root.scale.set(1, 1, 1);
      for (const m of this.mats) {
        m.emissive = new THREE.Color(0, 0, 0);
      }
    }
  }
}

