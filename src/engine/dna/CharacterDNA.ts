/**
 * Character DNA System (AES-3.0)
 * Generic character registry and default template factory—zero hardcoded story characters.
 */

export interface CharacterProportions {
  totalHeightMeters: number;
  headToBodyRatio: number;
  shoulderWidth: number;
  torsoLength: number;
  limbStrokeWidthPx: number;
  headAspectRatio: number;
}

export interface CharacterAppearance {
  headStyle: "bean_round_shaded" | "oval_clean" | "stylized_humanoid";
  skinColor: string;
  contourColor: string;
  contourWeightPx: number;
  hair?: { style: string; color: string };
  defaultOutfit: string;
  defaultHeadwear?: string;
}

export interface RigSocket {
  name: "right_hand" | "left_hand" | "head_mount" | "back_holster" | "mouth";
  parentBone: string;
  offset: [number, number, number];
}

export interface CharacterStateSnapshot {
  timestamp: number;
  outfit: string;
  injuries: string[];
  heldItems: { socket: string; objectId: string }[];
}

export interface CharacterDNA {
  characterId: string;
  identity: { name: string; archetype: string; proportions: CharacterProportions };
  appearance: CharacterAppearance;
  rigging: { skeletonId: string; sockets: RigSocket[] };
  stateHistory: CharacterStateSnapshot[];
}

export class CharacterDNARegistry {
  private static registry = new Map<string, CharacterDNA>();

  public static register(dna: CharacterDNA): void {
    if (this.registry.has(dna.characterId)) {
      const existing = this.registry.get(dna.characterId)!;
      existing.stateHistory.push(...dna.stateHistory);
      return;
    }
    this.registry.set(dna.characterId, JSON.parse(JSON.stringify(dna)));
  }

  public static get(characterId: string): CharacterDNA | undefined {
    return this.registry.get(characterId);
  }

  public static updateState(characterId: string, snapshot: CharacterStateSnapshot): void {
    const char = this.registry.get(characterId);
    if (!char) throw new Error(`[CharacterDNA] Unknown character: ${characterId}`);
    char.stateHistory.push(snapshot);
  }

  public static reset(): void {
    this.registry.clear();
  }
}

export function createCharacterDNA(characterId: string, name: string, outfit = "dark_coat"): CharacterDNA {
  return {
    characterId,
    identity: {
      name,
      archetype: "stikman_hybrid",
      proportions: {
        totalHeightMeters: 1.76,
        headToBodyRatio: 0.28,
        shoulderWidth: 0.4,
        torsoLength: 0.46,
        limbStrokeWidthPx: 14,
        headAspectRatio: 1.08,
      },
    },
    appearance: {
      headStyle: "bean_round_shaded",
      skinColor: "#F4F1EA",
      contourColor: "#141414",
      contourWeightPx: 12,
      defaultOutfit: outfit,
    },
    rigging: {
      skeletonId: "rig_stikman_humanoid_v3",
      sockets: [
        { name: "right_hand", parentBone: "hand_R", offset: [0, 0, 0.04] },
        { name: "left_hand", parentBone: "hand_L", offset: [0, 0, 0.04] },
      ],
    },
    stateHistory: [{ timestamp: 0.0, outfit, injuries: [], heldItems: [] }],
  };
}

export const BENCHMARK_CHARACTER_DNA = createCharacterDNA("char_david_001", "TestActor", "trench_coat");
