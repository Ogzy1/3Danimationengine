/**
 * Persistent World Model & Event-Sourcing Timeline (AES-1.0)
 * Maintains ground truth of geography, object ownership, and chronological state
 */

export interface ObjectState {
  id: string;
  name: string;
  meshAsset?: string;
  ownerId: string | null;
  attachedSocket: string | null;
  position: [number, number, number];
  rotation: [number, number, number];
  isHeld: boolean;
}

export interface ActorWorldState {
  actorId: string;
  position: [number, number, number];
  rotationY: number;
  posture: "standing" | "walking" | "seated";
}

export interface WorldEvent {
  eventId: string;
  timestamp: number;
  type:
    | "actor_enter"
    | "actor_walk"
    | "actor_grab_object"
    | "actor_use_object"
    | "actor_place_object"
    | "actor_exit";
  actorId: string;
  targetObjectId?: string;
  sourcePos?: [number, number, number];
  targetPos?: [number, number, number];
  socketName?: string;
  metadata?: Record<string, unknown>;
}

export class WorldState {
  public environmentId: string;
  public landmarks: Map<string, [number, number, number]> = new Map();
  public objects: Map<string, ObjectState> = new Map();
  public actors: Map<string, ActorWorldState> = new Map();
  public history: WorldEvent[] = [];

  constructor(environmentId: string) {
    this.environmentId = environmentId;
  }

  public registerLandmark(name: string, pos: [number, number, number]): void {
    this.landmarks.set(name, [...pos]);
  }

  public registerObject(obj: ObjectState): void {
    this.objects.set(obj.id, JSON.parse(JSON.stringify(obj)));
  }

  public registerActor(actor: ActorWorldState): void {
    this.actors.set(actor.actorId, JSON.parse(JSON.stringify(actor)));
  }

  public recordEvent(event: WorldEvent): void {
    this.history.push(JSON.parse(JSON.stringify(event)));
    this.applyEvent(event);
  }

  private applyEvent(event: WorldEvent): void {
    const actor = this.actors.get(event.actorId);

    switch (event.type) {
      case "actor_enter":
      case "actor_walk":
        if (actor && event.targetPos) {
          actor.position = [...event.targetPos];
          actor.posture = "walking";
        }
        break;

      case "actor_grab_object":
        if (event.targetObjectId) {
          const obj = this.objects.get(event.targetObjectId);
          if (obj) {
            obj.ownerId = event.actorId;
            obj.attachedSocket = event.socketName ?? "right_hand";
            obj.isHeld = true;
          }
        }
        break;

      case "actor_place_object":
        if (event.targetObjectId && event.targetPos) {
          const obj = this.objects.get(event.targetObjectId);
          if (obj) {
            obj.ownerId = null;
            obj.attachedSocket = null;
            obj.isHeld = false;
            obj.position = [...event.targetPos];
          }
        }
        break;

      case "actor_exit":
        if (actor && event.targetPos) {
          actor.position = [...event.targetPos];
          actor.posture = "walking";
        }
        break;
    }
  }

  /**
   * Time-Travel Replay: Reconstructs state at timestamp t deterministically
   */
  public getStateAt(t: number): {
    actors: Record<string, ActorWorldState>;
    objects: Record<string, ObjectState>;
  } {
    // Clone baseline
    const tempState = new WorldState(this.environmentId);
    for (const [k, v] of this.objects.entries()) {
      tempState.registerObject({ ...v, ownerId: null, isHeld: false });
    }
    for (const [k, v] of this.actors.entries()) {
      tempState.registerActor({ ...v });
    }

    // Replay chronological events up to time t
    const relevantEvents = this.history
      .filter((e) => e.timestamp <= t)
      .sort((a, b) => a.timestamp - b.timestamp);

    for (const ev of relevantEvents) {
      tempState.applyEvent(ev);
    }

    const actorsObj: Record<string, ActorWorldState> = {};
    for (const [k, v] of tempState.actors.entries()) actorsObj[k] = v;

    const objectsObj: Record<string, ObjectState> = {};
    for (const [k, v] of tempState.objects.entries()) objectsObj[k] = v;

    return { actors: actorsObj, objects: objectsObj };
  }
}
