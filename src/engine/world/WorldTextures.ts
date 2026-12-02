import * as THREE from "three";

/**
 * Procedural Stylized Cartoon Texture Synthesizer
 * Generates tactile, painted Canvas2D albedo/detail textures on the fly
 * so worlds have rich linework, masonry, steel plates, and color depth
 * without hardcoding image assets or stories.
 */
export class WorldTextures {
  private static cache = new Map<string, THREE.CanvasTexture>();
  private static snowCache = new Map<string, THREE.DataTexture>();

  private static makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    return [canvas, ctx];
  }

  private static toTexture(
    key: string,
    canvas: HTMLCanvasElement,
    repeatX = 1,
    repeatY = 1
  ): THREE.CanvasTexture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.cache.set(key, tex);
    return tex;
  }

  public static getCobblestone(baseHex = "#3A404A", repeatX = 6, repeatY = 18): THREE.CanvasTexture {
    const key = `cobble_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 6;
    const cellH = 512 / rows;
    const cellW = 512 / cols;
    const shades = [
      "rgba(255,255,255,0.14)",
      "rgba(20,30,48,0.14)",
      "rgba(234,179,115,0.12)",
      "rgba(125,165,205,0.12)",
      "rgba(245,235,215,0.10)",
    ];

    for (let r = 0; r < rows; r++) {
      const stagger = (r % 2) * (cellW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cellW + stagger + 4;
        const y = r * cellH + 4;
        const w = cellW - 8;
        const h = cellH - 8;
        ctx.fillStyle = shades[(r * 7 + c * 3 + 16) % shades.length];
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        // Top highlight edge for crisp painted bevel detail
        ctx.strokeStyle = "rgba(255,255,255,0.22)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 4, y + 3);
        ctx.lineTo(x + w - 4, y + 3);
        ctx.stroke();
        ctx.strokeStyle = "rgba(10, 14, 22, 0.52)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.stroke();
      }
    }
    // Painterly grit & color speckles
    for (let i = 0; i < 160; i++) {
      const sx = (i * 97) % 512;
      const sy = (i * 173) % 512;
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,240,200,0.14)" : i % 3 === 1 ? "rgba(180,215,245,0.12)" : "rgba(15,23,42,0.14)";
      ctx.fillRect(sx, sy, 4 + (i % 5), 3 + (i % 4));
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getBrickWall(baseHex = "#8A3324", repeatX = 2, repeatY = 3): THREE.CanvasTexture {
    const key = `brick_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const rows = 12;
    const cols = 5;
    const bh = 512 / rows;
    const bw = 512 / cols;
    const tints = ["rgba(0,0,0,0.16)", "rgba(255,220,180,0.08)", "rgba(0,0,0,0.07)", "rgba(255,255,255,0.05)"];

    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * bw + shift;
        const y = r * bh;
        ctx.fillStyle = tints[(r * 5 + c * 11 + 32) % tints.length];
        ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
      }
      ctx.fillStyle = "rgba(220, 210, 195, 0.18)";
      ctx.fillRect(0, r * bh, 512, 3);
    }
    ctx.strokeStyle = "rgba(20, 12, 10, 0.25)";
    ctx.lineWidth = 2;
    for (let r = 0; r < rows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.strokeRect(c * bw + shift + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getRivetedSteel(baseHex = "#334155", repeatX = 3, repeatY = 2): THREE.CanvasTexture {
    const key = `steel_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 4;
    const ph = 512 / rows;
    const pw = 512 / cols;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * pw;
        const y = r * ph;
        ctx.fillStyle = (r + c) % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.09)";
        ctx.fillRect(x + 4, y + 4, pw - 8, ph - 8);

        ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
        ctx.lineWidth = 4;
        ctx.strokeRect(x + 2, y + 2, pw - 4, ph - 4);

        // Rivets along panel perimeter
        ctx.fillStyle = "rgba(203, 213, 225, 0.55)";
        for (let i = 16; i <= pw - 16; i += 24) {
          ctx.beginPath();
          ctx.arc(x + i, y + 14, 3.5, 0, Math.PI * 2);
          ctx.arc(x + i, y + ph - 14, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getWoodPlanks(baseHex = "#6B4226", repeatX = 2, repeatY = 2): THREE.CanvasTexture {
    const key = `wood_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const planks = 8;
    const pw = 512 / planks;
    for (let p = 0; p < planks; p++) {
      const x = p * pw;
      ctx.fillStyle = p % 2 === 0 ? "rgba(0,0,0,0.08)" : "rgba(255,220,170,0.06)";
      ctx.fillRect(x, 0, pw, 512);

      // Grain streaks
      ctx.strokeStyle = "rgba(35, 18, 8, 0.25)";
      ctx.lineWidth = 2;
      for (let g = 10; g < pw - 8; g += 16) {
        ctx.beginPath();
        ctx.moveTo(x + g, 0);
        ctx.bezierCurveTo(x + g + 6, 170, x + g - 6, 340, x + g, 512);
        ctx.stroke();
      }
      // Plank seam
      ctx.fillStyle = "rgba(18, 10, 4, 0.55)";
      ctx.fillRect(x, 0, 4, 512);
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getStoneBlocks(baseHex = "#64748B", repeatX = 4, repeatY = 4): THREE.CanvasTexture {
    const key = `stone_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const rows = 6;
    const cols = 4;
    const sh = 512 / rows;
    const sw = 512 / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (sw * 0.5);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = (r + c) % 3 === 0 ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.1)";
        ctx.fillRect(c * sw + off + 4, r * sh + 4, sw - 8, sh - 8);
        ctx.strokeStyle = "rgba(15, 23, 42, 0.35)";
        ctx.lineWidth = 3;
        ctx.strokeRect(c * sw + off + 2, r * sh + 2, sw - 4, sh - 4);
      }
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getGridDeck(baseHex = "#475569", lineHex = "#94A3B8", repeatX = 8, repeatY = 8): THREE.CanvasTexture {
    const key = `grid_${baseHex}_${lineHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(256, 256);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);
    // Painterly concrete/steel tonal dabs & crisp seams for high detail & color richness
    for (let i = 0; i < 90; i++) {
      const px = (i * 53) % 248;
      const py = (i * 89) % 248;
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,255,255,0.12)" : i % 3 === 1 ? "rgba(210,190,150,0.1)" : "rgba(15,23,42,0.14)";
      ctx.fillRect(px, py, 8 + (i % 10), 6 + (i % 8));
    }
    ctx.strokeStyle = lineHex;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 0);
    ctx.lineTo(128, 256);
    ctx.moveTo(0, 128);
    ctx.lineTo(256, 128);
    ctx.stroke();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#FACC15";
    ctx.fillRect(122, 16, 12, 54);
    ctx.fillRect(122, 144, 12, 54);
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  public static getPowderSnow(baseHex: string): THREE.DataTexture {
    const cached = this.snowCache.get(baseHex);
    if (cached) return cached;
    const size = 256;
    const rgba = new Uint8ClampedArray(size * size * 4);
    const {r,g,b} = new THREE.Color(baseHex).getRGB(new THREE.Color(), THREE.SRGBColorSpace);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const x = i * 2 * Math.PI / size, y = j * 2 * Math.PI / size;
      const n = ((Math.imul(i + 73, 11911) ^ Math.imul(j + 17, 21149)) & 31) / 31 - 0.5;
      const light = 6 * Math.cos(x + 0.48 * Math.sin(y)) * Math.sin(y) + 3 * Math.sin(2 * x + y) + n * 11;
      const k = 4 * (j * size + i);
      rgba[k] = r * 255 + light;
      rgba[k + 1] = g * 255 + light;
      rgba[k + 2] = b * 255 + light;
      rgba[k + 3] = 255;
    }
    const tex = new THREE.DataTexture(new Uint8Array(rgba.buffer), size, size);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(16, 16);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.snowCache.set(baseHex, tex);
    return tex;
  }

  public static getNaturalGround(baseHex = "#6E7F52", repeatX = 8, repeatY = 8): THREE.CanvasTexture {
    const key = `nat_${baseHex}_${repeatX}_${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 42; i++) {
      const x = ((i * 97) % 512);
      const y = ((i * 151) % 512);
      const r = 18 + (i % 5) * 10;
      ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)";
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.55, (i % 6) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    return this.toTexture(key, canvas, repeatX, repeatY);
  }

  /**
   * Builds crisp painted in-world signs, hazard placards, headlines, blueprints, and animated gauges.
   */
  public static createSignTexture(
    text: string,
    subtext = "",
    style = "wooden_board",
    value = 0.5,
    dangerThreshold = 0.75
  ): THREE.CanvasTexture {
    const key = `sign_${style}_${text}_${subtext}_${Math.round(value * 50)}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const [canvas, ctx] = this.makeCanvas(512, 256);

    if (style === "gauge_dial") {
      ctx.fillStyle = "#E2E8F0";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 240);

      // Gauge Dial Arc on left
      const gx = 135;
      const gy = 148;
      const gr = 92;
      ctx.fillStyle = "#FFFBEB";
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#1E293B";
      ctx.lineWidth = 8;
      ctx.stroke();

      // Safe zone green, danger zone red
      ctx.lineWidth = 14;
      ctx.strokeStyle = "#16A34A";
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 16, Math.PI * 0.85, Math.PI * 0.85 + Math.PI * 1.3 * dangerThreshold);
      ctx.stroke();

      ctx.strokeStyle = "#DC2626";
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 16, Math.PI * 0.85 + Math.PI * 1.3 * dangerThreshold, Math.PI * 2.15);
      ctx.stroke();

      // Needle
      const clamped = Math.max(0, Math.min(1, value));
      const ang = Math.PI * 0.85 + Math.PI * 1.3 * clamped;
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(ang) * (gr - 24), gy + Math.sin(ang) * (gr - 24));
      ctx.stroke();
      ctx.fillStyle = "#B91C1C";
      ctx.beginPath();
      ctx.arc(gx, gy, 11, 0, Math.PI * 2);
      ctx.fill();

      // Label readout on right
      ctx.fillStyle = clamped >= dangerThreshold ? "#DC2626" : "#0F172A";
      ctx.font = "900 38px 'Arial Black', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(text.slice(0, 14).toUpperCase(), 252, 108);
      ctx.fillStyle = "#334155";
      ctx.font = "bold 28px 'Arial', sans-serif";
      ctx.fillText((subtext || `${Math.round(clamped * 100)}% LOAD`).slice(0, 18), 252, 158);
      return this.toTexture(key, canvas, 1, 1);
    }

    if (style === "hazard_placard" || style === "warning_banner") {
      ctx.fillStyle = "#FACC15";
      ctx.fillRect(0, 0, 512, 256);
      // Hazard diagonal stripes at top and bottom
      ctx.fillStyle = "#111827";
      for (let x = -40; x < 560; x += 48) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 24, 0);
        ctx.lineTo(x + 4, 34);
        ctx.lineTo(x - 20, 34);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x, 222);
        ctx.lineTo(x + 24, 222);
        ctx.lineTo(x + 4, 256);
        ctx.lineTo(x - 20, 256);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = "#111827";
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 248);
      ctx.fillStyle = "#111827";
    } else if (style === "blueprint_chart") {
      ctx.fillStyle = "#1D4ED8";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2;
      for (let x = 32; x < 512; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
      }
      for (let y = 32; y < 256; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
      }
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, 488, 232);
      ctx.fillStyle = "#FFFFFF";
    } else if (style === "newspaper_headline") {
      ctx.fillStyle = "#F5EFE0";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#1C1917";
      ctx.lineWidth = 8;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = "#1C1917";
      ctx.fillRect(24, 54, 464, 5);
    } else if (style === "brass_plaque") {
      ctx.fillStyle = "#B45309";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#FEF3C7";
      ctx.lineWidth = 8;
      ctx.strokeRect(14, 14, 484, 228);
      ctx.fillStyle = "#FFFBEB";
    } else if (style === "street_sign") {
      ctx.fillStyle = "#1E293B";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#E2E8F0";
      ctx.lineWidth = 10;
      ctx.strokeRect(10, 10, 492, 236);
      ctx.fillStyle = "#F8FAFC";
    } else {
      // wooden_board
      ctx.fillStyle = "#A16236";
      ctx.fillRect(0, 0, 512, 256);
      ctx.strokeStyle = "#451A03";
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 240);
      ctx.fillStyle = "#1C0F07";
    }

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const mainText = text.trim().toUpperCase();
    const fontSize = mainText.length > 18 ? 34 : mainText.length > 11 ? 44 : 56;
    ctx.font = `900 ${fontSize}px 'Arial Black', 'Trebuchet MS', sans-serif`;
    ctx.fillText(mainText.slice(0, 24), 256, subtext ? 105 : 128);

    if (subtext) {
      ctx.font = "bold 30px 'Arial', sans-serif";
      ctx.fillText(subtext.trim().slice(0, 28), 256, 175);
    }

    return this.toTexture(key, canvas, 1, 1);
  }
}
