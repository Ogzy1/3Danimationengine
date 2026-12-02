import * as THREE from "three";
import {
  getGrassTopTexture,
  getGrassSideTexture,
  getDirtTexture,
  getStoneTexture,
  getDiamondOreTexture,
  getOakLogSideTexture,
  getOakLeavesTexture,
  getTntSideTexture,
} from "./textures";
import { SteveRig } from "./SteveRig";
import { Creeper } from "./Creeper";
import { ParticleSystem } from "./Particles";

export class MinecraftWorld {
  public scene: THREE.Scene;
  public steve: SteveRig;
  public creeper: Creeper;
  public particles: ParticleSystem;
  public torchLight: THREE.PointLight;
  public sunLight: THREE.DirectionalLight;
  public clouds: THREE.Mesh[] = [];

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x78a7ff); // Minecraft Sky Blue
    this.scene.fog = new THREE.Fog(0x78a7ff, 30, 70);

    // 1. High-Performance Lighting Setup
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.78);
    this.scene.add(ambientLight);

    this.sunLight = new THREE.DirectionalLight(0xfffaea, 1.15);
    this.sunLight.position.set(15, 30, 15);
    this.scene.add(this.sunLight);

    const fillLight = new THREE.DirectionalLight(0xaaccff, 0.42);
    fillLight.position.set(-15, 10, -10);
    this.scene.add(fillLight);

    // Warm torch point light
    this.torchLight = new THREE.PointLight(0xffaa22, 3.2, 16, 1.2);
    this.torchLight.position.set(-2, 2.8, -4);
    this.scene.add(this.torchLight);

    // 2. Block Materials with Nearest-Neighbor Textures
    const grassTop = getGrassTopTexture();
    const grassSide = getGrassSideTexture();
    const dirtTex = getDirtTexture();
    const stoneTex = getStoneTexture();
    const diamondOreTex = getDiamondOreTexture();
    const logSideTex = getOakLogSideTexture();
    const leavesTex = getOakLeavesTexture();
    const tntSideTex = getTntSideTexture();

    const dirtMat = new THREE.MeshLambertMaterial({ map: dirtTex });
    const grassBlockMats = [
      new THREE.MeshLambertMaterial({ map: grassSide }),
      new THREE.MeshLambertMaterial({ map: grassSide }),
      new THREE.MeshLambertMaterial({ map: grassTop }),
      dirtMat,
      new THREE.MeshLambertMaterial({ map: grassSide }),
      new THREE.MeshLambertMaterial({ map: grassSide }),
    ];

    const stoneMat = new THREE.MeshLambertMaterial({ map: stoneTex });
    const diamondOreMat = new THREE.MeshLambertMaterial({
      map: diamondOreTex,
      emissive: new THREE.Color(0x226666),
    });

    const logMats = [
      new THREE.MeshLambertMaterial({ map: logSideTex }),
      new THREE.MeshLambertMaterial({ map: logSideTex }),
      new THREE.MeshLambertMaterial({ color: 0xb4905d }),
      new THREE.MeshLambertMaterial({ color: 0xb4905d }),
      new THREE.MeshLambertMaterial({ map: logSideTex }),
      new THREE.MeshLambertMaterial({ map: logSideTex }),
    ];

    const leavesMat = new THREE.MeshLambertMaterial({
      map: leavesTex,
      transparent: true,
      alphaTest: 0.1,
    });

    const tntMats = [
      new THREE.MeshLambertMaterial({ map: tntSideTex }),
      new THREE.MeshLambertMaterial({ map: tntSideTex }),
      new THREE.MeshLambertMaterial({ color: 0xdb3022 }),
      new THREE.MeshLambertMaterial({ color: 0xdb3022 }),
      new THREE.MeshLambertMaterial({ map: tntSideTex }),
      new THREE.MeshLambertMaterial({ map: tntSideTex }),
    ];

    const blockGeo = new THREE.BoxGeometry(1, 1, 1);

    // 3. ULTRA-FAST INSTANCED TERRAIN (1 draw call per block type)
    const grassCoords: [number, number, number][] = [];
    const stoneCoords: [number, number, number][] = [];
    const dirtCoords: [number, number, number][] = [];
    const diamondCoords: [number, number, number][] = [];
    const logCoords: [number, number, number][] = [];
    const leafCoords: [number, number, number][] = [];

    // Terrain grid
    for (let x = -8; x <= 8; x++) {
      for (let z = -14; z <= 10; z++) {
        const hillHeight = x < -3 ? (x < -5 ? 3 : 2) : x > 5 ? 1 : 0;
        grassCoords.push([x, hillHeight, z]);
        for (let y = hillHeight - 1; y >= -1; y--) {
          if (y === -1) stoneCoords.push([x, y, z]);
          else dirtCoords.push([x, y, z]);
        }
      }
    }

    // Exposed Cliff Wall at x = -4 with Diamond Ore Vein
    for (let dy = 1; dy <= 4; dy++) {
      for (let dz = -7; dz <= -1; dz++) {
        const isDiamond =
          (dy === 2 && dz === -4) || (dy === 3 && dz === -4) || (dy === 2 && dz === -5);
        if (isDiamond) {
          diamondCoords.push([-4, dy, dz]);
        } else {
          stoneCoords.push([-4, dy, dz]);
        }
      }
    }

    // Oak Trees
    const addTree = (tx: number, tz: number, height: number) => {
      for (let y = 1; y <= height; y++) {
        logCoords.push([tx, y, tz]);
      }
      for (let lx = -2; lx <= 2; lx++) {
        for (let lz = -2; lz <= 2; lz++) {
          for (let ly = height - 1; ly <= height + 1; ly++) {
            if (Math.abs(lx) === 2 && Math.abs(lz) === 2 && ly === height + 1) continue;
            leafCoords.push([tx + lx, ly, tz + lz]);
          }
        }
      }
    };

    addTree(4, -8, 4);
    addTree(6, -2, 5);
    addTree(-6, 4, 4);

    // Build Instanced Meshes
    const dummy = new THREE.Object3D();
    const buildInstanced = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material | THREE.Material[],
      coords: [number, number, number][]
    ) => {
      const mesh = new THREE.InstancedMesh(geo, mat, coords.length);
      for (let i = 0; i < coords.length; i++) {
        dummy.position.set(coords[i][0], coords[i][1], coords[i][2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      this.scene.add(mesh);
    };

    buildInstanced(blockGeo, grassBlockMats, grassCoords);
    buildInstanced(blockGeo, stoneMat, stoneCoords);
    buildInstanced(blockGeo, dirtMat, dirtCoords);
    buildInstanced(blockGeo, diamondOreMat, diamondCoords);
    buildInstanced(blockGeo, logMats, logCoords);
    buildInstanced(blockGeo, leavesMat, leafCoords);

    // Single TNT Block
    const tntBlock = new THREE.Mesh(blockGeo, tntMats);
    tntBlock.position.set(-2, 1, -2);
    this.scene.add(tntBlock);

    // Torch post & head
    const postGeo = new THREE.BoxGeometry(0.2, 1.2, 0.2);
    const postMat = new THREE.MeshLambertMaterial({ color: 0x675231 });
    const fencePost = new THREE.Mesh(postGeo, postMat);
    fencePost.position.set(-2, 1.6, -4);
    this.scene.add(fencePost);

    const torchHeadGeo = new THREE.BoxGeometry(0.24, 0.35, 0.24);
    const torchHeadMat = new THREE.MeshBasicMaterial({ color: 0xffcc33 });
    const torchHead = new THREE.Mesh(torchHeadGeo, torchHeadMat);
    torchHead.position.set(-2, 2.3, -4);
    this.scene.add(torchHead);

    // 4. Characters
    this.steve = new SteveRig();
    this.scene.add(this.steve.root);

    this.creeper = new Creeper();
    this.scene.add(this.creeper.root);

    // 5. Mine-imator Particle Engine
    this.particles = new ParticleSystem();
    this.scene.add(this.particles.mesh);

    // 6. Blocky Clouds
    const cloudGeo = new THREE.BoxGeometry(10, 1.2, 6);
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 5; i++) {
      const cloud = new THREE.Mesh(cloudGeo, cloudMat);
      cloud.position.set(-18 + i * 12, 20 + (i % 2) * 2, -25 + (i % 3) * 10);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  public update(t: number, dt: number) {
    // Torch flame warm flicker
    this.torchLight.intensity = 2.8 + Math.sin(t * 16.0) * 0.4 + Math.cos(t * 24.0) * 0.2;

    // Drifting clouds
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.position.x += 0.03;
      if (c.position.x > 25) c.position.x = -25;
    }

    // Particle update
    this.particles.update(dt);
  }
}
