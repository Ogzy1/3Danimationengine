import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { MinecraftWorld } from "./MinecraftWorld";
import { CinematicCamera } from "./CinematicCamera";
import { Captions, WordCue } from "./Captions";
import { easeInOutQuad, easeOutCubic, easeInQuad } from "./easings";
import wordsData from "./words.json";

export const MINECRAFT_FRAMES = 1980; // 66.0s @ 30fps

const SceneController: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const dt = 1 / fps;
  const { camera, scene } = useThree();

  const world = useMemo(() => {
    const w = new MinecraftWorld();
    scene.add(w.scene);
    return w;
  }, [scene]);

  const cinCam = useMemo(() => {
    return new CinematicCamera(camera as THREE.PerspectiveCamera);
  }, [camera]);

  // Update world environmental effects & particles
  world.update(t, dt);

  // -------------------------------------------------------------
  // GECKOLIB + MINE-IMATOR 6-ACT MASTER CHOREOGRAPHY (66 SECONDS)
  // -------------------------------------------------------------

  // ACT 1: (0.0s - 9.0s) Sunrise establishing sweep, Steve walking into valley
  if (t < 9.0) {
    const u = t / 9.0;
    const steveZ = 7.5 - u * 5.0;

    world.steve.root.position.set(0, 1.0, steveZ);
    world.steve.root.rotation.set(0, Math.PI, 0); // walking forward (-z)
    world.steve.setItem("none");
    world.steve.animate(t, "walk", {
      speed: 1.0,
      headLookY: Math.sin(t * 1.5) * 0.12,
      headLookX: 0.05,
    });

    // Footstep dust
    if (frame % 8 === 0) {
      world.particles.emitFootDust(0, 1.0, steveZ + 0.2, 2);
    }

    world.creeper.root.position.set(6.0, 1.0, -5.0);
    world.creeper.animate(t, 0, false);

    // Crane camera gliding down to character level
    cinCam.update(
      t,
      { pos: [3.5, 4.2, 11.5], lookAt: [0, 2.0, 4.0], fov: 52 },
      { pos: [1.8, 2.8, 6.5], lookAt: [0, 1.8, 1.5], fov: 46 },
      easeInOutQuad(u),
      0.025
    );
  }
  // ACT 2: (9.0s - 19.0s) Sprint toward cliff & equip shiny Pickaxe
  else if (t < 19.0) {
    const u = (t - 9.0) / 10.0;
    const steveX = 0 - u * 2.6;
    const steveZ = 2.5 - u * 5.8;

    world.steve.root.position.set(steveX, 1.0, steveZ);
    world.steve.root.rotation.set(0, Math.PI + 0.45, 0); // angled toward cliff
    world.steve.setItem("pickaxe");
    world.steve.animate(t, "sprint", {
      speed: 1.1,
      headLookY: -0.15,
      headLookX: 0.08,
    });

    // Continuous sprint dust
    if (frame % 4 === 0) {
      world.particles.emitFootDust(steveX, 1.0, steveZ + 0.15, 3);
    }

    world.creeper.root.position.set(5.5, 1.0, -5.5);
    world.creeper.animate(t, 0, false);

    // Dynamic over-the-shoulder chase camera
    cinCam.update(
      t,
      { pos: [steveX + 2.4, 2.9, steveZ + 4.8], lookAt: [steveX - 0.8, 1.8, steveZ - 2.5], fov: 46 },
      { pos: [-0.6, 2.7, -0.2], lookAt: [-2.6, 1.8, -3.5], fov: 42, roll: -1.5 },
      easeInOutQuad(u),
      0.035
    );
  }
  // ACT 3: (19.0s - 32.0s) Discovering glowing Diamond Ore vein! Torch glow & anticipation
  else if (t < 32.0) {
    const u = (t - 19.0) / 13.0;
    world.steve.root.position.set(-2.6, 1.0, -3.8);
    world.steve.root.rotation.set(0, -Math.PI / 2 + 0.1, 0); // facing diamond block
    world.steve.setItem("pickaxe");

    // Steve in excited idle inspection: inspects vein, nods
    world.steve.animate(t, "idle", {
      headLookY: Math.sin(t * 2.0) * 0.2 - 0.2,
      headLookX: -0.15 + Math.sin(t * 1.5) * 0.1,
    });

    world.creeper.root.position.set(4.8, 1.0, -4.5);
    world.creeper.animate(t, 0, false);

    // Cinematic orbiting camera highlighting glowing diamonds and Steve
    const angle = 0.4 + u * 1.1;
    const radius = 3.6;
    const camX = -2.6 + Math.cos(angle) * radius;
    const camZ = -3.8 + Math.sin(angle) * radius;

    cinCam.update(
      t,
      { pos: [camX, 2.6 + Math.sin(t * 0.8) * 0.15, camZ], lookAt: [-3.6, 2.1, -4.0], fov: 40 },
      { pos: [camX, 2.6, camZ], lookAt: [-3.6, 2.1, -4.0], fov: 38 },
      0.5,
      0.02
    );
  }
  // ACT 4: (32.0s - 44.0s) Striking the Diamond Ore with Pickaxe & bursting particles!
  else if (t < 44.0) {
    const u = (t - 32.0) / 12.0;
    world.steve.root.position.set(-2.6, 1.0, -3.8);
    world.steve.root.rotation.set(0, -Math.PI / 2, 0);
    world.steve.setItem("pickaxe");

    // GeckoLib powerful mining strike
    world.steve.animate(t, "mine", {
      speed: 1.0,
      headLookY: -0.3,
      headLookX: 0.1,
    });

    // Mining debris burst! Cyan diamond shards + gray stone particles
    if (frame % 5 === 0) {
      world.particles.emitMiningDebris(-3.8, 2.1, -4.0, true, 8);
    }

    // Creeper slowly sneaks up from behind in the background
    const creepProg = Math.max(0, (t - 36.0) / 8.0);
    const creepX = 4.8 - creepProg * 4.2;
    const creepZ = -4.5 + creepProg * 1.0;
    world.creeper.root.position.set(creepX, 1.0, creepZ);
    world.creeper.root.rotation.set(0, -Math.PI / 2 - 0.2, 0);
    world.creeper.animate(t, creepProg > 0 ? 3.5 : 0, false);

    // Dynamic 3/4 angle showing Steve mining and the sneaking Creeper behind him
    cinCam.update(
      t,
      { pos: [-0.5, 2.5, -0.8], lookAt: [-2.6, 1.8, -3.8], fov: 44 },
      { pos: [-0.2, 2.6, -0.4], lookAt: [-2.4, 1.8, -3.8], fov: 42 },
      easeInOutQuad(u),
      0.035
    );
  }
  // ACT 5: (44.0s - 54.0s) Creeper Shock! Steve looks back, ground collapses, explosion!
  else if (t < 54.0) {
    const u = (t - 44.0) / 10.0;

    // Creeper right behind Steve
    world.creeper.root.position.set(-0.6, 1.0, -3.5);
    world.creeper.root.rotation.set(0, -Math.PI / 2 - 0.3, 0);
    world.creeper.animate(t, 0, true); // swelling hissing flash!

    // Creeper fuse sparks
    if (frame % 3 === 0 && u < 0.7) {
      world.particles.emitFuseSpark(-0.6, 2.2, -3.5, 4);
    }

    if (u < 0.35) {
      // First 3.5s: Steve turns head in sheer panic shock
      world.steve.root.position.set(-2.6, 1.0, -3.8);
      world.steve.setItem("sword"); // pulls out sword frantically!
      world.steve.animate(t, "shock");

      // Dramatic two-shot from right side showing Steve confronting hissing Creeper (no obstacle in view)
      cinCam.update(
        t,
        { pos: [1.6, 2.5, -1.2], lookAt: [-1.6, 1.8, -3.6], fov: 44 },
        { pos: [1.3, 2.2, -1.6], lookAt: [-1.6, 1.8, -3.6], fov: 40, roll: 2.0 },
        easeOutCubic(u / 0.35),
        0.04
      );
    } else {
      // Collapse & explosion!
      const fallProg = (u - 0.35) / 0.65;
      const fallY = 1.0 - easeInQuad(fallProg) * 5.5;

      world.steve.root.position.set(-2.6, fallY, -3.8);
      world.steve.animate(t, "fall");

      // Explosion trigger at u = 0.55
      if (u > 0.55 && u < 0.6) {
        world.particles.emitExplosion(-0.6, 1.5, -3.5, 60);
      }

      // Camera tilts downward following the dramatic plunge
      cinCam.update(
        t,
        { pos: [1.3, 2.8, -1.5], lookAt: [-1.8, 1.6, -3.6], fov: 46 },
        { pos: [1.1, 2.2, -1.8], lookAt: [-2.4, fallY + 0.5, -3.8], fov: 48, roll: -2.5 },
        easeOutCubic(fallProg),
        0.07 // heavy shake from explosion shockwave!
      );
    }
  }
  // ACT 6: (54.0s - 66.0s) Victory Re-emergence! Golden Rule revealed, holding Diamond high
  else {
    const u = (t - 54.0) / 12.0;

    // Steve stands proudly in center stage
    world.steve.root.position.set(0, 1.0, 0);
    world.steve.root.rotation.set(0, 0, 0); // facing front camera
    world.steve.setItem("diamond"); // holding sparkling Diamond Gem high!
    world.steve.animate(t, "victory");

    // Creeper banished
    world.creeper.root.position.set(50, -50, 0);

    // Epic cinematic hero push-in
    cinCam.update(
      t,
      { pos: [0, 2.4, 4.8], lookAt: [0, 2.0, 0], fov: 46 },
      { pos: [0, 2.2, 2.8], lookAt: [0, 2.1, 0], fov: 38 },
      easeInOutQuad(u),
      0.015
    );
  }

  return null;
};

export const MinecraftShort: React.FC = () => {
  const words = wordsData as WordCue[];

  return (
    <AbsoluteFill style={{ backgroundColor: "#78a7ff" }}>
      {/* 3D Three.js Viewport with Fast Rasterization */}
      <ThreeCanvas
        width={1080}
        height={1920}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          toneMappingExposure: 1.15,
        }}
        camera={{ fov: 48, near: 0.1, far: 1000 }}
      >
        <SceneController />
      </ThreeCanvas>

      {/* Voiceover Audio */}
      <Audio src={staticFile("minecraft_voice.wav")} volume={1.0} />

      {/* High-Contrast Neon-Yellow Karaoke Subtitles */}
      <Captions words={words} />
    </AbsoluteFill>
  );
};
