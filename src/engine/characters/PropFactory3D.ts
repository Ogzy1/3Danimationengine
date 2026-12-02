import * as THREE from "three";

/**
 * Purely Generic Stylized 3D Prop Factory (AES-3.0)
 * Zero story-specific labels; builds crisp ink-outlined handheld and set props.
 * Handheld grip origin sits cleanly near the handle bottom so held props
 * project outward along the fist without penetrating the arm or face.
 */
export class PropFactory3D {
  private static inkMaterial = new THREE.MeshBasicMaterial({
    color: "#141414",
    side: THREE.BackSide,
  });

  private static addOutline(mesh: THREE.Mesh, scale = 1.05) {
    const outline = new THREE.Mesh(mesh.geometry, this.inkMaterial);
    outline.scale.set(scale, scale, scale);
    mesh.add(outline);
  }

  public static createHandheldProp(propType: string): THREE.Group | null {
    const key = (propType || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
    if (!key || key === "none") return null;

    if (/musket|shotgun|rifle|gun/.test(key)) return this.createFlintlockMusket();
    if (/sandwich|food/.test(key)) return this.createSandwich();
    if (/tankard|beer_mug|mug/.test(key)) return this.createTankardBeerMug();
    if (/cup|coffee|tea/.test(key)) return this.createCoffeeCup();
    if (/pickaxe/.test(key)) return this.createPickaxe();
    if (/flask|bottle|vial/.test(key)) return this.createGlassFlask();
    if (/flashlight|torch/.test(key)) return this.createFlashlight();
    if (/datapad|tablet|scanner|clipboard|blueprint|book|document|notebook/.test(key)) return this.createClipboardOrDatapad(key);
    if (/hammer|mallet/.test(key)) return this.createHammer();
    if (/wrench|spanner|tool/.test(key)) return this.createWrench();
    if (/magnif|glass|loupe/.test(key)) return this.createMagnifyingGlass();
    if (/lantern/.test(key)) return this.createBrassLantern();
    if (/money|sack|bag|briefcase|suitcase/.test(key)) return this.createBriefcaseOrSack(key);
    if (/megaphone|horn/.test(key)) return this.createMegaphone();
    if (/bucket|pail/.test(key)) return this.createBucket();
    return this.createWrench();
  }

  public static createSceneProp(label: string): THREE.Group {
    const key = label.toLowerCase().replace(/[\s-]+/g, "_");
    if (/crate|box|chest/.test(key)) {
      const group = new THREE.Group();
      const wood = new THREE.MeshToonMaterial({ color: "#8A552D" });
      const brace = new THREE.MeshToonMaterial({ color: "#475569" });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.85, 0.9), wood);
      box.position.y = 0.43;
      group.add(box);
      this.addOutline(box, 1.035);
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.1, 0.94), brace);
      band.position.y = 0.72;
      group.add(band);
      return group;
    }
    if (/barrel|cask|drum/.test(key)) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshToonMaterial({ color: /steel|oil|metal|fuel/.test(key) ? "#475569" : "#6D4122" });
      const hoopMat = new THREE.MeshToonMaterial({ color: "#1E293B" });
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.38, 0.86, 16), bodyMat);
      drum.position.y = 0.43;
      group.add(drum);
      this.addOutline(drum, 1.04);
      for (const y of [0.22, 0.64]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.025, 6, 18), hoopMat);
        hoop.rotation.x = Math.PI / 2;
        hoop.position.y = y;
        group.add(hoop);
      }
      return group;
    }
    if (/debris|rubble|stone|rock|brick/.test(key)) {
      const group = new THREE.Group();
      for (let i = 0; i < 5; i++) {
        const rock = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.1, 0),
          new THREE.MeshToonMaterial({ color: i % 2 ? "#6B6258" : "#8D7B68" })
        );
        rock.position.set((i - 2) * 0.28, 0.2 + (i % 2) * 0.1, ((i % 3) - 1) * 0.2);
        group.add(rock);
        this.addOutline(rock, 1.04);
      }
      return group;
    }
    if (/gem|crystal/.test(key)) {
      const group = new THREE.Group();
      const mat = new THREE.MeshToonMaterial({ color: "#38BDF8" });
      for (let i = 0; i < 4; i++) {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat);
        gem.position.set((i - 1.5) * 0.2, 0.16, (i % 2) * 0.1);
        group.add(gem);
        this.addOutline(gem, 1.05);
      }
      return group;
    }
    if (/gauge|valve|meter|dial/.test(key)) {
      const group = new THREE.Group();
      const brass = new THREE.MeshToonMaterial({ color: "#B45309" });
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 12), new THREE.MeshToonMaterial({ color: "#475569" }));
      pipe.position.y = 0.68;
      group.add(pipe);
      this.addOutline(pipe, 1.04);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 8, 18), new THREE.MeshToonMaterial({ color: "#DC2626" }));
      wheel.position.set(0, 1.15, 0.14);
      group.add(wheel);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16), brass);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(0, 1.48, 0.06);
      group.add(dial);
      return group;
    }

    const handheld = this.createHandheldProp(label);
    if (handheld) {
      handheld.position.y = 0.22;
      return handheld;
    }
    const fallback = new THREE.Group();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.65), new THREE.MeshToonMaterial({ color: "#78350F" }));
    crate.position.y = 0.38;
    fallback.add(crate);
    this.addOutline(crate, 1.04);
    return fallback;
  }

  /**
   * True open-jaw mechanic spanner/wrench (replaces nail-shaped placeholder).
   * Shorter compact length (0.28m) anchored at handle base so it never skewers torso/head.
   */
  public static createWrench(): THREE.Group {
    const wrench = new THREE.Group();
    wrench.name = "prop_wrench";
    const steelMat = new THREE.MeshToonMaterial({ color: "#64748B" });
    const gripMat = new THREE.MeshToonMaterial({ color: "#DC2626" });

    // Rubberized grip around hand origin
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 10), gripMat);
    grip.position.set(0, 0.03, 0);
    wrench.add(grip);

    // Shaft extending outward (+Y from fist)
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.2, 0.014), steelMat);
    shaft.position.set(0, 0.15, 0);
    wrench.add(shaft);
    this.addOutline(shaft, 1.05);

    // U-shaped crescent jaw at top of wrench (Torus open C-arc)
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.015, 8, 16, Math.PI * 1.45), steelMat);
    jaw.position.set(0, 0.27, 0);
    jaw.rotation.z = Math.PI * 0.78;
    wrench.add(jaw);
    this.addOutline(jaw, 1.05);

    return wrench;
  }

  public static createHammer(): THREE.Group {
    const hammer = new THREE.Group();
    hammer.name = "prop_hammer";
    const woodMat = new THREE.MeshToonMaterial({ color: "#78350F" });
    const steelMat = new THREE.MeshToonMaterial({ color: "#475569" });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.28, 10), woodMat);
    handle.position.set(0, 0.12, 0);
    hammer.add(handle);
    this.addOutline(handle, 1.05);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.14), steelMat);
    head.position.set(0, 0.26, 0.015);
    hammer.add(head);
    this.addOutline(head, 1.05);
    return hammer;
  }

  public static createClipboardOrDatapad(kind: string): THREE.Group {
    const pad = new THREE.Group();
    pad.name = `prop_${kind}`;
    const isPaper = /clipboard|blueprint|book|document|notebook/.test(kind);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.24, 0.018),
      new THREE.MeshToonMaterial({ color: isPaper ? "#78350F" : "#0F172A" })
    );
    body.position.set(0, 0.08, 0);
    pad.add(body);
    this.addOutline(body, 1.05);

    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(0.15, 0.2),
      new THREE.MeshBasicMaterial({ color: isPaper ? (/blueprint/.test(kind) ? "#2563EB" : "#F5EFE0") : "#38BDF8" })
    );
    sheet.position.set(0, 0.08, 0.011);
    pad.add(sheet);
    return pad;
  }

  public static createMegaphone(): THREE.Group {
    const g = new THREE.Group();
    g.name = "prop_megaphone";
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 14), new THREE.MeshToonMaterial({ color: "#DC2626" }));
    body.rotation.x = -Math.PI / 2;
    body.position.set(0, 0.06, 0.1);
    g.add(body);
    this.addOutline(body, 1.05);
    return g;
  }

  public static createBucket(): THREE.Group {
    const g = new THREE.Group();
    g.name = "prop_bucket";
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.2, 14), new THREE.MeshToonMaterial({ color: "#64748B" }));
    body.position.set(0, -0.1, 0);
    g.add(body);
    this.addOutline(body, 1.05);
    return g;
  }

  public static createBriefcaseOrSack(kind: string): THREE.Group {
    const bag = new THREE.Group();
    bag.name = `prop_${kind}`;
    if (/briefcase|suitcase/.test(kind)) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.08), new THREE.MeshToonMaterial({ color: "#451A03" }));
      c.position.set(0, -0.1, 0);
      bag.add(c);
      this.addOutline(c, 1.05);
      return bag;
    }
    return this.createHandheldMoneyBag();
  }

  public static createFlintlockMusket(): THREE.Group {
    const musket = new THREE.Group();
    musket.name = "prop_flintlock_musket";
    const woodMat = new THREE.MeshToonMaterial({ color: "#543018" });
    const steelMat = new THREE.MeshToonMaterial({ color: "#374151" });
    const brassMat = new THREE.MeshToonMaterial({ color: "#D97706" });

    const stockGeo = new THREE.BoxGeometry(0.045, 0.1, 0.34);
    stockGeo.translate(0, -0.02, -0.14);
    const stock = new THREE.Mesh(stockGeo, woodMat);
    musket.add(stock);
    this.addOutline(stock, 1.05);

    const barrelGeo = new THREE.CylinderGeometry(0.02, 0.024, 0.56, 8);
    barrelGeo.rotateX(Math.PI / 2);
    barrelGeo.translate(0, 0.025, 0.28);
    const barrel = new THREE.Mesh(barrelGeo, steelMat);
    musket.add(barrel);
    this.addOutline(barrel, 1.05);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 8), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.025, 0.54);
    musket.add(ring);
    return musket;
  }

  public static createSandwich(): THREE.Group {
    const sandwich = new THREE.Group();
    sandwich.name = "prop_sandwich";
    const bread = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.04), new THREE.MeshToonMaterial({ color: "#F5DEB3" }));
    sandwich.add(bread);
    this.addOutline(bread, 1.05);
    const filling = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.045), new THREE.MeshToonMaterial({ color: "#22C55E" }));
    sandwich.add(filling);
    return sandwich;
  }

  public static createCoffeeCup(color = "#2563EB"): THREE.Group {
    const cupGroup = new THREE.Group();
    cupGroup.name = "prop_coffee_cup";
    const cupMat = new THREE.MeshToonMaterial({ color });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.045, 0.1, 14), cupMat);
    body.position.set(0, 0.05, 0);
    cupGroup.add(body);
    this.addOutline(body, 1.06);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.008, 8, 14, Math.PI), cupMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(0.052, 0.05, 0);
    cupGroup.add(handle);
    return cupGroup;
  }

  public static createPickaxe(): THREE.Group {
    const pick = new THREE.Group();
    pick.name = "prop_pickaxe";
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.56, 10), new THREE.MeshToonMaterial({ color: "#78350F" }));
    handle.position.set(0, 0.28, 0);
    pick.add(handle);
    this.addOutline(handle, 1.06);
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.022, 8, 20, Math.PI * 0.45), new THREE.MeshToonMaterial({ color: "#475569" }));
    head.rotation.z = Math.PI * 0.775;
    head.position.set(0, 0.55, -0.2);
    pick.add(head);
    this.addOutline(head, 1.06);
    return pick;
  }

  public static createGlassFlask(): THREE.Group {
    const flask = new THREE.Group();
    flask.name = "prop_glass_flask";
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.15, 14),
      new THREE.MeshToonMaterial({ color: "#BAE6FD", transparent: true, opacity: 0.78 })
    );
    bottle.position.set(0, 0.075, 0);
    flask.add(bottle);
    this.addOutline(bottle, 1.05);
    return flask;
  }

  public static createFlashlight(): THREE.Group {
    const fl = new THREE.Group();
    fl.name = "prop_flashlight";
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 12), new THREE.MeshToonMaterial({ color: "#1E293B" }));
    handle.rotation.x = Math.PI / 2;
    handle.position.z = 0.08;
    fl.add(handle);
    this.addOutline(handle, 1.05);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), new THREE.MeshBasicMaterial({ color: "#FEF08A" }));
    lens.position.set(0, 0, 0.175);
    fl.add(lens);
    return fl;
  }

  public static createTankardBeerMug(): THREE.Group {
    const tankard = new THREE.Group();
    tankard.name = "prop_tankard";
    const pewterMat = new THREE.MeshToonMaterial({ color: "#94A3B8" });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.15, 14), pewterMat);
    body.position.set(0, 0.075, 0);
    tankard.add(body);
    this.addOutline(body, 1.05);
    return tankard;
  }

  public static createMagnifyingGlass(): THREE.Group {
    const glass = new THREE.Group();
    glass.name = "prop_magnifying_glass";
    const brassMat = new THREE.MeshToonMaterial({ color: "#D97706" });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.18, 10), brassMat);
    handle.position.set(0, 0.09, 0);
    glass.add(handle);
    this.addOutline(handle, 1.05);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.01, 10, 20), brassMat);
    rim.position.set(0, 0.24, 0);
    glass.add(rim);
    this.addOutline(rim, 1.05);
    return glass;
  }

  public static createBrassLantern(): THREE.Group {
    const lantern = new THREE.Group();
    lantern.name = "prop_brass_lantern";
    const brassMat = new THREE.MeshToonMaterial({ color: "#B45309" });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 12), new THREE.MeshBasicMaterial({ color: "#FDE68A" }));
    lantern.add(glass);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.055, 12), brassMat);
    cap.position.set(0, 0.095, 0);
    lantern.add(cap);
    return lantern;
  }

  public static createHandheldMoneyBag(): THREE.Group {
    const bag = new THREE.Group();
    bag.name = "prop_handheld_money_bag";
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshToonMaterial({ color: "#D6C3A1" }));
    body.scale.set(1, 1.15, 0.9);
    bag.add(body);
    this.addOutline(body, 1.05);
    return bag;
  }

  public static createMuzzleFlashBurst(): THREE.Group {
    const burst = new THREE.Group();
    burst.name = "prop_muzzle_flash_burst";
    const flameGeo = new THREE.ConeGeometry(0.14, 0.42, 10);
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, 0.22);
    burst.add(new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: "#F59E0B" })));
    return burst;
  }
}
