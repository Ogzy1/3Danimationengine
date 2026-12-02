import React, { useMemo, useRef } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { Pen, bodyFront, worker } from "../molasses/toon";
import { Captions, WordCue } from "../molasses/Captions";

export type StoryEnvironment = "city" | "factory" | "harbor" | "bridge_site" | "workshop" | "countryside" | "desert" | "space" | "mine" | "rail_yard";
export type StorySubject = "container" | "bridge" | "vehicle" | "aircraft" | "spacecraft" | "ship" | "train" | "building" | "machine" | "dam" | "generic";
export type StoryAction = "establish" | "approach" | "inspect" | "cover_up" | "tension" | "repair" | "failure" | "surge" | "impact" | "escape" | "trapped" | "aftermath" | "consequence" | "analogy";
export type StoryBeat = {
  spoken_line: string;
  environment: StoryEnvironment;
  subject_kind: StorySubject;
  subject: string;
  action: StoryAction;
  character_action: string;
  camera: "wide" | "low" | "close" | "tracking" | "overhead";
  detail: string;
  start_frame: number;
  end_frame: number;
};
export type StoryProps = { durationInFrames: number; fps: number; beats: StoryBeat[]; words?: WordCue[] };

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => { const x = clamp01(n); return x * x * (3 - 2 * x); };
const colorFor: Record<StoryEnvironment, string> = {
  city: "#8a9caf", factory: "#7d8792", harbor: "#7895a3", bridge_site: "#88a6a7", workshop: "#9d8f7e",
  countryside: "#8ca17d", desert: "#c7a16b", space: "#090d1c", mine: "#595861", rail_yard: "#838b8e",
};
const groundFor: Record<StoryEnvironment, string> = {
  city: "#c3b59c", factory: "#80796e", harbor: "#658e9e", bridge_site: "#8f9b90", workshop: "#877d70",
  countryside: "#788958", desert: "#b38a52", space: "#9b4528", mine: "#514d4d", rail_yard: "#746f68",
};

const subjectHeight = (kind: StorySubject) => ({ container: 7, bridge: 5, vehicle: 3, aircraft: 4, spacecraft: 5, ship: 5, train: 4, building: 8, machine: 4, dam: 8, generic: 4 }[kind]);

const CameraRig: React.FC<{ beat: StoryBeat; progress: number }> = ({ beat, progress }) => {
  const { camera } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const close = beat.camera === "close", overhead = beat.camera === "overhead", low = beat.camera === "low";
    const height = overhead ? 22 : low ? 6 : close ? 10 : 13;
    const distance = close ? 27 : overhead ? 32 : 38;
    const push = smooth(progress) * (beat.camera === "tracking" ? 3 : 1.2);
    camera.position.set(Math.sin(progress * Math.PI) * 1.6, height, distance - push);
    target.set(0, subjectHeight(beat.subject_kind) * 0.44, -1.5 + (beat.action === "surge" ? smooth(progress) * 2 : 0));
    camera.lookAt(target);
  });
  return null;
};

const Street: React.FC<{ environment: StoryEnvironment }> = ({ environment }) => {
  const buildings = useMemo(() => Array.from({ length: 12 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (8 + Math.floor(i / 2) * 8), z: -16 - Math.floor(i / 2) * 7,
    w: 4 + (i % 3), h: 5 + ((i * 7) % 6), c: ["#c58f72", "#d5c3a6", "#a96452", "#b8a78b"][i % 4],
  })), []);
  return <>
    <color attach="background" args={[colorFor[environment]]} />
    <fog attach="fog" args={[colorFor[environment], 35, 100]} />
    <ambientLight intensity={1.35} />
    <directionalLight position={[-8, 18, 10]} intensity={2.2} castShadow />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
      <planeGeometry args={[180, 180]} />
      <meshStandardMaterial color={groundFor[environment]} roughness={0.92} />
    </mesh>
    {environment !== "space" && buildings.map((b, i) => <group key={i} position={[b.x, b.h / 2, b.z]}>
      <mesh castShadow receiveShadow><boxGeometry args={[b.w, b.h, 4]} /><meshStandardMaterial color={b.c} roughness={0.9} /></mesh>
      {Array.from({ length: 3 }, (_, j) => <mesh key={j} position={[0, -b.h * 0.25 + j * 1.4, 2.03]}>
        <boxGeometry args={[0.55, 0.8, 0.06]} /><meshStandardMaterial color="#586d83" /></mesh>)}
    </group>)}
    {environment === "harbor" && <mesh position={[0, 0.015, -18]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[100, 28]} /><meshStandardMaterial color="#477d93" roughness={0.35} /></mesh>}
    {environment === "space" && <>
      <Stars />
      <mesh position={[12, 17, -42]}>
        <sphereGeometry args={[11, 32, 32]} />
        <meshStandardMaterial color="#c6522a" roughness={0.88} emissive="#4d1607" emissiveIntensity={0.25} />
      </mesh>
    </>}
  </>;
};

const Stars: React.FC = () => {
  const points = useMemo(() => Array.from({ length: 90 }, (_, i) => [Math.sin(i * 91.7) * 55, 8 + ((i * 17) % 46), -48 - ((i * 29) % 38)] as [number, number, number]), []);
  return <>{points.map((p, i) => <mesh key={i} position={p}><sphereGeometry args={[0.08 + (i % 3) * 0.025, 5, 4]} /><meshBasicMaterial color="#fff2bb" /></mesh>)}</>;
};

const SubjectModel: React.FC<{ kind: StorySubject; action: StoryAction; progress: number; frame: number }> = ({ kind, action, progress, frame }) => {
  const group = useRef<THREE.Group>(null);
  const size = subjectHeight(kind);
  useFrame(() => {
    if (!group.current) return;
    const tension = action === "tension" ? 1 + Math.sin(frame / 30 * 12) * 0.025 : 1;
    const broken = action === "failure" ? smooth((progress - 0.18) / 0.55) : 0;
    group.current.scale.set(tension * (1 - broken * 0.48), tension * (1 - broken * 0.3), tension * (1 - broken * 0.48));
    group.current.rotation.z = action === "tension" ? Math.sin(frame / 30 * 9) * 0.018 : action === "failure" ? broken * 0.045 : 0;
  });
  const mat = (color: string) => <meshStandardMaterial color={color} roughness={0.68} metalness={0.12} />;
  return <group ref={group} position={[0, size / 2, -2]}>
    {kind === "container" && <>
      <mesh castShadow><cylinderGeometry args={[3.5, 3.7, 6.2, 24]} />{mat("#654638")}</mesh>
      {[ -2.3, -0.8, 0.8, 2.3 ].map(y => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[3.56, 0.13, 7, 28]} />{mat("#8c8781")}</mesh>)}
      <mesh position={[0, 3.4, 0]} castShadow><coneGeometry args={[3.6, 1, 24]} />{mat("#684c3b")}</mesh>
    </>}
    {kind === "bridge" && <>
      <mesh position={[0, -1.8, 0]} castShadow><boxGeometry args={[14, 0.8, 2.6]} />{mat("#8b694f")}</mesh>
      {[-5, 5].map(x => <mesh key={x} position={[x, -0.1, 0]} castShadow><boxGeometry args={[1, 4, 1.4]} />{mat("#8d877d")}</mesh>)}
      {[-1, 1].map(z => <mesh key={z} position={[0, 1.1, z * 1.15]}><boxGeometry args={[14, 0.18, 0.16]} />{mat("#443e3d")}</mesh>)}
    </>}
    {kind === "vehicle" && <>
      <mesh position={[0, -0.2, 0]} castShadow><boxGeometry args={[6, 1.8, 2.6]} />{mat("#b94e3d")}</mesh>
      <mesh position={[0.7, 1, 0]}><boxGeometry args={[2.4, 1.2, 2.2]} />{mat("#d5c2a1")}</mesh>
      {[-1.9, 1.9].flatMap(x => [-1.35, 1.35].map(z => <mesh key={`${x}:${z}`} position={[x, -1.1, z]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.55, 0.55, 0.28, 12]} />{mat("#282a2c")}</mesh>))}
    </>}
    {kind === "aircraft" && <>
      <mesh castShadow rotation={[Math.PI / 2, 0, 0]}><capsuleGeometry args={[0.7, 5.2, 5, 10]} />{mat("#aab2b6")}</mesh>
      <mesh position={[0, 0, 0]}><boxGeometry args={[8, 0.22, 1.7]} />{mat("#747f88")}</mesh>
      <mesh position={[0, 2.3, -1.9]}><boxGeometry args={[3, 0.18, 1]} />{mat("#89939b")}</mesh>
    </>}
    {kind === "spacecraft" && <>
      <mesh castShadow><cylinderGeometry args={[0.72, 1.05, 4.5, 12]} />{mat("#b7bec0")}</mesh>
      <mesh position={[0, 2.75, 0]}><coneGeometry args={[0.72, 1.3, 12]} />{mat("#d5b96d")}</mesh>
      {[-1, 1].map(x => <mesh key={x} position={[x * 2.5, 0.2, 0]}><boxGeometry args={[2.5, 1.8, 0.12]} />{mat("#446d9c")}</mesh>)}
    </>}
    {kind === "ship" && <>
      <mesh position={[0, -0.7, 0]} rotation={[0, 0, Math.PI]} castShadow><coneGeometry args={[3.8, 2.1, 4]} />{mat("#4d565e")}</mesh>
      <mesh position={[0, 0.55, 0]}><boxGeometry args={[2.6, 1.9, 2.2]} />{mat("#ddd1b5")}</mesh>
      <mesh position={[0, 1.65, -0.4]}><cylinderGeometry args={[0.35, 0.4, 1.2, 8]} />{mat("#9a4538")}</mesh>
    </>}
    {kind === "train" && <>
      <mesh position={[0, -0.3, 0]} castShadow><boxGeometry args={[6, 2.3, 2.5]} />{mat("#566b78")}</mesh>
      <mesh position={[0.9, 1.15, 0]}><boxGeometry args={[2.5, 0.7, 2.2]} />{mat("#bd9a67")}</mesh>
      {[-2, 0, 2].map(x => <mesh key={x} position={[x, -1.25, 1.2]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.48, 0.48, 0.25, 12]} />{mat("#252729")}</mesh>)}
    </>}
    {kind === "building" && <>
      <mesh castShadow><boxGeometry args={[7, 7, 5]} />{mat("#b67c60")}</mesh>
      {[ -2, 0, 2 ].flatMap(y => [-2, 2].map(x => <mesh key={`${x}:${y}`} position={[x, y, 2.55]}><boxGeometry args={[0.8, 1.1, 0.08]} />{mat("#506c82")}</mesh>))}
    </>}
    {kind === "dam" && <>
      <mesh castShadow><boxGeometry args={[14, 7, 3]} />{mat("#8a8880")}</mesh>
      {[-4, -2, 0, 2, 4].map(x => <mesh key={x} position={[x, -0.5, 1.65]}><boxGeometry args={[0.45, 2.8, 0.15]} />{mat("#34383a")}</mesh>)}
    </>}
    {(kind === "machine" || kind === "generic") && <>
      <mesh position={[0, -0.3, 0]} castShadow><boxGeometry args={[5.5, 2.5, 3.5]} />{mat(kind === "machine" ? "#647b7e" : "#9d7655")}</mesh>
      <mesh position={[0, 1.5, 0]} castShadow><cylinderGeometry args={[1.3, 1.3, 1.2, 16]} />{mat("#9b8c70")}</mesh>
      {[-2.1, 2.1].map(x => <mesh key={x} position={[x, -1.6, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.5, 0.5, 0.55, 12]} />{mat("#343638")}</mesh>)}
    </>}
  </group>;
};

const Fragments: React.FC<{ progress: number; kind: StorySubject }> = ({ progress, kind }) => {
  const pieces = useMemo(() => Array.from({ length: 12 }, (_, i) => ({
    x: Math.sin(i * 9.71) * 3.7, y: Math.cos(i * 2.17) * 2.8, z: -2 + Math.sin(i * 5.1),
    dx: Math.sin(i * 3.3) * 5, dy: 1.2 + (i % 4) * 1.25, dz: Math.cos(i * 7.7) * 5,
    size: 0.28 + (i % 3) * 0.18,
  })), []);
  const age = clamp01((progress - 0.16) / 0.75);
  if (progress < 0.16) return null;
  return <>{pieces.map((p, i) => <mesh key={i} position={[p.x + p.dx * age, Math.max(0.15, subjectHeight(kind) / 2 + p.y + p.dy * age - age * age * 5), p.z + p.dz * age]} rotation={[age * i, age * i * 1.7, age * i * 0.7]}>
    <boxGeometry args={[p.size, p.size * 0.75, p.size * 1.2]} /><meshStandardMaterial color={i % 3 === 0 ? "#a98458" : "#71645a"} />
  </mesh>)}</>;
};

const Surge: React.FC<{ progress: number; frame: number }> = ({ progress, frame }) => {
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry(), xs = 36, ys = 18, p: number[] = [], idx: number[] = [];
    for (let y = 0; y <= ys; y++) for (let x = 0; x <= xs; x++) {
      p.push((x / xs - 0.5) * 14, 0, 0);
      if (x < xs && y < ys) { const a = y * (xs + 1) + x, b = a + xs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); return g;
  }, []);
  useFrame(() => {
    const a = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const row = Math.floor(i / 37), col = i % 37, v = row / 18, x = (col / 36 - 0.5) * 14;
      const edge = Math.max(0, 1 - (x / 7) ** 2), crest = 6.2 * edge * (0.8 + 0.2 * Math.sin(frame / 30 * 3 - x));
      a.setXYZ(i, x, v * crest, 0.45 * Math.sin(frame / 30 * 5 + x + v * 7) * Math.sin(Math.PI * v) * edge);
    }
    a.needsUpdate = true; geometry.computeVertexNormals();
  });
  return <mesh geometry={geometry} position={[0, 0.1, 4 - smooth(progress) * 13]}>
    <meshStandardMaterial color="#683018" roughness={0.22} metalness={0.08} emissive="#361306" emissiveIntensity={0.15} side={THREE.DoubleSide} />
  </mesh>;
};

const StoryDetail: React.FC<{ beat: StoryBeat; progress: number }> = ({ beat, progress }) => {
  const clue = `${beat.detail} ${beat.spoken_line}`.toLowerCase();
  const leak = /leak|crack|seep|drip/.test(clue);
  const heat = /heat|hot|warm|fire|flame|burn|torched|friction/.test(clue);
  const pressure = /pressure|gauge|measure|unit|pound|metric|newton/.test(clue);
  const river = /river|wave|flood|water|molasses|beer|sludge|surge/.test(clue);
  return <group position={[0, 0, 0]}>
    {leak && <>
      <mesh position={[3.18, 2.9, 1.96]}><sphereGeometry args={[0.16, 8, 6]} /><meshStandardMaterial color="#391b12" /></mesh>
      {Array.from({ length: 5 }, (_, i) => <mesh key={i} position={[3.18 + Math.sin(i * 4) * 0.16, 2.65 - i * 0.43, 1.96]}>
        <sphereGeometry args={[0.12 - i * 0.012, 7, 5]} /><meshStandardMaterial color={river ? "#532917" : "#584b36"} roughness={0.24} />
      </mesh>)}
    </>}
    {pressure && <group position={[-3.05, 2.5, 2.1]}>
      <mesh><cylinderGeometry args={[0.7, 0.7, 0.22, 20]} /><meshStandardMaterial color="#d6c18a" metalness={0.35} /></mesh>
      <mesh position={[0, 0, 0.2]}><boxGeometry args={[0.08, 0.85, 0.08]} /><meshStandardMaterial color="#8b3326" /></mesh>
    </group>}
    {heat && Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.sin(i * 8.1) * 2.7, 0.5 + (i % 4) * 0.6 + smooth(progress) * (i % 2), -2 + Math.cos(i * 3.2) * 1.8]} scale={[0.5, 0.8 + (i % 3) * 0.25, 0.5]}>
      <coneGeometry args={[0.5, 1.6, 6]} /><meshBasicMaterial color={i % 2 ? "#ef7c2f" : "#ffd56b"} transparent opacity={0.82} />
    </mesh>)}
    {beat.action === "cover_up" && <group position={[0.25, 0.25, 1.92]}>
      <mesh><boxGeometry args={[2.05, 2.5, 0.2]} /><meshStandardMaterial color="#855339" roughness={0.9} /></mesh>
      <mesh position={[0, -1.28, 0.05]} rotation={[0, 0, -0.2]}><boxGeometry args={[0.28, 1.1, 0.16]} /><meshStandardMaterial color="#d2b393" /></mesh>
    </group>}
  </group>;
};

const ActionEffects: React.FC<{ beat: StoryBeat; progress: number; frame: number }> = ({ beat, progress, frame }) => {
  const count = beat.action === "failure" || beat.action === "impact" ? 12 : 7;
  return <>
    <StoryDetail beat={beat} progress={progress} />
    {(beat.action === "failure" || beat.action === "impact") && <Fragments progress={progress} kind={beat.subject_kind} />}
    {beat.action === "surge" && <Surge progress={progress} frame={frame} />}
    {(beat.action === "tension" || beat.action === "inspect") && Array.from({ length: count }, (_, i) => <mesh key={i} position={[Math.sin(i * 12.3) * 3.2, 1 + ((progress * (2 + i * 0.1) + i * 0.19) % 1) * 5, -1.2 + Math.cos(i * 6.7) * 1.8]}>
      <sphereGeometry args={[0.11 + (i % 3) * 0.05, 8, 6]} /><meshStandardMaterial color={beat.action === "inspect" ? "#5c2a12" : "#d28038"} emissive="#51210a" />
    </mesh>)}
    {beat.action === "trapped" && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]}><planeGeometry args={[25, 30]} /><meshStandardMaterial color="#412012" transparent opacity={0.78} roughness={0.2} /></mesh>}
    {beat.action === "aftermath" && Array.from({ length: 3 }, (_, i) => <mesh key={i} position={[-0.6 + i * 0.6, 4 + Math.sin(progress * 6 + i) * 0.35, -0.8]}>
      <torusGeometry args={[0.18, 0.035, 5, 14, Math.PI * 1.3]} /><meshBasicMaterial color="#fff0c9" />
    </mesh>)}
  </>;
};

const StoryActor: React.FC<{ index: number; action: StoryAction; characterAction: string; progress: number; offset: number; frame: number }> = ({ index, action, characterAction, progress, offset, frame }) => {
  const mesh = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const tex = useMemo(() => {
    const canvas = document.createElement("canvas"); canvas.width = 600; canvas.height = 1000;
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.needsUpdate = true;
    return { canvas, texture };
  }, []);
  useFrame(() => {
    if (!mesh.current) return;
    const role = characterAction.toLowerCase();
    const sprint = action === "escape" || role === "run" || role === "escape";
    const struggle = action === "trapped" || role === "struggle";
    const approaching = action === "approach";
    const working = ["inspect", "repair", "cover_up"].includes(action) || ["work", "inspect", "point"].includes(role);
    const mode = sprint ? "march" : struggle ? "fall" : working || approaching ? "stroll" : "stand";
    const ctx = tex.canvas.getContext("2d");
    if (ctx) { ctx.clearRect(0, 0, 600, 1000); const p = new Pen(ctx); bodyFront(p, worker(index), {
      mode, phase: (frame / 30 * (sprint ? 2.8 : 1.2) + index * 0.23) % 1,
      expr: action === "aftermath" || action === "consequence" ? "smile" : action === "establish" ? "neutral" : "shock",
      prop: action === "cover_up" ? "brush" : action === "repair" ? ["hammer", (frame / 30 + index * 0.2) % 1] : null,
      wave: sprint || struggle || role === "point" ? Math.sin(frame / 30 * 8 + index) : undefined,
      tilt: sprint ? 4 : struggle ? 2 : 0, blink: Math.sin(frame / 30 * 3 + index) > 0.98, seed: index + 1,
    }); tex.texture.needsUpdate = true; }
    const run = sprint ? 3 : 0.25;
    const depth = approaching ? 13 - smooth(progress) * 8 : 3.6 + ((frame / 30 * run + index * 2) % (sprint ? 5 : 0.8));
    mesh.current.position.set(offset + (sprint ? Math.sin(progress * 8 + index) * 0.6 : 0), 1.15 - (struggle ? smooth(progress) * 0.7 : 0), depth);
    mesh.current.quaternion.copy(camera.quaternion);
    mesh.current.scale.set(1.25, 2.3, 1);
  });
  return <mesh ref={mesh}>
    <planeGeometry args={[1, 1]} /><meshBasicMaterial map={tex.texture} transparent side={THREE.DoubleSide} depthWrite={false} />
  </mesh>;
};

const BeatScene: React.FC<{ beat: StoryBeat; progress: number; frame: number }> = ({ beat, progress, frame }) => {
  const count = beat.action === "establish" ? 5 : beat.action === "aftermath" ? 4 : 3;
  return <>
    <Street environment={beat.environment} />
    <CameraRig beat={beat} progress={progress} />
    <SubjectModel kind={beat.subject_kind} action={beat.action} progress={progress} frame={frame} />
    <ActionEffects beat={beat} progress={progress} frame={frame} />
    {Array.from({ length: count }, (_, i) => <StoryActor key={i} index={i} action={beat.action} characterAction={beat.character_action} progress={progress} offset={(i - (count - 1) / 2) * 2.1} frame={frame} />)}
  </>;
};

export const ScriptShort: React.FC = () => {
  const frame = useCurrentFrame();
  const props = getInputProps() as StoryProps;
  const beats = props.beats ?? [];
  const beat = beats.find(b => frame >= b.start_frame && frame < b.end_frame) ?? beats[beats.length - 1];
  if (!beat) return <AbsoluteFill style={{ backgroundColor: "#7a8ea1" }} />;
  const progress = clamp01((frame - beat.start_frame) / Math.max(1, beat.end_frame - beat.start_frame));
  return (
    <AbsoluteFill>
      <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: true, powerPreference: "high-performance" }} camera={{ fov: 42, near: 0.1, far: 300 }}>
        <BeatScene beat={beat} progress={progress} frame={frame} />
      </ThreeCanvas>
      {props.words && <Captions words={props.words} />}
    </AbsoluteFill>
  );
};

export const SCRIPT_DEFAULT_PROPS: StoryProps = {
  durationInFrames: 1722, fps: 30, beats: [{
    spoken_line: "A mistake becomes a disaster.", environment: "city", subject_kind: "generic", subject: "engineering failure",
    action: "failure", character_action: "react", camera: "wide", detail: "A machine breaks under strain", start_frame: 0, end_frame: 1722,
  }],
};
