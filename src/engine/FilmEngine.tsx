import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig, Audio, staticFile, getInputProps } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { FilmProject, SceneDef } from "./fdl";
import { DynamicWorldFactory, IWorldEnvironment } from "./world/DynamicWorldFactory";
import { EnvironmentClassifier } from "./world/EnvironmentClassifier";
import { SceneEffectsRenderer } from "./world/SceneEffectsRenderer";
import { GeometricRig3D } from "./characters/GeometricRig3D";
import { UniversalRig } from "./characters/UniversalRig";
import { PropFactory3D } from "./characters/PropFactory3D";
import { DirectorCamera } from "./director/Cinematography";
import { compilePerformances, samplePerformance } from "./director/ActorPerformance";
import { FilmPostComposer } from "./rendering/FilmPostComposer";
import { createFilmLook, makeContactShadow } from "./rendering/film-look";
import ACTIVE_PROJECT_JSON from "./active_project.json";

/**
 * Purely neutral fallback stage (zero hardcoded story titles, scripts, or characters).
 * Normally FilmEngine reads inputProps.project from Gemini pipeline or active_project.json.
 */
export const DEFAULT_GENERIC_STAGE: FilmProject = {
  id: "generic_stage",
  title: "Dynamic Engine Stage",
  fps: 30,
  totalDurationSeconds: 10,
  environment: {
    theme: "urban_street",
    biome: "urban_street",
    timeOfDay: "day",
    skyColor: "#5E92B8",
    fogNear: 24,
    fogFar: 95,
    groundColor: "#474E57",
    lighting: {
      ambientColor: "#94A3B8",
      ambientIntensity: 0.85,
      sunPosition: [7, 16, 9],
      sunColor: "#FFF5DC",
      sunIntensity: 1.1,
    },
  },
  characters: [
    {
      id: "lead",
      name: "Character",
      archetype: "stikman_hybrid",
      headwear: "flat_cap",
      outfit: "dark_coat",
      heldProp: "none",
      colors: { skin: "#F4F1EA", shirt: "#334155", pants: "#18181B" },
      initialPosition: [0, 0, 1.2],
    },
  ],
  scenes: [
    {
      id: "stage_1",
      title: "Dynamic Stage",
      startTime: 0,
      endTime: 10,
      camera: {
        startTime: 0,
        endTime: 10,
        shotType: "ESTABLISHING_WIDE",
        startPos: [2.2, 2.0, 5.2],
        endPos: [1.4, 1.8, 4.4],
        lookAtTarget: "lead",
        fovStart: 48,
        fovEnd: 42,
      },
      actorEvents: [
        {
          actorId: "lead",
          action: "talk",
          startTime: 0,
          endTime: 10,
          emotion: "neutral",
        },
      ],
    },
  ],
};

export const DEFAULT_FILM_PROJECT: FilmProject =
  (ACTIVE_PROJECT_JSON as unknown as FilmProject)?.scenes?.length
    ? (ACTIVE_PROJECT_JSON as unknown as FilmProject)
    : DEFAULT_GENERIC_STAGE;

/**
 * Deterministic timeline lookup that NEVER jumps to the last scene inside inter-scene gaps!
 */
export function resolveActiveScene(scenes: SceneDef[], currentTime: number): { scene: SceneDef; index: number } {
  if (!scenes || scenes.length === 0) {
    return { scene: DEFAULT_GENERIC_STAGE.scenes[0], index: 0 };
  }
  const exactIdx = scenes.findIndex((s) => currentTime >= s.startTime && currentTime < s.endTime);
  if (exactIdx !== -1) {
    return { scene: scenes[exactIdx], index: exactIdx };
  }
  if (currentTime < scenes[0].startTime) {
    return { scene: scenes[0], index: 0 };
  }
  // If in a gap between scene[i] and scene[i+1], hold cleanly on scene[i] until scene[i+1] starts
  for (let i = scenes.length - 1; i >= 0; i--) {
    if (currentTime >= scenes[i].startTime) {
      return { scene: scenes[i], index: i };
    }
  }
  return { scene: scenes[scenes.length - 1], index: scenes.length - 1 };
}

interface SceneControllerProps {
  project: FilmProject;
  onFocusDistanceChange?: (dist: number) => void;
}

const SceneController: React.FC<SceneControllerProps> = ({ project, onFocusDistanceChange }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;
  const { camera, scene } = useThree();
  const smooth = project.renderStyle !== "faceted";
  const applyLook = useMemo(() => createFilmLook(smooth), [smooth]);

  const { scene: activeScene, index: sceneIdx } = resolveActiveScene(project.scenes, currentTime);
  const sceneDuration = Math.max(0.1, activeScene.endTime - activeScene.startTime);
  const sceneProgress = Math.max(0, Math.min(1, (currentTime - activeScene.startTime) / sceneDuration));

  // Transition progress within first 0.28s of a scene (after scene 0)
  const transDur = activeScene.transition?.durationSeconds ?? 0.25;
  const timeInScene = Math.max(0, currentTime - activeScene.startTime);
  const transT = sceneIdx > 0 && timeInScene < transDur ? 1 - timeInScene / transDur : 0;
  const whipOffset =
    activeScene.transition?.type === "whip_pan" ? Math.pow(transT, 2) * (sceneIdx % 2 === 0 ? 1 : -1) : 0;

  // Dynamic Biome Resolution (Zero Hardcoding)
  const sceneTheme = activeScene.biome || activeScene.theme || activeScene.environment?.theme || "";
  const rawProps = activeScene.heroProps ?? activeScene.environment?.props ?? [];
  const scenePropsList: string[] = Array.isArray(rawProps)
    ? rawProps.map((p: any) => (typeof p === "string" ? p : p?.kind || p?.name || p?.type || "")).filter(Boolean)
    : typeof rawProps === "string"
    ? [rawProps]
    : [];
  const desc = [activeScene.title, activeScene.visualAction, scenePropsList.join(" ")].filter(Boolean).join(" ");

  const activeBiomeKey = useMemo(() => {
    return DynamicWorldFactory.resolveSceneBiome(
      desc,
      activeScene.spokenLine ?? activeScene.narrationLine ?? "",
      sceneTheme,
      project.environment,
      activeScene.environment
    );
  }, [desc, activeScene.spokenLine, activeScene.narrationLine, sceneTheme, project.environment, activeScene.environment]);

  const worldCache = useMemo(() => new Map<string, IWorldEnvironment>(), []);

  const activeWorld = useMemo(() => {
    if (!worldCache.has(activeBiomeKey)) {
      const w = DynamicWorldFactory.createGenerativeWorld(
        desc,
        activeScene.spokenLine ?? activeScene.narrationLine ?? "",
        sceneTheme,
        project.environment,
        activeScene.environment,
        smooth
      );
      worldCache.set(activeBiomeKey, w);
    }
    const targetWorld = worldCache.get(activeBiomeKey)!;
    for (const [key, w] of worldCache.entries()) {
      if (key === activeBiomeKey) {
        if (!scene.children.includes(w.scene)) scene.add(w.scene);
      } else if (scene.children.includes(w.scene)) {
        scene.remove(w.scene);
      }
    }
    return targetWorld;
  }, [activeBiomeKey, desc, activeScene, project.environment, scene, worldCache, smooth]);
  scene.background = activeWorld.scene.background;
  scene.fog = activeWorld.scene.fog;

  // Synchronize declarative set pieces & world signs for this scene
  const setPieces = activeScene.setPieces ?? activeScene.environment?.setPieces ?? project.environment?.setPieces ?? [];
  const worldSigns = activeScene.worldSigns ?? activeScene.environment?.worldSigns ?? project.environment?.worldSigns ?? [];
  activeWorld?.syncDynamicContent?.(setPieces, worldSigns);
  activeWorld?.update(currentTime, sceneProgress);

  // Scene-level physical simulation effects (liquid waves, floods, sparks, fire, frost, debris)
  const effectsRenderer = useMemo(() => {
    const r = new SceneEffectsRenderer();
    scene.add(r.root);
    return r;
  }, [scene]);
  effectsRenderer.syncEffects(activeScene.sceneEffects ?? []);
  effectsRenderer.update(timeInScene, sceneProgress, sceneDuration);

  // Build scene dressing props safely offset behind cast
  const coerceProps = (raw: any): string[] =>
    Array.isArray(raw)
      ? raw.map((p: any) => (typeof p === "string" ? p : p?.kind || p?.name || p?.type || "")).filter(Boolean)
      : typeof raw === "string"
      ? [raw]
      : [];

  const scenePropSet = useMemo(() => {
    const names = Array.from(new Set(project.scenes.flatMap((s) => coerceProps(s.heroProps ?? s.environment?.props))));
    return names.map((name) => {
      const object = PropFactory3D.createSceneProp(name);
      object.name = `scene_prop_${name}`;
      scene.add(object);
      return { name, object };
    });
  }, [project.scenes, scene]);

  const activePropNames = coerceProps(activeScene.heroProps ?? activeScene.environment?.props);
  const visibleSlice =
    activeScene.camera.shotType === "CLOSE_REACTION" || activeScene.camera.shotType === "POINT_OF_VIEW"
      ? activePropNames.slice(0, 2)
      : activePropNames.slice(0, 4);
  const normalizedProps = new Set(visibleSlice.map((p) => p.toLowerCase().replace(/[\s-]+/g, "_")));
  for (const prop of scenePropSet) {
    prop.object.visible = normalizedProps.has(prop.name.toLowerCase().replace(/[\s-]+/g, "_"));
  }

  // Construct Characters
  const geometricActors = useMemo(() => {
    const map = new Map<string, GeometricRig3D>();
    for (const c of project.characters) {
      if (!c.archetype || c.archetype === "stikman_hybrid" || c.archetype === "human_cartoon") {
        const actor = new GeometricRig3D({
          id: c.id,
          name: c.name,
          headwear: c.headwear ?? "none",
          outfit: c.outfit ?? "dark_coat",
          skinColor: c.colors?.skin,
          shirtColor: c.colors?.shirt,
          pantsColor: c.colors?.pants,
          hairColor: c.colors?.hair,
          vestColor: c.colors?.vest,
          hatColor: c.colors?.hat,
          scarfColor: c.colors?.scarf,
          smooth,
          faceTextureUrl: (c.colors as any)?.faceTexture ? staticFile((c.colors as any).faceTexture) : undefined,
          heldProp: c.heldProp ?? "none",
          scale: c.scale ?? 1,
        });
        actor.root.position.set(...c.initialPosition);
        if (smooth) {
          const shadow = makeContactShadow();
          shadow.position.y = 0.008;
          actor.root.add(shadow);
        }
        if (c.initialRotationY !== undefined) actor.root.rotation.y = c.initialRotationY;
        scene.add(actor.root);
        map.set(c.id, actor);
      }
    }
    return map;
  }, [project.characters, scene, smooth]);

  const universalRigs = useMemo(() => {
    const map = new Map<string, UniversalRig>();
    for (const c of project.characters) {
      if (c.archetype === "blocky_voxel") {
        const rig = new UniversalRig(c);
        scene.add(rig.root);
        map.set(c.id, rig);
      }
    }
    return map;
  }, [project.characters, scene]);

  const dirCam = useMemo(() => new DirectorCamera(camera as THREE.PerspectiveCamera), [camera]);
  const performances = useMemo(() => compilePerformances(project), [project]);
  const performance = performances[sceneIdx] ?? { tracks: [], dressingCenter: [0, 0, 0] as [number, number, number], issues: [] };
  // Scene gaps hold the last in-scene sample; event gaps within a shot keep the actor off stage.
  const sampleTime = Math.max(activeScene.startTime, Math.min(currentTime, activeScene.endTime - 1e-7));
  const cast = samplePerformance(performance, sampleTime);
  const actorPositions: Record<string, [number, number, number]> = {};

  // Active speaking phoneme strictly tied to actual spoken word windows in wordsTimeline
  const activeSpokenWord = project.wordsTimeline?.find((w) => currentTime >= w.s && currentTime <= w.e);
  const wordPhoneme = activeSpokenWord
    ? 0.45 + 0.4 * Math.abs(Math.sin(currentTime * 22.0))
    : 0.0;

  for (const charDef of project.characters) {
    const actor3D = geometricActors.get(charDef.id);
    const voxel = universalRigs.get(charDef.id);
    const root = actor3D?.root ?? voxel?.root;
    if (!root) continue;
    const sample = cast.get(charDef.id);
    root.visible = Boolean(sample);
    if (!sample) continue;
    const { beat, directive, elapsed, progress, phase, position, yaw } = sample;
    root.position.set(...position);
    root.rotation.y = yaw;
    actorPositions[charDef.id] = position;
    const talkPhoneme = activeScene.speakerId === charDef.id || (!activeScene.speakerId && /^(dialogue|say_line)$/.test(beat.action)) ? wordPhoneme : 0;
    if (actor3D) {
      if (beat.cycles > 0) {
        actor3D.equipProp(directive.socketMounts?.rightHand ?? "none");
        actor3D.equipLeftProp(directive.socketMounts?.leftHand ?? "none");
        if (directive.locomotion === "run") actor3D.setRunningGait(phase, beat.cycles);
        else actor3D.setWalkGait(phase, beat.cycles);
        actor3D.setExpression(directive.emotion ?? "neutral", talkPhoneme, 0, 0, elapsed);
      } else {
        actor3D.applyKinematicDirective(directive, elapsed * beat.speed, progress, talkPhoneme);
      }
    } else if (voxel) {
      voxel.perform(sample);
    }
  }

  // Place scene props neatly along rear/flank corridors, never blocking actors
  const visibleProps = scenePropSet.filter((p) => p.object.visible);
  if (visibleProps.length) {
    const [cx, , cz] = performance.dressingCenter;
    visibleProps.forEach((prop, idx) => {
      const side = idx % 2 === 0 ? -1 : 1;
      const depth = Math.floor(idx / 2) * 1.4;
      prop.object.position.set(cx + side * (2.1 + depth * 0.4), 0, cz - 2.6 - depth);
    });
  }

  applyLook(scene);

  dirCam.applyCue(activeScene.camera, currentTime, actorPositions, whipOffset);

  const lastFocusSentRef = React.useRef<number>(4.2);
  const focusValue = useMemo(() => {
    const leadPos = Object.values(actorPositions)[0] ?? [0, 1.2, 0];
    return Math.hypot(
      camera.position.x - leadPos[0],
      camera.position.y - (leadPos[1] + 1.1),
      camera.position.z - leadPos[2]
    );
  }, [actorPositions, camera.position.x, camera.position.y, camera.position.z]);

  React.useEffect(() => {
    if (onFocusDistanceChange && Math.abs(focusValue - lastFocusSentRef.current) > 0.25) {
      lastFocusSentRef.current = focusValue;
      onFocusDistanceChange(focusValue);
    }
  }, [focusValue, onFocusDistanceChange]);

  return null;
};

export const FilmEngine: React.FC<{ project?: FilmProject }> = ({ project: directProject }) => {
  const inputProps = getInputProps() as { project?: FilmProject; hideKaraoke?: boolean; sentenceCaptions?: boolean } | undefined;
  const project = directProject ?? inputProps?.project ?? DEFAULT_FILM_PROJECT;
  const smooth = project.renderStyle !== "faceted";
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const currentTime = frame / fps;

  const { scene: activeScene, index: sceneIdx } = resolveActiveScene(project.scenes, currentTime);

  // Phrase-grouped karaoke captions (2–3 natural words per crisp beat like pro explainers, never 1-word strobe)
  const words = project.wordsTimeline ?? [];
  const activeWordIdx = words.findIndex((w) => currentTime >= w.s && currentTime <= w.e + 0.14);
  let captionChunkWords: { word: string; active: boolean }[] = [];
  if (activeWordIdx >= 0) {
    const chunkSize = 2;
    const chunkStart = Math.floor(activeWordIdx / chunkSize) * chunkSize;
    const chunkSlice = words.slice(chunkStart, chunkStart + chunkSize);
    captionChunkWords = chunkSlice.map((w, idx) => ({
      word: w.word,
      active: chunkStart + idx === activeWordIdx,
    }));
  }

  // Hidden scene change transition veils (dissolve / flash / smoke_wipe)
  const transType = activeScene.transition?.type ?? "dissolve";
  const transDur = activeScene.transition?.durationSeconds ?? 0.22;
  const timeInScene = Math.max(0, currentTime - activeScene.startTime);
  const showSpeedLines = activeScene.camera?.shotType === "ACTION_CHASE" || (transType === "whip_pan" && sceneIdx > 0 && timeInScene < transDur);
  const veilAlpha =
    sceneIdx > 0 && timeInScene < transDur
      ? Math.max(0, 1 - timeInScene / transDur)
      : 0;
  const veilColor =
    transType === "flash" ? "#FFFFFF" : transType === "smoke_wipe" ? "#94A3B8" : "#0F172A";
  const showVeil =
    veilAlpha > 0 && (transType === "dissolve" || transType === "flash" || transType === "smoke_wipe");

  const sceneSpec = useMemo(() => {
    return EnvironmentClassifier.inferSpec(
      activeScene?.title ?? "",
      activeScene?.spokenLine ?? activeScene?.narrationLine ?? "",
      activeScene?.biome ?? activeScene?.theme ?? "",
      project.environment,
      activeScene?.environment
    );
  }, [activeScene, project.environment]);

  const focusDistRef = React.useRef(4.2);
  const handleFocusDist = React.useCallback((d: number) => {
    focusDistRef.current = d;
  }, []);

  return (
    <AbsoluteFill style={{ backgroundColor: sceneSpec.skyColor }}>
      {project.audioTrack && <Audio src={staticFile(project.audioTrack)} volume={1.0} />}

      <ThreeCanvas
        key={smooth ? "smooth" : "faceted"}
        width={width}
        height={height}
        gl={{
          antialias: smooth,
          powerPreference: "high-performance",
          toneMapping: smooth ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping,
          toneMappingExposure: smooth ? 1.24 : 1.0,
        }}
        camera={{ fov: 46, near: 0.1, far: 400 }}
      >
        <SceneController project={project} onFocusDistanceChange={handleFocusDist} />
        {!smooth && <FilmPostComposer
          enableInk={false}
          enableDof={true}
          enableBloom={true}
          enableGrade={true}
          focusDistanceRef={focusDistRef}
          dofStrength={1.6}
          gradeTheme={sceneSpec.timeOfDay === "dusk" || sceneSpec.timeOfDay === "dawn" ? "golden" : "day"}
          gradeAmount={0.88}
        />}
      </ThreeCanvas>

      {/* Comic Action Speed Lines during chases / whip punches */}
      {showSpeedLines && (
        <svg
          viewBox="0 0 1080 1920"
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            pointerEvents: "none",
            opacity: 0.24,
          }}
        >
          {Array.from({ length: 24 }).map((_, i) => {
            const ang = (i / 24) * Math.PI * 2 + (frame % 4) * 0.04;
            const r1 = 440 + (i % 3) * 45;
            const r2 = 1200;
            return (
              <line
                key={i}
                x1={540 + Math.cos(ang) * r1}
                y1={960 + Math.sin(ang) * r1}
                x2={540 + Math.cos(ang) * r2}
                y2={960 + Math.sin(ang) * r2}
                stroke="#FFFFFF"
                strokeWidth={i % 2 === 0 ? 5 : 2.5}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
      )}

      {/* Smooth Subtle Scene Entry Transition Accent (never washes out frames) */}
      {showVeil && (
        <AbsoluteFill
          style={{
            backgroundColor: veilColor,
            opacity: transType === "flash" ? veilAlpha * 0.22 : transType === "smoke_wipe" ? veilAlpha * 0.20 : veilAlpha * 0.18,
            pointerEvents: "none",
          }}
        />
      )}

      {/* Clean Readable 2-Word Phrase Captions (~72% frame height, clear of UI chrome) */}
      {(inputProps?.sentenceCaptions ? Boolean(activeScene.narrationLine) : captionChunkWords.length > 0) &&
        !inputProps?.hideKaraoke &&
        width <= height && (
          <div
            style={{
              position: "absolute",
              bottom: 440,
              left: 0,
              right: 0,
              display: "flex",
              justifyContent: "center",
              pointerEvents: "none",
            }}
          >
            <div
              style={{
                color: "#FFFFFF",
                fontSize: inputProps?.sentenceCaptions ? 46 : 64,
                fontWeight: 900,
                textTransform: inputProps?.sentenceCaptions ? "none" : "uppercase",
                fontFamily: "'Montserrat', 'Arial Black', sans-serif",
                letterSpacing: inputProps?.sentenceCaptions ? "0px" : "-0.5px",
                maxWidth: "88%",
                textAlign: "center",
                lineHeight: 1.12,
                WebkitTextStroke: inputProps?.sentenceCaptions ? "10px #000000" : "15px #000000",
                paintOrder: "stroke fill",
                filter: "drop-shadow(0 5px 12px rgba(0, 0, 0, 0.85))",
              }}
            >
              {inputProps?.sentenceCaptions
                ? activeScene.narrationLine
                : captionChunkWords.map((cw, idx) => (
                    <span
                      key={`${cw.word}-${idx}`}
                      style={{
                        color: cw.active ? "#FACC15" : "#FFFFFF",
                        marginRight: idx < captionChunkWords.length - 1 ? 14 : 0,
                      }}
                    >
                      {cw.word}
                    </span>
                  ))}
            </div>
          </div>
        )}
    </AbsoluteFill>
  );
};
