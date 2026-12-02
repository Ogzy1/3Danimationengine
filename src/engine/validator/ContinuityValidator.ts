import { AnimationInstruction } from "../compiler/AirCompiler";
import { WorldState } from "../state/WorldState";
import { CharacterDNARegistry } from "../dna/CharacterDNA";

export interface ValidationReport {
  valid: boolean;
  hardViolations: string[];
  physicalViolations: string[];
  cinematicWarnings: string[];
}

/**
 * Continuity Validator (AES-1.0)
 * Validates hard spatial constraints, physical conservation, and cinematic rules before render
 */
export class ContinuityValidator {
  public static validate(
    instructions: AnimationInstruction[],
    world: WorldState
  ): ValidationReport {
    const hardViolations: string[] = [];
    const physicalViolations: string[] = [];
    const cinematicWarnings: string[] = [];

    // Track simulated state during validation pass
    const heldByActor = new Map<string, string>(); // actorId -> objectId
    const actorPositions = new Map<string, [number, number, number]>();
    const objectPositions = new Map<string, [number, number, number]>();

    // Initialize baseline positions from world state
    for (const [id, act] of world.actors.entries()) {
      actorPositions.set(id, [...act.position]);
    }
    for (const [id, obj] of world.objects.entries()) {
      objectPositions.set(id, [...obj.position]);
    }

    let prevCameraAngle: number | null = null;

    for (let i = 0; i < instructions.length; i++) {
      const inst = instructions[i];

      // 1. Hard Constraints: Character DNA existence
      const dna = CharacterDNARegistry.get(inst.actorId);
      if (!dna) {
        hardViolations.push(
          `[Hard Rule] Unknown character DNA for actor: '${inst.actorId}' at instruction ${inst.instructionId}`
        );
      }

      // 2. Physical Constraints: Speed Limit
      if (inst.targetPos && inst.actionType === "walk_to") {
        const currentPos = actorPositions.get(inst.actorId) ?? [0, 0, 0];
        const dist = Math.hypot(
          inst.targetPos[0] - currentPos[0],
          inst.targetPos[1] - currentPos[1],
          inst.targetPos[2] - currentPos[2]
        );
        const speed = dist / Math.max(0.1, inst.duration);
        if (speed > 6.0) {
          physicalViolations.push(
            `[Physical Rule] Actor '${inst.actorId}' teleported ${dist.toFixed(
              2
            )}m in ${inst.duration}s (speed ${speed.toFixed(2)} m/s > limit 6.0 m/s)`
          );
        }
        actorPositions.set(inst.actorId, [...inst.targetPos]);
      }

      // 3. Physical Constraints: Grab Reachability & Hand Availability
      if (inst.actionType === "reach_grab" && inst.targetObjectId) {
        const objPos = objectPositions.get(inst.targetObjectId);
        const actPos = actorPositions.get(inst.actorId) ?? [0, 0, 0];

        if (!objPos) {
          hardViolations.push(
            `[Hard Rule] Target object '${inst.targetObjectId}' does not exist in world state.`
          );
        } else {
          const reachDist = Math.hypot(
            actPos[0] - objPos[0],
            actPos[2] - objPos[2] // horizontal reach
          );

          if (reachDist > 1.3) {
            physicalViolations.push(
              `[Physical Rule] Actor '${inst.actorId}' attempted to grab '${
                inst.targetObjectId
              }' from ${reachDist.toFixed(2)}m away (max reach is 1.3m).`
            );
          }
        }

        // Check if hand is already occupied
        if (heldByActor.has(inst.actorId)) {
          physicalViolations.push(
            `[Physical Rule] Actor '${inst.actorId}' hand is already holding object '${heldByActor.get(
              inst.actorId
            )}'. Cannot grab '${inst.targetObjectId}'.`
          );
        } else {
          heldByActor.set(inst.actorId, inst.targetObjectId);
        }
      }

      // 4. Object Placement & Detachment
      if (inst.actionType === "place_object" && inst.targetObjectId) {
        if (!heldByActor.has(inst.actorId)) {
          physicalViolations.push(
            `[Physical Rule] Actor '${inst.actorId}' cannot place '${inst.targetObjectId}' because actor is not holding it.`
          );
        } else {
          heldByActor.delete(inst.actorId);
          if (inst.targetPos) {
            objectPositions.set(inst.targetObjectId, [...inst.targetPos]);
          }
        }
      }

      // 5. Cinematic Constraints: Camera FOV bounds
      if (inst.cameraCue.fovStart < 15 || inst.cameraCue.fovEnd > 85) {
        cinematicWarnings.push(
          `[Cinematic Rule] Unnatural camera FOV [${inst.cameraCue.fovStart}° -> ${inst.cameraCue.fovEnd}°] in ${inst.instructionId}`
        );
      }
    }

    const valid = hardViolations.length === 0 && physicalViolations.length === 0;

    return {
      valid,
      hardViolations,
      physicalViolations,
      cinematicWarnings,
    };
  }
}
