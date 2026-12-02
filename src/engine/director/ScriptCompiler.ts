import { FilmProject, SceneDef, CameraCue, ActorEvent, ShotType, BiomeType } from "../fdl";

export interface ScriptBeat {
  id: string;
  type: "exposition" | "dialogue" | "tension" | "discovery" | "action" | "resolution";
  narration: string;
  durationSeconds: number;
  actorId: string;
  action: string;
  emotion: string;
  heldItem?: string;
  actorPosition?: [number, number, number];
  targetActorId?: string;
  shotTypeOverride?: ShotType;
}

export interface ScriptInput {
  id: string;
  title: string;
  biome: BiomeType | string;
  characters: {
    id: string;
    name: string;
    headwear?: string;
    outfit?: string;
    initialPosition: [number, number, number];
    initialHeldItem?: string;
    colors?: { skin?: string; shirt?: string; pants?: string };
  }[];
  beats: ScriptBeat[];
}

/**
 * Purely Generic Virtual Director Compiler (FDL v3)
 * Compiles high-level screenplay beats into deterministic FilmProject specs
 * with zero hardcoded themes or story assumptions.
 */
export class ScriptCompiler {
  public static compile(script: ScriptInput): FilmProject {
    let currentTime = 0;
    const scenes: SceneDef[] = [];

    for (let i = 0; i < script.beats.length; i++) {
      const beat = script.beats[i];
      const startTime = currentTime;
      const endTime = currentTime + beat.durationSeconds;
      currentTime = endTime;

      const camera = this.determineCameraGrammar(beat, startTime, endTime);
      const actorEvents: ActorEvent[] = [
        {
          actorId: beat.actorId,
          action: beat.action,
          startTime,
          endTime,
          emotion: beat.emotion,
          speed: beat.action === "walk" ? 1.0 : 0.85,
          lookAtTargetId: beat.targetActorId,
          equippedItem: beat.heldItem,
        },
      ];

      if (beat.targetActorId) {
        actorEvents.push({
          actorId: beat.targetActorId,
          action: "stand",
          startTime,
          endTime,
          emotion: "neutral",
        });
      }

      scenes.push({
        id: `scene_${i + 1}_${beat.type}`,
        title: `${script.title} - Beat ${i + 1}`,
        startTime,
        endTime,
        narrationLine: beat.narration,
        biome: script.biome,
        camera,
        actorEvents,
      });
    }

    return {
      id: script.id,
      title: script.title,
      fps: 30,
      totalDurationSeconds: currentTime,
      environment: {
        theme: String(script.biome),
        biome: script.biome,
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
      characters: script.characters.map((c) => ({
        id: c.id,
        name: c.name,
        archetype: "stikman_hybrid",
        headwear: c.headwear ?? "none",
        outfit: c.outfit ?? "dark_coat",
        heldProp: c.initialHeldItem ?? "none",
        colors: {
          skin: c.colors?.skin ?? "#F4F1EA",
          shirt: c.colors?.shirt ?? "#334155",
          pants: c.colors?.pants ?? "#1E293B",
        },
        initialPosition: c.initialPosition,
      })),
      scenes,
    };
  }

  private static determineCameraGrammar(
    beat: ScriptBeat,
    startTime: number,
    endTime: number
  ): CameraCue {
    const shotType = beat.shotTypeOverride ?? this.inferShotType(beat.type);

    switch (shotType) {
      case "ESTABLISHING_WIDE":
        return {
          startTime,
          endTime,
          shotType,
          startPos: [2.8, 2.4, 6.2],
          endPos: [1.6, 2.0, 4.6],
          lookAtTarget: beat.actorId,
          fovStart: 50,
          fovEnd: 44,
          shakeIntensity: 0.015,
        };
      case "CLOSE_REACTION":
        return {
          startTime,
          endTime,
          shotType,
          startPos: [0.55, 1.75, 2.8],
          endPos: [0.25, 1.65, 2.2],
          lookAtTarget: beat.actorId,
          fovStart: 42,
          fovEnd: 34,
          dutchTilt: beat.emotion === "suspicious" ? 2.5 : 0,
          shakeIntensity: 0.025,
        };
      case "OVER_THE_SHOULDER":
        return {
          startTime,
          endTime,
          shotType,
          startPos: [0.45, 1.9, 3.2],
          endPos: [0.35, 1.8, 2.4],
          lookAtTarget: beat.targetActorId ?? [0, 1.4, -8],
          fovStart: 44,
          fovEnd: 38,
          dutchTilt: -2.0,
          shakeIntensity: 0.02,
        };
      case "DUTCH_TILT_TENSION":
        return {
          startTime,
          endTime,
          shotType,
          startPos: [-1.1, 1.65, 3.4],
          endPos: [-0.6, 1.5, 2.5],
          lookAtTarget: beat.actorId,
          fovStart: 42,
          fovEnd: 34,
          dutchTilt: 5.5,
          shakeIntensity: 0.04,
        };
      case "ACTION_CHASE":
        return {
          startTime,
          endTime,
          shotType,
          startPos: [1.6, 1.8, 4.6],
          endPos: [-1.4, 1.7, 3.8],
          lookAtTarget: beat.actorId,
          fovStart: 48,
          fovEnd: 54,
          shakeIntensity: 0.045,
          ease: "whip",
        };
      case "POINT_OF_VIEW":
      default:
        return {
          startTime,
          endTime,
          shotType: "POINT_OF_VIEW",
          startPos: [1.2, 1.85, 3.8],
          endPos: [0.9, 1.75, 3.2],
          lookAtTarget: beat.actorId,
          fovStart: 44,
          fovEnd: 40,
          shakeIntensity: 0.018,
        };
    }
  }

  private static inferShotType(type: ScriptBeat["type"]): ShotType {
    switch (type) {
      case "exposition":
        return "ESTABLISHING_WIDE";
      case "tension":
        return "CLOSE_REACTION";
      case "discovery":
        return "OVER_THE_SHOULDER";
      case "action":
        return "DUTCH_TILT_TENSION";
      default:
        return "POINT_OF_VIEW";
    }
  }
}
