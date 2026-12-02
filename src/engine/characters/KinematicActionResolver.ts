import { Vector3 } from "three";
import type { JointPoseSpec } from "../fdl";

export interface KinematicDirective {
  /** False for the calm fallback, true for an authored or actor-described action. */
  recognized: boolean;
  locomotion?: "walk" | "run";
  stance: "stand" | "crouch" | "kneel" | "sit" | "prone";
  crouchDepth: number;
  torsoPitch: number;
  torsoYaw: number;
  torsoRoll: number;
  armAction:
    | "idle"
    | "stand_calm"
    | "arms_behind"
    | "laugh"
    | "sleep"
    | "drag_strain"
    | "gesturing"
    | "aim_two_handed"
    | "reach_inspect"
    | "inspect_standing"
    | "interact_surface"
    | "carry_shoulder"
    | "carry_overhead"
    | "celebrate_pump"
    | "carry_low"
    | "mechanical_work"
    | "panic_flail"
    | "point_target"
    | "surprise_react"
    | "drink_sip"
    | "cry_weep"
    | "facepalm"
    | "cover_ears"
    | "shield_eyes"
    | "shiver"
    | "write_notes"
    | "kneel_despair";
  /** An authored world-space gaze/contact point, not a path endpoint or a rig-local offset. */
  targetPoint?: Vector3;
  surfaceElevation?: number;
  impulseIntensity?: number;
  impulseDirection?: Vector3;
  socketMounts?: { rightHand?: string; leftHand?: string; headwear?: string };
  emotion?: string;
  customPose?: JointPoseSpec;
}

type PoseDefaults = Partial<Pick<KinematicDirective,
  "locomotion" | "stance" | "crouchDepth" | "torsoPitch" | "torsoYaw" | "emotion" | "surfaceElevation"
>>;

function action(aliases: string, armAction: KinematicDirective["armAction"], defaults: PoseDefaults = {}) {
  return { aliases, pose: { armAction, ...defaults } };
}

// Aliases are predicates, not keywords to search for anywhere in a description.
const actions = {
  walk: action("walk|enter|exit|leave|approach|stride|patrol|cross|stroll|step|march|advance|retreat|follow|move|climb|descend|take step|set off|set out", "stand_calm", { locomotion: "walk" }),
  run: action("run|sprint|flee|escape|dash|rush|hurry|jog", "stand_calm", { locomotion: "run" }),
  rest: action("idle|stand|stop|wait|rest|pause|stay|remain still|keep still|set feet|hold still|hold steady|hold position|hold pose|hold beat|hold breath", "stand_calm"),
  attend: action("look|watch|observe|listen|notice|glance|face|turn", "stand_calm"),
  sit: action("sit|seated|take seat", "idle", { stance: "sit", crouchDepth: 0.52 }),
  gesture: action("gesture|talk|speak|say|explain|argue|announce|narrate|plead|chat|debrief|shrug|wave|present", "gesturing"),
  point: action("point|signal|warn|direct|shout", "point_target"),
  inspect: action("inspect|examine|study|investigate|search|read|check|compare|scan|take look", "inspect_standing", { torsoPitch: 0.08 }),
  upright: action("inspect standing", "inspect_standing", { torsoPitch: 0.08 }),
  low: action("crouch|inspect ground|reach inspect", "reach_inspect", { stance: "crouch", crouchDepth: 0.42, torsoPitch: 0.25 }),
  reach: action("reach|take|pick|grab|grasp|retrieve|collect|catch", "reach_inspect", { torsoPitch: 0.12 }),
  place: action("place|put|set|deposit|lay|release|drop|stamp|certify|sign|type|press|tap|paint|brush|interact", "interact_surface", { crouchDepth: 0.06, torsoPitch: 0.18, surfaceElevation: 0.95 }),
  push: action("push|shove", "interact_surface", { stance: "crouch", crouchDepth: 0.18, torsoPitch: 0.34 }),
  pull: action("pull|drag|haul|lug|heave|strain|tug", "drag_strain", { stance: "crouch", crouchDepth: 0.18, torsoPitch: 0.34 }),
  hold: action("hold|carry|illuminate|light", "carry_shoulder"),
  carryLow: action("carry low|hold low", "carry_low"),
  lift: action("lift|hoist|raise|carry overhead|hold overhead", "carry_overhead"),
  work: action("work|repair|fix|assemble|hammer|wrench|drill|build|tighten|bolt|turn wheel|turn valve|turn dial|mine strike", "mechanical_work", { crouchDepth: 0.1, torsoPitch: 0.14 }),
  write: action("write|jot|note|sketch|draft|calculate|record|scribble|take note|take notes", "write_notes", { torsoPitch: 0.12 }),
  drink: action("drink|sip|toast|take sip|take drink", "drink_sip"),
  cry: action("cry|sob|weep|grieve|mourn|despair", "cry_weep", { stance: "crouch", crouchDepth: 0.24, torsoPitch: 0.28, emotion: "crying" }),
  kneel: action("kneel|collapse|slump|fall to knees|bow", "kneel_despair", { stance: "kneel", crouchDepth: 0.68, torsoPitch: 0.34, emotion: "exhausted" }),
  facepalm: action("facepalm|face palm|sigh|regret|groan|head in hands", "facepalm", { torsoPitch: 0.14, emotion: "suspicious" }),
  ears: action("cover ear|cover ears|wince|duck", "cover_ears", { stance: "crouch", crouchDepth: 0.28, torsoPitch: 0.22, emotion: "frightened" }),
  shield: action("shield|shade eyes|squint|peer|gaze|look up", "shield_eyes", { torsoPitch: -0.06 }),
  shiver: action("shiver|freeze|tremble|huddle", "shiver", { stance: "crouch", crouchDepth: 0.16, torsoPitch: 0.18 }),
  panic: action("panic|flail|struggle|drown|brace|react fear", "panic_flail", { crouchDepth: 0.12, emotion: "frightened" }),
  react: action("react|surprise|shock|gasp|recoil|flinch|startle|stagger", "surprise_react", { stance: "crouch", crouchDepth: 0.14, emotion: "shocked" }),
  cheer: action("celebrate|cheer|win|triumph|jump|pump fist", "celebrate_pump", { torsoPitch: -0.05, emotion: "excited" }),
  laugh: action("laugh|chuckle|giggle|mock|scoff", "laugh", { torsoPitch: -0.1, emotion: "laughing" }),
  sleep: action("sleep|nap|doze|snooze|snore|nod off", "sleep", { torsoPitch: 0.16, emotion: "sleeping" }),
  composed: action("clasp|ponder|survey|fold arms|cross arms", "arms_behind", { torsoPitch: 0.03 }),
  aim: action("aim|shoot", "aim_two_handed", { crouchDepth: 0.14, torsoYaw: 0.32 }),
  fire: action("fire", "aim_two_handed", { crouchDepth: 0.14, torsoYaw: 0.32 }),
};

type Intent = keyof typeof actions;
const predicates = new Map<string, Intent>();
const heads = new Set<string>();
let maxWords = 1;
for (const intent of Object.keys(actions) as Intent[]) {
  for (const alias of actions[intent].aliases.split("|")) {
    const words = alias.split(" ");
    predicates.set(alias, intent);
    heads.add(words[0]);
    maxWords = Math.max(maxWords, words.length);
  }
}

// Noun-first legacy labels are valid declarations, not evidence that an actor is doing something.
const labels: Record<string, Intent> = {
  "arms behind": "composed", "hands behind back": "composed", behind: "composed", proud: "composed",
  "lantern watch": "hold", lantern: "hold", torch: "hold", overhead: "lift",
  "mechanical work": "work", "surprise react": "react", "drag strain": "pull", dialogue: "gesture",
  notebook: "write", clipboard: "write", desk: "place", table: "place", console: "place", lever: "place", counter: "place",
  tears: "cry", heartbreak: "cry", defeat: "kneel", blunder: "facepalm", exasperated: "facepalm",
  blast: "ears", gunshot: "ears", deafening: "ears", ear: "ears", horizon: "shield", sky: "shield", watchtower: "shield",
  cold: "shiver", brittle: "shiver", trapped: "panic", terror: "panic", yay: "cheer", haha: "laugh",
  rifle: "aim", musket: "aim",
};

const irregular: Record<string, string> = {
  ran: "run", fled: "flee", left: "leave", strode: "stride", took: "take", taken: "take", caught: "catch",
  held: "hold", stood: "stand", sat: "sit", laid: "lay", built: "build", wrote: "write", written: "write",
  drank: "drink", spoke: "speak", said: "say", slept: "sleep", wept: "weep", knelt: "kneel", fell: "fall",
  won: "win", froze: "freeze", frozen: "freeze", panicked: "panic", panicking: "panic",
};

function baseVerb(word: string) {
  if (heads.has(word)) return word;
  if (Object.hasOwn(irregular, word)) return irregular[word];
  if (/i(?:es|ed)$/.test(word) && heads.has(word.slice(0, -3) + "y")) return word.slice(0, -3) + "y";
  const stem = word.replace(/(?:ing|ed|s)$/, "");
  if (stem === word) return undefined;
  // walks / rushes / placing / grabbing; only accept stems present in the verb vocabulary.
  return [stem, stem + "e", stem.replace(/([^aeiou])\1$/, "$1"), word.endsWith("es") ? word.slice(0, -2) : ""]
    .find((candidate) => heads.has(candidate));
}

function normalize(text: string) {
  return typeof text === "string" ? text.toLowerCase().replace(/[\s_-]+/g, " ").trim() : "";
}

const intransitive = new Set<Intent>(["walk", "run", "rest", "cry", "laugh", "sleep", "shiver", "panic", "kneel"]);
const directionOrAdverb = /^(?:to|towards?|from|for|with|at|on|in|into|out|off|through|across|along|past|around|behind|away|up|down|forward|back|left|right|again|still|\w+ly)$/;

function actorPredicate(text: string, fromDetail: boolean): { intent: Intent; phrase: string } | undefined {
  // Stop at a clause boundary: the subject after 'while', 'who', etc. need not be this actor.
  let phrase = text.split(/[.,;:!?]|\b(?:while|when|as|because|before|after|who|which|but|and|then)\b/, 1)[0].trim();
  const handSubject = /^(?:(?:his|her|their) (?:left |right )?|(?:left|right) )(?:hand|arm) /.exec(phrase);
  const subject = handSubject ?? /^(?:he|she|they|(?:the )?(?:actor|character|performer|speaker)) /.exec(phrase);
  if (subject) {
    phrase = phrase.slice(subject[0].length).replace(/^(?:is|are|was|were) /, "");
  } else if (!fromDetail) {
    // A declaration can itself name its subject ("a sad mechanic repairs ..."). In detail,
    // a named subject might be someone else; accept only an implied actor or explicit pronoun.
    const subjectPhrase = phrase.replace(/^(?:an?|the) /, "").replace(/^(?:sad|angry|tired|happy|worried) /, "");
    if (subjectPhrase !== phrase) phrase = subjectPhrase.replace(/^\w+ (?:is |are |was |were )?/, "");
  }
  phrase = phrase.replace(/^(?:(?:slowly|quickly|carefully|gently|quietly|urgently|sadly|nervously|briefly|briskly) )+/, "");
  const [first, ...rest] = phrase.split(" ");
  const verb = baseVerb(first);
  if (!verb) return undefined;
  const words = [verb, ...rest.filter((word) => !/^(?:a|an|the|his|her|their|my|both)$/.test(word))].slice(0, maxWords);
  while (words.length) {
    const intent = predicates.get(words.join(" "));
    if (intent) {
      if (handSubject && actions[intent].pose.locomotion) return undefined;
      if (fromDetail && !subject && rest.length) {
        // "Running water" / "crying children" name subjects, not actor predicates.
        if (intransitive.has(intent) && first.endsWith("ing") && !directionOrAdverb.test(rest[0])) return undefined;
        // "Light flickers" / "fire spreads" likewise give no evidence of an actor.
        if (intent === "fire" || (verb === "light" && !/^(?:a|an|the|his|her|their|up)$/.test(rest[0]))) return undefined;
      }
      return { intent, phrase };
    }
    words.pop();
  }
  return undefined;
}

export class KinematicActionResolver {
  public static resolve(
    explicitAction = "",
    emotion = "neutral",
    worldPoint?: [number, number, number],
    equippedProp?: string,
    leftEquippedProp?: string,
    customPose?: JointPoseSpec,
    actionDetail = ""
  ): KinematicDirective {
    const label = normalize(explicitAction);
    const declared = Object.hasOwn(labels, label) ? { intent: labels[label], phrase: label } : actorPredicate(label, false);
    const weak = !label || /^(?:gesture|gesturing|idle)$/.test(label);
    const detail = weak || declared?.intent === "inspect" || declared?.intent === "reach"
      ? actorPredicate(normalize(actionDetail), true) : undefined;
    const selected = (weak && detail) || declared;
    let intent = selected?.intent;
    const phrase = selected?.phrase ?? "";
    const mood = normalize(emotion);
    // Literal performances can refine a generic idle. Passive feelings never pick a body action.
    if (label === "idle" && !detail) {
      if (mood === "crying" || mood === "grieving") intent = "cry";
      else if (mood === "laughing") intent = "laugh";
      else if (mood === "sleeping") intent = "sleep";
    }
    const targetPoint = Array.isArray(worldPoint) && worldPoint.length === 3 && [0, 1, 2].every((i) => Number.isFinite(worldPoint[i]))
      ? new Vector3(...worldPoint) : undefined;

    if (intent === "inspect" || intent === "reach") {
      const lowObject = /\b(ground|floor|anthill|puddle|crack|boot|sludge|track)\b/;
      const low = targetPoint ? targetPoint.y < 0.65 : lowObject.test(phrase) || detail?.intent === "kneel" || detail?.intent === "low" ||
        (detail?.intent === intent && lowObject.test(detail.phrase));
      if (low) intent = "low";
    } else if (intent === "hold") {
      if (/\b(?:overhead|aloft|above (?:the |his |her |their )?head)\b/.test(phrase)) intent = "lift";
      else if (/\b(?:low|sacks?|bags?)\b/.test(phrase)) intent = "carryLow";
      else if (baseVerb(phrase) === "hold" && ![equippedProp, leftEquippedProp].some((prop) => prop && prop !== "none")) intent = "rest";
    }

    const pose = actions[intent ?? "rest"].pose;
    const directive: KinematicDirective = {
      stance: "stand", torsoYaw: 0, ...pose,
      recognized: intent !== undefined,
      crouchDepth: customPose?.crouch ?? pose.crouchDepth ?? 0,
      torsoPitch: customPose?.torsoPitch ?? pose.torsoPitch ?? 0,
      torsoRoll: customPose?.torsoRoll ?? 0,
      emotion: !mood || mood === "neutral" ? pose.emotion ?? "neutral" : emotion,
      socketMounts: { rightHand: equippedProp, leftHand: leftEquippedProp },
      customPose,
    };
    if (targetPoint) {
      directive.targetPoint = targetPoint;
      if (pose.surfaceElevation !== undefined) directive.surfaceElevation = targetPoint.y;
    }
    if (intent === "aim" || intent === "fire") {
      directive.impulseIntensity = intent === "fire" ? 1 : 0;
      directive.impulseDirection = new Vector3(0, 0, -1);
    }
    return directive;
  }
}
