import * as THREE from "three";

/** Create a canvas texture with nearest-neighbor filtering for authentic pixel-art */
function createPixelTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Pseudo-random noise helper for pixel textures
function pRand(x: number, y: number, seed = 42): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
}

// ----------------- BLOCK TEXTURES (16x16 pixels) -----------------

export const getGrassTopTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    const baseGreen = [86, 158, 48];
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const n = (pRand(x, y, 101) - 0.5) * 35;
        const r = Math.min(255, Math.max(0, baseGreen[0] + n));
        const g = Math.min(255, Math.max(0, baseGreen[1] + n * 1.2));
        const b = Math.min(255, Math.max(0, baseGreen[2] + n * 0.8));
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

export const getGrassSideTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    const dirtColor = [134, 96, 67];
    const grassColor = [86, 158, 48];
    // Draw dirt base
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const n = (pRand(x, y, 202) - 0.5) * 30;
        ctx.fillStyle = `rgb(${dirtColor[0] + n},${dirtColor[1] + n},${dirtColor[2] + n})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Draw dripping grass on top
    const drips = [4, 3, 5, 4, 3, 4, 5, 4, 3, 4, 5, 3, 4, 3, 4, 3];
    for (let x = 0; x < 16; x++) {
      const depth = drips[x];
      for (let y = 0; y < depth; y++) {
        const n = (pRand(x, y, 101) - 0.5) * 35;
        ctx.fillStyle = `rgb(${grassColor[0] + n},${grassColor[1] + n * 1.2},${grassColor[2] + n * 0.8})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

export const getDirtTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    const dirtColor = [134, 96, 67];
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const n = (pRand(x, y, 303) - 0.5) * 36;
        ctx.fillStyle = `rgb(${dirtColor[0] + n},${dirtColor[1] + n},${dirtColor[2] + n})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

export const getStoneTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const n = (pRand(x, y, 404) - 0.5) * 40;
        const v = Math.min(255, Math.max(0, 128 + n));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

export const getDiamondOreTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    // Stone base
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const n = (pRand(x, y, 404) - 0.5) * 40;
        const v = Math.min(255, Math.max(0, 128 + n));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Glowing diamond gems
    const gems = [
      [3, 4], [4, 4], [3, 5],
      [11, 3], [12, 3], [12, 4],
      [7, 9], [8, 9], [8, 10], [9, 10],
      [4, 12], [5, 12], [5, 13],
      [12, 11], [13, 11], [13, 12],
    ];
    for (const [gx, gy] of gems) {
      ctx.fillStyle = "#55FFFF";
      ctx.fillRect(gx, gy, 1, 1);
    }
    // Deep cyan highlights
    for (const [gx, gy] of gems) {
      if ((gx + gy) % 2 === 0) {
        ctx.fillStyle = "#2CE5D6";
        ctx.fillRect(gx, gy, 1, 1);
      }
    }
  });

export const getOakLogSideTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    const bark = [103, 82, 49];
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        const stripe = (x % 4 === 0) ? -25 : 0;
        const n = (pRand(x, y, 505) - 0.5) * 20 + stripe;
        ctx.fillStyle = `rgb(${bark[0] + n},${bark[1] + n},${bark[2] + n})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

export const getOakLeavesTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    const leaf = [58, 124, 30];
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        if (pRand(x, y, 606) > 0.22) {
          const n = (pRand(x, y, 707) - 0.5) * 45;
          ctx.fillStyle = `rgb(${leaf[0] + n},${leaf[1] + n * 1.2},${leaf[2] + n * 0.7})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

export const getTntSideTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    // Red body
    ctx.fillStyle = "#DB3022";
    ctx.fillRect(0, 0, 16, 16);
    // Darker red noise
    for (let x = 0; x < 16; x++) {
      for (let y = 0; y < 16; y++) {
        if (pRand(x, y, 808) > 0.5) {
          ctx.fillStyle = "#B32215";
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // White banner in middle
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 5, 16, 6);
    // "TNT" black pixel text
    ctx.fillStyle = "#000000";
    // T
    ctx.fillRect(2, 6, 3, 1);
    ctx.fillRect(3, 7, 1, 3);
    // N
    ctx.fillRect(6, 6, 1, 4);
    ctx.fillRect(7, 7, 1, 1);
    ctx.fillRect(8, 8, 1, 1);
    ctx.fillRect(9, 6, 1, 4);
    // T
    ctx.fillRect(11, 6, 3, 1);
    ctx.fillRect(12, 7, 1, 3);
  });

// ----------------- CHARACTER TEXTURES (Steve) -----------------

export const getSteveFaceTexture = () =>
  createPixelTexture(8, 8, (ctx) => {
    // Skin base
    ctx.fillStyle = "#C89578";
    ctx.fillRect(0, 0, 8, 8);
    // Hair (top 2 rows + sides)
    ctx.fillStyle = "#462B1A";
    ctx.fillRect(0, 0, 8, 2);
    ctx.fillRect(0, 2, 1, 1);
    ctx.fillRect(7, 2, 1, 1);
    // Eyes: white and blue
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(1, 4, 2, 1);
    ctx.fillRect(5, 4, 2, 1);
    ctx.fillStyle = "#49479B";
    ctx.fillRect(2, 4, 1, 1);
    ctx.fillRect(5, 4, 1, 1);
    // Nose
    ctx.fillStyle = "#B87F64";
    ctx.fillRect(3, 4, 2, 1);
    // Mouth / Goatee beard
    ctx.fillStyle = "#6B442C";
    ctx.fillRect(2, 6, 4, 1);
    ctx.fillRect(3, 5, 2, 1);
  });

export const getSteveShirtTexture = () =>
  createPixelTexture(8, 12, (ctx) => {
    // Cyan shirt
    ctx.fillStyle = "#00AAAA";
    ctx.fillRect(0, 0, 8, 12);
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 12; y++) {
        if (pRand(x, y, 909) > 0.5) {
          ctx.fillStyle = "#009191";
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // Neck opening (skin showing)
    ctx.fillStyle = "#C89578";
    ctx.fillRect(3, 0, 2, 2);
    ctx.fillRect(2, 0, 4, 1);
  });

export const getStevePantsTexture = () =>
  createPixelTexture(4, 12, (ctx) => {
    // Blue jeans (top 10 rows)
    ctx.fillStyle = "#2D348B";
    ctx.fillRect(0, 0, 4, 10);
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 10; y++) {
        if (pRand(x, y, 911) > 0.5) {
          ctx.fillStyle = "#222770";
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // Dark shoes (bottom 2 rows)
    ctx.fillStyle = "#4B4B4B";
    ctx.fillRect(0, 10, 4, 2);
  });

export const getSteveArmTexture = () =>
  createPixelTexture(4, 12, (ctx) => {
    // Short sleeve (top 3 rows cyan)
    ctx.fillStyle = "#00AAAA";
    ctx.fillRect(0, 0, 4, 3);
    // Bare arm (bottom 9 rows skin)
    ctx.fillStyle = "#C89578";
    ctx.fillRect(0, 3, 4, 9);
    for (let x = 0; x < 4; x++) {
      for (let y = 3; y < 12; y++) {
        if (pRand(x, y, 912) > 0.6) {
          ctx.fillStyle = "#B87F64";
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
  });

// ----------------- CREEPER TEXTURE -----------------

export const getCreeperFaceTexture = () =>
  createPixelTexture(8, 8, (ctx) => {
    // Green mottled skin
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const n = pRand(x, y, 999);
        ctx.fillStyle = n > 0.6 ? "#419E2B" : n > 0.3 ? "#358223" : "#2A681C";
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Iconic frowning Creeper face in black
    ctx.fillStyle = "#000000";
    // Eyes
    ctx.fillRect(1, 2, 2, 2);
    ctx.fillRect(5, 2, 2, 2);
    // Nose bridge
    ctx.fillRect(3, 4, 2, 2);
    // Frown mouth
    ctx.fillRect(2, 5, 4, 2);
    ctx.fillRect(2, 7, 1, 1);
    ctx.fillRect(5, 7, 1, 1);
  });

export const getCreeperBodyTexture = () =>
  createPixelTexture(8, 12, (ctx) => {
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 12; y++) {
        const n = pRand(x, y, 1001);
        ctx.fillStyle = n > 0.6 ? "#419E2B" : n > 0.3 ? "#358223" : "#2A681C";
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });

// ----------------- DIAMOND SWORD TEXTURE -----------------

export const getDiamondSwordTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    // Diamond blade (diagonal from bottom-left to top-right)
    for (let i = 4; i <= 14; i++) {
      ctx.fillStyle = "#55FFFF";
      ctx.fillRect(i, 15 - i, 1, 1);
      ctx.fillStyle = "#2CE5D6";
      ctx.fillRect(i - 1, 15 - i, 1, 1);
      ctx.fillRect(i, 16 - i, 1, 1);
    }
    // Darker outline
    ctx.fillStyle = "#1B8C83";
    for (let i = 4; i <= 14; i++) {
      ctx.fillRect(i + 1, 15 - i, 1, 1);
      ctx.fillRect(i - 2, 15 - i, 1, 1);
    }
    // Tip
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(14, 1, 1, 1);
    // Guard
    ctx.fillStyle = "#462B1A";
    ctx.fillRect(3, 12, 1, 1);
    ctx.fillRect(4, 11, 1, 1);
    ctx.fillRect(2, 13, 1, 1);
    // Handle
    ctx.fillStyle = "#6B442C";
    ctx.fillRect(2, 14, 1, 1);
    ctx.fillRect(1, 15, 1, 1);
  });

// ----------------- DIAMOND PICKAXE TEXTURE -----------------

export const getDiamondPickaxeTexture = () =>
  createPixelTexture(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    // Wooden Handle (diagonal 1,15 to 11,5)
    ctx.fillStyle = "#6B442C";
    for (let i = 2; i <= 10; i++) {
      ctx.fillRect(i, 16 - i, 1, 1);
    }
    // Diamond Pickaxe Curved Head (spanning top-right arch)
    const cyanLight = "#55FFFF";
    const cyanMid = "#2CE5D6";
    const cyanDark = "#1B8C83";

    const headPixels = [
      [7, 2], [8, 2], [9, 3], [10, 4], [11, 5], [12, 6], [13, 7], [14, 8],
      [8, 1], [9, 2], [10, 3], [11, 4], [12, 5], [13, 6],
      [4, 5], [5, 4], [6, 3],
      [3, 6], [4, 6],
    ];

    headPixels.forEach(([x, y]) => {
      ctx.fillStyle = (x + y) % 2 === 0 ? cyanLight : cyanMid;
      ctx.fillRect(x, y, 1, 1);
    });

    // Dark trim tips
    ctx.fillStyle = cyanDark;
    ctx.fillRect(3, 7, 1, 1);
    ctx.fillRect(14, 9, 1, 1);
  });


