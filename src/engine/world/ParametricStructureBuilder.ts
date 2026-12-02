import * as THREE from "three";
import { ProceduralPrimitiveSpec, WorldSignSpec, WorldStructureSpec } from "../fdl";
import { WorldTextures } from "./WorldTextures";

/**
 * Purely Parametric 3D Structure, Landmark & World-Signage Factory.
 * Dynamically constructs detailed centerpiece structures, gauges, architectural labels,
 * and state transitions (intact -> strained -> leaking -> ruptured -> collapsed)
 * for ANY story screenplay with zero story hardcoding.
 */
export class ParametricStructureBuilder {
  private static primitiveCache = new Map<string, THREE.BufferGeometry>();
  private static inkMaterial = new THREE.MeshBasicMaterial({
    color: "#141414",
    side: THREE.BackSide,
  });

  public static addOutline(mesh: THREE.Mesh, scale = 1.035) {
    const outline = new THREE.Mesh(mesh.geometry, this.inkMaterial);
    outline.scale.set(scale, scale, scale);
    mesh.add(outline);
  }

  public static buildStructure(spec: WorldStructureSpec, smooth = false): {
    group: THREE.Group;
    update: (t: number, sceneProgress: number) => void;
  } {
    const root = new THREE.Group();
    root.name = `struct_${spec.id || spec.kind}`;
    root.position.set(...(spec.position ?? [0, 0, -4]));
    if (spec.rotationY) root.rotation.y = spec.rotationY;
    const rawScale = spec.scale ?? [1, 1, 1];
    const clampedScale: [number, number, number] = [
      Math.max(0.5, Math.min(1.8, rawScale[0])),
      Math.max(0.5, Math.min(1.8, rawScale[1])),
      Math.max(0.5, Math.min(1.8, rawScale[2])),
    ];
    root.scale.set(...clampedScale);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const primaryColor = spec.color || "#475569";
    const accentColor = spec.accentColor || "#94A3B8";
    const style = spec.materialStyle || (spec.kind === "wooden_vat" || spec.kind === "dock_pier" ? "wood" : spec.kind.includes("brick") ? "brick" : "steel");

    const custom = Boolean(spec.primitives?.length);
    const mainTex = custom ? null :
      style === "steel"
        ? WorldTextures.getRivetedSteel(primaryColor, 3, 2)
        : style === "brick"
        ? WorldTextures.getBrickWall(primaryColor, 2, 2)
        : style === "wood"
        ? WorldTextures.getWoodPlanks(primaryColor, 2, 2)
        : WorldTextures.getStoneBlocks(primaryColor, 3, 3);

    const mainMat = new THREE.MeshToonMaterial({ map: mainTex, color: "#FFFFFF" });
    const trimMat = new THREE.MeshToonMaterial({ color: accentColor });
    const darkMat = new THREE.MeshToonMaterial({ color: "#1E293B" });
    const windowMat = new THREE.MeshBasicMaterial({ color: "#FDE68A" });

    let leakParticles: THREE.Mesh[] = [];
    let crackMeshes: THREE.Mesh[] = [];
    let frostOverlays: THREE.Mesh[] = [];
    let dynamicParts: THREE.Object3D[] = [];
    const animatedNodes: { mesh: THREE.Mesh; prim: ProceduralPrimitiveSpec; base: THREE.Vector3; restRotation: THREE.Euler }[] = [];

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      outline = true
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      bodyGroup.add(m);
      if (outline) this.addOutline(m, 1.025);
      return m;
    };

    const kind = spec.kind.toLowerCase();

    if (spec.primitives && spec.primitives.length > 0) {
      // Custom AI-composed compound 3D assembly driven purely by Web/Gemini spec (zero hardcoded presets!)
      for (const prim of spec.primitives) {
        const pColor = prim.color || primaryColor;
        const pStyle = prim.materialStyle || style;
        const pTex =
          pStyle === "brick"
            ? WorldTextures.getBrickWall(pColor, 2, 2)
            : pStyle === "wood"
            ? WorldTextures.getWoodPlanks(pColor, 2, 2)
            : pStyle === "stone"
            ? WorldTextures.getStoneBlocks(pColor, 2, 2)
            : pStyle === "steel"
            ? WorldTextures.getRivetedSteel(pColor, 2, 2)
            : undefined;
        const pMat = pStyle === "emissive" ? new THREE.MeshBasicMaterial({ color: pColor })
          : pStyle === "metal" ? new THREE.MeshStandardMaterial({ color: pColor, metalness: 0.22, roughness: 0.36 })
          : pStyle === "solid" ? new THREE.MeshStandardMaterial({ color: pColor, roughness: 0.87 })
          : pTex
          ? new THREE.MeshToonMaterial({ map: pTex, color: "#FFFFFF" })
          : new THREE.MeshToonMaterial({
              color: pColor,
              transparent: pStyle === "glass",
              opacity: pStyle === "glass" ? 0.72 : 1.0,
            });
        const key = `${prim.shape}:${smooth}${prim.profile ? JSON.stringify(prim.profile) : ""}`;
        let geo = this.primitiveCache.get(key);
        if (!geo) {
          if (prim.shape === "cylinder") geo = new THREE.CylinderGeometry(0.5, 0.5, 1, smooth ? 32 : 18);
          else if (prim.shape === "sphere") geo = new THREE.SphereGeometry(0.5, smooth ? 28 : 18, smooth ? 18 : 14);
          else if (prim.shape === "cone") geo = new THREE.ConeGeometry(0.5, 1, smooth ? 20 : 14);
          else if (prim.shape === "torus") geo = new THREE.TorusGeometry(0.5, 0.14, smooth ? 14 : 10, smooth ? 44 : 24);
          else if (prim.shape === "lathe" && prim.profile && prim.profile.length >= 2) {
            geo = new THREE.LatheGeometry(prim.profile.map(([r, y]) => new THREE.Vector2(r, y)), smooth ? 56 : 28);
          } else geo = new THREE.BoxGeometry(1, 1, 1);
          this.primitiveCache.set(key, geo);
        }
        const m = new THREE.Mesh(geo, pMat);
        m.position.set(...(prim.position ?? [0, 0.5, 0]));
        if (prim.rotation) m.rotation.set(...prim.rotation);
        m.scale.set(...(prim.scale ?? [1, 1, 1]));
        bodyGroup.add(m);
        if (!smooth) this.addOutline(m, 1.028);
        if (prim.motion || prim.oscillation || (prim.animate && prim.animate !== "none")) {
          animatedNodes.push({ mesh: m, prim, base: m.position.clone(), restRotation: m.rotation.clone() });
        }
      }
    } else if (kind.includes("cutaway") || kind.includes("cross_section") || kind.includes("strata") || kind.includes("pendulum")) {
      // Exposed cutaway scientific / mechanical diagram showing internal liquid pressure, gears, or strata
      if (kind.includes("pendulum") || kind.includes("gear") || kind.includes("mechanism")) {
        addPart(new THREE.BoxGeometry(3.8, 3.2, 0.35), mainMat, 0, 1.6, -0.45);
        addPart(new THREE.BoxGeometry(0.28, 3.4, 1.05), darkMat, -1.9, 1.7, 0);
        addPart(new THREE.BoxGeometry(0.28, 3.4, 1.05), darkMat, 1.9, 1.7, 0);
        addPart(new THREE.BoxGeometry(4.1, 0.28, 1.1), trimMat, 0, 3.35, 0);
        const gear = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.22, 16), trimMat);
        gear.rotation.x = Math.PI / 2;
        gear.position.set(-0.7, 2.2, 0.05);
        bodyGroup.add(gear);
        this.addOutline(gear);
        dynamicParts.push(gear);
        const pivot = new THREE.Group();
        pivot.position.set(0.65, 3.05, 0.22);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.12), darkMat);
        arm.position.y = -1.0;
        const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 18), new THREE.MeshToonMaterial({ color: "#EF4444" }));
        bob.rotation.x = Math.PI / 2;
        bob.position.y = -2.0;
        pivot.add(arm, bob);
        bodyGroup.add(pivot);
        pivot.userData = { swingPendulum: true };
        dynamicParts.push(pivot);
      } else if (kind.includes("strata")) {
        const layers = [
          { h: 0.75, y: 0.37, c: "#475569" },
          { h: 0.65, y: 1.07, c: "#78350F" },
          { h: 0.55, y: 1.67, c: "#92400E" },
          { h: 0.38, y: 2.13, c: "#22C55E" },
        ];
        for (const l of layers) {
          addPart(new THREE.BoxGeometry(6.4, l.h, 2.4), new THREE.MeshToonMaterial({ color: l.c }), 0, l.y, 0);
        }
        addPart(new THREE.CylinderGeometry(0.32, 0.32, 2.8, 16), trimMat, 0, 1.5, 0.15);
      } else {
        // Cutaway open-front industrial vat/tank proportioned cleanly for 9:16 portrait framing
        const r = 1.52;
        const h = 3.75;
        const shellGeo = new THREE.CylinderGeometry(r, r, h, 28, 1, true, Math.PI * 0.52, Math.PI * 0.96);
        const shellMat = new THREE.MeshToonMaterial({ map: WorldTextures.getRivetedSteel(primaryColor, 3, 2), color: "#FFFFFF", side: THREE.DoubleSide });
        addPart(shellGeo, shellMat, 0, h / 2, 0, false);
        addPart(new THREE.CylinderGeometry(r * 1.03, r * 1.03, 0.2, 28), darkMat, 0, 0.1, 0);

        // Bright silver cross-section slice rims so viewer immediately recognizes cutaway diagram
        const sliceMat = new THREE.MeshBasicMaterial({ color: "#E2E8F0" });
        for (const sx of [-1, 1]) {
          addPart(new THREE.BoxGeometry(0.18, h, 0.28), sliceMat, sx * r * 0.98, h / 2, 0.18, true);
        }

        // Illuminated warm caramel-amber cutaway liquid core (half-cylinder facing camera cleanly)
        const fluidMat = new THREE.MeshToonMaterial({
          color: "#B45309",
          transparent: true,
          opacity: 0.88,
        });
        const coreFluid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.84, h * 0.72, 22), fluidMat);
        coreFluid.position.set(0, h * 0.36 + 0.14, -0.08);
        bodyGroup.add(coreFluid);
        this.addOutline(coreFluid, 1.02);

        // Bright golden foam crust top + 12 luminous rising CO2 pressure bubbles + red stress bars
        const topFoam = new THREE.Mesh(
          new THREE.CylinderGeometry(r * 0.83, r * 0.83, 0.14, 22),
          new THREE.MeshBasicMaterial({ color: "#FBBF24" })
        );
        topFoam.position.set(0, h * 0.72 + 0.14, -0.08);
        bodyGroup.add(topFoam);

        const bubMat = new THREE.MeshBasicMaterial({ color: "#FEF08A" });
        for (let bi = 0; bi < 12; bi++) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.13 + (bi % 3) * 0.045, 10, 8), bubMat);
          b.position.set(((bi % 5) - 2) * 0.45, 0.75 + bi * 0.28, r * 0.78);
          bodyGroup.add(b);
          leakParticles.push(b);
        }
        const stressMat = new THREE.MeshBasicMaterial({ color: "#EF4444" });
        for (const hy of [1.2, 2.2, 3.2]) {
          addPart(new THREE.TorusGeometry(r * 0.94, 0.045, 8, 28, Math.PI * 0.85), stressMat, 0, hy, 0.15, false);
        }
      }
    } else if (kind === "cylindrical_tank" || kind === "wooden_vat") {
      const r = 2.0;
      const h = 5.4;
      const cylMat = new THREE.MeshToonMaterial({
        map: kind === "wooden_vat" ? WorldTextures.getWoodPlanks(primaryColor, 4, 2) : WorldTextures.getRivetedSteel(primaryColor, 4, 3),
        color: "#FFFFFF",
      });
      addPart(new THREE.CylinderGeometry(r * 0.98, r, h, 28), cylMat, 0, h / 2, 0);
      // Conical cap + catwalk railing
      addPart(new THREE.ConeGeometry(r * 1.03, 0.75, 28), trimMat, 0, h + 0.37, 0);
      addPart(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.14, 28), darkMat, 0, 0.07, 0);
      // Horizontal reinforcement bands / iron hoops
      for (const y of [0.8, 1.9, 3.0, 4.1, 5.1]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, 0.055, 8, 32), darkMat);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.set(0, y, 0);
        bodyGroup.add(hoop);
        dynamicParts.push(hoop);
      }
      // Ladder up front-right side
      for (const lx of [-0.18, 0.18]) {
        addPart(new THREE.CylinderGeometry(0.025, 0.025, h, 8), darkMat, 1.55 + lx, h / 2, 1.38, false);
      }
      for (let ly = 0.4; ly < h; ly += 0.42) {
        addPart(new THREE.BoxGeometry(0.38, 0.035, 0.035), darkMat, 1.55, ly, 1.38, false);
      }
      // Strain cracks & rupture seam
      if (spec.state === "strained" || spec.state === "leaking" || spec.state === "cracked" || spec.state === "ruptured") {
        const leakColor = accentColor !== "#94A3B8" ? accentColor : "#4A2312";
        const crackMat = new THREE.MeshBasicMaterial({ color: "#090D16" });
        const leakMat = new THREE.MeshToonMaterial({ color: leakColor });
        for (let ci = 0; ci < 3; ci++) {
          const crack = new THREE.Mesh(new THREE.BoxGeometry(0.08 + ci * 0.04, 1.1 + ci * 0.3, 0.06), crackMat);
          crack.position.set((ci - 1) * 0.45, 2.2 + (ci % 2) * 0.5, r * 0.99);
          crack.rotation.z = (ci - 1) * 0.28;
          bodyGroup.add(crack);
          crackMeshes.push(crack);
        }
        if (spec.state === "leaking" || spec.state === "ruptured") {
          for (let li = 0; li < 6; li++) {
            const drop = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (li % 3) * 0.04, 10, 8), leakMat);
            drop.position.set(-0.2 + (li % 3) * 0.2, 2.2 - li * 0.35, r + 0.08);
            bodyGroup.add(drop);
            leakParticles.push(drop);
          }
          // Base puddle
          const puddle = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.06, 20), leakMat);
          puddle.position.set(0, 0.03, r * 0.7);
          bodyGroup.add(puddle);
        }
      }
    } else if (kind === "suspension_bridge") {
      // Deck, cables, dual towers
      addPart(new THREE.BoxGeometry(11.5, 0.42, 2.8), mainMat, 0, 1.8, 0);
      for (const tx of [-3.4, 3.4]) {
        addPart(new THREE.BoxGeometry(0.65, 5.0, 2.9), trimMat, tx, 2.5, 0);
        addPart(new THREE.BoxGeometry(0.8, 0.35, 3.2), darkMat, tx, 4.95, 0);
      }
      // Suspension cables
      for (const z of [-1.25, 1.25]) {
        for (let i = -5; i <= 4; i++) {
          const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 8), darkMat);
          seg.position.set(i + 0.5, 3.15 + Math.abs(i + 0.5) * 0.16, z);
          seg.rotation.z = Math.PI / 2 - (i + 0.5) * 0.05;
          bodyGroup.add(seg);
        }
      }
      dynamicParts.push(bodyGroup);
    } else if (kind === "stone_dam") {
      addPart(new THREE.BoxGeometry(12.0, 6.2, 2.4), mainMat, 0, 3.1, 0);
      for (const gx of [-3.5, 0, 3.5]) {
        addPart(new THREE.BoxGeometry(1.2, 2.6, 0.25), darkMat, gx, 1.3, 1.25, false);
      }
      // Spillway crest
      addPart(new THREE.BoxGeometry(12.3, 0.38, 2.7), trimMat, 0, 6.25, 0);
    } else if (kind === "spacecraft") {
      addPart(new THREE.CylinderGeometry(0.75, 1.15, 4.2, 18), mainMat, 0, 2.5, 0);
      addPart(new THREE.ConeGeometry(0.75, 1.3, 18), trimMat, 0, 5.25, 0);
      addPart(new THREE.CylinderGeometry(0.45, 0.68, 0.55, 14), darkMat, 0, 0.28, 0);
      for (const sx of [-1, 1]) {
        addPart(new THREE.BoxGeometry(1.8, 0.9, 0.08), new THREE.MeshToonMaterial({ color: "#2563EB" }), sx * 1.75, 2.7, 0);
      }
    } else if (kind === "locomotive") {
      addPart(new THREE.BoxGeometry(5.6, 1.4, 2.1), darkMat, 0, 1.0, 0);
      const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 3.4, 18), mainMat);
      boiler.rotation.z = Math.PI / 2;
      boiler.position.set(-0.6, 2.05, 0);
      bodyGroup.add(boiler);
      this.addOutline(boiler);
      addPart(new THREE.BoxGeometry(1.7, 1.85, 2.0), trimMat, 1.8, 2.15, 0);
      addPart(new THREE.CylinderGeometry(0.24, 0.18, 0.95, 12), darkMat, -1.8, 3.0, 0);
      for (const wx of [-1.8, -0.5, 0.8, 2.0]) {
        for (const wz of [-1.08, 1.08]) {
          const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 14), darkMat);
          w.rotation.x = Math.PI / 2;
          w.position.set(wx, 0.42, wz);
          bodyGroup.add(w);
        }
      }
    } else if (kind === "ship_hull") {
      addPart(new THREE.BoxGeometry(6.8, 1.9, 2.8), mainMat, 0, 1.1, 0);
      addPart(new THREE.BoxGeometry(2.6, 1.45, 2.2), new THREE.MeshToonMaterial({ color: "#F1F5F9" }), -0.4, 2.7, 0);
      addPart(new THREE.CylinderGeometry(0.32, 0.36, 1.5, 12), darkMat, 0.1, 3.8, 0);
    } else if (kind === "vault_door") {
      addPart(new THREE.BoxGeometry(4.2, 4.2, 0.55), darkMat, 0, 2.1, 0);
      const door = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.35, 28), mainMat);
      door.rotation.x = Math.PI / 2;
      door.position.set(0, 2.05, 0.25);
      bodyGroup.add(door);
      this.addOutline(door);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.055, 8, 24), trimMat);
      wheel.position.set(0, 2.05, 0.48);
      bodyGroup.add(wheel);
      dynamicParts.push(wheel);
    } else if (kind === "console_bank" || kind === "desk_counter") {
      addPart(new THREE.BoxGeometry(3.4, 0.95, 1.25), mainMat, 0, 0.48, 0);
      addPart(new THREE.BoxGeometry(3.6, 0.12, 1.38), trimMat, 0, 0.98, 0);
      // Monitor / lamp accent
      addPart(new THREE.BoxGeometry(0.9, 0.6, 0.18), darkMat, -0.8, 1.35, -0.25);
      addPart(new THREE.PlaneGeometry(0.76, 0.46), new THREE.MeshBasicMaterial({ color: "#38BDF8" }), -0.8, 1.35, -0.15, false);
    } else if (kind === "monolith_mesa") {
      for (let i = 0; i < 4; i++) {
        const taper = 1 - i * 0.14;
        addPart(new THREE.BoxGeometry(5.5 * taper, 1.35, 3.2 * taper), mainMat, 0, i * 1.3 + 0.68, 0);
      }
    } else if (kind === "tree_cluster") {
      for (const [tx, tz, sc] of [[-0.9, 0.2, 1.0], [0.8, -0.3, 0.85], [0.0, 0.6, 1.15]]) {
        addPart(new THREE.CylinderGeometry(0.14 * sc, 0.2 * sc, 1.5 * sc, 8), trimMat, tx, 0.75 * sc, tz);
        addPart(new THREE.ConeGeometry(0.95 * sc, 2.2 * sc, 10), mainMat, tx, 2.1 * sc, tz);
      }
    } else if (kind === "dock_pier") {
      addPart(new THREE.BoxGeometry(5.4, 0.22, 4.0), mainMat, 0, 0.8, 0);
      for (const px of [-2.2, 0, 2.2]) {
        for (const pz of [-1.6, 1.6]) {
          addPart(new THREE.CylinderGeometry(0.14, 0.16, 1.4, 10), darkMat, px, 0.45, pz);
        }
      }
    } else if (/stack|tower|chimney|spire|lighthouse|obelisk/.test(kind)) {
      addPart(new THREE.BoxGeometry(2.4, 6.2, 2.4), mainMat, 0, 3.1, 0);
      addPart(new THREE.ConeGeometry(1.9, 1.6, 4), darkMat, 0, 7.0, 0).rotation.y = Math.PI / 4;
      if (/clock/.test(kind)) {
        addPart(new THREE.CylinderGeometry(0.65, 0.65, 0.1, 20), windowMat, 0, 4.8, 1.24, false).rotation.x = Math.PI / 2;
      }
    } else if (/tank|vat|silo|boiler|drum|cistern|reactor/.test(kind)) {
      const r = 1.9;
      const h = 5.0;
      addPart(new THREE.CylinderGeometry(r * 0.98, r, h, 24), mainMat, 0, h / 2, 0);
      addPart(new THREE.ConeGeometry(r * 1.03, 0.7, 24), trimMat, 0, h + 0.35, 0);
      addPart(new THREE.CylinderGeometry(r * 1.04, r * 1.04, 0.14, 24), darkMat, 0, 0.07, 0);
    } else if (/bridge|viaduct|overpass|aqueduct/.test(kind)) {
      addPart(new THREE.BoxGeometry(10.5, 0.45, 2.4), darkMat, 0, 1.8, 0);
      for (const px of [-3.4, 3.4]) {
        addPart(new THREE.BoxGeometry(0.75, 4.8, 0.75), trimMat, px, 2.4, 0);
      }
    } else {
      // Arbitrary building, factory, hall, warehouse, shop, station, courtyard edifice
      const bw = /warehouse|hall|station|hangar/.test(kind) ? 6.2 : 4.8;
      const bh = /warehouse|shop|cottage/.test(kind) ? 4.4 : 6.0;
      const bd = 4.0;
      const brickMat = new THREE.MeshToonMaterial({
        map: WorldTextures.getBrickWall(primaryColor, 2, 3),
        color: "#FFFFFF",
      });
      addPart(new THREE.BoxGeometry(bw, bh, bd), brickMat, 0, bh / 2, 0);
      // Cornice & Roof
      addPart(new THREE.BoxGeometry(bw + 0.35, 0.28, bd + 0.35), darkMat, 0, bh + 0.14, 0);
      addPart(new THREE.BoxGeometry(bw * 0.75, 0.8, bd * 0.75), trimMat, 0, bh + 0.65, 0);
      // Framed windows & door
      const door = addPart(new THREE.BoxGeometry(1.0, 1.9, 0.14), darkMat, 0, 0.95, bd / 2 + 0.02, false);
      addPart(new THREE.BoxGeometry(1.2, 0.16, 0.22), trimMat, door.position.x, 1.98, bd / 2 + 0.04, false);
      for (const wy of [2.8, 4.5]) {
        if (wy > bh - 0.8) continue;
        for (const wx of [-bw * 0.3, 0, bw * 0.3]) {
          addPart(new THREE.BoxGeometry(0.62, 1.0, 0.1), windowMat, wx, wy, bd / 2 + 0.02, false);
          addPart(new THREE.BoxGeometry(0.76, 0.12, 0.18), trimMat, wx, wy + 0.56, bd / 2 + 0.03, false);
        }
      }
    }

    // Optional architectural nameplate on front of structure
    if (spec.label) {
      const sign = this.buildSign({
        text: spec.label,
        style: "street_sign",
        position: [0, 2.8, 2.25],
        scale: 0.72,
      });
      bodyGroup.add(sign.group);
    }

    // Frozen state ice crystal overlay
    if (spec.state === "frozen") {
      const iceMat = new THREE.MeshToonMaterial({ color: "#BAE6FD", transparent: true, opacity: 0.72 });
      const iceCap = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), iceMat);
      iceCap.scale.set(1.3, 0.45, 1.3);
      iceCap.position.set(0, 0.3, 1.4);
      bodyGroup.add(iceCap);
      frostOverlays.push(iceCap);
    }

    const update = (t: number, sceneProgress: number) => {
      const stateProg = Math.min(1, Math.max(0, (spec.stateProgress ?? sceneProgress)));
      if (spec.state === "strained") {
        // Bulge & shudder under extreme pressure
        const pulse = 1 + Math.sin(t * 14) * 0.018 * (0.4 + stateProg * 0.6);
        bodyGroup.scale.set(pulse, 1, pulse);
        bodyGroup.rotation.z = Math.sin(t * 21) * 0.015;
      } else if (spec.state === "ruptured") {
        bodyGroup.rotation.z = Math.sin(stateProg * Math.PI) * 0.035;
        for (let ci = 0; ci < crackMeshes.length; ci++) {
          crackMeshes[ci].scale.y = 0.7 + stateProg * 1.1;
        }
      } else if (spec.state === "collapsed") {
        bodyGroup.position.y = -stateProg * 1.4;
        bodyGroup.rotation.z = stateProg * 0.22;
        bodyGroup.rotation.x = stateProg * 0.14;
      }

      // Leak drops flowing downward
      for (let li = 0; li < leakParticles.length; li++) {
        const drop = leakParticles[li];
        drop.position.y = 2.6 - ((t * 1.8 + li * 0.35) % 2.4);
      }

      // Wheel spin on vault doors + custom primitive part animations
      if (kind === "vault_door" && dynamicParts[0]) {
        dynamicParts[0].rotation.z = t * 1.8;
      }
      for (const dp of dynamicParts) {
        if ((dp as any)?.userData?.swingPendulum) {
          dp.rotation.z = Math.sin(t * 2.6) * 0.42;
        }
      }
      for (const { mesh, prim, base, restRotation } of animatedNodes) {
        if (prim.motion) {
          const { startFraction, endFraction, offset } = prim.motion;
          const eased = endFraction > startFraction
            ? THREE.MathUtils.smoothstep(sceneProgress, startFraction, endFraction)
            : Number(sceneProgress >= startFraction);
          mesh.position.fromArray(offset).multiplyScalar(eased).add(base);
        } else {
          mesh.position.copy(base);
        }
        mesh.rotation.copy(restRotation);
        if (prim.oscillation && prim.oscillation.endFraction > prim.oscillation.startFraction) {
          const { startFraction, endFraction, rotation, cycles } = prim.oscillation;
          const p = THREE.MathUtils.clamp((sceneProgress - startFraction) / (endFraction - startFraction), 0, 1);
          const w = Math.sin(p * 2 * Math.PI * cycles) * (1 - p) ** 2;
          mesh.rotation.set(restRotation.x + rotation[0] * w, restRotation.y + rotation[1] * w, restRotation.z + rotation[2] * w);
        }
        if (prim.animate === "spin_y") mesh.rotation.y += t * 1.8;
        else if (prim.animate === "spin_z") mesh.rotation.z += t * 2.2;
        else if (prim.animate === "bob") mesh.position.y += Math.sin(t * 3.0) * 0.16;
        else if (prim.animate === "sway") mesh.rotation.z += Math.sin(t * 2.2) * 0.14;
        else if (prim.animate === "tilt") mesh.rotation.x += Math.sin(t * 2.5) * 0.12;
      }
    };

    return { group: root, update };
  }

  public static buildSign(spec: WorldSignSpec): {
    group: THREE.Group;
    update: (t: number, progress: number) => void;
  } {
    const group = new THREE.Group();
    group.name = `sign_${spec.text.slice(0, 16)}`;
    group.position.set(...(spec.position ?? [1.1, 0, -2.5]));
    if (spec.rotationY) group.rotation.y = spec.rotationY;
    const sc = Math.max(0.55, Math.min(0.92, spec.scale ?? 0.82));
    group.scale.set(sc, sc, sc);

    const style = spec.style ?? "wooden_board";
    const postMat = new THREE.MeshToonMaterial({ color: "#334155" });

    // Timber or Iron Signpost (grounded to y=0 unless elevated sign)
    if ((spec.position?.[1] ?? 0) < 0.5) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 10), postMat);
      post.position.set(0, 1.1, 0);
      group.add(post);
      this.addOutline(post, 1.06);
    }

    const initialVal = spec.value ?? 0.65;
    const tex = WorldTextures.createSignTexture(
      spec.text,
      spec.subtext ?? "",
      style,
      initialVal,
      spec.dangerThreshold ?? 0.75
    );

    const boardMat = new THREE.MeshBasicMaterial({ map: tex });
    const frameMat = new THREE.MeshToonMaterial({ color: "#1E293B" });
    const yBoard = (spec.position?.[1] ?? 0) < 0.5 ? 2.1 : 0;

    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.76, 0.1), frameMat);
    frame.position.set(0, yBoard, 0);
    group.add(frame);
    this.addOutline(frame, 1.03);

    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.68), boardMat);
    face.position.set(0, yBoard, 0.056);
    group.add(face);

    const update = (t: number, progress: number) => {
      if (style === "gauge_dial") {
        // Quantize dynamic gauge reading (~20 discrete steps) and dispose previous texture to avoid GPU VRAM leaks
        const base = spec.value ?? 0.5 + progress * 0.45;
        const rawVal = Math.max(0.05, Math.min(1, base + Math.sin(t * 9) * 0.04));
        const val = Math.round(rawVal * 20) / 20;
        const nextTex = WorldTextures.createSignTexture(
          spec.text,
          spec.subtext ?? "",
          style,
          val,
          spec.dangerThreshold ?? 0.75
        );
        if (boardMat.map !== nextTex) {
          boardMat.map = nextTex;
          boardMat.needsUpdate = true;
        }
      }
    };

    return { group, update };
  }
}
