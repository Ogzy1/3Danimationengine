import { CameraCue } from "../fdl";

export interface AirPrecondition {
  target: string;
  condition:
    | "is_near_object"
    | "is_near_pos"
    | "hand_free"
    | "object_is_free"
    | "is_holding_object";
  objectId?: string;
  pos?: [number, number, number];
  toleranceMeters?: number;
}

export interface AirEffect {
  target: string;
  change: "position" | "attach_to_socket" | "detach_from_socket" | "posture";
  socketName?: string;
  pos?: [number, number, number];
  value?: string;
}

export interface AnimationInstruction {
  instructionId: string;
  timeStart: number;
  duration: number;
  actorId: string;
  actionType:
    | "walk_to"
    | "reach_grab"
    | "drink_cup"
    | "place_object"
    | "exit_room";
  targetObjectId?: string;
  targetPos?: [number, number, number];
  preconditions: AirPrecondition[];
  effects: AirEffect[];
  cameraCue: CameraCue;
  activeSubtitle: string;
}

export interface ScenarioBeat {
  id: string;
  description: string;
  durationSeconds: number;
  action: AnimationInstruction["actionType"];
  actorId: string;
  targetObjectId?: string;
  targetPos?: [number, number, number];
  cameraType: CameraCue["shotType"];
  subtitle: string;
}

/**
 * Animation IR Compiler (AIR-1.0)
 * Translates narrative screenplay beats into structured simulation instructions
 */
export class AirCompiler {
  public static compile(
    beats: ScenarioBeat[],
    landmarks: Record<string, [number, number, number]>
  ): AnimationInstruction[] {
    let currentTime = 0;
    const instructions: AnimationInstruction[] = [];

    for (let i = 0; i < beats.length; i++) {
      const beat = beats[i];
      const timeStart = currentTime;
      const duration = beat.durationSeconds;
      currentTime += duration;

      const preconditions: AirPrecondition[] = [];
      const effects: AirEffect[] = [];

      // Determine preconditions & causal effects
      if (beat.action === "walk_to" && beat.targetPos) {
        effects.push({
          target: beat.actorId,
          change: "position",
          pos: [...beat.targetPos],
        });
      } else if (beat.action === "reach_grab" && beat.targetObjectId) {
        preconditions.push(
          {
            target: beat.actorId,
            condition: "hand_free",
          },
          {
            target: beat.targetObjectId,
            condition: "object_is_free",
          }
        );
        effects.push({
          target: beat.targetObjectId,
          change: "attach_to_socket",
          socketName: "right_hand",
        });
      } else if (beat.action === "drink_cup" && beat.targetObjectId) {
        preconditions.push({
          target: beat.actorId,
          condition: "is_holding_object",
          objectId: beat.targetObjectId,
        });
      } else if (beat.action === "place_object" && beat.targetObjectId && beat.targetPos) {
        preconditions.push({
          target: beat.actorId,
          condition: "is_holding_object",
          objectId: beat.targetObjectId,
        });
        effects.push(
          {
            target: beat.targetObjectId,
            change: "detach_from_socket",
          },
          {
            target: beat.targetObjectId,
            change: "position",
            pos: [...beat.targetPos],
          }
        );
      } else if (beat.action === "exit_room" && beat.targetPos) {
        effects.push({
          target: beat.actorId,
          change: "position",
          pos: [...beat.targetPos],
        });
      }

      // Cinematic camera assignment
      const cameraCue = this.buildCameraCue(
        beat.cameraType,
        timeStart,
        timeStart + duration,
        beat.actorId,
        beat.targetPos ?? [0, 1.2, 0]
      );

      instructions.push({
        instructionId: `air_inst_${i + 1}_${beat.action}`,
        timeStart,
        duration,
        actorId: beat.actorId,
        actionType: beat.action,
        targetObjectId: beat.targetObjectId,
        targetPos: beat.targetPos,
        preconditions,
        effects,
        cameraCue,
        activeSubtitle: beat.subtitle,
      });
    }

    return instructions;
  }

  private static buildCameraCue(
    shotType: CameraCue["shotType"],
    startTime: number,
    endTime: number,
    actorId: string,
    targetPos: [number, number, number]
  ): CameraCue {
    switch (shotType) {
      case "ESTABLISHING_WIDE":
        return {
          startTime,
          endTime,
          shotType: "ESTABLISHING_WIDE",
          startPos: [2.2, 2.4, 5.8],
          endPos: [1.8, 2.2, 5.0],
          lookAtTarget: [0.4, 1.1, 1.2],
          fovStart: 46,
          fovEnd: 42,
          shakeIntensity: 0.015,
        };

      case "CLOSE_REACTION":
        // Cinematic medium-close framing on David's face & cup across the table
        return {
          startTime,
          endTime,
          shotType: "CLOSE_REACTION",
          startPos: [0.65, 1.6, -1.8],
          endPos: [0.55, 1.55, -1.5],
          lookAtTarget: [0.48, 1.35, 0.7],
          fovStart: 38,
          fovEnd: 34,
          dutchTilt: 1.5,
          shakeIntensity: 0.018,
        };

      case "POINT_OF_VIEW":
      default:
        // Balanced medium shot from across the table looking at David reaching forward
        return {
          startTime,
          endTime,
          shotType: "POINT_OF_VIEW",
          startPos: [0.85, 1.6, -2.4],
          endPos: [0.75, 1.55, -2.0],
          lookAtTarget: [0.48, 1.15, 0.6],
          fovStart: 44,
          fovEnd: 40,
          shakeIntensity: 0.018,
        };
    }
  }
}
