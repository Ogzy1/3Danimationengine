import * as THREE from "three";

/**
 * Procedural High-Detail Kit (AES-3.0)
 * Generates true mechanical 3D assets with rivets, bevels, pistons,
 * hazard stripes, and foley contact geometry matching viral animation standards.
 */
export class ProceduralDetailKit {
  /**
   * Constructs a high-detail fortified industrial blast door assembly
   */
  public static createHeavyBlastDoor(): {
    group: THREE.Group;
    hatchGroup: THREE.Group;
    wheelMesh: THREE.Group;
    steamPipes: THREE.Group;
    warningKlaxon: THREE.PointLight;
  } {
    const doorAssembly = new THREE.Group();
    doorAssembly.name = "heavy_blast_door_assembly";

    const steelMat = new THREE.MeshStandardMaterial({
      color: "#2C3440",
      roughness: 0.45,
      metalness: 0.65,
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: "#181E24",
      roughness: 0.6,
      metalness: 0.7,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: "#E2E8F0",
      roughness: 0.15,
      metalness: 0.9,
    });
    const hazardMat = new THREE.MeshBasicMaterial({ color: "#F59E0B" });
    const darkHazardMat = new THREE.MeshBasicMaterial({ color: "#111827" });
    const rivetMat = new THREE.MeshStandardMaterial({
      color: "#64748B",
      roughness: 0.3,
      metalness: 0.8,
    });

    // 1. Heavy Outer Portal Flange (Beveled octagonal/cylindrical steel frame)
    const portalFrame = new THREE.Mesh(
      new THREE.CylinderGeometry(1.85, 1.85, 0.35, 32),
      darkSteelMat
    );
    portalFrame.rotation.x = Math.PI / 2;
    portalFrame.position.set(0, 1.85, -2.95);
    doorAssembly.add(portalFrame);

    // Flange Hex Bolts Ring (24 hexagonal rivets around outer perimeter)
    for (let bi = 0; bi < 24; bi++) {
      const angle = (bi / 24) * Math.PI * 2;
      const bx = Math.cos(angle) * 1.72;
      const by = Math.sin(angle) * 1.72 + 1.85;
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 6), rivetMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(bx, by, -2.76);
      doorAssembly.add(bolt);
    }

    // 2. Yellow & Black Hazard Stripe Perimeter Arch
    for (let hi = 0; hi < 18; hi++) {
      const angle = (hi / 18) * Math.PI + Math.PI; // Upper arch
      const hx = Math.cos(angle) * 1.58;
      const hy = Math.sin(angle) * 1.58 + 1.85;
      const stripePiece = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.05, 0.04),
        hi % 2 === 0 ? hazardMat : darkHazardMat
      );
      stripePiece.rotation.z = angle + Math.PI / 2;
      stripePiece.position.set(hx, hy, -2.75);
      doorAssembly.add(stripePiece);
    }

    // 3. Sliding Hatch Door Group
    const hatchGroup = new THREE.Group();
    hatchGroup.position.set(0, 1.85, -2.85);
    doorAssembly.add(hatchGroup);

    // Thick Reinforced Door Disc with recessed center pan
    const hatchCore = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 0.22, 32), steelMat);
    hatchCore.rotation.x = Math.PI / 2;
    hatchGroup.add(hatchCore);

    // Outer Heavy Rim
    const hatchRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.08, 12, 32),
      darkSteelMat
    );
    hatchGroup.add(hatchRim);

    // Cross Bracing Girders (X-Pattern reinforcement on face)
    const braceMat = new THREE.MeshStandardMaterial({
      color: "#374151",
      roughness: 0.5,
      metalness: 0.5,
    });
    const brace1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.65, 0.06), braceMat);
    brace1.rotation.z = Math.PI / 4;
    brace1.position.z = 0.12;
    hatchGroup.add(brace1);

    const brace2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.65, 0.06), braceMat);
    brace2.rotation.z = -Math.PI / 4;
    brace2.position.z = 0.12;
    hatchGroup.add(brace2);

    // 4. Heavy 6-Spoke Industrial Locking Wheel
    const wheelGroup = new THREE.Group();
    wheelGroup.position.set(0, 0, 0.18);
    hatchGroup.add(wheelGroup);

    // Center Gear Hub
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.12, 16), steelMat);
    hub.rotation.x = Math.PI / 2;
    wheelGroup.add(hub);

    // Heavy Torus Outer Rim
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.44, 0.045, 12, 32),
      hazardMat
    );
    wheelGroup.add(wheelRim);

    // 6 Tubular Spokes with Hand Grips
    for (let si = 0; si < 6; si++) {
      const sang = (si / 6) * Math.PI * 2;
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.024, 0.024, 0.42, 10),
        steelMat
      );
      spoke.rotation.z = sang + Math.PI / 2;
      spoke.position.set((Math.cos(sang) * 0.42) / 2, (Math.sin(sang) * 0.42) / 2, 0);
      wheelGroup.add(spoke);

      // Turned Grip on outer rim
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 10), chromeMat);
      grip.position.set(Math.cos(sang) * 0.44, Math.sin(sang) * 0.44, 0.06);
      grip.rotation.x = Math.PI / 2;
      wheelGroup.add(grip);
    }

    // Radial Locking Deadbolts (6 heavy steel cylinders extending into frame)
    for (let di = 0; di < 6; di++) {
      const dang = (di / 6) * Math.PI * 2 + Math.PI / 6;
      const bolt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.38, 12),
        chromeMat
      );
      bolt.rotation.z = dang + Math.PI / 2;
      bolt.position.set(Math.cos(dang) * 1.35, Math.sin(dang) * 1.35, 0.06);
      hatchGroup.add(bolt);
    }

    // 5. Dual Hydraulic Actuator Cylinders (Top & Bottom)
    const pistonGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.65, 16);
    const rodGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.55, 16);

    // Top Hydraulic Ram
    const pTop = new THREE.Mesh(pistonGeo, darkSteelMat);
    pTop.position.set(-1.15, 2.75, -2.65);
    doorAssembly.add(pTop);
    const rTop = new THREE.Mesh(rodGeo, chromeMat);
    rTop.position.set(-0.95, 2.45, -2.65);
    doorAssembly.add(rTop);

    // Bottom Hydraulic Ram
    const pBot = new THREE.Mesh(pistonGeo, darkSteelMat);
    pBot.position.set(-1.15, 0.95, -2.65);
    doorAssembly.add(pBot);
    const rBot = new THREE.Mesh(rodGeo, chromeMat);
    rBot.position.set(-0.95, 1.25, -2.65);
    doorAssembly.add(rBot);

    // 6. Analog Pressure Gauges (With red emergency needle)
    const gaugeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 16), steelMat);
    gaugeBody.rotation.x = Math.PI / 2;
    gaugeBody.position.set(-0.75, 2.15, -2.7);
    doorAssembly.add(gaugeBody);

    const gaugeFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.08, 16),
      new THREE.MeshBasicMaterial({ color: "#FEF08A" })
    );
    gaugeFace.position.set(-0.75, 2.15, -2.67);
    doorAssembly.add(gaugeFace);

    const needle = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.065, 0.005),
      new THREE.MeshBasicMaterial({ color: "#EF4444" })
    );
    needle.position.set(-0.75, 2.17, -2.66);
    needle.rotation.z = -0.6; // High pressure angle
    doorAssembly.add(needle);

    // 7. High-Pressure Steam Vent Pipes & Nozzles
    const steamPipes = new THREE.Group();
    doorAssembly.add(steamPipes);

    const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.2, 12);
    const pipeL = new THREE.Mesh(pipeGeo, steelMat);
    pipeL.position.set(-1.85, 2.2, -2.6);
    steamPipes.add(pipeL);

    const pipeR = new THREE.Mesh(pipeGeo, steelMat);
    pipeR.position.set(1.85, 2.2, -2.6);
    steamPipes.add(pipeR);

    // Vent Nozzles
    const nozzleL = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 10), darkSteelMat);
    nozzleL.rotation.z = Math.PI / 3;
    nozzleL.position.set(-1.8, 3.1, -2.55);
    steamPipes.add(nozzleL);

    const nozzleR = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 10), darkSteelMat);
    nozzleR.rotation.z = -Math.PI / 3;
    nozzleR.position.set(1.8, 3.1, -2.55);
    steamPipes.add(nozzleR);

    // 8. Warning Klaxon Light (Flashing Red/Amber)
    const klaxonLight = new THREE.PointLight("#EF4444", 0, 15);
    klaxonLight.position.set(0, 3.75, -2.5);
    doorAssembly.add(klaxonLight);

    const klaxonDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 12),
      new THREE.MeshBasicMaterial({ color: "#EF4444" })
    );
    klaxonDome.position.set(0, 3.75, -2.5);
    doorAssembly.add(klaxonDome);

    return {
      group: doorAssembly,
      hatchGroup,
      wheelMesh: wheelGroup,
      steamPipes,
      warningKlaxon: klaxonLight,
    };
  }
}
