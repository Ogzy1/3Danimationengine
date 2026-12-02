import * as THREE from "three";
import { EnvironmentDef, SceneEnvironmentDef, WorldSignSpec, WorldStructureSpec } from "../fdl";
import { GenerativeEnvironmentEngine } from "./GenerativeEnvironmentEngine";
import { EnvironmentClassifier } from "./EnvironmentClassifier";

export interface IWorldEnvironment {
  scene: THREE.Scene;
  update(time: number, sceneProgress?: number): void;
  syncDynamicContent?(setPieces: WorldStructureSpec[], worldSigns: WorldSignSpec[]): void;
}

/**
 * Purely Generic Generative World Factory (AES-3.0).
 * Routes ALL scenes cleanly through the parametric EnvironmentClassifier and
 * GenerativeEnvironmentEngine with zero hardcoded story classes or set names.
 */
export class DynamicWorldFactory {
  public static resolveSceneBiome(
    sceneTitle = "",
    spokenLine = "",
    theme = "",
    projectEnv?: EnvironmentDef,
    sceneEnv?: SceneEnvironmentDef
  ): string {
    const spec = EnvironmentClassifier.inferSpec(sceneTitle, spokenLine, theme, projectEnv, sceneEnv);
    const { themeName: _title, ...environment } = spec;
    return JSON.stringify(environment);
  }

  public static createGenerativeWorld(
    sceneTitle = "",
    spokenLine = "",
    theme = "",
    projectEnv?: EnvironmentDef,
    sceneEnv?: SceneEnvironmentDef,
    smooth = false,
  ): IWorldEnvironment {
    const spec = EnvironmentClassifier.inferSpec(sceneTitle, spokenLine, theme, projectEnv, sceneEnv);
    return new GenerativeEnvironmentEngine(spec, smooth);
  }
}
