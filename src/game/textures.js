import * as THREE from "three";

function makeCanvas(size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  return { canvas, ctx, size };
}

function toTex(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial ground contact shadow texture for grounding characters, trees, rocks, animals, and drops.
 */
export function createContactShadowTexture() {
  const { canvas, ctx, size } = makeCanvas(128);
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, "rgba(22, 34, 38, 0.48)");
  grad.addColorStop(0.55, "rgba(22, 34, 38, 0.22)");
  grad.addColorStop(1, "rgba(22, 34, 38, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft painterly watercolor grass & sand micro-detail texture + bump map (non-noisy, cozy anime feel).
 */
export function createTerrainDetailTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const bump = makeCanvas(256);

  ctx.fillStyle = "#FAFDF6";
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#828282";
  bump.ctx.fillRect(0, 0, size, size);

  // Broad soft watercolor meadow dabs (prevents harsh noisy pixels)
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 10 + Math.random() * 20;
    const gVal = 236 + Math.floor(Math.random() * 19);
    ctx.fillStyle = `rgba(${gVal - 8}, ${gVal}, ${gVal - 10}, 0.22)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delicate hand-painted grass wisps & smooth rounded clover specks
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 3 + Math.random() * 5;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(218, 240, 205, 0.48)" : "rgba(255, 252, 238, 0.4)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 2.5, y - len);
    ctx.stroke();

    const bVal = 118 + Math.floor(Math.random() * 34);
    bump.ctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    bump.ctx.fill();
  }

  return {
    map: toTex(canvas, 10, 10, true),
    bumpMap: toTex(bump.canvas, 10, 10, false),
  };
}

/**
 * Warm stylized wooden planks texture + bump map for cabin, pier, crates & fences.
 */
export function createWoodTextures(baseHex = "#C88A55", plankHex = "#B37442") {
  const { canvas, ctx, size } = makeCanvas(256);
  const bump = makeCanvas(256);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#909090";
  bump.ctx.fillRect(0, 0, size, size);

  const planks = 6;
  const step = size / planks;

  for (let p = 0; p < planks; p++) {
    const y = p * step;
    if (p % 2 === 1) {
      ctx.fillStyle = plankHex;
      ctx.fillRect(0, y, size, step);
    }
    // Wood grain streaks
    for (let g = 0; g < 18; g++) {
      const gy = y + Math.random() * step;
      ctx.fillStyle = "rgba(82, 42, 18, 0.14)";
      ctx.fillRect(0, gy, size, 1.2);
      bump.ctx.fillStyle = "rgba(115, 115, 115, 0.5)";
      bump.ctx.fillRect(0, gy, size, 1.2);
    }
    // Plank seam
    ctx.fillStyle = "#6E3F22";
    ctx.fillRect(0, y, size, 3);
    bump.ctx.fillStyle = "#303030";
    bump.ctx.fillRect(0, y, size, 3);
  }

  return {
    map: toTex(canvas, 2, 2, true),
    bumpMap: toTex(bump.canvas, 2, 2, false),
  };
}

/**
 * Terracotta scalloped roof tiles texture matching the cozy cottage roof.
 */
export function createRoofTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const bump = makeCanvas(256);

  ctx.fillStyle = "#E88662";
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#888888";
  bump.ctx.fillRect(0, 0, size, size);

  const rows = 6;
  const cols = 6;
  const rw = size / cols;
  const rh = size / rows;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (rw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * rw + offset;
      const y = r * rh;

      ctx.fillStyle = (r + c) % 2 === 0 ? "#EC8F6C" : "#DF7752";
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, rw - 4, rh - 4, [4, 4, 14, 14]);
      ctx.fill();

      ctx.strokeStyle = "#B35235";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      bump.ctx.fillStyle = "#BDBDBD";
      bump.ctx.beginPath();
      bump.ctx.roundRect(x + 2, y + 2, rw - 4, rh - 4, [4, 4, 14, 14]);
      bump.ctx.fill();
      bump.ctx.strokeStyle = "#353535";
      bump.ctx.lineWidth = 3;
      bump.ctx.stroke();
    }
  }

  return {
    map: toTex(canvas, 3, 2, true),
    bumpMap: toTex(bump.canvas, 3, 2, false),
  };
}

/**
 * Faceted stone & cobble texture for rocks, chimney & campfire ring.
 */
export function createStoneTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const bump = makeCanvas(256);

  ctx.fillStyle = "#9BA5AF";
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#888888";
  bump.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 14;
    const v = 130 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${v}, ${v + 5}, ${v + 10}, 0.55)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    bump.ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.65)`;
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, r, 0, Math.PI * 2);
    bump.ctx.fill();
  }

  // Mossy speckles & fine cracks
  ctx.strokeStyle = "rgba(65, 72, 82, 0.35)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 35, y + (Math.random() - 0.5) * 35);
    ctx.stroke();
  }

  return {
    map: toTex(canvas, 2, 2, true),
    bumpMap: toTex(bump.canvas, 2, 2, false),
  };
}

/**
 * Tree bark texture for organic trunks.
 */
export function createBarkTextures() {
  const { canvas, ctx, size } = makeCanvas(128);
  const bump = makeCanvas(128);

  ctx.fillStyle = "#8D5B3B";
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#808080";
  bump.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const h = 16 + Math.random() * 34;
    ctx.fillStyle = i % 2 === 0 ? "rgba(65, 36, 18, 0.45)" : "rgba(168, 114, 76, 0.35)";
    ctx.fillRect(x, y, 2 + Math.random() * 3, h);

    bump.ctx.fillStyle = i % 2 === 0 ? "#404040" : "#B8B8B8";
    bump.ctx.fillRect(x, y, 3, h);
  }

  return {
    map: toTex(canvas, 2, 2, true),
    bumpMap: toTex(bump.canvas, 2, 2, false),
  };
}

/**
 * Painterly stylized leaf-cluster texture for lush anime trees & bushes.
 */
export function createFoliageTextures() {
  const { canvas, ctx, size } = makeCanvas(256);
  const bump = makeCanvas(256);

  ctx.fillStyle = "#84DC66";
  ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = "#888888";
  bump.ctx.fillRect(0, 0, size, size);

  const greens = ["#99EB7A", "#77CE5A", "#B2F296", "#64B84A"];
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 6 + Math.random() * 14;
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const bv = 120 + (i % 4) * 32;
    bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, r, 0, Math.PI * 2);
    bump.ctx.fill();
  }

  return {
    map: toTex(canvas, 2, 2, true),
    bumpMap: toTex(bump.canvas, 2, 2, false),
  };
}

/**
 * Stylized turquoise water caustics texture.
 */
export function createWaterCausticTexture() {
  const { canvas, ctx, size } = makeCanvas(256);
  ctx.fillStyle = "#3BC4D6";
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(235, 255, 255, 0.35)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 22; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 14 + Math.random() * 28;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  return toTex(canvas, 14, 14, true);
}
