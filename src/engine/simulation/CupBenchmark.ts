import * as THREE from "three";
import { WorldState, ObjectState } from "../state/WorldState";
import {
  CharacterDNARegistry,
  BENCHMARK_CHARACTER_DNA,
} from "../dna/CharacterDNA";
import { AirCompiler, ScenarioBeat, AnimationInstruction } from "../compiler/AirCompiler";
import { ContinuityValidator, ValidationReport } from "../validator/ContinuityValidator";
import { GeometricRig3D } from "../characters/GeometricRig3D";
import { lerp } from "../math/motion";

/**
 * 3D Procedural Room World (Cup Benchmark Environment)
 * Construct once, persist forever in Euclidean space
 */
export class BenchmarkRoomWorld {
  public scene: THREE.Scene;

  // Key Objects
  public tableMesh!: THREE.Group;
  public chairMesh!: THREE.Group;
  public cupMesh!: THREE.Mesh;
  public doorFrameMesh!: THREE.Group;

  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#0F172A");
    this.scene.fog = new THREE.Fog("#0F172A", 12, 35);

    // Warm interior directional & key lighting
    const ambient = new THREE.AmbientLight("#FEF3C7", 1.4);
    this.scene.add(ambient);

    const ceilingPendantLight = new THREE.PointLight("#FDE68A", 3.2, 12, 1.2);
    ceilingPendantLight.position.set(0, 3.0, 0);
    this.scene.add(ceilingPendantLight);

    const keySun = new THREE.DirectionalLight("#FFAA44", 2.0);
    keySun.position.set(3, 5, 4);
    this.scene.add(keySun);

    const softFillLight = new THREE.DirectionalLight("#93C5FD", 0.8);
    softFillLight.position.set(-4, 5, 4);
    this.scene.add(softFillLight);

    this.buildRoomGeometry();
    this.buildFurniture();
    this.buildCup();
  }

  private buildRoomGeometry() {
    // 1. Hardwood Floor
    const floorGeo = new THREE.PlaneGeometry(8, 10);
    const floorMat = new THREE.MeshToonMaterial({ color: "#78350F" });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);

    // 2. Interior Walls with Plinth Baseboards
    const wallMat = new THREE.MeshToonMaterial({ color: "#E2E8F0" });
    const wallH = 3.2;

    // Back Wall (z = -5)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8, wallH, 0.2), wallMat);
    backWall.position.set(0, wallH / 2, -5);
    this.scene.add(backWall);

    // Left Wall (x = -4)
    const sideWallGeo = new THREE.BoxGeometry(0.2, wallH, 10);
    const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
    leftWall.position.set(-4, wallH / 2, 0);
    this.scene.add(leftWall);

    // Right Wall (x = 4)
    const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
    rightWall.position.set(4, wallH / 2, 0);
    this.scene.add(rightWall);

    // Baseboards
    const bbMat = new THREE.MeshToonMaterial({ color: "#334155" });
    const bbBack = new THREE.Mesh(new THREE.BoxGeometry(8, 0.16, 0.24), bbMat);
    bbBack.position.set(0, 0.08, -4.95);
    this.scene.add(bbBack);

    // 3. Doorway at (x = 0, z = 4.8)
    this.doorFrameMesh = new THREE.Group();
    this.doorFrameMesh.position.set(0, 0, 4.8);

    const frameMat = new THREE.MeshToonMaterial({ color: "#475569" });
    const postGeo = new THREE.BoxGeometry(0.14, 2.4, 0.14);
    const leftPost = new THREE.Mesh(postGeo, frameMat);
    leftPost.position.set(-0.8, 1.2, 0);
    this.doorFrameMesh.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, frameMat);
    rightPost.position.set(0.8, 1.2, 0);
    this.doorFrameMesh.add(rightPost);

    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.14, 0.14), frameMat);
    topBeam.position.set(0, 2.4, 0);
    this.doorFrameMesh.add(topBeam);

    this.scene.add(this.doorFrameMesh);
  }

  private buildFurniture() {
    // 1. Wooden Table positioned at (0.6, 0.72, 0.0)
    this.tableMesh = new THREE.Group();
    this.tableMesh.position.set(0.6, 0, 0.0);

    const woodMat = new THREE.MeshToonMaterial({ color: "#B45309" });

    // Tabletop
    const topGeo = new THREE.BoxGeometry(1.4, 0.08, 0.9);
    const tableTop = new THREE.Mesh(topGeo, woodMat);
    tableTop.position.set(0, 0.72, 0);
    tableTop.castShadow = true;
    tableTop.receiveShadow = true;
    this.tableMesh.add(tableTop);

    // 4 Table Legs
    const legGeo = new THREE.BoxGeometry(0.08, 0.72, 0.08);
    const legOffsets = [
      [-0.6, 0.36, -0.38],
      [0.6, 0.36, -0.38],
      [-0.6, 0.36, 0.38],
      [0.6, 0.36, 0.38],
    ];

    for (const [lx, ly, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, ly, lz);
      this.tableMesh.add(leg);
    }

    this.scene.add(this.tableMesh);

    // 2. Chair pushed to side of table
    this.chairMesh = new THREE.Group();
    this.chairMesh.position.set(0.6, 0, -0.75);

    const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.5), woodMat);
    chairSeat.position.set(0, 0.44, 0);
    this.chairMesh.add(chairSeat);

    const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), woodMat);
    chairBack.position.set(0, 0.72, -0.22);
    this.chairMesh.add(chairBack);

    for (const [cx, cz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) {
      const cLeg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.44, 0.05), woodMat);
      cLeg.position.set(cx, 0.22, cz);
      this.chairMesh.add(cLeg);
    }

    this.scene.add(this.chairMesh);
  }

  private buildCup() {
    // 3D Ceramic Coffee Cup (Initial resting position on table aligned with right shoulder)
    const cupMat = new THREE.MeshToonMaterial({
      color: "#2563EB", // Blue ceramic
    });

    const cupGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.12, 16);
    this.cupMesh = new THREE.Mesh(cupGeo, cupMat);
    this.cupMesh.position.set(0.38, 0.82, 0.22);
    this.cupMesh.castShadow = true;
    this.scene.add(this.cupMesh);
  }
}

/**
 * The Cup Benchmark Scenario Definition (AES-1.0)
 * "A man enters the room, walks to the table, picks up the cup, drinks water, puts the cup down, and leaves."
 */
export const CUP_BENCHMARK_SCENARIO: ScenarioBeat[] = [
  {
    id: "beat_01_enter",
    description: "David enters through the door and walks to the table",
    durationSeconds: 3.5,
    action: "walk_to",
    actorId: "char_david_001",
    targetPos: [0.6, 0, 0.75], // in front of table
    cameraType: "ESTABLISHING_WIDE",
    subtitle: "David enters the room.",
  },
  {
    id: "beat_02_grab",
    description: "David reaches out his 3D arm and picks up the cup from the table",
    durationSeconds: 2.5,
    action: "reach_grab",
    actorId: "char_david_001",
    targetObjectId: "cup_001",
    cameraType: "POINT_OF_VIEW",
    subtitle: "He reaches out and picks up the cup.",
  },
  {
    id: "beat_03_drink",
    description: "David raises the cup to his mouth and drinks water",
    durationSeconds: 3.0,
    action: "drink_cup",
    actorId: "char_david_001",
    targetObjectId: "cup_001",
    cameraType: "CLOSE_REACTION",
    subtitle: "He takes a slow drink.",
  },
  {
    id: "beat_04_place",
    description: "David puts the cup down on the table at a new resting spot",
    durationSeconds: 2.5,
    action: "place_object",
    actorId: "char_david_001",
    targetObjectId: "cup_001",
    targetPos: [0.95, 0.82, 0.18], // New resting coordinate!
    cameraType: "POINT_OF_VIEW",
    subtitle: "He puts the cup down in a new spot.",
  },
  {
    id: "beat_05_exit",
    description: "David turns and walks back out the door. The cup remains in its new spot.",
    durationSeconds: 3.5,
    action: "exit_room",
    actorId: "char_david_001",
    targetPos: [0, 0, 4.6], // door exit
    cameraType: "ESTABLISHING_WIDE",
    subtitle: "David leaves the room.",
  },
];

/**
 * The Complete Cup Benchmark Runtime
 * Initializes WorldState, validates continuity, and drives 3D geometric simulation
 */
export class CupBenchmarkRuntime {
  public worldState: WorldState;
  public roomWorld: BenchmarkRoomWorld;
  public instructions: AnimationInstruction[];
  public validationReport: ValidationReport;

  // True 3D Volumetric Rig
  public actor3D: GeometricRig3D;

  constructor() {
    // 1. Register Character DNA
    CharacterDNARegistry.register(BENCHMARK_CHARACTER_DNA);

    // 2. Initialize World State
    this.worldState = new WorldState("benchmark_room_001");
    this.worldState.registerLandmark("doorway", [0, 0, 4.6]);
    this.worldState.registerLandmark("table_center", [0.6, 0.72, 0.0]);

    this.worldState.registerObject({
      id: "cup_001",
      name: "Ceramic Coffee Cup",
      ownerId: null,
      attachedSocket: null,
      position: [0.38, 0.82, 0.22],
      rotation: [0, 0, 0],
      isHeld: false,
    });

    this.worldState.registerActor({
      actorId: "char_david_001",
      position: [0, 0, 4.6],
      rotationY: Math.PI,
      posture: "standing",
    });

    // 3. Compile Animation IR
    this.instructions = AirCompiler.compile(CUP_BENCHMARK_SCENARIO, {
      doorway: [0, 0, 4.6],
      table: [0.6, 0, 0.75],
    });

    // 4. Validate Continuity
    this.validationReport = ContinuityValidator.validate(
      this.instructions,
      this.worldState
    );

    if (!this.validationReport.valid) {
      throw new Error(
        `[Continuity Validator FAILED] ${this.validationReport.hardViolations.concat(
          this.validationReport.physicalViolations
        ).join("; ")}`
      );
    }

    // 5. Build 3D World & 3D Character Rig
    this.roomWorld = new BenchmarkRoomWorld();

    this.actor3D = new GeometricRig3D({
      headwear: "beanie",
      outfit: "teal_henley",
      skinColor: "#FFFFFF",
      hairColor: "#2B1E16",
    });
    this.actor3D.root.position.set(0, 0, 4.6);
    this.roomWorld.scene.add(this.actor3D.root);
  }

  public getTotalDuration(): number {
    return this.instructions.reduce((acc, inst) => acc + inst.duration, 0);
  }

  /**
   * Deterministic Simulation Update per Frame Time t
   */
  public update(t: number, camera: THREE.PerspectiveCamera): {
    subtitle: string;
    cameraCue: any;
  } {
    // Find active instruction
    let activeInst = this.instructions[0];
    for (const inst of this.instructions) {
      if (t >= inst.timeStart && t < inst.timeStart + inst.duration) {
        activeInst = inst;
        break;
      }
    }
    if (t >= activeInst.timeStart + activeInst.duration) {
      activeInst = this.instructions[this.instructions.length - 1];
    }

    const localT = Math.max(0, Math.min(1, (t - activeInst.timeStart) / activeInst.duration));

    let actorX = 0;
    let actorZ = 4.6;
    let actorRotY = 0;

    let cupX = 0.6;
    let cupY = 0.82;
    let cupZ = 0.0;
    let cupRotZ = 0;

    // 1. First update character root transform in world space
    if (activeInst.actionType === "walk_to") {
      actorX = lerp(0, 0.6, localT);
      actorZ = lerp(4.6, 0.75, localT);
      actorRotY = Math.PI; // Facing table (-z)
    } else if (activeInst.actionType === "exit_room") {
      actorX = lerp(0.6, 0, localT);
      actorZ = lerp(0.75, 4.6, localT);
      actorRotY = 0; // Facing door (+z)
    } else {
      actorX = 0.6;
      actorZ = 0.75;
      actorRotY = Math.PI;
    }

    this.actor3D.root.position.set(actorX, 0, actorZ);
    this.actor3D.root.rotation.y = actorRotY;
    this.actor3D.root.updateMatrixWorld(true);

    // 2. Kinematics, IK, and Cup Physical State
    if (activeInst.actionType === "walk_to") {
      const walkCycle = (t * 2.4) % 1.0;
      this.actor3D.setWalkGait(walkCycle);
      this.actor3D.setExpression("neutral");

      cupX = 0.38;
      cupY = 0.82;
      cupZ = 0.22;
      cupRotZ = 0;
    } else if (activeInst.actionType === "reach_grab") {
      this.actor3D.setStandingPose();
      this.actor3D.setExpression("confident", 0.0, 0.2, -0.4);

      // Direct forward reach from right shoulder plane (X = 0.38) to cup at (0.38, 0.82, 0.22)
      const reachProgress = Math.min(1.0, localT * 1.4);
      const handTarget = new THREE.Vector3(
        0.38,
        lerp(0.95, 0.82, reachProgress),
        lerp(0.65, 0.22, reachProgress)
      );
      this.actor3D.reachRightHandTo(handTarget, new THREE.Vector3(0.8, -0.1, 0.6));

      cupX = 0.38;
      cupY = 0.82;
      cupZ = 0.22;
      cupRotZ = 0;
    } else if (activeInst.actionType === "drink_cup") {
      this.actor3D.setStandingPose();

      // Raise 3D right hand holding cup to mouth
      const mouthTarget = new THREE.Vector3(0.42, 1.36, 0.58);
      this.actor3D.reachRightHandTo(mouthTarget, new THREE.Vector3(0.8, -0.1, 0.6));

      // Head tilts back slightly while drinking
      const tilt = Math.sin(localT * Math.PI);
      this.actor3D.headGroup.rotation.x = -tilt * 0.16;
      this.actor3D.setExpression("talk", tilt * 0.4, 0, 0.2);

      cupX = 0.42;
      cupY = lerp(1.34, 1.38, tilt);
      cupZ = 0.58;
      cupRotZ = tilt * 0.45; // 25 degree tilt while sipping
    } else if (activeInst.actionType === "place_object") {
      this.actor3D.setStandingPose();
      this.actor3D.setExpression("neutral", 0.0, 0.3, -0.4);

      // Arm lowers cup to NEW resting position (0.55, 0.82, 0.22)
      const newSpot = new THREE.Vector3(0.55, 0.82, 0.22);
      const placeProgress = Math.min(1.0, localT * 1.2);
      const armTarget = new THREE.Vector3(
        lerp(0.42, newSpot.x, placeProgress),
        lerp(1.36, newSpot.y, placeProgress),
        lerp(0.58, newSpot.z, placeProgress)
      );
      this.actor3D.reachRightHandTo(armTarget, new THREE.Vector3(0.8, -0.1, 0.6));

      cupX = armTarget.x;
      cupY = armTarget.y;
      cupZ = armTarget.z;
      cupRotZ = lerp(0.45, 0, placeProgress);
    } else if (activeInst.actionType === "exit_room") {
      const walkCycle = (t * 2.4) % 1.0;
      this.actor3D.setWalkGait(walkCycle);
      this.actor3D.setExpression("neutral");

      // Cup stays firmly anchored at NEW position on table!
      cupX = 0.55;
      cupY = 0.82;
      cupZ = 0.22;
      cupRotZ = 0;
    }

    this.roomWorld.cupMesh.position.set(cupX, cupY, cupZ);
    this.roomWorld.cupMesh.rotation.z = cupRotZ;

    return {
      subtitle: activeInst.activeSubtitle,
      cameraCue: activeInst.cameraCue,
    };
  }
}
