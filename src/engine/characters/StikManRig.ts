import * as THREE from "three";
import { CharacterDef } from "../fdl";

export interface StikManAppearance {
  hat: "miner_slouch" | "beanie" | "none";
  outfit: "plaid_miner" | "teal_henley" | "dark_trench";
  hairColor: string;
  hasMustache: boolean;
  heldItem: "musket" | "pickaxe" | "coffee_mug" | "sandwich" | "none";
}

export type StikManPose =
  | "stand"
  | "walk"
  | "sit"
  | "aim_gun"
  | "fire_recoil"
  | "mine_strike"
  | "shock"
  | "talk";

export interface StikManExpression {
  mouth: "idle" | "talk_open" | "talk_wide" | "smile" | "gasp" | "smirk";
  eyes: "normal" | "blink" | "wide_fear" | "suspicious" | "happy_wink";
  eyeLookX: number; // -1 to 1
  eyeLookY: number; // -1 to 1
}

/**
 * High-Resolution 2D Vector StikMan Canvas Renderer
 * Faithfully matches the iconic 2D/3D StikMan hybrid viral animation style
 * (ScreenRecording_11-15-2026 08-35-58_1.mp4):
 * - Round bean head with crisp ink contour
 * - Slouch miner hat with brass carbide lamp / yellow knitted beanie
 * - Plaid flannel miner shirt with suspenders / teal shirt
 * - Jointed ink-stroke stick limbs
 * - Detailed flintlock musket shotgun / pickaxe / coffee mug
 */
export class StikManRenderer {
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;
  public texture: THREE.CanvasTexture;

  private width = 768;
  private height = 1024;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    this.ctx = this.canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = true;
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
  }

  public render(
    appearance: StikManAppearance,
    pose: StikManPose,
    expr: StikManExpression,
    time: number,
    walkCycle: number = 0
  ) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Coordinate system: center at (384, 850), ground level at y = 920
    const cx = 384;
    const groundY = 920;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // 1. Contact Shadow Blob
    this.drawContactShadow(ctx, cx, groundY, pose);

    // 2. Character Torso and Pelvis Anchor
    let pelvisY = groundY - 260;
    let pelvisX = cx;

    if (pose === "sit") {
      pelvisY = groundY - 200;
    } else if (pose === "walk") {
      pelvisY += Math.sin(walkCycle * Math.PI * 2) * 8;
    }

    const chestY = pelvisY - 140;
    const neckY = chestY - 40;
    const headCenterY = neckY - 95;
    const headCenterX = cx;

    // Head breathing / idle bob
    const idleBob = Math.sin(time * 3.0) * 3;
    const actualHeadY = headCenterY + idleBob;

    // 3. Draw Legs (Behind or Under)
    this.drawLegs(ctx, pelvisX, pelvisY, groundY, pose, walkCycle);

    // 4. Draw Torso
    this.drawTorso(ctx, cx, chestY, pelvisY, appearance);

    // 5. Draw Head & Face & Hat
    this.drawHead(ctx, headCenterX, actualHeadY, appearance, expr, time);

    // 6. Draw Arms & Held Items
    this.drawArmsAndItem(
      ctx,
      cx,
      chestY,
      pelvisY,
      actualHeadY,
      appearance,
      pose,
      time,
      walkCycle
    );

    ctx.restore();

    this.texture.needsUpdate = true;
  }

  private drawContactShadow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    groundY: number,
    pose: StikManPose
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 10, pose === "sit" ? 110 : 80, 22, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(10, 8, 12, 0.45)";
    ctx.fill();
    ctx.restore();
  }

  private drawTorso(
    ctx: CanvasRenderingContext2D,
    cx: number,
    chestY: number,
    pelvisY: number,
    app: StikManAppearance
  ) {
    ctx.save();

    const torsoW = 120;
    const torsoH = pelvisY - chestY + 20;
    const topW = 90;

    // Torso path (trapezoid with rounded bean corners)
    ctx.beginPath();
    ctx.moveTo(cx - topW / 2, chestY);
    ctx.lineTo(cx + topW / 2, chestY);
    ctx.quadraticCurveTo(cx + torsoW / 2 + 10, (chestY + pelvisY) / 2, cx + torsoW / 2, pelvisY);
    ctx.quadraticCurveTo(cx, pelvisY + 16, cx - torsoW / 2, pelvisY);
    ctx.quadraticCurveTo(cx - torsoW / 2 - 10, (chestY + pelvisY) / 2, cx - topW / 2, chestY);
    ctx.closePath();

    if (app.outfit === "plaid_miner") {
      // Red flannel base
      ctx.fillStyle = "#A82020";
      ctx.fill();

      // Plaid Grid Lines
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "#5C0F0F";
      ctx.lineWidth = 10;
      // Vertical dark stripes
      for (let x = cx - 80; x <= cx + 80; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, chestY - 10);
        ctx.lineTo(x, pelvisY + 20);
        ctx.stroke();
      }
      // Horizontal dark stripes
      for (let y = chestY; y <= pelvisY + 20; y += 26) {
        ctx.beginPath();
        ctx.moveTo(cx - 90, y);
        ctx.lineTo(cx + 90, y);
        ctx.stroke();
      }

      // Yellow/Tan Suspenders
      ctx.strokeStyle = "#D99B26";
      ctx.lineWidth = 14;
      // Left suspender
      ctx.beginPath();
      ctx.moveTo(cx - 36, chestY - 5);
      ctx.lineTo(cx - 38, pelvisY + 10);
      ctx.stroke();
      // Right suspender
      ctx.beginPath();
      ctx.moveTo(cx + 36, chestY - 5);
      ctx.lineTo(cx + 38, pelvisY + 10);
      ctx.stroke();

      // Brass suspender buckles
      ctx.fillStyle = "#F59E0B";
      ctx.strokeStyle = "#1A1A1A";
      ctx.lineWidth = 3;
      ctx.fillRect(cx - 44, pelvisY - 32, 16, 12);
      ctx.strokeRect(cx - 44, pelvisY - 32, 16, 12);
      ctx.fillRect(cx + 28, pelvisY - 32, 16, 12);
      ctx.strokeRect(cx + 28, pelvisY - 32, 16, 12);

      ctx.restore();
    } else if (app.outfit === "teal_henley") {
      // Teal Henley Shirt
      ctx.fillStyle = "#1E7E7A";
      ctx.fill();

      // Collar placket & buttons
      ctx.fillStyle = "#155E5B";
      ctx.fillRect(cx - 8, chestY, 16, 45);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx, chestY + 16, 3, 0, Math.PI * 2);
      ctx.arc(cx, chestY + 34, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Dark trench / coat
      ctx.fillStyle = "#262626";
      ctx.fill();
    }

    // Bold Ink Outline around Torso
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 14;
    ctx.stroke();

    ctx.restore();
  }

  private drawHead(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    app: StikManAppearance,
    expr: StikManExpression,
    time: number
  ) {
    ctx.save();

    const headRadiusX = 98;
    const headRadiusY = 92;

    // Head base (bean/oval)
    ctx.beginPath();
    ctx.ellipse(hx, hy, headRadiusX, headRadiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF"; // Iconic clean white stickman face
    ctx.fill();

    // 1. Hair Fringe under hat if beanie or hair
    if (app.hat === "beanie" || app.hairColor) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(hx, hy - 25, 88, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fillStyle = app.hairColor || "#1A1A1A";
      // Hair tufts
      ctx.lineTo(hx + 80, hy - 10);
      ctx.lineTo(hx + 55, hy - 5);
      ctx.lineTo(hx + 20, hy + 2);
      ctx.lineTo(hx - 20, hy - 4);
      ctx.lineTo(hx - 55, hy - 2);
      ctx.lineTo(hx - 80, hy - 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Eyes & Eyebrows
    const eyeSpacing = 42;
    const eyeBaseY = hy - 4;
    const lookOffsetX = expr.eyeLookX * 6;
    const lookOffsetY = expr.eyeLookY * 4;

    const leftEyeX = hx - eyeSpacing + lookOffsetX;
    const rightEyeX = hx + eyeSpacing + lookOffsetX;
    const eyeY = eyeBaseY + lookOffsetY;

    ctx.fillStyle = "#1A1A1A";
    ctx.strokeStyle = "#1A1A1A";

    if (expr.eyes === "blink") {
      // Horizontal closed slits
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 14, eyeY);
      ctx.lineTo(leftEyeX + 14, eyeY);
      ctx.moveTo(rightEyeX - 14, eyeY);
      ctx.lineTo(rightEyeX + 14, eyeY);
      ctx.stroke();
    } else if (expr.eyes === "happy_wink") {
      // Left eye curved smile slit, right eye circle
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY + 4, 12, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rightEyeX, eyeY, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (expr.eyes === "wide_fear") {
      // Huge startled eyes
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY - 2, 16, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY - 2, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(leftEyeX + lookOffsetX * 0.5, eyeY - 2, 6, 0, Math.PI * 2);
      ctx.arc(rightEyeX + lookOffsetX * 0.5, eyeY - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      // Raised anxious eyebrows
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 18, eyeY - 28);
      ctx.lineTo(leftEyeX + 14, eyeY - 32);
      ctx.moveTo(rightEyeX - 14, eyeY - 32);
      ctx.lineTo(rightEyeX + 18, eyeY - 28);
      ctx.stroke();
    } else if (expr.eyes === "suspicious") {
      // Narrowed eyes looking sideways
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(leftEyeX - 16, eyeY - 2);
      ctx.lineTo(leftEyeX + 14, eyeY + 2);
      ctx.moveTo(rightEyeX - 14, eyeY + 2);
      ctx.lineTo(rightEyeX + 16, eyeY - 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(leftEyeX + 3, eyeY + 3, 5, 0, Math.PI * 2);
      ctx.arc(rightEyeX + 3, eyeY + 3, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Default expressive cartoon eyes (large black bead pupils with cute shine)
      ctx.beginPath();
      ctx.arc(leftEyeX, eyeY, 9, 0, Math.PI * 2);
      ctx.arc(rightEyeX, eyeY, 9, 0, Math.PI * 2);
      ctx.fill();

      // White shine dot
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(leftEyeX - 2, eyeY - 2, 3, 0, Math.PI * 2);
      ctx.arc(rightEyeX - 2, eyeY - 2, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Mouth & Speech
    const mouthY = hy + 38;
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 6;

    if (expr.mouth === "talk_open" || expr.mouth === "talk_wide") {
      const mw = expr.mouth === "talk_wide" ? 34 : 24;
      const mh = expr.mouth === "talk_wide" ? 22 : 15;
      ctx.beginPath();
      ctx.ellipse(hx, mouthY, mw, mh, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#1A1A1A";
      ctx.fill();
      // Tongue
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "#EF4444";
      ctx.beginPath();
      ctx.arc(hx, mouthY + mh - 2, mw * 0.7, 0, Math.PI);
      ctx.fill();
      ctx.restore();
    } else if (expr.mouth === "smile") {
      ctx.beginPath();
      ctx.arc(hx, mouthY - 4, 22, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    } else if (expr.mouth === "gasp") {
      ctx.beginPath();
      ctx.ellipse(hx, mouthY + 2, 16, 22, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#1A1A1A";
      ctx.fill();
    } else if (expr.mouth === "smirk") {
      ctx.beginPath();
      ctx.moveTo(hx - 14, mouthY + 6);
      ctx.quadraticCurveTo(hx + 6, mouthY + 6, hx + 22, mouthY - 8);
      ctx.stroke();
    } else {
      // Idle slight smirk/curve
      ctx.beginPath();
      ctx.moveTo(hx - 16, mouthY);
      ctx.quadraticCurveTo(hx, mouthY + 4, hx + 16, mouthY);
      ctx.stroke();
    }

    // 4. Mustache (Optional)
    if (app.hasMustache) {
      ctx.fillStyle = "#2D1D13";
      ctx.beginPath();
      ctx.ellipse(hx - 14, mouthY - 8, 18, 8, -0.2, 0, Math.PI * 2);
      ctx.ellipse(hx + 14, mouthY - 8, 18, 8, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold Ink Outline around Head
    ctx.beginPath();
    ctx.ellipse(hx, hy, headRadiusX, headRadiusY, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 14;
    ctx.stroke();

    // 5. Headwear
    if (app.hat === "miner_slouch") {
      this.drawMinerSlouchHat(ctx, hx, hy - 60);
    } else if (app.hat === "beanie") {
      this.drawBeanieHat(ctx, hx, hy - 60);
    }

    ctx.restore();
  }

  private drawMinerSlouchHat(ctx: CanvasRenderingContext2D, hx: number, hatBaseY: number) {
    ctx.save();

    // Brim (Curved wide brown brim)
    ctx.fillStyle = "#785338";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 13;

    ctx.beginPath();
    ctx.ellipse(hx, hatBaseY, 155, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crown (Pinched top)
    ctx.beginPath();
    ctx.moveTo(hx - 85, hatBaseY - 5);
    ctx.quadraticCurveTo(hx - 70, hatBaseY - 85, hx - 30, hatBaseY - 95);
    ctx.quadraticCurveTo(hx, hatBaseY - 80, hx + 30, hatBaseY - 95);
    ctx.quadraticCurveTo(hx + 70, hatBaseY - 85, hx + 85, hatBaseY - 5);
    ctx.closePath();
    ctx.fillStyle = "#5C3E28";
    ctx.fill();
    ctx.stroke();

    // Hat Band
    ctx.fillStyle = "#2B1A0F";
    ctx.fillRect(hx - 84, hatBaseY - 24, 168, 18);
    ctx.strokeRect(hx - 84, hatBaseY - 24, 168, 18);

    // Brass Carbide Mining Lamp on Front of Hat!
    const lampX = hx;
    const lampY = hatBaseY - 38;

    // Brass bracket
    ctx.fillStyle = "#D97706";
    ctx.fillRect(lampX - 18, lampY - 14, 36, 28);
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 6;
    ctx.strokeRect(lampX - 18, lampY - 14, 36, 28);

    // Lamp Lens Reflector (Glowing warm yellow)
    ctx.beginPath();
    ctx.arc(lampX, lampY, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#FBBF24";
    ctx.fill();
    ctx.stroke();

    // Light core
    ctx.beginPath();
    ctx.arc(lampX, lampY, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#FEF08A";
    ctx.fill();

    ctx.restore();
  }

  private drawBeanieHat(ctx: CanvasRenderingContext2D, hx: number, hatBaseY: number) {
    ctx.save();

    // Ribbed Ochre/Yellow Beanie
    ctx.fillStyle = "#D99B26";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 13;

    // Beanie Dome
    ctx.beginPath();
    ctx.arc(hx, hatBaseY + 10, 92, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Horizontal knit cuff
    ctx.beginPath();
    ctx.roundRect(hx - 96, hatBaseY - 10, 192, 38, 12);
    ctx.fillStyle = "#B45309";
    ctx.fill();
    ctx.stroke();

    // Ribbed vertical lines on cuff
    ctx.strokeStyle = "#78350F";
    ctx.lineWidth = 4;
    for (let x = hx - 85; x <= hx + 85; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, hatBaseY - 10);
      ctx.lineTo(x, hatBaseY + 28);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawLegs(
    ctx: CanvasRenderingContext2D,
    px: number,
    pelvisY: number,
    groundY: number,
    pose: StikManPose,
    walkCycle: number
  ) {
    ctx.save();
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 14;

    const legSpacing = 28;

    if (pose === "sit") {
      // Sitting dangling legs (sitting on wood stump)
      const seatY = pelvisY + 10;
      const kneeY = seatY + 110;
      const footY = kneeY + 90;

      // Left leg
      ctx.beginPath();
      ctx.moveTo(px - legSpacing, seatY);
      ctx.lineTo(px - legSpacing - 10, kneeY);
      ctx.lineTo(px - legSpacing - 6, footY);
      ctx.stroke();

      // Right leg (crossed slightly)
      ctx.beginPath();
      ctx.moveTo(px + legSpacing, seatY);
      ctx.lineTo(px + legSpacing + 12, kneeY);
      ctx.lineTo(px + legSpacing + 16, footY);
      ctx.stroke();
    } else if (pose === "walk") {
      // Sinusoidal walking cycle
      const phase = walkCycle * Math.PI * 2;
      const swingL = Math.sin(phase) * 60;
      const swingR = -Math.sin(phase) * 60;
      const liftL = Math.max(0, -Math.cos(phase)) * 25;
      const liftR = Math.max(0, Math.cos(phase)) * 25;

      // Left leg
      const hipLX = px - legSpacing;
      const footLX = hipLX + swingL;
      const footLY = groundY - liftL;
      const kneeLX = (hipLX + footLX) / 2 - 15;
      const kneeLY = (pelvisY + footLY) / 2;

      ctx.beginPath();
      ctx.moveTo(hipLX, pelvisY);
      ctx.lineTo(kneeLX, kneeLY);
      ctx.lineTo(footLX, footLY);
      ctx.stroke();

      // Right leg
      const hipRX = px + legSpacing;
      const footRX = hipRX + swingR;
      const footRY = groundY - liftR;
      const kneeRX = (hipRX + footRX) / 2 + 15;
      const kneeRY = (pelvisY + footRY) / 2;

      ctx.beginPath();
      ctx.moveTo(hipRX, pelvisY);
      ctx.lineTo(kneeRX, kneeRY);
      ctx.lineTo(footRX, footRY);
      ctx.stroke();
    } else {
      // Standing / Aiming
      ctx.beginPath();
      ctx.moveTo(px - legSpacing, pelvisY);
      ctx.lineTo(px - legSpacing - 18, groundY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(px + legSpacing, pelvisY);
      ctx.lineTo(px + legSpacing + 18, groundY);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawArmsAndItem(
    ctx: CanvasRenderingContext2D,
    cx: number,
    chestY: number,
    pelvisY: number,
    headY: number,
    app: StikManAppearance,
    pose: StikManPose,
    time: number,
    walkCycle: number
  ) {
    ctx.save();
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 14;

    const shoulderY = chestY + 15;
    const lShoulderX = cx - 55;
    const rShoulderX = cx + 55;

    if (pose === "aim_gun" || pose === "fire_recoil" || app.heldItem === "musket") {
      // Aiming the 19th-century Flintlock Musket / Shotgun!
      // Recoil kick if firing
      const recoilX = pose === "fire_recoil" ? -35 : 0;
      const recoilAngle = pose === "fire_recoil" ? -0.22 : 0;

      const gunAngle = 0.05 + recoilAngle;
      const gunStartX = cx - 80 + recoilX;
      const gunStartY = shoulderY + 30;

      // Draw Flintlock Musket
      this.drawMusket(ctx, gunStartX, gunStartY, gunAngle);

      // Left Arm supporting barrel
      ctx.beginPath();
      ctx.moveTo(lShoulderX, shoulderY);
      ctx.lineTo(cx - 10, shoulderY + 50);
      ctx.lineTo(gunStartX + 180, gunStartY - 10);
      ctx.stroke();

      // Right Arm on trigger / stock
      ctx.beginPath();
      ctx.moveTo(rShoulderX, shoulderY);
      ctx.lineTo(cx + 60, shoulderY + 45);
      ctx.lineTo(gunStartX + 50, gunStartY + 15);
      ctx.stroke();
    } else if (pose === "sit") {
      // Sitting relaxed holding coffee mug or sandwich in front of chest
      if (app.heldItem === "sandwich") {
        this.drawSandwich(ctx, cx, chestY + 50);
      } else {
        this.drawCoffeeMug(ctx, cx, chestY + 55);
      }

      // Both arms holding item in lap/chest
      ctx.beginPath();
      ctx.moveTo(lShoulderX, shoulderY);
      ctx.lineTo(cx - 35, chestY + 60);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rShoulderX, shoulderY);
      ctx.lineTo(cx + 35, chestY + 60);
      ctx.stroke();
    } else if (app.heldItem === "pickaxe") {
      // Holding pickaxe
      const pickX = rShoulderX + 70;
      const pickY = shoulderY - 40;
      this.drawPickaxe(ctx, pickX, pickY, -0.6);

      ctx.beginPath();
      ctx.moveTo(rShoulderX, shoulderY);
      ctx.lineTo(pickX - 10, pickY + 60);
      ctx.lineTo(pickX + 15, pickY + 30);
      ctx.stroke();

      // Left arm idle
      ctx.beginPath();
      ctx.moveTo(lShoulderX, shoulderY);
      ctx.lineTo(lShoulderX - 25, shoulderY + 110);
      ctx.stroke();
    } else if (pose === "walk") {
      // Natural arm swing
      const swing = Math.sin(walkCycle * Math.PI * 2) * 45;

      ctx.beginPath();
      ctx.moveTo(lShoulderX, shoulderY);
      ctx.lineTo(lShoulderX - 20 - swing * 0.5, shoulderY + 95 - Math.abs(swing) * 0.3);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rShoulderX, shoulderY);
      ctx.lineTo(rShoulderX + 20 + swing * 0.5, shoulderY + 95 - Math.abs(swing) * 0.3);
      ctx.stroke();
    } else {
      // Standing arms idle / expressive
      ctx.beginPath();
      ctx.moveTo(lShoulderX, shoulderY);
      ctx.lineTo(lShoulderX - 30, shoulderY + 105);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rShoulderX, shoulderY);
      ctx.lineTo(rShoulderX + 30, shoulderY + 105);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMusket(ctx: CanvasRenderingContext2D, sx: number, sy: number, angle: number) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    // 1. Long Metal Barrel
    ctx.fillStyle = "#4B5563";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 5;

    ctx.fillRect(40, -10, 260, 14);
    ctx.strokeRect(40, -10, 260, 14);

    // Barrel bands
    ctx.fillStyle = "#D97706"; // Brass bands
    ctx.fillRect(110, -12, 10, 18);
    ctx.fillRect(200, -12, 10, 18);

    // Muzzle tip
    ctx.fillStyle = "#1F2937";
    ctx.fillRect(296, -13, 12, 20);
    ctx.strokeRect(296, -13, 12, 20);

    // 2. Wooden Stock & Fore-end
    ctx.fillStyle = "#78350F";
    ctx.beginPath();
    ctx.moveTo(-70, 26);
    ctx.quadraticCurveTo(-30, 18, 40, 4);
    ctx.lineTo(190, 4);
    ctx.lineTo(190, -4);
    ctx.lineTo(40, -4);
    ctx.lineTo(-40, -4);
    ctx.quadraticCurveTo(-65, 0, -70, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Flintlock Hammer & Trigger Guard
    ctx.fillStyle = "#374151";
    ctx.fillRect(20, -16, 16, 12);
    ctx.strokeRect(20, -16, 16, 12);

    ctx.beginPath();
    ctx.arc(28, 12, 10, 0, Math.PI);
    ctx.stroke();

    ctx.restore();
  }

  private drawCoffeeMug(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    // Blue Enamel Camp Mug
    ctx.fillStyle = "#2563EB";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.roundRect(x - 22, y - 20, 44, 40, 6);
    ctx.fill();
    ctx.stroke();

    // Mug handle
    ctx.beginPath();
    ctx.arc(x + 24, y, 12, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();

    // Steam wisps
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 24);
    ctx.quadraticCurveTo(x - 14, y - 38, x - 8, y - 50);
    ctx.moveTo(x + 8, y - 24);
    ctx.quadraticCurveTo(x + 2, y - 38, x + 8, y - 50);
    ctx.stroke();

    ctx.restore();
  }

  private drawSandwich(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    // Bread slice with filling
    ctx.fillStyle = "#F59E0B";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.roundRect(x - 28, y - 24, 56, 48, 8);
    ctx.fill();
    ctx.stroke();

    // Lettuce / meat strip
    ctx.fillStyle = "#10B981";
    ctx.fillRect(x - 26, y - 2, 52, 10);

    ctx.restore();
  }

  private drawPickaxe(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rot: number
  ) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Wooden handle
    ctx.fillStyle = "#854D0E";
    ctx.strokeStyle = "#1A1A1A";
    ctx.lineWidth = 5;
    ctx.fillRect(-6, 0, 12, 120);
    ctx.strokeRect(-6, 0, 12, 120);

    // Curved Steel Pick Head
    ctx.fillStyle = "#4B5563";
    ctx.beginPath();
    ctx.moveTo(-55, 12);
    ctx.quadraticCurveTo(0, -18, 55, 12);
    ctx.lineTo(48, 4);
    ctx.quadraticCurveTo(0, -6, -48, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * StikMan 3D Scene Billboard Actor
 * Seamlessly integrates the 2D StikMan into the 3D Three.js environment
 */
export class StikManActor {
  public id: string;
  public root: THREE.Group;
  public mesh: THREE.Mesh;
  public renderer: StikManRenderer;
  public appearance: StikManAppearance;

  constructor(def: CharacterDef, appearance?: Partial<StikManAppearance>) {
    this.id = def.id;
    this.root = new THREE.Group();
    this.root.position.set(...def.initialPosition);

    this.appearance = {
      hat: appearance?.hat ?? (def.id === "miner" ? "miner_slouch" : "beanie"),
      outfit: appearance?.outfit ?? (def.id === "miner" ? "plaid_miner" : "teal_henley"),
      hairColor: appearance?.hairColor ?? "#1E1E1E",
      hasMustache: appearance?.hasMustache ?? false,
      heldItem: appearance?.heldItem ?? (def.id === "miner" ? "musket" : "none"),
    };

    this.renderer = new StikManRenderer();

    // 2.2m tall billboard plane
    const planeGeo = new THREE.PlaneGeometry(1.65, 2.2);
    planeGeo.translate(0, 1.1, 0); // pivot at feet

    // Pure 2D Cartoon Material: 100% vibrant colors, bold black lines, crisp white face
    const mat = new THREE.MeshBasicMaterial({
      map: this.renderer.texture,
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

    this.mesh = new THREE.Mesh(planeGeo, mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.root.add(this.mesh);
  }

  public update(
    pose: StikManPose,
    expr: StikManExpression,
    time: number,
    walkCycle: number = 0,
    cameraPos?: THREE.Vector3
  ) {
    // 1. Render 2D Vector Canvas
    this.renderer.render(this.appearance, pose, expr, time, walkCycle);

    // 2. Yaw-only billboarding toward camera so character maintains grounding
    if (cameraPos) {
      const dx = cameraPos.x - this.root.position.x;
      const dz = cameraPos.z - this.root.position.z;
      this.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }
}
