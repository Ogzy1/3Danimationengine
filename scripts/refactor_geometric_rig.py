from pathlib import Path

rig_path = Path("blunderlab_youtube_1/src/engine/characters/GeometricRig3D.ts")
rig_content = rig_path.read_text(encoding="utf-8")

# 1. Add import for KinematicDirective at top of GeometricRig3D.ts
if "KinematicDirective" not in rig_content:
    rig_content = 'import { KinematicDirective } from "./KinematicActionResolver";\n' + rig_content

# 2. Add applyKinematicDirective method to GeometricRig3D class
kinematic_method = """
  /**
   * Universal Kinematic Directive Solver (Bevy, O3DE, and OpenWorldJS Standard)
   * Resolves continuous mathematical parameters for any human/cartoon motion.
   * Completely story-agnostic and data-driven.
   */
  public applyKinematicDirective(
    directive: KinematicDirective,
    time: number = 0,
    recoilProgress: number = 0,
    talkPhoneme: number = 0
  ) {
    this.setStandingPose();

    // 1. Dynamic Stance & Pelvis Elevation Layer
    const depth = Math.max(0, Math.min(1, directive.crouchDepth));
    this.pelvis.position.y = 0.72 - depth * 0.30; // 0.72 standing down to 0.42 crouching
    this.pelvis.rotation.y = depth * -0.22;

    // Knee and hip flexion
    this.rightHip.rotation.set(-depth * 1.25, depth * 0.18, 0);
    this.rightKnee.rotation.set(depth * 1.45, 0, 0);
    this.leftHip.rotation.set(-depth * 0.65, -depth * 0.25, 0);
    this.leftKnee.rotation.set(depth * 1.15, 0, 0);

    // 2. Torso Lean, Spine Curvature & Twist Layer
    this.chest.rotation.x = directive.torsoPitch;
    this.chest.rotation.y = directive.torsoYaw;
    this.chest.rotation.z = directive.torsoRoll;

    // 3. Dynamic Physical Impulse Layer (Damped harmonic spring kickback)
    if (directive.impulseIntensity && directive.impulseIntensity > 0) {
      const kick =
        Math.sin(recoilProgress * Math.PI) *
        Math.exp(-recoilProgress * 3.5) *
        directive.impulseIntensity;
      this.chest.rotation.x -= kick * 0.45;
      this.chest.position.z += kick * 0.18;
      this.headGroup.rotation.x += kick * 0.35;
      this.rightShoulder.rotation.x += kick * 0.35;
    }

    // 4. Dynamic Socket Mounts
    if (directive.socketMounts?.rightHand && directive.socketMounts.rightHand !== "none") {
      if (directive.socketMounts.rightHand !== this.activePropType) {
        this.equipProp(directive.socketMounts.rightHand);
      }
    } else {
      this.equipProp("none");
    }

    if (directive.socketMounts?.leftHand && directive.socketMounts.leftHand !== "none") {
      if (!this.leftHandSocket.getObjectByName("prop_left_mount")) {
        const leftProp = PropFactory3D.createHandheldMoneyBag();
        leftProp.name = "prop_left_mount";
        leftProp.position.set(0, -0.06, 0.08);
        this.leftHandSocket.add(leftProp);
      }
    } else {
      const existingLeft = this.leftHandSocket.getObjectByName("prop_left_mount");
      if (existingLeft) this.leftHandSocket.remove(existingLeft);
    }

    if (directive.socketMounts?.headwear) {
      this.setHeadwear(directive.socketMounts.headwear);
    }

    // 5. Upper Body Action Primitive Layer
    switch (directive.armAction) {
      case "aim_two_handed": {
        // Tucked cheek aiming along weapon sightline
        this.headGroup.rotation.y = -0.32;
        this.headGroup.rotation.x = 0.15;

        // Right arm raised, tucking buttstock firmly against shoulder
        this.rightShoulder.rotation.set(-1.46, 0.22, 0.28);
        this.rightElbow.rotation.set(-0.45, 0, -0.35);

        // Left arm reaching across underneath supporting barrel/foregrip
        this.leftShoulder.rotation.set(-1.35, -0.25, 0.52);
        this.leftElbow.rotation.set(-0.95, 0, 0.65);

        if (this.equippedPropGroup && this.activePropType === "musket") {
          this.equippedPropGroup.position.set(-0.04, 0.05, 0.22);
          this.equippedPropGroup.rotation.set(Math.PI / 2 - 0.22, 0.12, 0);
        }
        if (directive.impulseIntensity && directive.impulseIntensity > 0) {
          this.triggerMuzzleFlashBurst();
        }
        break;
      }

      case "reach_inspect": {
        // Torso and head bent forward and down towards inspection target
        this.chest.rotation.x = 0.58;
        this.headGroup.rotation.x = 0.45;

        // Right arm reaching down hovering directly above target
        this.rightShoulder.rotation.set(-0.85, 0.15, 0.35);
        this.rightElbow.rotation.set(-0.65, 0, -0.45);

        // Left hand resting on knee for stability
        this.leftShoulder.rotation.set(-0.65, -0.25, 0.2);
        this.leftElbow.rotation.set(-0.85, 0, 0.4);

        if (this.equippedPropGroup) {
          this.equippedPropGroup.position.set(0, 0.02, 0.12);
          this.equippedPropGroup.rotation.set(Math.PI / 3, 0, 0);
        }
        break;
      }

      case "carry_overhead": {
        // Triumphant overhead hold with both arms
        this.chest.rotation.y = 0.08;
        this.headGroup.rotation.y = 0.05;

        this.rightShoulder.rotation.set(-1.55, 0.28, -0.25);
        this.rightElbow.rotation.set(-0.35, 0, -0.45);

        this.leftShoulder.rotation.set(-1.55, -0.28, 0.25);
        this.leftElbow.rotation.set(-0.35, 0, 0.45);
        break;
      }

      case "carry_shoulder": {
        // Right arm holding light/prop at shoulder height
        this.rightShoulder.rotation.set(-1.25, 0.18, 0.25);
        this.rightElbow.rotation.set(-0.35, 0, -0.2);

        this.leftShoulder.rotation.set(0.15, -0.12, 0.35);
        this.leftElbow.rotation.set(-0.85, 0, 0.45);
        break;
      }

      case "interact_surface": {
        // Hands resting or pressing flat onto desk/counter surface
        this.chest.rotation.x = 0.25;
        this.headGroup.rotation.x = -0.12;

        this.rightShoulder.rotation.set(-1.15, 0.2, 0.15);
        this.rightElbow.rotation.set(-0.45, 0, -0.25);

        this.leftShoulder.rotation.set(-0.95, -0.15, -0.12);
        this.leftElbow.rotation.set(-0.55, 0, 0.25);

        if (this.equippedPropGroup) {
          this.equippedPropGroup.position.set(0, 0.05, 0.16);
        }
        break;
      }

      case "mechanical_work": {
        this.setWorkHammerPose(time);
        break;
      }

      case "panic_flail": {
        this.setPanicFlailPose(time);
        break;
      }

      case "gesturing":
      default: {
        this.applyConversationalGesture(time, 0.75);
        break;
      }
    }

    // 6. Facial Emotion & Lip-Sync
    this.setExpression(directive.emotion || "neutral", talkPhoneme, 0.35, 0);
  }
"""

target = "  public setHeadwear(headwearType: string) {"
if target in rig_content and "applyKinematicDirective" not in rig_content:
    rig_content = rig_content.replace(target, kinematic_method + "\n" + target, 1)
    rig_path.write_text(rig_content, encoding="utf-8")
    print("SUCCESS: applyKinematicDirective added to GeometricRig3D.ts!")
else:
    print("GeometricRig3D already updated or target not found.")
