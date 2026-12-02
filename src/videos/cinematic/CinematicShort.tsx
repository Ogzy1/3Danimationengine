import React from "react";
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig, getInputProps, staticFile } from "remotion";
import { Captions, WordCue } from "../molasses/Captions";

export interface ShotCue {
  image: string;
  start_frame: number;
  end_frame: number;
  motion?: "push_in" | "pull_out" | "pan_up" | "pan_down";
}

export interface CinematicProps {
  durationInFrames: number;
  fps: number;
  shots: ShotCue[];
  words?: WordCue[];
}

export const CINEMATIC_DEFAULT_PROPS: CinematicProps = {
  durationInFrames: 1604,
  fps: 30,
  shots: [
    { image: "out/blender_shots/shot_1_approach.png", start_frame: 0, end_frame: 270, motion: "push_in" },
    { image: "out/blender_shots/shot_2_dish_telemetry.png", start_frame: 270, end_frame: 540, motion: "pull_out" },
    { image: "out/blender_shots/shot_3_engine_thrusters.png", start_frame: 540, end_frame: 810, motion: "pan_up" },
    { image: "out/blender_shots/shot_4_descent.png", start_frame: 810, end_frame: 1080, motion: "push_in" },
    { image: "out/blender_shots/shot_5_plasma_burn.png", start_frame: 1080, end_frame: 1350, motion: "pull_out" },
    { image: "out/blender_shots/shot_6_aftermath.png", start_frame: 1350, end_frame: 1604, motion: "push_in" },
  ],
};

const CinematicShot: React.FC<{ shot: ShotCue; frame: number }> = ({ shot, frame }) => {
  const duration = Math.max(1, shot.end_frame - shot.start_frame);
  const progress = Math.min(1, Math.max(0, (frame - shot.start_frame) / duration));

  // Cinematic camera motion
  const scale = shot.motion === "pull_out"
    ? interpolate(progress, [0, 1], [1.14, 1.0])
    : interpolate(progress, [0, 1], [1.0, 1.14]);

  const translateY = shot.motion === "pan_up"
    ? interpolate(progress, [0, 1], [20, -20])
    : shot.motion === "pan_down"
    ? interpolate(progress, [0, 1], [-20, 20])
    : interpolate(progress, [0, 1], [0, -12]);

  // Subtle crossfade at shot transitions
  const fadeIn = interpolate(frame, [shot.start_frame, shot.start_frame + 8], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        opacity: fadeIn,
        overflow: "hidden",
        backgroundColor: "#000",
      }}
    >
      <Img
        src={staticFile(shot.image)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale}) translateY(${translateY}px)`,
          transformOrigin: "center center",
        }}
      />
      {/* Cinematic subtle vignette overlay */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: "radial-gradient(circle at center, transparent 45%, rgba(0,0,0,0.55) 100%)",
          pointerEvents: "none",
        }}
      />
    </AbsoluteFill>
  );
};

export const CinematicShort: React.FC = () => {
  const frame = useCurrentFrame();
  const inputProps = getInputProps() as Partial<CinematicProps>;
  const shots = inputProps.shots ?? CINEMATIC_DEFAULT_PROPS.shots;
  const words = inputProps.words;

  // Find active shot
  const activeShot = shots.find((s) => frame >= s.start_frame && frame < s.end_frame) || shots[shots.length - 1];

  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      {activeShot && <CinematicShot key={activeShot.image} shot={activeShot} frame={frame} />}
      {words && <Captions words={words} />}
    </AbsoluteFill>
  );
};
