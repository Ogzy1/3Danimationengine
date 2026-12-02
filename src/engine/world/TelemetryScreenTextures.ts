import * as THREE from "three";

/**
 * Procedural Dynamic Telemetry & Screen Canvas Textures (AES-2.0)
 * Generates live sci-fi radar sweeps, seismic oscilloscopes, terminal code logs,
 * and airlock diagnostic wireframes in real-time on HTML5 canvas.
 */
export class TelemetryScreenTextures {
  // Seismic Monitor 1
  public static screen1Canvas: HTMLCanvasElement | null = null;
  public static screen1Ctx: CanvasRenderingContext2D | null = null;
  public static screen1Texture: THREE.CanvasTexture | null = null;

  // Airlock Diagnostics Monitor 2
  public static screen2Canvas: HTMLCanvasElement | null = null;
  public static screen2Ctx: CanvasRenderingContext2D | null = null;
  public static screen2Texture: THREE.CanvasTexture | null = null;

  // Circular Emerald Radar Scope
  public static radarCanvas: HTMLCanvasElement | null = null;
  public static radarCtx: CanvasRenderingContext2D | null = null;
  public static radarTexture: THREE.CanvasTexture | null = null;

  public static getSeismicMonitorTexture(): THREE.CanvasTexture {
    if (this.screen1Texture) return this.screen1Texture;

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 340;
    const ctx = canvas.getContext("2d");

    this.screen1Canvas = canvas;
    this.screen1Ctx = ctx;

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.screen1Texture = texture;

    this.updateSeismicMonitor(0);
    return texture;
  }

  public static updateSeismicMonitor(t: number) {
    if (!this.screen1Ctx || !this.screen1Canvas || !this.screen1Texture) return;
    const ctx = this.screen1Ctx;
    const w = this.screen1Canvas.width;
    const h = this.screen1Canvas.height;

    // Dark high-tech terminal background
    ctx.fillStyle = "#030712";
    ctx.fillRect(0, 0, w, h);

    // Subtle blue grid lines
    ctx.strokeStyle = "rgba(14, 116, 144, 0.25)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Top Header Banner
    ctx.fillStyle = "rgba(6, 182, 212, 0.15)";
    ctx.fillRect(0, 0, w, 42);
    ctx.strokeStyle = "#06B6D4";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, 42);

    ctx.fillStyle = "#38BDF8";
    ctx.font = "bold 18px monospace";
    ctx.fillText("STATION 04 - SUB-GLACIAL TELEMETRY", 16, 28);

    // Blinking status LED in header
    const blink = Math.sin(t * 6.0) > 0;
    ctx.fillStyle = blink ? "#10B981" : "#047857";
    ctx.beginPath();
    ctx.arc(w - 24, 21, 6, 0, Math.PI * 2);
    ctx.fill();

    // Live Oscilloscope Frequency Waveform
    const isSpike = t >= 6.0;
    const amp = isSpike ? 42.0 + Math.sin(t * 12.0) * 18.0 : 14.0;
    const waveY = 160;

    // Center baseline
    ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
    ctx.beginPath();
    ctx.moveTo(16, waveY);
    ctx.lineTo(w - 16, waveY);
    ctx.stroke();

    // Active Waveform Glow
    ctx.strokeStyle = isSpike ? "#F43F5E" : "#10B981";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 16; x < w - 16; x += 3) {
      const freq1 = isSpike ? 0.08 : 0.035;
      const freq2 = isSpike ? 0.18 : 0.07;
      const y = waveY + Math.sin(x * freq1 + t * 9.0) * amp + Math.sin(x * freq2 - t * 5.0) * (amp * 0.45);
      if (x === 16) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Data Readout Box
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(16, 230, w - 32, 92);
    ctx.strokeStyle = "#334155";
    ctx.strokeRect(16, 230, w - 32, 92);

    ctx.fillStyle = "#E2E8F0";
    ctx.font = "bold 14px monospace";
    ctx.fillText(`DEPTH: 3,420M  |  CORE FREQ: 432.88 MHz`, 28, 255);

    if (isSpike) {
      ctx.fillStyle = blink ? "#EF4444" : "#F59E0B";
      ctx.fillText(`[ALERT] HARMONIC SPIKE: +40,000 GHz ANOMALY!`, 28, 280);
      ctx.fillStyle = "#38BDF8";
      ctx.fillText(`TRANSMISSION: ANCIENT DECRYPTION DETECTED`, 28, 305);
    } else {
      ctx.fillStyle = "#10B981";
      ctx.fillText(`STATUS: MONITORING SEISMIC BASELINE [STABLE]`, 28, 280);
      ctx.fillStyle = "#94A3B8";
      ctx.fillText(`SURFACE ICE INTEGRITY: 99.4%`, 28, 305);
    }

    this.screen1Texture.needsUpdate = true;
  }

  public static getAirlockDiagnosticTexture(): THREE.CanvasTexture {
    if (this.screen2Texture) return this.screen2Texture;

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 340;
    const ctx = canvas.getContext("2d");

    this.screen2Canvas = canvas;
    this.screen2Ctx = ctx;

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.screen2Texture = texture;

    this.updateAirlockDiagnostic(0);
    return texture;
  }

  public static updateAirlockDiagnostic(t: number) {
    if (!this.screen2Ctx || !this.screen2Canvas || !this.screen2Texture) return;
    const ctx = this.screen2Ctx;
    const w = this.screen2Canvas.width;
    const h = this.screen2Canvas.height;

    // Dark navy cockpit background
    ctx.fillStyle = "#090D16";
    ctx.fillRect(0, 0, w, h);

    // Header Banner
    ctx.fillStyle = "rgba(245, 158, 11, 0.15)";
    ctx.fillRect(0, 0, w, 42);
    ctx.strokeStyle = "#F59E0B";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, 42);

    ctx.fillStyle = "#FBBF24";
    ctx.font = "bold 18px monospace";
    ctx.fillText("VAULT SUBTERRANEAN AIRLOCK STATUS", 16, 28);

    // Wireframe Vault Door Schematic
    const cx = 130;
    const cy = 175;
    const r = 70;

    ctx.strokeStyle = "#38BDF8";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(56, 189, 248, 0.4)";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();

    // Wheel spokes (rotating if breach active)
    const isSpinning = t >= 42.0;
    const wheelRot = isSpinning ? (t - 42.0) * 8.0 : 0;
    ctx.strokeStyle = isSpinning ? "#EF4444" : "#F59E0B";
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = wheelRot + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * (r * 0.6), cy + Math.sin(a) * (r * 0.6));
      ctx.stroke();
    }

    // Diagnostics Telemetry on the Right
    const rightX = 230;
    ctx.fillStyle = "#94A3B8";
    ctx.font = "bold 14px monospace";
    ctx.fillText("HYDRAULIC PRESSURE", rightX, 90);

    // Pressure Bar Gauge
    const pressPct = t < 37.0 ? 0.35 : Math.min(1.0, 0.35 + (t - 37.0) * 0.08);
    ctx.fillStyle = "#1E293B";
    ctx.fillRect(rightX, 105, 250, 24);
    ctx.fillStyle = pressPct > 0.85 ? "#EF4444" : pressPct > 0.6 ? "#F59E0B" : "#10B981";
    ctx.fillRect(rightX, 105, 250 * pressPct, 24);
    ctx.strokeStyle = "#64748B";
    ctx.strokeRect(rightX, 105, 250, 24);

    const psi = Math.round(2400 + pressPct * 7000);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 12px monospace";
    ctx.fillText(`${psi} PSI`, rightX + 10, 122);

    // Security Status Alert
    const blink = Math.sin(t * 8.0) > 0;
    if (t >= 42.0) {
      ctx.fillStyle = blink ? "rgba(239, 68, 68, 0.25)" : "rgba(239, 68, 68, 0.05)";
      ctx.fillRect(rightX, 150, 250, 70);
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = 2;
      ctx.strokeRect(rightX, 150, 250, 70);

      ctx.fillStyle = "#EF4444";
      ctx.font = "bold 16px monospace";
      ctx.fillText("[CRITICAL BREACH]", rightX + 18, 180);
      ctx.font = "bold 12px monospace";
      ctx.fillText("LOCKING WHEEL SHEARED", rightX + 18, 205);
    } else {
      ctx.fillStyle = "rgba(16, 185, 129, 0.1)";
      ctx.fillRect(rightX, 150, 250, 70);
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 1;
      ctx.strokeRect(rightX, 150, 250, 70);

      ctx.fillStyle = "#10B981";
      ctx.font = "bold 14px monospace";
      ctx.fillText("PRIMARY LOCK: ENGAGED", rightX + 18, 185);
      ctx.font = "bold 12px monospace";
      ctx.fillText("EXTERNAL TEMPERATURE: -52°C", rightX + 18, 205);
    }

    // Bottom warning marquee
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "12px monospace";
    ctx.fillText("SEC-LEVEL 4 // ACCESS RESTRICTED", 16, 315);

    this.screen2Texture.needsUpdate = true;
  }

  public static getRadarScopeTexture(): THREE.CanvasTexture {
    if (this.radarTexture) return this.radarTexture;

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");

    this.radarCanvas = canvas;
    this.radarCtx = ctx;

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.radarTexture = texture;

    this.updateRadarScope(0);
    return texture;
  }

  public static updateRadarScope(t: number) {
    if (!this.radarCtx || !this.radarCanvas || !this.radarTexture) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 8;

    // Dark Emerald circular background
    ctx.fillStyle = "#022C22";
    ctx.fillRect(0, 0, w, h);

    // Concentric Range Rings (1000m, 2000m, 3000m)
    ctx.strokeStyle = "rgba(16, 185, 129, 0.35)";
    ctx.lineWidth = 1.5;
    for (let factor of [0.33, 0.66, 1.0]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * factor, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();

    // Rotating Radar Sweep Beam (2.5 rad/sec)
    const sweepAngle = (t * 2.5) % (Math.PI * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sweepAngle);

    // Trailing gradient wedge
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, "rgba(52, 211, 153, 0.5)");
    grad.addColorStop(1, "rgba(5, 150, 105, 0.1)");
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, -0.4, 0);
    ctx.closePath();
    ctx.fill();

    // Sharp sweep line
    ctx.strokeStyle = "#34D399";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r, 0);
    ctx.stroke();
    ctx.restore();

    // Target Blip Detection (Pulsing Amber Blip at 2,400m)
    const blipX = cx + 55;
    const blipY = cy - 45;
    const pingCycle = (t * 3.5) % 1.0;

    // Concentric ping rings
    ctx.strokeStyle = `rgba(251, 191, 36, ${1.0 - pingCycle})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(blipX, blipY, 4 + pingCycle * 14, 0, Math.PI * 2);
    ctx.stroke();

    // Solid core
    ctx.fillStyle = "#F59E0B";
    ctx.beginPath();
    ctx.arc(blipX, blipY, 4, 0, Math.PI * 2);
    ctx.fill();

    this.radarTexture.needsUpdate = true;
  }

  // Handheld Datapad Scanner Screen
  public static datapadCanvas: HTMLCanvasElement | null = null;
  public static datapadTexture: THREE.CanvasTexture | null = null;

  public static getDatapadTexture(): THREE.CanvasTexture {
    if (this.datapadTexture) return this.datapadTexture;

    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 340;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      // Dark high-tech background
      ctx.fillStyle = "#021A24";
      ctx.fillRect(0, 0, 256, 340);

      // Cyan grid
      ctx.strokeStyle = "rgba(6, 182, 212, 0.25)";
      ctx.lineWidth = 1;
      for (let x = 0; x < 256; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 340);
        ctx.stroke();
      }
      for (let y = 0; y < 340; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }

      // Header
      ctx.fillStyle = "#06B6D4";
      ctx.font = "bold 18px monospace";
      ctx.fillText("[DATAPAD V2.4]", 18, 32);

      // Waveform line
      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 16; x < 240; x += 4) {
        const y = 85 + Math.sin(x * 0.12) * 18 + Math.cos(x * 0.25) * 8;
        if (x === 16) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Telemetry Data Lines
      ctx.fillStyle = "#E2E8F0";
      ctx.font = "bold 13px monospace";
      ctx.fillText("DEC: 0x8F42 // OK", 18, 140);
      ctx.fillText("FREQ: 432.88 MHz", 18, 165);
      ctx.fillText("SRC: SUB-VAULT 4", 18, 190);

      // Progress bar
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(18, 220, 220, 20);
      ctx.fillStyle = "#10B981";
      ctx.fillRect(18, 220, 185, 20);
      ctx.strokeStyle = "#334155";
      ctx.strokeRect(18, 220, 220, 20);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 11px monospace";
      ctx.fillText("SCAN 84% [SIGNAL LOCKED]", 24, 235);

      // Warning box
      ctx.fillStyle = "rgba(245, 158, 11, 0.15)";
      ctx.fillRect(18, 260, 220, 60);
      ctx.strokeStyle = "#F59E0B";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(18, 260, 220, 60);

      ctx.fillStyle = "#F59E0B";
      ctx.font = "bold 12px monospace";
      ctx.fillText("[ALERT] PROTOCOL MATCH:", 26, 282);
      ctx.fillStyle = "#FCD34D";
      ctx.fillText("1928 ARCTIC EXPEDITION", 26, 304);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.datapadTexture = texture;
    return texture;
  }
}
