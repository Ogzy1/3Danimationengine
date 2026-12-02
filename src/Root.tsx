import React from "react";
import { Composition } from "remotion";
import { FilmEngine, DEFAULT_FILM_PROJECT } from "./engine/FilmEngine";
import { CupBenchmarkView } from "./engine/simulation/CupBenchmarkView";
import { MinecraftShort, MINECRAFT_FRAMES } from "./videos/minecraft/MinecraftShort";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";
import { MolassesShort, MOLASSES_FRAMES } from "./videos/molasses/Molasses";
import { ScriptShort, SCRIPT_DEFAULT_PROPS } from "./videos/story-engine/ScriptShort";
import { CinematicShort, CINEMATIC_DEFAULT_PROPS } from "./videos/cinematic/CinematicShort";

export const Root: React.FC = () => {
  return (
    <>
      <Composition
        id="CupBenchmark"
        component={CupBenchmarkView}
        durationInFrames={450}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="FilmEngine"
        component={FilmEngine}
        durationInFrames={Math.max(1, Math.round(DEFAULT_FILM_PROJECT.totalDurationSeconds * (DEFAULT_FILM_PROJECT.fps || 30)))}
        fps={30}
        width={1080}
        height={1920}
        calculateMetadata={({ props }) => {
          const p = (props as any)?.project || DEFAULT_FILM_PROJECT;
          const dur = p.totalDurationSeconds || 60;
          const fps = p.fps || 30;
          return {
            durationInFrames: Math.max(1, Math.round(dur * fps)),
            fps,
          };
        }}
      />
      <Composition
        id="FilmEngineComicPanel"
        component={FilmEngine}
        durationInFrames={Math.max(1, Math.round(DEFAULT_FILM_PROJECT.totalDurationSeconds * (DEFAULT_FILM_PROJECT.fps || 30)))}
        fps={30}
        width={1200}
        height={800}
        calculateMetadata={({ props }) => {
          const p = (props as any)?.project || DEFAULT_FILM_PROJECT;
          const dur = p.totalDurationSeconds || 60;
          const fps = p.fps || 30;
          return {
            durationInFrames: Math.max(1, Math.round(dur * fps)),
            fps,
            width: 1200,
            height: 800,
          };
        }}
      />
      <Composition
        id="MinecraftShort"
        component={MinecraftShort}
        durationInFrames={MINECRAFT_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="CinematicShort"
        component={CinematicShort}
        durationInFrames={CINEMATIC_DEFAULT_PROPS.durationInFrames}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={CINEMATIC_DEFAULT_PROPS}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(1, Number(props.durationInFrames) || CINEMATIC_DEFAULT_PROPS.durationInFrames),
        })}
      />
      <Composition
        id="BridgeShort"
        component={BridgeShort}
        durationInFrames={BRIDGE_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="MolassesShort"
        component={MolassesShort}
        durationInFrames={MOLASSES_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="ScriptShort"
        component={ScriptShort}
        durationInFrames={SCRIPT_DEFAULT_PROPS.durationInFrames}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={SCRIPT_DEFAULT_PROPS}
        calculateMetadata={({ props }) => ({
          durationInFrames: Math.max(1, Number(props.durationInFrames) || SCRIPT_DEFAULT_PROPS.durationInFrames),
        })}
      />
    </>
  );
};
