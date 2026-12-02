from pathlib import Path

p = Path("blunderlab_youtube_1/src/engine/FilmEngine.tsx")
content = p.read_text(encoding="utf-8")

# 1. Add import
if "KinematicActionResolver" not in content:
    import_line = 'import { KinematicActionResolver } from "./characters/KinematicActionResolver";\n'
    content = import_line + content

# 2. Locate the actor3D loop block
start_marker = "    // Handle True 3D Geometric Actor\n    const actor3D = geometricActors.get(charDef.id);\n    if (actor3D) {"
end_marker = "      actorPositions[charDef.id] = [posX, posY, posZ];\n      continue;\n    }"

idx_start = content.find(start_marker)
idx_end = content.find(end_marker)

assert idx_start != -1, "start_marker not found"
assert idx_end != -1, "end_marker not found"

new_actor_block = """    // Handle True 3D Geometric Actor (Universal ECS Kinematic Execution)
    const actor3D = geometricActors.get(charDef.id);
    if (actor3D) {
      const isSpeaking =
        action.includes("talk") ||
        action.includes("speak") ||
        action.includes("explain") ||
        (activeScene.narrationLine !== undefined &&
          (event?.actorId === charDef.id || activeScene.actorEvents[0]?.actorId === charDef.id));
      const talkPhoneme = isSpeaking ? (Math.sin(currentTime * 16.0) > 0.15 ? 0.6 : 0.0) : 0.0;

      // 1. Locomotion Layer: True Spatial Translation & Cycloidal Gait
      if (
        action.includes("walk") ||
        action.includes("enter") ||
        action.includes("approach") ||
        action.includes("stride") ||
        action.includes("patrol")
      ) {
        const sceneDuration = Math.max(0.1, activeScene.endTime - activeScene.startTime);
        const sceneProgress = Math.max(0, Math.min(1, (currentTime - activeScene.startTime) / sceneDuration));

        const startP: [number, number, number] = event?.startPos ?? charDef.initialPosition;
        const targetP: [number, number, number] = event?.targetPos ?? [startP[0], startP[1], startP[2] - 3.2];

        const loc = ProceduralMotion.evaluateLocomotionPath(
          startP,
          targetP,
          sceneProgress,
          event?.speed ? event.speed * 2.5 : 2.4
        );

        posX = loc.position[0];
        posY = loc.position[1];
        posZ = loc.position[2];

        actor3D.root.position.set(posX, posY, posZ);
        actor3D.root.rotation.y = loc.headingY;
        actor3D.setWalkGait(loc.walkCycle);
        actor3D.setExpression(emotion, talkPhoneme);
      } else if (
        action.includes("sprint") ||
        action.includes("run") ||
        action.includes("flee") ||
        action.includes("escape") ||
        action.includes("dash")
      ) {
        const sceneDuration = Math.max(0.1, activeScene.endTime - activeScene.startTime);
        const sceneProgress = Math.max(0, Math.min(1, (currentTime - activeScene.startTime) / sceneDuration));
        const startP: [number, number, number] = event?.startPos ?? charDef.initialPosition;
        const targetP: [number, number, number] = event?.targetPos ?? [startP[0], startP[1], startP[2] - 6.5];

        const loc = ProceduralMotion.evaluateLocomotionPath(
          startP,
          targetP,
          sceneProgress,
          4.8
        );
        posX = loc.position[0];
        posY = loc.position[1];
        posZ = loc.position[2];

        actor3D.root.position.set(posX, posY, posZ);
        actor3D.root.rotation.y = loc.headingY;
        actor3D.setRunningGait(loc.walkCycle);
        actor3D.setExpression("shocked", talkPhoneme);
      } else {
        // Universal Kinematic Action Execution (Bevy & O3DE Standard - Zero Story Hardcoding!)
        actor3D.root.position.set(posX, posY, posZ);
        actor3D.root.rotation.y = charDef.initialRotationY ?? 0;

        const directive = KinematicActionResolver.resolve(
          rawAction,
          emotion,
          event?.targetPos,
          event?.equippedItem || charDef.heldProp
        );

        const sceneStart = event?.startTime ?? activeScene.startTime;
        const recoilProg = Math.max(0, Math.min(1, ((currentTime - sceneStart) * 2.5) % 1.0));

        actor3D.applyKinematicDirective(directive, currentTime, recoilProg, talkPhoneme);
      }"""

content = content[:idx_start] + new_actor_block + content[idx_end:]
p.write_text(content, encoding="utf-8")
print("SUCCESS: FilmEngine.tsx successfully refactored to pure data-driven kinematics!")
