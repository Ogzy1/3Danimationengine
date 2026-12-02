import * as THREE from "three";

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  r: number;
  g: number;
  b: number;
  life: number;
  maxLife: number;
}

/**
 * Mine-imator Style Particle System
 * Uses a single THREE.InstancedMesh for ultra-fast single-draw-call rendering
 */
export class ParticleSystem {
  public mesh: THREE.InstancedMesh;
  private maxParticles = 300;
  private particles: Particle[] = [];
  private dummy = new THREE.Object3D();
  private color = new THREE.Color();

  constructor() {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // Initialize particle pool
    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0.1,
        r: 1,
        g: 1,
        b: 1,
        life: 0,
        maxLife: 1,
      });

      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** Spawn footstep dust behind feet */
  public emitFootDust(x: number, y: number, z: number, count = 2) {
    for (let k = 0; k < count; k++) {
      const p = this.getFreeParticle();
      if (!p) return;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.2;
      p.y = y + 0.05;
      p.z = z + (Math.random() - 0.5) * 0.2;
      p.vx = (Math.random() - 0.5) * 0.3;
      p.vy = 0.4 + Math.random() * 0.3;
      p.vz = (Math.random() - 0.5) * 0.3;
      p.scale = 0.08 + Math.random() * 0.06;
      p.r = 0.85;
      p.g = 0.85;
      p.b = 0.85;
      p.life = 0;
      p.maxLife = 0.45;
    }
  }

  /** Spawn block crack debris (e.g. mining stone & diamonds) */
  public emitMiningDebris(x: number, y: number, z: number, isDiamond = true, count = 6) {
    for (let k = 0; k < count; k++) {
      const p = this.getFreeParticle();
      if (!p) return;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.4;
      p.y = y + (Math.random() - 0.5) * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.4;
      p.vx = (Math.random() - 0.5) * 1.8;
      p.vy = 0.8 + Math.random() * 1.5;
      p.vz = 0.6 + Math.random() * 1.4; // burst out toward camera
      p.scale = 0.07 + Math.random() * 0.08;

      if (isDiamond && Math.random() > 0.4) {
        // Cyan diamond sparkle shard
        p.r = 0.3;
        p.g = 1.0;
        p.b = 0.95;
      } else {
        // Gray stone chunk
        const g = 0.4 + Math.random() * 0.3;
        p.r = g;
        p.g = g;
        p.b = g;
      }
      p.life = 0;
      p.maxLife = 0.6;
    }
  }

  /** Spawn Creeper fuse spark */
  public emitFuseSpark(x: number, y: number, z: number, count = 3) {
    for (let k = 0; k < count; k++) {
      const p = this.getFreeParticle();
      if (!p) return;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.3;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.3;
      p.vx = (Math.random() - 0.5) * 0.8;
      p.vy = 0.6 + Math.random() * 0.8;
      p.vz = (Math.random() - 0.5) * 0.8;
      p.scale = 0.06;
      p.r = 1.0;
      p.g = 0.8 + Math.random() * 0.2;
      p.b = 0.2;
      p.life = 0;
      p.maxLife = 0.35;
    }
  }

  /** Spawn radial explosion cloud */
  public emitExplosion(x: number, y: number, z: number, count = 40) {
    for (let k = 0; k < count; k++) {
      const p = this.getFreeParticle();
      if (!p) return;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3.5;
      p.vx = Math.cos(angle) * speed;
      p.vy = 0.5 + Math.random() * 3.0;
      p.vz = Math.sin(angle) * speed;
      p.scale = 0.15 + Math.random() * 0.2;
      const gray = 0.6 + Math.random() * 0.4;
      p.r = gray;
      p.g = gray;
      p.b = gray;
      p.life = 0;
      p.maxLife = 0.8;
    }
  }

  private getFreeParticle(): Particle | null {
    for (let i = 0; i < this.maxParticles; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    return null;
  }

  /** Update all particles physics and write to InstancedMesh */
  public update(dt: number) {
    const gravity = -9.8;
    let anyActive = false;

    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.set(0, 0, 0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      // Physics
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy += gravity * dt;

      // Ground bounce
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy = -p.vy * 0.3;
        p.vx *= 0.6;
        p.vz *= 0.6;
      }

      // Fade / scale down as life progresses
      const progress = p.life / p.maxLife;
      const currentScale = p.scale * (1.0 - progress * 0.7);

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.set(currentScale, currentScale, currentScale);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);

      this.color.setRGB(p.r, p.g, p.b);
      this.mesh.setColorAt(i, this.color);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

