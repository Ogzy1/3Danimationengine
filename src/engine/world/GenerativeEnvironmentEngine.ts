import * as THREE from "three";
import { BiomeType, EnvironmentFeaturesSpec, TimeOfDay, WeatherType, WorldSignSpec, WorldStructureSpec } from "../fdl";
import { IWorldEnvironment } from "./DynamicWorldFactory";
import { WorldTextures } from "./WorldTextures";
import { ParametricStructureBuilder } from "./ParametricStructureBuilder";

export interface GenerativeEnvironmentSpec {
  setting: "interior" | "exterior";
  biome: BiomeType;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  themeName: string;
  skyColor: string;
  horizonColor?: string;
  groundColor: string;
  wallColor?: string;
  fogColor?: string;
  fogNear?: number;
  fogFar?: number;
  lighting: {
    ambientColor: string;
    ambientIntensity: number;
    sunColor: string;
    sunPosition: [number, number, number];
    sunIntensity: number;
    accentColor?: string;
    accentPosition?: [number, number, number];
    accentIntensity?: number;
  };
  features: EnvironmentFeaturesSpec;
}

/**
 * Purely Parametric 3D Environment Engine (AES-3.0).
 * Generates detailed, textured, multi-layered cartoon 3D environments for ANY story biome
 * without hardcoded story references, landmarks, or dead empty planes.
 */
export class GenerativeEnvironmentEngine implements IWorldEnvironment {
  public scene: THREE.Scene;
  public spec: GenerativeEnvironmentSpec;

  private animatedLights: Array<{ light: THREE.PointLight; baseIntensity: number; speed: number; phase: number }> = [];
  private weatherPoints: THREE.Points | null = null;
  private clouds: THREE.Object3D[] = [];
  private setPieceControllers: Array<{ group: THREE.Group; update: (t: number, progress: number) => void }> = [];
  private signControllers: Array<{ group: THREE.Group; update: (t: number, progress: number) => void }> = [];
  private mountedSetGroup = new THREE.Group();
  private mountedSignsGroup = new THREE.Group();
  private lastSetSignature = "";
  private lastSignsSignature = "";
  private lastSet?: WorldStructureSpec[];
  private lastSigns?: WorldSignSpec[];

  private inkMaterial = new THREE.MeshBasicMaterial({
    color: "#141414",
    side: THREE.BackSide,
  });

  private addOutline(mesh: THREE.Mesh, scale = 1.03) {
    const outline = new THREE.Mesh(mesh.geometry, this.inkMaterial);
    outline.scale.set(scale, scale, scale);
    mesh.add(outline);
  }

  constructor(spec: GenerativeEnvironmentSpec, private smooth = false) {
    this.spec = spec;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(spec.skyColor);

    const fogCol = spec.horizonColor ?? spec.fogColor ?? spec.skyColor;
    this.scene.fog = new THREE.Fog(fogCol, spec.fogNear ?? 24, spec.fogFar ?? 95);

    this.setupLighting();

    if (spec.features.authoredScenery) {
      this.buildSkyAndAtmosphere();
      const stone = spec.features.groundFinish === "cobblestone";
      const map = stone ? WorldTextures.getCobblestone(spec.groundColor, 30, 30)
        : spec.features.groundFinish === "powder" ? WorldTextures.getPowderSnow(spec.groundColor) : null;
      if (spec.features.groundFinish !== "none") {
        this.addGround(new THREE.MeshStandardMaterial({ color: map ? "#FFFFFF" : spec.groundColor, map, roughness: 1 }));
      }
    } else if (spec.setting === "interior") {
      this.buildDetailedInterior();
    } else {
      this.buildSkyAndAtmosphere();
      this.buildDetailedExterior();
    }

    this.mountedSetGroup.name = "dynamic_set_pieces";
    this.mountedSignsGroup.name = "dynamic_world_signs";
    this.scene.add(this.mountedSetGroup);
    this.scene.add(this.mountedSignsGroup);
  }

  private setupLighting() {
    const ambient = new THREE.AmbientLight(
      this.spec.lighting.ambientColor,
      Math.min(0.95, this.spec.lighting.ambientIntensity)
    );
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(
      this.spec.lighting.sunColor,
      Math.min(1.2, this.spec.lighting.sunIntensity)
    );
    sun.position.set(...this.spec.lighting.sunPosition);
    this.scene.add(sun);

    const fillColor = this.spec.features.isNight ? "#64748B" : "#E2E8F0";
    const fillLight = new THREE.DirectionalLight(fillColor, this.spec.features.isNight ? 0.35 : 0.45);
    fillLight.position.set(-5, 6, 8);
    this.scene.add(fillLight);

    if (this.spec.lighting.accentColor && this.spec.lighting.accentPosition) {
      const pLight = new THREE.PointLight(
        this.spec.lighting.accentColor,
        Math.min(2.4, this.spec.lighting.accentIntensity ?? 1.8),
        16
      );
      pLight.position.set(...this.spec.lighting.accentPosition);
      this.scene.add(pLight);
      this.animatedLights.push({
        light: pLight,
        baseIntensity: Math.min(2.4, this.spec.lighting.accentIntensity ?? 1.8),
        speed: 4.0,
        phase: 0.7,
      });
    }
  }

  private buildSkyAndAtmosphere() {
    const sky = new THREE.Color(this.spec.skyColor);
    const horizon = new THREE.Color(this.spec.horizonColor ?? this.spec.skyColor);
    const ground = new THREE.Color(this.spec.groundColor);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(90, 24, 16),
      new THREE.ShaderMaterial({
        uniforms: { sky: { value: sky }, horizon: { value: horizon }, ground: { value: ground } },
        vertexShader: `varying vec2 vSkyUv;
          void main() { vSkyUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 sky, horizon, ground;
          varying vec2 vSkyUv;
          void main() {
            float topToBottom = 1.0 - vSkyUv.y;
            vec3 c = topToBottom < 0.55 ? mix(sky, horizon, topToBottom / 0.55) : mix(horizon, ground, (topToBottom - 0.55) / 0.45);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    dome.renderOrder = -1000;
    dome.frustumCulled = false;
    this.scene.add(dome);

    if (this.spec.weather === "stars" || this.spec.timeOfDay === "night" || this.spec.biome === "space_orbit") {
      this.buildStarfield();
      // Subtle moon crescent sphere (non-blooming pastel)
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(2.0, 16, 16),
        new THREE.MeshBasicMaterial({ color: "#E2E8F0", fog: false })
      );
      moon.position.set(14, 22, -45);
      this.scene.add(moon);
    }

    if (!this.spec.features.authoredScenery && this.spec.biome !== "space_orbit" && this.spec.biome !== "cavern_mine") {
      this.buildClouds();
    }

    if (this.spec.weather && this.spec.weather !== "none" && this.spec.weather !== "stars") {
      this.buildWeatherParticles(this.spec.weather);
    }
  }

  private buildStarfield() {
    const count = 240;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const ang = i * 2.39996;
      const r = 35 + (i % 12) * 3.5;
      pos[i * 3] = Math.cos(ang) * r;
      pos[i * 3 + 1] = 10 + (i % 19) * 1.8;
      pos[i * 3 + 2] = Math.sin(ang) * r;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: "#F1F5F9", size: 0.35, sizeAttenuation: true });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.scene.add(this.weatherPoints);
  }

  private buildClouds() {
    const cColor = this.spec.timeOfDay === "night" || this.spec.timeOfDay === "storm" ? "#3B4A63" : "#E8EEF5";
    const cloudMat = new THREE.MeshToonMaterial({ color: cColor });
    for (let ci = 0; ci < 5; ci++) {
      const group = new THREE.Group();
      group.position.set((ci - 2) * 16, 16 + (ci % 3) * 3, -34 - (ci % 2) * 14);
      for (let bi = 0; bi < 4; bi++) {
        const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0 + (bi % 2) * 0.7, 1), cloudMat);
        puff.position.set((bi - 1.5) * 1.7, (bi % 2) * 0.55, 0);
        group.add(puff);
      }
      this.scene.add(group);
      this.clouds.push(group);
    }
  }

  private buildWeatherParticles(weather: WeatherType) {
    const snow = weather === "snow", count = snow ? 450 : 160;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const hash = (k: number) => THREE.MathUtils.euclideanModulo(Math.sin(i * 12.9898 + k * 78.233) * 43758.5453, 1);
      pos[i * 3] = hash(1) * 22 - 11;
      pos[i * 3 + 1] = hash(2) * (snow ? 9 : 14);
      pos[i * 3 + 2] = hash(3) * 19 - 13;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const color =
      weather === "embers" ? "#F97316" : weather === "rain" ? "#93C5FD" : weather === "dust" ? "#D6B48C" : "#F1F5F9";
    let map: THREE.DataTexture | undefined;
    if (snow) {
      const size = 16, data = new Uint8Array(size * size * 4).fill(255);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
        data[4 * (y * size + x) + 3] = Math.round(255 * (Math.max(0, 1 - r * r)) ** 1.5);
      }
      map = new THREE.DataTexture(data, size, size);
      map.magFilter = map.minFilter = THREE.LinearFilter;
      map.needsUpdate = true;
    }
    const mat = new THREE.PointsMaterial({
      color,
      size: snow ? 0.065 : weather === "rain" ? 0.14 : 0.22,
      map,
      transparent: true,
      depthWrite: false,
      opacity: snow ? 0.86 : 0.72,
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.userData.origin = pos.slice();
    this.scene.add(this.weatherPoints);
  }

  private buildDetailedInterior() {
    const { wallColor, groundColor, biome, features } = this.spec;
    const floorTex = biome === "workshop_lab"
      ? WorldTextures.getGridDeck(groundColor || "#475569", "#94A3B8", 8, 8)
      : WorldTextures.getWoodPlanks(groundColor || "#5A3820", 6, 6);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 26),
      new THREE.MeshToonMaterial({ map: floorTex, color: "#FFFFFF" })
    );
    floor.rotation.x = -Math.PI / 2;
    this.scene.add(floor);

    // Wainscoting & brick/plaster back & side walls
    const wallTex = biome === "cavern_mine"
      ? WorldTextures.getStoneBlocks("#4A3425", 5, 3)
      : WorldTextures.getBrickWall(wallColor || "#CBD5E1", 4, 2);
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(26, 6.5, 0.25),
      new THREE.MeshToonMaterial({ map: wallTex, color: "#FFFFFF" })
    );
    backWall.position.set(0, 3.25, -5.5);
    this.scene.add(backWall);

    const lowerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(26, 1.25, 0.32),
      new THREE.MeshToonMaterial({ map: WorldTextures.getWoodPlanks("#3B2213", 6, 1), color: "#FFFFFF" })
    );
    lowerTrim.position.set(0, 0.62, -5.45);
    this.scene.add(lowerTrim);

    // Side structural columns/pillars for strong depth cues
    if (features.hasPillars !== false) {
      const colMat = new THREE.MeshToonMaterial({ color: "#334155" });
      for (const px of [-6.5, -3.2, 3.2, 6.5]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 6.5, 0.45), colMat);
        col.position.set(px, 3.25, -5.2);
        this.scene.add(col);
        this.addOutline(col, 1.03);
      }
    }

    // Framed windows & wall trim
    if (features.hasWindows !== false) {
      const frameMat = new THREE.MeshToonMaterial({ color: "#1E293B" });
      const paneMat = new THREE.MeshBasicMaterial({ color: this.spec.timeOfDay === "night" ? "#334155" : "#BAE6FD" });
      for (const wx of [-4.8, 0, 4.8]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.5, 0.14), frameMat);
        frame.position.set(wx, 3.6, -5.32);
        this.scene.add(frame);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), paneMat);
        glass.position.set(wx, 3.6, -5.23);
        this.scene.add(glass);
      }
    }

    // Interior furniture prop cluster (desk/counter + crates/stools + lamps)
    if (features.hasCounter) {
      const desk = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.95, 1.0),
        new THREE.MeshToonMaterial({ map: WorldTextures.getWoodPlanks("#543018", 3, 1), color: "#FFFFFF" })
      );
      desk.position.set(0, 0.48, -2.0);
      this.scene.add(desk);
      this.addOutline(desk, 1.03);
    }

    this.addStreetPropCluster(-3.8, -3.2);
    this.addStreetPropCluster(3.6, -2.8);
  }

  private buildDetailedExterior() {
    const { biome, groundColor, wallColor } = this.spec;

    // 1. Textured Ground Base
    let groundTex: THREE.CanvasTexture;
    if (biome === "urban_street" || biome === "harbor_waterfront" || biome === "industrial_yard") {
      groundTex = WorldTextures.getCobblestone(groundColor || "#525C68", 8, 20);
    } else if (biome === "arctic_outpost" || biome === "space_orbit" || biome === "bridge_crossing") {
      groundTex = WorldTextures.getGridDeck(groundColor || "#5D6B7E", "#CBD5E1", 10, 14);
    } else if (biome === "cavern_mine" || biome === "rail_yard") {
      groundTex = WorldTextures.getStoneBlocks(groundColor || "#4B4640", 8, 12);
    } else {
      groundTex = WorldTextures.getNaturalGround(groundColor || "#6B7C4B", 10, 10);
    }

    this.addGround(new THREE.MeshToonMaterial({ map: groundTex, color: "#FFFFFF" }));

    // 2. Colorful Storybook Horizon Skyline (multi-hue painted buildings + windows, never monochrome boxes!)
    const skylinePalette = this.spec.timeOfDay === "night"
      ? ["#1E3A5F", "#2D3A54", "#3B3455", "#29465B"]
      : ["#D97706", "#0D9488", "#B45309", "#2563EB", "#9A3412", "#4D7C0F"];
    const skyWinMat = new THREE.MeshBasicMaterial({
      color: this.spec.timeOfDay === "night" ? "#FDE047" : "#BAE6FD",
    });
    for (let i = -5; i <= 5; i++) {
      const h = 5.5 + ((Math.abs(i) * 3 + 2) % 6);
      const w = biome === "desert_canyon" || biome === "countryside" ? 11 : 6.4;
      const bgMat = new THREE.MeshToonMaterial({
        color: skylinePalette[(i + 10) % skylinePalette.length],
      });
      const sil = new THREE.Mesh(new THREE.BoxGeometry(w, h, 5), bgMat);
      sil.position.set(i * 7.8, h / 2, -40 - (Math.abs(i) % 2) * 4);
      this.scene.add(sil);
      this.addOutline(sil, 1.02);
      if (biome !== "desert_canyon" && biome !== "countryside") {
        for (let wy = 2.0; wy < h - 1.0; wy += 2.0) {
          for (let wx = -1.6; wx <= 1.6; wx += 1.6) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.95, 0.2), skyWinMat);
            win.position.set(i * 7.8 + wx, wy, -37.4 - (Math.abs(i) % 2) * 4);
            this.scene.add(win);
          }
        }
      }
    }

    // 3. Biome-Specific Midground & Foreground Architectural Dressing
    if (
      biome === "urban_street" ||
      biome === "harbor_waterfront" ||
      biome === "industrial_yard" ||
      biome === "rail_yard"
    ) {
      this.buildUrbanOrIndustrialStreet(wallColor || "#8B3626", biome);
    } else if (biome === "bridge_crossing") {
      this.buildBridgeCorridor();
    } else if (biome === "arctic_outpost") {
      this.buildArcticPerimeter();
    } else if (biome === "desert_canyon") {
      this.buildDesertPerimeter();
    } else if (biome === "cavern_mine") {
      this.buildCavernTunnel();
    } else if (biome === "space_orbit") {
      this.buildOrbitalPlatform();
    } else {
      // countryside
      this.buildCountrysideScenery();
    }
  }

  private addGround(material: THREE.Material) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(110, 110), material);
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);
  }

  private buildUrbanOrIndustrialStreet(brickColor: string, biome: BiomeType) {
    const curbTex = WorldTextures.getStoneBlocks("#64748B", 1, 14);
    const curbMat = new THREE.MeshToonMaterial({ map: curbTex, color: "#FFFFFF" });
    const sidewalkMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getStoneBlocks("#525E6E", 2, 16),
      color: "#FFFFFF",
    });

    // Curbs & raised sidewalks
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 64), curbMat);
      curb.position.set(side * 4.8, 0.11, -6);
      this.scene.add(curb);
      this.addOutline(curb, 1.02);

      const walk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.2, 64), sidewalkMat);
      walk.position.set(side * 7.1, 0.1, -6);
      this.scene.add(walk);
    }

    // Harbor water basin on one flank/horizon for harbor_waterfront
    if (biome === "harbor_waterfront") {
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(90, 28),
        new THREE.MeshToonMaterial({ color: "#0284C7" })
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.04, -22);
      this.scene.add(water);
      // Animated white foam crests across harbor water
      const crestMat = new THREE.MeshToonMaterial({ color: "#BAE6FD" });
      for (let wi = 0; wi < 8; wi++) {
        const crest = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 0.35), crestMat);
        crest.position.set((wi - 3.5) * 4.2, 0.09, -15 - (wi % 3) * 3.5);
        this.scene.add(crest);
        this.clouds.push(crest);
      }
      // Timber pier edge
      const pierMat = new THREE.MeshToonMaterial({
        map: WorldTextures.getWoodPlanks("#8A552D", 4, 2),
        color: "#FFFFFF",
      });
      const pier = new THREE.Mesh(new THREE.BoxGeometry(14, 0.35, 3.2), pierMat);
      pier.position.set(0, 0.2, -9.2);
      this.scene.add(pier);
      this.addOutline(pier, 1.02);
    }

    // Steel rail tracks along road center for rail_yard
    if (biome === "rail_yard") {
      const railMat = new THREE.MeshToonMaterial({ color: "#94A3B8" });
      const tieMat = new THREE.MeshToonMaterial({ color: "#451A03" });
      for (const rx of [-0.7, 0.7]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 56), railMat);
        rail.position.set(rx, 0.06, -4);
        this.scene.add(rail);
      }
      for (let rz = -28; rz <= 16; rz += 0.9) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.22), tieMat);
        tie.position.set(0, 0.03, rz);
        this.scene.add(tie);
      }
    }

    // Colorful Row Buildings framing street cleanly in portrait peripheral view
    const palette = [brickColor, "#B45309", "#0F766E", "#C2410C"];
    const zPositions = [-22, -10, 2, 14];
    const windowColor = this.spec.timeOfDay === "day" ? "#BAE6FD" : "#FDE68A";
    const winMat = new THREE.MeshBasicMaterial({ color: windowColor });
    const trimMat = new THREE.MeshToonMaterial({ color: "#E2E8F0" });
    const roofMat = new THREE.MeshToonMaterial({ color: "#334155" });
    const treeTrunkMat = new THREE.MeshToonMaterial({ color: "#6D4122" });
    const treeLeafMat = new THREE.MeshToonMaterial({ color: "#22C55E" });

    for (const side of [-1, 1]) {
      for (let bi = 0; bi < zPositions.length; bi++) {
        const z = zPositions[bi];
        const bHeight = 7.5 + (bi % 3) * 1.8;
        const bWidth = 10.2;
        const bDepth = 5.4;
        const xCenter = side * 8.2;

        const bTex = WorldTextures.getBrickWall(palette[bi % palette.length], 2, 3);
        const bMat = new THREE.MeshToonMaterial({ map: bTex, color: "#FFFFFF" });
        const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bDepth, bHeight, bWidth), bMat);
        bMesh.position.set(xCenter, bHeight / 2, z);
        this.scene.add(bMesh);
        this.addOutline(bMesh, 1.02);

        // Cornice & Roof gable
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(bDepth + 0.3, 0.35, bWidth + 0.3), roofMat);
        cornice.position.set(xCenter, bHeight + 0.18, z);
        this.scene.add(cornice);

        // Chimneys
        const chim = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, 0.9), roofMat);
        chim.position.set(xCenter, bHeight + 1.1, z + 1.6);
        this.scene.add(chim);
        this.addOutline(chim, 1.04);

        // Windows + stone lintels facing the street
        const faceX = side * 5.45;
        for (let wy = 2.0; wy < bHeight - 1.0; wy += 2.2) {
          for (let wz = -3.0; wz <= 3.0; wz += 3.0) {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.25, 0.85), winMat);
            win.position.set(faceX, wy, z + wz);
            this.scene.add(win);
            const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 1.1), trimMat);
            lintel.position.set(faceX, wy + 0.72, z + wz);
            this.scene.add(lintel);
          }
        }

        // Lush street tree every other block for natural green hue diversity
        if (bi % 2 === 0 && biome !== "industrial_yard") {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.6, 8), treeTrunkMat);
          trunk.position.set(side * 4.5, 0.8, z + 3.8);
          this.scene.add(trunk);
          const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), treeLeafMat);
          crown.position.set(side * 4.5, 2.25, z + 3.8);
          this.scene.add(crown);
          this.addOutline(crown, 1.04);
        }
      }
    }

    // Street lamps & curb prop clusters
    const lampMat = new THREE.MeshToonMaterial({ color: "#0F172A" });
    const glassMat = new THREE.MeshBasicMaterial({ color: this.spec.timeOfDay === "day" ? "#E2E8F0" : "#FDE68A" });
    for (const [lx, lz] of [[-4.3, -4], [4.3, -8], [-4.3, -15], [4.3, 4]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.12, 3.6, 8), lampMat);
      post.position.set(lx, 1.8, lz);
      this.scene.add(post);
      this.addOutline(post, 1.05);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.42), glassMat);
      head.position.set(lx, 3.7, lz);
      this.scene.add(head);

      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.28, 4), lampMat);
      hood.rotation.y = Math.PI / 4;
      hood.position.set(lx, 4.05, lz);
      this.scene.add(hood);
    }

    this.addStreetPropCluster(-3.8, -1.8);
    this.addStreetPropCluster(3.8, -3.5);
  }

  private buildBridgeCorridor() {
    const steelMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getRivetedSteel("#64748B", 3, 2),
      color: "#FFFFFF",
    });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), new THREE.MeshToonMaterial({ color: "#0284C7" }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -1.6, -18);
    this.scene.add(water);

    const crestMat = new THREE.MeshToonMaterial({ color: "#BAE6FD" });
    for (let wi = 0; wi < 8; wi++) {
      const ripple = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 0.45), crestMat);
      ripple.position.set((wi - 3.5) * 4.5, -1.5, -14 - (wi % 3) * 4);
      this.scene.add(ripple);
      this.clouds.push(ripple);
    }

    // Lush riverside banks & evergreen trees beyond bridge rails
    const bankMat = new THREE.MeshToonMaterial({ color: "#4D7C0F" });
    const leafMat = new THREE.MeshToonMaterial({ color: "#16A34A" });
    for (const side of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(12, 2.2, 26), bankMat);
      bank.position.set(side * 10.5, 0.1, -18);
      this.scene.add(bank);
      for (const tz of [-10, -16, -22]) {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 8), leafMat);
        crown.position.set(side * 7.2, 2.6, tz);
        this.scene.add(crown);
        this.addOutline(crown, 1.03);
      }

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.15, 46), steelMat);
      rail.position.set(side * 4.1, 0.58, -8);
      this.scene.add(rail);
      this.addOutline(rail, 1.03);
    }
    this.addStreetPropCluster(-3.3, -2.4);
  }

  private buildArcticPerimeter() {
    const iceMat = new THREE.MeshToonMaterial({ color: "#E2E8F0" });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2 + (i % 3) * 0.8, 1), iceMat);
      mound.scale.set(1.6, 0.55, 1.3);
      mound.position.set(Math.cos(ang) * 14, 0.45, Math.sin(ang) * 14 - 4);
      this.scene.add(mound);
      this.addOutline(mound, 1.02);
    }
    const bunker = new THREE.Mesh(
      new THREE.BoxGeometry(10, 4.5, 5),
      new THREE.MeshToonMaterial({ map: WorldTextures.getRivetedSteel("#334155", 3, 2), color: "#FFFFFF" })
    );
    bunker.position.set(-5.5, 2.25, -11);
    this.scene.add(bunker);
    this.addOutline(bunker, 1.02);
    this.addStreetPropCluster(3.2, -2.8);
  }

  private buildDesertPerimeter() {
    const rockMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getStoneBlocks("#9A3412", 3, 2),
      color: "#FFFFFF",
    });
    for (const [mx, mz, mh] of [[-13, -18, 9], [14, -21, 11], [-6, -28, 12]]) {
      for (let i = 0; i < 4; i++) {
        const taper = 1 - i * 0.14;
        const band = new THREE.Mesh(new THREE.BoxGeometry(7 * taper, mh / 4, 4.5 * taper), rockMat);
        band.position.set(mx, (i + 0.5) * (mh / 4), mz);
        this.scene.add(band);
        if (i === 3) this.addOutline(band, 1.02);
      }
    }
    for (let i = 0; i < 10; i++) {
      const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.25, 0), rockMat);
      boulder.position.set(((i % 2 ? 1 : -1) * (4.2 + (i % 4) * 1.4)), 0.35, -3 - i * 1.6);
      this.scene.add(boulder);
      this.addOutline(boulder, 1.04);
    }
  }

  private buildCavernTunnel() {
    const rockMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getStoneBlocks("#3B2416", 6, 4),
      color: "#FFFFFF",
      side: THREE.BackSide,
    });
    const arch = new THREE.Mesh(
      new THREE.CylinderGeometry(5.8, 5.8, 52, 20, 1, true, 0, Math.PI),
      rockMat
    );
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    this.scene.add(arch);

    const timberMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getWoodPlanks("#543018", 2, 2),
      color: "#FFFFFF",
    });
    for (let z = -18; z <= 8; z += 6) {
      for (const sx of [-4.2, 4.2]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.0, 0.35), timberMat);
        post.position.set(sx, 2.5, z);
        this.scene.add(post);
        this.addOutline(post, 1.03);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.38, 0.38), timberMat);
      beam.position.set(0, 5.0, z);
      this.scene.add(beam);
      this.addOutline(beam, 1.03);
    }
    this.addStreetPropCluster(-3.4, -2.2);
  }

  private buildOrbitalPlatform() {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(9, 28, 28),
      new THREE.MeshToonMaterial({ color: "#2563EB" })
    );
    planet.position.set(10, 12, -32);
    this.scene.add(planet);
    this.addOutline(planet, 1.015);
    this.addStreetPropCluster(-3.4, -3.2);
  }

  private buildCountrysideScenery() {
    const trunkMat = new THREE.MeshToonMaterial({ color: "#5C3A21" });
    const leafMat = new THREE.MeshToonMaterial({ color: "#3F6212" });
    for (const [tx, tz, sc] of [[-6.5, -5, 1.1], [6.8, -7, 1.3], [-8.5, -14, 1.5], [7.8, -16, 1.2], [-5.2, 2, 0.9]]) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.25 * sc, 1.8 * sc, 8), trunkMat);
      trunk.position.set(tx, 0.9 * sc, tz);
      this.scene.add(trunk);
      this.addOutline(trunk, 1.04);

      const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.3 * sc, 2.8 * sc, 10), leafMat);
      canopy.position.set(tx, 2.8 * sc, tz);
      this.scene.add(canopy);
      this.addOutline(canopy, 1.03);
    }
    // Timber fence along back
    const fenceMat = new THREE.MeshToonMaterial({ color: "#78350F" });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 0.14), fenceMat);
    rail.position.set(0, 0.85, -8.5);
    this.scene.add(rail);
    for (let fx = -7.5; fx <= 7.5; fx += 2.5) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), fenceMat);
      p.position.set(fx, 0.55, -8.5);
      this.scene.add(p);
    }
    this.addStreetPropCluster(3.6, -2.5);
  }

  private addStreetPropCluster(x: number, z: number) {
    const woodMat = new THREE.MeshToonMaterial({
      map: WorldTextures.getWoodPlanks("#78350F", 2, 1),
      color: "#FFFFFF",
    });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), woodMat);
    crate.position.set(x, 0.425, z);
    crate.rotation.y = 0.25;
    this.scene.add(crate);
    this.addOutline(crate, 1.04);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.82, 14), woodMat);
    barrel.position.set(x + (x < 0 ? 0.95 : -0.95), 0.41, z + 0.3);
    this.scene.add(barrel);
    this.addOutline(barrel, 1.04);
  }

  public syncDynamicContent(setPieces: WorldStructureSpec[], worldSigns: WorldSignSpec[]) {
    if (this.lastSet === setPieces && this.lastSigns === worldSigns) return;
    this.lastSet = setPieces;
    this.lastSigns = worldSigns;
    const setSig = JSON.stringify(setPieces ?? []);
    if (setSig !== this.lastSetSignature) {
      this.lastSetSignature = setSig;
      while (this.mountedSetGroup.children.length > 0) {
        this.mountedSetGroup.remove(this.mountedSetGroup.children[0]);
      }
      this.setPieceControllers = [];
      for (const sp of setPieces ?? []) {
        const built = ParametricStructureBuilder.buildStructure(sp, this.smooth);
        this.mountedSetGroup.add(built.group);
        this.setPieceControllers.push(built);
      }
    }

    const signSig = JSON.stringify(worldSigns ?? []);
    if (signSig !== this.lastSignsSignature) {
      this.lastSignsSignature = signSig;
      while (this.mountedSignsGroup.children.length > 0) {
        this.mountedSignsGroup.remove(this.mountedSignsGroup.children[0]);
      }
      this.signControllers = [];
      for (const sg of worldSigns ?? []) {
        const rawPos = sg.position ?? [0.7, 2.5, -3.2];
        // Keep explanatory signs strictly centered inside 9:16 portrait safe zone above horizon action
        const clampedSg: WorldSignSpec = {
          ...sg,
          position: [
            Math.max(-0.55, Math.min(0.55, rawPos[0])),
            rawPos[1] < 0.4 ? 0 : Math.max(2.45, Math.min(3.05, rawPos[1])),
            Math.max(-3.6, Math.min(-1.85, rawPos[2])),
          ],
          scale: Math.max(0.55, Math.min(0.84, sg.scale ?? 0.78)),
        };
        const built = ParametricStructureBuilder.buildSign(clampedSg);
        this.mountedSignsGroup.add(built.group);
        this.signControllers.push(built);
      }
    }
  }

  public update(time: number, sceneProgress = 0): void {
    for (const al of this.animatedLights) {
      al.light.intensity = al.baseIntensity + Math.sin(time * al.speed + al.phase) * 0.2;
    }
    for (let ci = 0; ci < this.clouds.length; ci++) {
      this.clouds[ci].position.x = -32 + ((ci * 14 + time * 0.65) % 64);
    }
    if (this.weatherPoints && this.spec.weather && this.spec.weather !== "stars" && this.spec.weather !== "none") {
      const pos = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      const origin = this.weatherPoints.userData.origin as Float32Array;
      const isUp = this.spec.weather === "embers" || this.spec.weather === "smoke";
      const snow = this.spec.weather === "snow", height = snow ? 9 : 14;
      for (let i = 0; i < pos.count; i++) {
        const speed = snow ? 0.82 + (i % 13) * 0.043 : this.spec.weather === "rain" ? 9 : 2.2;
        const y = THREE.MathUtils.euclideanModulo(origin[3 * i + 1] + time * speed * (isUp ? 1 : -1), height);
        pos.setXYZ(i,
          THREE.MathUtils.euclideanModulo(origin[3 * i] + 11 + time * (snow ? 0.21 : 0.36), 22) - 11 + Math.sin(time + i) * 0.16,
          y, origin[3 * i + 2]);
      }
      pos.needsUpdate = true;
    }

    for (const sp of this.setPieceControllers) {
      sp.update(time, sceneProgress);
    }
    for (const sg of this.signControllers) {
      sg.update(time, sceneProgress);
    }
  }
}
