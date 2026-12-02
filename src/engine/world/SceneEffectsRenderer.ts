import * as THREE from "three";
import { SceneEffectSpec } from "../fdl";

interface ActiveEffectInstance {
  group: THREE.Group;
  spec: SceneEffectSpec;
  update: (ageSeconds: number, localProgress: number) => void;
  lastAge?: number;
  lastProgress?: number;
}

/**
 * Purely Parametric Physical Effects Renderer (AES-3.0)
 * Executes ANY story-directed fluid wave, rising flood, debris burst, fire,
 * steam, sparks, frost, collapse, or projectile arc directly from FDL specs.
 * Zero hardcoded disaster checks or story regexes.
 */
/**
 * Multi-octave Gerstner-inspired water/fluid wave solver (Godot/Unity open-source style).
 * Returns surface elevation `y` and approximate surface slopes `(dx, dz)` for buoyancy tilting.
 */
function evaluateGerstnerWave(x: number, z: number, t: number, ampScale = 1.0): { y: number; dx: number; dz: number } {
  const w1 = x * 0.85 + z * 0.55 - t * 3.8;
  const w2 = x * -0.45 + z * 1.15 - t * 2.9;
  const w3 = x * 1.45 - z * 0.95 + t * 4.6;
  const y = (Math.sin(w1) * 0.065 + Math.sin(w2) * 0.045 + Math.sin(w3) * 0.025) * ampScale;
  const dx = (Math.cos(w1) * 0.85 * 0.065 + Math.cos(w2) * -0.45 * 0.045 + Math.cos(w3) * 1.45 * 0.025) * ampScale;
  const dz = (Math.cos(w1) * 0.55 * 0.065 + Math.cos(w2) * 1.15 * 0.045 + Math.cos(w3) * -0.95 * 0.025) * ampScale;
  return { y, dx, dz };
}

export class SceneEffectsRenderer {
  public root: THREE.Group;
  private instances: ActiveEffectInstance[] = [];
  private signature = "";

  constructor() {
    this.root = new THREE.Group();
    this.root.name = "parametric_scene_effects";
  }

  public syncEffects(specs: SceneEffectSpec[]) {
    const nextSig = JSON.stringify(specs ?? []);
    if (nextSig === this.signature) return;
    this.signature = nextSig;

    // Clear previous scene's effect meshes cleanly
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.instances = [];

    for (const spec of specs ?? []) {
      const built = this.createEffect(spec);
      this.root.add(built.group);
      this.instances.push(built);
    }
  }

  public update(timeInScene: number, sceneProgress: number, sceneDuration: number) {
    for (const inst of this.instances) {
      const { spec } = inst;
      const start = spec.startFraction ?? 0;
      const end = spec.endFraction ?? 1;
      const kind = spec.kind?.toLowerCase();
      const holdEnd = spec.holdEnd ?? (kind === "rising_flood" || kind === "freeze_frost");
      inst.group.visible = sceneProgress >= start && sceneProgress <= (holdEnd ? 1 : end);

      const age = Math.max(0, Math.min(timeInScene, end * sceneDuration) - start * sceneDuration);
      const progress = end > start
        ? THREE.MathUtils.clamp((sceneProgress - start) / (end - start), 0, 1)
        : Number(sceneProgress >= start);
      // Hidden and held poses are seekable too; don't rebuild wave normals for an unchanged sample.
      if (age === inst.lastAge && progress === inst.lastProgress) continue;
      inst.update(age, progress);
      inst.lastAge = age;
      inst.lastProgress = progress;
    }
  }

  private createEffect(spec: SceneEffectSpec): ActiveEffectInstance {
    const group = new THREE.Group();
    const kind = (spec.kind || "fluid_surge").toLowerCase();
    const primary = spec.color || "#542711";
    const secondary = spec.secondaryColor || "#9A6B4A";
    const origin = spec.origin ?? [0, 0, -6];
    const dir = spec.direction ?? [0, 0, 1];
    const scale = Math.max(0.35, Math.min(1.65, spec.scale ?? 1.0));

    if (kind === "sound_rings") {
      const flow = new THREE.Vector3(...dir);
      const angle = Math.hypot(flow.x, flow.y) > 0.01 ? Math.atan2(flow.y, flow.x) : Math.PI / 2;
      const geo = new THREE.RingGeometry(0.973, 1, 72, 1, angle - 1.42, 2.84);
      const rings = Array.from({ length: 3 }, () => {
        const mat = new THREE.MeshBasicMaterial({ color: spec.color ?? "#FFE397", transparent: true, depthWrite: false, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(geo, mat);
        group.add(ring);
        return ring;
      });
      group.position.set(...origin);
      return { group, spec, update: (_, p) => {
        rings.forEach((ring, i) => {
          const u = (p - i * 0.17) / 0.64;
          ring.visible = u > 0 && u < 1;
          if (!ring.visible) return;
          const radius = scale * (0.12 + 0.72 * u);
          ring.scale.setScalar(radius);
          ring.position.copy(flow).multiplyScalar(u * 0.60 * scale);
          ring.material.opacity = Math.min(1, spec.intensity ?? 0.7) * Math.min(1, 8 * u) * (1 - u) ** 1.3;
        });
      } };
    }

    if (kind === "fluid_surge") {
      // Sculpted curling wave crest + glossy liquid body (lightness-guarded so toon shadow never turns pitch black!)
      const rawCol = new THREE.Color(primary);
      const hsl = { h: 0, s: 0, l: 0 };
      rawCol.getHSL(hsl);
      if (hsl.l < 0.28) rawCol.setHSL(hsl.h, Math.min(0.85, Math.max(0.45, hsl.s)), 0.34);
      const highlightCol = rawCol.clone().lerp(new THREE.Color("#F59E0B"), 0.42);

      const waveShape = new THREE.Shape();
      waveShape.moveTo(-4.8, 0);
      waveShape.lineTo(-4.8, 0.95);
      for (let i = 0; i <= 36; i++) {
        const x = -4.8 + (9.6 * i) / 36;
        const crest = 1.48 + Math.sin(x * 1.25) * 0.36 + Math.cos(x * 2.4) * 0.22;
        waveShape.lineTo(x, Math.max(0.78, crest));
      }
      waveShape.lineTo(4.8, 0);
      waveShape.closePath();

      const waveGeo = new THREE.ExtrudeGeometry(waveShape, {
        depth: 2.2,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.16,
        bevelThickness: 0.16,
      });
      const fluidMat = new THREE.MeshToonMaterial({ color: rawCol, emissive: rawCol, emissiveIntensity: 0.22 });
      const waveBody = new THREE.Mesh(waveGeo, fluidMat);
      waveBody.position.z = -1.1;
      group.add(waveBody);

      const waveOutline = new THREE.Mesh(
        waveGeo,
        new THREE.MeshBasicMaterial({ color: "#141414", side: THREE.BackSide })
      );
      waveOutline.scale.set(1.018, 1.025, 1.018);
      waveBody.add(waveOutline);

      // Glossy diagonal liquid sheen bands across wave belly so liquid reads as wet/churning rather than solid wall
      const sheenMat = new THREE.MeshBasicMaterial({ color: highlightCol, transparent: true, opacity: 0.65 });
      for (const sx of [-2.4, -0.4, 1.6]) {
        const sheen = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.14), sheenMat);
        sheen.position.set(sx, 1.05 + (sx === -0.4 ? 0.22 : 0), 1.28);
        sheen.rotation.z = 0.28;
        waveBody.add(sheen);
      }

      // Animated street flood sheet flowing continuously forward across the road corridor
      const floodFloorGeo = new THREE.PlaneGeometry(11.6, 20.0, 20, 28);
      const floodFloorMat = new THREE.MeshToonMaterial({
        color: rawCol,
        emissive: rawCol,
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.9,
      });
      const floodFloor = new THREE.Mesh(floodFloorGeo, floodFloorMat);
      floodFloor.rotation.x = -Math.PI / 2;
      floodFloor.position.set(0, 0.16, 4.2);
      group.add(floodFloor);

      // Churning top crest blobs + crisp white-foam spray + floating wreckage chunks carried along the street
      const crestMat = new THREE.MeshToonMaterial({ color: "#F1F5F9" });
      const foamMat = new THREE.MeshToonMaterial({ color: highlightCol });
      const chunks: THREE.Mesh[] = [];
      for (let i = 0; i < 20; i++) {
        const chunk = new THREE.Mesh(
          i % 3 === 0 ? new THREE.SphereGeometry(0.28, 10, 8) : i % 2 === 0 ? new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.08, 0) : new THREE.BoxGeometry(0.38, 0.14, 0.24),
          i % 3 === 0 ? crestMat : i % 2 === 0 ? fluidMat : foamMat
        );
        const outline = new THREE.Mesh(chunk.geometry, new THREE.MeshBasicMaterial({ color: "#141414", side: THREE.BackSide }));
        outline.scale.set(1.06, 1.06, 1.06);
        chunk.add(outline);
        chunk.position.set(((i % 7) - 3) * 1.15, i < 12 ? 1.65 + (i % 3) * 0.2 : 0.25, i < 12 ? ((i % 3) - 1) * 0.7 : 2.0 + (i - 12) * 1.1);
        group.add(chunk);
        chunks.push(chunk);
      }

      group.scale.set(scale, scale, scale);
      return {
        group,
        spec,
        update: (t, p) => {
          const travel = Math.min(7.5, 7.5 * p);
          const safeY = Math.max(-0.25, Math.min(1.5, origin[1]));
          const safeZ = Math.min(1.8, origin[2] + dir[2] * travel);
          group.position.set(origin[0] + dir[0] * travel * 0.35, safeY, safeZ);
          waveBody.position.y = Math.sin(t * 7) * 0.08;
          const pos = floodFloorGeo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            pos.setZ(i, evaluateGerstnerWave(x, y, t, 1.15).y);
          }
          pos.needsUpdate = true;
          floodFloorGeo.computeVertexNormals();
          for (let i = 0; i < chunks.length; i++) {
            if (i < 12) {
              chunks[i].rotation.x = t * (2.5 + (i % 3));
              chunks[i].rotation.z = t * (1.8 + (i % 2));
              chunks[i].position.y = 1.65 + Math.abs(Math.sin(t * 6 + i)) * 0.45;
            } else {
              const w = evaluateGerstnerWave(chunks[i].position.x, chunks[i].position.z, t, 1.15);
              chunks[i].position.y = 0.24 + w.y;
              chunks[i].rotation.x = w.dz * 1.8;
              chunks[i].rotation.z = -w.dx * 1.8;
            }
          }
        },
      };
    }

    if (kind === "rising_flood" || kind === "freeze_frost") {
      const baseCol = new THREE.Color(kind === "freeze_frost" ? spec.color || "#BAE6FD" : primary);
      if (kind !== "freeze_frost") {
        const fh = { h: 0, s: 0, l: 0 };
        baseCol.getHSL(fh);
        if (fh.l < 0.28) baseCol.setHSL(fh.h, Math.min(0.85, Math.max(0.45, fh.s)), 0.34);
      }
      const mat = new THREE.MeshToonMaterial({
        color: baseCol,
        emissive: baseCol,
        emissiveIntensity: kind === "freeze_frost" ? 0.08 : 0.22,
        transparent: true,
        opacity: kind === "freeze_frost" ? 0.78 : 0.9,
      });
      const planeGeo = new THREE.PlaneGeometry(24 * scale, 28 * scale, 18, 20);
      const floodMesh = new THREE.Mesh(planeGeo, mat);
      floodMesh.rotation.x = -Math.PI / 2;
      group.add(floodMesh);

      const iceChunks: THREE.Mesh[] = [];
      const chunkMat = new THREE.MeshToonMaterial({ color: secondary });
      for (let i = 0; i < 12; i++) {
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.35), chunkMat);
        chunk.position.set(Math.sin(i * 2.1) * 3.8, 0.12, Math.cos(i * 1.7) * 3.5);
        chunk.rotation.y = i * 0.7;
        group.add(chunk);
        iceChunks.push(chunk);
      }

      return {
        group,
        spec,
        update: (t, p) => {
          const maxDepth = kind === "freeze_frost" ? 0.22 * scale : 0.48 * scale;
          const level = 0.06 + Math.sin(p * (Math.PI / 2)) * maxDepth;
          floodMesh.position.y = level;
          const pos = planeGeo.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getY(i);
            pos.setZ(i, evaluateGerstnerWave(x, z, t, 1.0).y);
          }
          pos.needsUpdate = true;
          planeGeo.computeVertexNormals();
          for (let i = 0; i < iceChunks.length; i++) {
            const w = evaluateGerstnerWave(iceChunks[i].position.x, iceChunks[i].position.z, t, 1.0);
            iceChunks[i].position.y = level - 0.02 + w.y;
            iceChunks[i].rotation.x = w.dz * 2.0;
            iceChunks[i].rotation.z = -w.dx * 2.0;
          }
        },
      };
    }

    if (kind === "fire_plume" || kind === "steam_vent" || kind === "smoke_billow" || kind === "spark_shower") {
      const count = 14;
      const items: THREE.Mesh[] = [];
      const baseColor =
        kind === "fire_plume"
          ? "#F97316"
          : kind === "spark_shower"
          ? "#FDE047"
          : kind === "steam_vent"
          ? "#E2E8F0"
          : "#475569";
      const useEmissive = kind === "fire_plume" || kind === "spark_shower";
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(
          kind === "fire_plume"
            ? new THREE.ConeGeometry(0.28 * scale, 0.85 * scale, 8)
            : new THREE.DodecahedronGeometry((0.16 + (i % 3) * 0.08) * scale, 0),
          useEmissive
            ? new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? spec.color || baseColor : secondary })
            : new THREE.MeshToonMaterial({ color: spec.color || baseColor, transparent: true, opacity: 0.8 })
        );
        group.add(mesh);
        items.push(mesh);
      }
      group.position.set(...origin);
      return {
        group,
        spec,
        update: (t) => {
          const cycles = t * (kind === "spark_shower" ? 2.2 : 1.1);
          for (let i = 0; i < items.length; i++) {
            const sinceBirth = cycles - i / count;
            items[i].visible = sinceBirth >= 0;
            const cycle = Math.max(0, sinceBirth) % 1;
            const spread = cycle * (0.4 + 1.2 * scale);
            const ang = i * 2.39996;
            items[i].position.set(
              Math.cos(ang) * spread * 0.55 + dir[0] * cycle * 2.2,
              cycle * 3.2 * scale + dir[1] * cycle,
              Math.sin(ang) * spread * 0.55 + dir[2] * cycle * 2.2
            );
            const s = (1 - cycle * 0.55) * (0.65 + Math.min(1, cycles) * 0.6);
            items[i].scale.set(s, s, s);
            items[i].rotation.set(t + i, t * 0.8 + i, 0);
          }
        },
      };
    }

    if (kind === "debris_burst" || kind === "cash_shower" || kind === "projectile_arc" || kind === "structural_collapse") {
      const count = 16;
      const items: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; sx: number; sy: number; sz: number }[] = [];
      for (let i = 0; i < count; i++) {
        const geo =
          kind === "cash_shower"
            ? new THREE.PlaneGeometry(0.28 * scale, 0.14 * scale)
            : new THREE.BoxGeometry((0.18 + (i % 3) * 0.1) * scale, (0.14 + (i % 2) * 0.08) * scale, 0.2 * scale);
        const mat = new THREE.MeshToonMaterial({
          color: kind === "cash_shower" ? "#22C55E" : i % 2 === 0 ? primary : secondary,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geo, mat);
        group.add(mesh);
        const ang = (i / count) * Math.PI * 2;
        items.push({
          mesh,
          vx: Math.cos(ang) * (1.8 + (i % 4) * 0.65),
          vy: 2.8 + (i % 5) * 0.85,
          vz: Math.sin(ang) * (1.8 + (i % 3) * 0.65),
          sx: (i % 3 - 1) * 0.4,
          sy: 0.6 + (i % 4) * 0.3,
          sz: 0,
        });
      }
      group.position.set(...origin);
      return {
        group,
        spec,
        update: (t) => {
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (kind === "cash_shower") {
              const fall = (t * 0.45 + i * 0.13) % 1;
              it.mesh.position.set(Math.sin(t * 2 + i) * 1.8, 3.2 - fall * 3.0, Math.cos(t * 1.6 + i) * 1.4);
              it.mesh.rotation.set(t * 3 + i, t * 2 + i, t);
            } else {
              const y = Math.max(0.08, it.sy + it.vy * t - 4.9 * t * t);
              it.mesh.position.set(it.sx + it.vx * t, y, it.sz + it.vz * t);
              it.mesh.rotation.set(t * 4 + i, t * 3, t * 2);
            }
          }
        },
      };
    }

    if (kind === "force_arrows") {
      // Glowing animated 3D vector arrows showing airflow, hydrostatic stress, torque, or motion
      const arrows: THREE.Group[] = [];
      const arrowColor = spec.color || "#38BDF8";
      const arrowMat = new THREE.MeshBasicMaterial({ color: arrowColor });
      for (let i = 0; i < 6; i++) {
        const aGroup = new THREE.Group();
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * scale, 0.065 * scale, 0.8 * scale, 10), arrowMat);
        shaft.rotation.z = -Math.PI / 2;
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.18 * scale, 0.42 * scale, 12), arrowMat);
        head.rotation.z = -Math.PI / 2;
        head.position.x = 0.55 * scale;
        aGroup.add(shaft, head);
        aGroup.position.set(((i % 3) - 1) * 1.15 * scale, Math.floor(i / 3) * 0.9 * scale + 0.4, (i % 2 - 0.5) * 0.4);
        group.add(aGroup);
        arrows.push(aGroup);
      }
      group.position.set(...origin);
      const yaw = Math.atan2(-dir[2], dir[0]);
      group.rotation.y = yaw;
      return {
        group,
        spec,
        update: (t, p) => {
          for (let i = 0; i < arrows.length; i++) {
            const pulse = ((t * 1.4 + i * 0.18) % 1) * 0.85 * scale;
            arrows[i].position.x = (((i % 3) - 1) * 0.95 * scale) + pulse;
            const s = 0.85 + Math.sin(p * Math.PI) * 0.25;
            arrows[i].scale.set(s, s, s);
          }
        },
      };
    }

    if (kind === "vortex_ribbons") {
      const ribbonMat = new THREE.MeshBasicMaterial({ color: spec.color || "#60A5FA", transparent: true, opacity: 0.78 });
      const rings: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry((0.45 + i * 0.26) * scale, 0.045 * scale, 8, 28, Math.PI * 1.45), ribbonMat);
        ring.rotation.x = Math.PI / 2 + 0.22;
        ring.position.y = i * 0.35 * scale;
        group.add(ring);
        rings.push(ring);
      }
      group.position.set(...origin);
      return {
        group,
        spec,
        update: (t) => {
          for (let i = 0; i < rings.length; i++) {
            rings[i].rotation.z = t * (3.2 + i * 0.6) * (i % 2 === 0 ? 1 : -1);
          }
        },
      };
    }

    // liquid_leak / shockwave_ring fallback
    const ringMat = new THREE.MeshBasicMaterial({ color: primary, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.9, 32), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(origin[0], 0.08, origin[2]);
    group.add(ring);
    return {
      group,
      spec,
      update: (_, p) => {
        const s = 0.5 + p * 6.5 * scale;
        ring.scale.set(s, s, s);
        ringMat.opacity = Math.max(0, 0.85 * (1 - p));
      },
    };
  }
}
