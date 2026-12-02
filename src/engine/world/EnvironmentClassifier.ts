import { BiomeType, EnvironmentDef, LightingSpec, SceneEnvironmentDef, TimeOfDay, WeatherType } from "../fdl";
import { GenerativeEnvironmentSpec } from "./GenerativeEnvironmentEngine";

export type { BiomeType, TimeOfDay, WeatherType };

/**
 * Purely story-agnostic Semantic Environment Classifier.
 * Resolves any scene's generic biome, atmosphere, weather, and balanced lighting
 * from structured FDL fields or generic setting keywords—zero story hardcoding.
 */
export class EnvironmentClassifier {
  public static resolveBiome(
    sceneTitle = "",
    spokenLine = "",
    theme = "",
    explicitBiome?: string
  ): BiomeType {
    const valid: BiomeType[] = [
      "urban_street",
      "harbor_waterfront",
      "industrial_yard",
      "bridge_crossing",
      "workshop_lab",
      "office_court",
      "cavern_mine",
      "arctic_outpost",
      "desert_canyon",
      "countryside",
      "rail_yard",
      "space_orbit",
    ];
    if (explicitBiome && valid.includes(explicitBiome as BiomeType)) {
      return explicitBiome as BiomeType;
    }

    const text = `${theme} ${sceneTitle} ${spokenLine}`.toLowerCase();

    if (/space|orbit|planet|mars|rocket|moon|asteroid|shuttle|satellite/.test(text)) {
      return "space_orbit";
    }
    if (/arctic|snow|glacier|blizzard|ice|polar|frozen|antarctic|outpost/.test(text)) {
      return "arctic_outpost";
    }
    if (/mine|cavern|tunnel|shaft|underground|subterranean|quarry/.test(text)) {
      return "cavern_mine";
    }
    if (/office|bank|court|trial|judge|desk|executive|boardroom|vault|hearing/.test(text)) {
      return "office_court";
    }
    if (/lab|workshop|hospital|clinic|infirmary|classroom|school|studio|foundry/.test(text)) {
      return "workshop_lab";
    }
    if (/bridge|viaduct|overpass|suspension|gorge|span/.test(text)) {
      return "bridge_crossing";
    }
    if (/rail|train|locomotive|station|track|subway|carriage/.test(text)) {
      return "rail_yard";
    }
    if (/harbor|waterfront|dock|pier|port|ship|vessel|wharf|bay|canal|river|ocean|sea/.test(text)) {
      return "harbor_waterfront";
    }
    if (/industrial|factory|yard|refinery|plant|warehouse|tank|cylinder|silo|boiler|brewery|mill/.test(text)) {
      return "industrial_yard";
    }
    if (/desert|canyon|mesa|dune|arid|cacti|outback|plateau|cliff/.test(text)) {
      return "desert_canyon";
    }
    if (/farm|village|meadow|forest|woods|rural|countryside|valley|field|orchard/.test(text)) {
      return "countryside";
    }
    return "urban_street";
  }

  public static resolveTimeOfDay(text: string, explicit?: TimeOfDay): TimeOfDay {
    if (explicit) return explicit;
    const lower = text.toLowerCase();
    if (/night|midnight|moon|stars|evening|late/.test(lower)) return "night";
    if (/storm|thunder|lightning|tempest|blizzard|dark/.test(lower)) return "storm";
    if (/dusk|sunset|twilight|crimson|orange sky/.test(lower)) return "dusk";
    if (/dawn|sunrise|morning/.test(lower)) return "dawn";
    return "day";
  }

  public static defaultPaletteFor(biome: BiomeType, timeOfDay: TimeOfDay): {
    skyColor: string;
    horizonColor: string;
    groundColor: string;
    wallColor: string;
    fogNear: number;
    fogFar: number;
    lighting: LightingSpec;
  } {
    const isNight = timeOfDay === "night";
    const isStorm = timeOfDay === "storm";
    const isDusk = timeOfDay === "dusk";
    const isDawn = timeOfDay === "dawn";

    // Balanced cel-toon illumination so white character heads retain crisp ink contours
    // and never clip/bloom into nuclear white orbs.
    const lighting: LightingSpec = isNight
      ? {
          ambientColor: "#64748B",
          ambientIntensity: 0.68,
          sunPosition: [-5, 14, 8],
          sunColor: "#93C5FD",
          sunIntensity: 0.72,
          accentPointLight: { position: [2.5, 4.2, 2.5], color: "#F59E0B", intensity: 2.2, distance: 16 },
        }
      : isStorm
      ? {
          ambientColor: "#94A3B8",
          ambientIntensity: 0.88,
          sunPosition: [4, 15, 7],
          sunColor: "#E2E8F0",
          sunIntensity: 0.96,
          accentPointLight: { position: [-2.8, 3.8, 2.0], color: "#F59E0B", intensity: 2.0, distance: 15 },
        }
      : isDusk || isDawn
      ? {
          ambientColor: "#93A3B8",
          ambientIntensity: 0.78,
          sunPosition: [8, 10, 8],
          sunColor: isDusk ? "#FB923C" : "#FDE68A",
          sunIntensity: 1.05,
        }
      : {
          ambientColor: "#94A3B8",
          ambientIntensity: 0.85,
          sunPosition: [7, 16, 9],
          sunColor: "#FFF5DC",
          sunIntensity: 1.1,
        };

    const skyByTime: Record<TimeOfDay, [string, string]> = {
      day: ["#4A9CE2", "#CBE8FF"],
      dawn: ["#6B6BB8", "#F9B872"],
      dusk: ["#5B4282", "#EE8E5A"],
      storm: ["#4C6B8A", "#89A5C2"],
      night: ["#203556", "#3E5D8C"],
    };

    let [skyColor, horizonColor] = skyByTime[timeOfDay];
    let groundColor = "#667484";
    let wallColor = "#A84A32";

    switch (biome) {
      case "space_orbit":
        skyColor = "#070B19";
        horizonColor = "#162044";
        groundColor = "#2B3245";
        wallColor = "#475569";
        break;
      case "arctic_outpost":
        skyColor = isNight ? "#0F1E3A" : "#5D87B0";
        horizonColor = isNight ? "#243D6B" : "#DCEEF8";
        groundColor = "#CBD5E1";
        wallColor = "#334155";
        break;
      case "cavern_mine":
        skyColor = "#1B120C";
        horizonColor = "#322015";
        groundColor = "#3A251A";
        wallColor = "#4A2E20";
        lighting.ambientColor = "#A16236";
        lighting.ambientIntensity = 0.76;
        lighting.sunColor = "#F59E0B";
        lighting.sunIntensity = 0.9;
        break;
      case "desert_canyon":
        skyColor = isNight ? "#12182C" : "#4E8DC4";
        horizonColor = isNight ? "#2D3656" : "#ECC697";
        groundColor = "#B87339";
        wallColor = "#9A3412";
        break;
      case "countryside":
        skyColor = isNight ? "#152238" : "#5A9BD4";
        horizonColor = isNight ? "#263B5C" : "#CDE6F5";
        groundColor = "#5E7B43";
        wallColor = "#A88B68";
        break;
      case "office_court":
        skyColor = "#D6CBB8";
        horizonColor = "#E8DFD1";
        groundColor = "#5A3820";
        wallColor = "#D6C7B2";
        break;
      case "workshop_lab":
        skyColor = "#94A3B8";
        horizonColor = "#CBD5E1";
        groundColor = "#475569";
        wallColor = "#B8C4CF";
        break;
      case "harbor_waterfront":
        groundColor = "#4B5563";
        wallColor = "#7F3427";
        break;
      case "bridge_crossing":
        groundColor = "#525866";
        wallColor = "#6B7280";
        break;
      case "rail_yard":
        groundColor = "#4B4640";
        wallColor = "#6D3B2E";
        break;
      case "industrial_yard":
        groundColor = "#3E434B";
        wallColor = "#7A3426";
        break;
      case "urban_street":
      default:
        groundColor = "#393F48";
        wallColor = "#8E3526";
        break;
    }

    return {
      skyColor,
      horizonColor,
      groundColor,
      wallColor,
      fogNear: 24,
      fogFar: 95,
      lighting,
    };
  }

  public static inferSpec(
    sceneTitle = "",
    spokenLine = "",
    theme = "",
    projectEnv?: EnvironmentDef,
    sceneEnv?: SceneEnvironmentDef
  ): GenerativeEnvironmentSpec {
    if (sceneEnv && (sceneEnv as any).spec) {
      return (sceneEnv as any).spec as GenerativeEnvironmentSpec;
    }

    const text = `${sceneTitle} ${spokenLine} ${theme}`.toLowerCase();
    const biome = this.resolveBiome(sceneTitle, spokenLine, theme, sceneEnv?.biome ?? projectEnv?.biome);
    const timeOfDay = this.resolveTimeOfDay(
      text,
      sceneEnv?.timeOfDay ?? projectEnv?.timeOfDay
    );

    const authoredSetting = sceneEnv?.setting ?? projectEnv?.setting;
    const isInterior = authoredSetting ? authoredSetting === "interior" :
      biome === "office_court" ||
      biome === "workshop_lab" ||
      biome === "cavern_mine" ||
      /\b(interior|inside|office|bank|court|room|vault|lab|workshop|factory floor|warehouse interior)\b/.test(text);

    const palette = this.defaultPaletteFor(biome, timeOfDay);

    const rawSky = sceneEnv?.skyColor ?? projectEnv?.skyColor ?? palette.skyColor;
    const rawGround = sceneEnv?.groundColor ?? projectEnv?.groundColor ?? palette.groundColor;

    // Clamp lighting intensities safely so pure white character rigs never clip/bloom
    const light = { ...palette.lighting, ...projectEnv?.lighting, ...sceneEnv?.lighting };
    const ambIntensity = Math.min(0.95, light.ambientIntensity);
    const sunIntensity = Math.min(1.2, light.sunIntensity);

    return {
      setting: isInterior ? "interior" : "exterior",
      biome,
      timeOfDay,
      weather: sceneEnv?.weather ?? projectEnv?.weather ?? (biome === "arctic_outpost" ? "snow" : timeOfDay === "night" || biome === "space_orbit" ? "stars" : "none"),
      themeName: sceneTitle || theme || biome,
      skyColor: rawSky,
      horizonColor: sceneEnv?.horizonColor ?? projectEnv?.horizonColor ?? palette.horizonColor,
      groundColor: rawGround,
      wallColor: sceneEnv?.wallColor ?? projectEnv?.wallColor ?? palette.wallColor,
      fogColor: rawSky,
      fogNear: sceneEnv?.fogNear ?? projectEnv?.fogNear ?? palette.fogNear,
      fogFar: sceneEnv?.fogFar ?? projectEnv?.fogFar ?? palette.fogFar,
      lighting: {
        ambientColor: light.ambientColor,
        ambientIntensity: ambIntensity,
        sunColor: light.sunColor,
        sunPosition: light.sunPosition,
        sunIntensity: sunIntensity,
        accentColor: light.accentPointLight?.color,
        accentPosition: light.accentPointLight?.position,
        accentIntensity: Math.min(2.5, light.accentPointLight?.intensity ?? 2.0),
      },
      features: {
        hasCounter: isInterior && (biome === "office_court" || /\b(bank|desk|teller|court|bar)\b/.test(text)),
        counterType: /\b(bank|teller)\b/.test(text) ? "teller" : /\b(tavern|bar)\b/.test(text) ? "bar" : "desk",
        hasPillars: isInterior,
        hasWindows: isInterior && biome !== "cavern_mine",
        hasWallDecor: isInterior && biome !== "cavern_mine",
        hasMesas: biome === "desert_canyon",
        hasCacti: biome === "desert_canyon" && timeOfDay !== "night",
        isNight: timeOfDay === "night" || timeOfDay === "storm",
        hasSignpost: sceneEnv?.features?.hasSignpost,
        ...(sceneEnv?.features ?? {}),
      },
    };
  }
}
