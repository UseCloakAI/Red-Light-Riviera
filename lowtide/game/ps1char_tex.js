/* Pure-Code Procedural Low-Res PS1 Character Texture Painter (Zero AI textures).
   Generates authentic low-pixel-count PS1 textures (96x96 head/face, 64x64 hair,
   64x64 outfit, 32x32 shoes/hat) with NearestFilter crisp texels, painterly facial
   shading, hand-drawn customizable pixel-art realistic eyes, eyebrows, nose, lips,
   facial hair, freckles, fabric folds, collars, seams, and 15-bit PS1 posterization
   + subtle ordered micro-dithering baked directly into the texture pixels. */
import * as THREE from "three";

export const SKIN_SWATCHES = [
  { id: "porcelain", label: "Fair Ivory",   hex: "#f2d6c0" },
  { id: "fair",      label: "Fair Warm",    hex: "#ebc4a6" },
  { id: "light",     label: "Light Peach",  hex: "#e2b591" },
  { id: "sunlit",    label: "Sunlit Tan",   hex: "#d49f78" },
  { id: "olive",     label: "Olive",        hex: "#c4946c" },
  { id: "golden",    label: "Golden Tan",   hex: "#b58056" },
  { id: "caramel",   label: "Caramel",      hex: "#9b6742" },
  { id: "chestnut",  label: "Chestnut",     hex: "#825234" },
  { id: "espresso",  label: "Deep Brown",   hex: "#6a412a" },
  { id: "ebony",     label: "Rich Ebony",   hex: "#4f2e1e" }
];

export const EYE_COLORS = {
  ice:        { label: "Ice Blue",    ring: "#204770", mid: "#5ca6e6", hi: "#a8dcff" },
  blue:       { label: "Ocean Blue",  ring: "#153c6e", mid: "#3680d6", hi: "#82c2ff" },
  bluegreen:  { label: "Blue-Green",  ring: "#184750", mid: "#3a8f94", hi: "#7ed2cc" },
  green:      { label: "Emerald",     ring: "#1b4a28", mid: "#429452", hi: "#86cf84" },
  hazel:      { label: "Hazel",       ring: "#3e371b", mid: "#8c7a3a", hi: "#c4aa58" },
  amber:      { label: "Amber",       ring: "#523012", mid: "#b8722a", hi: "#e0a24c" },
  brownlight: { label: "Light Brown", ring: "#3d2312", mid: "#804e2a", hi: "#b07446" },
  brown:      { label: "Dark Brown",  ring: "#24140a", mid: "#4e2d18", hi: "#744728" },
  grey:       { label: "Steel Grey",  ring: "#2c3642", mid: "#708294", hi: "#adc0d2" }
};

export const HAIR_SWATCHES = [
  "#14100d", "#261a13", "#3d291d", "#5d3e28", "#7d5634", "#b0864a",
  "#d4ad64", "#e5c880", "#efe2ba", "#8c3822", "#8d8c88", "#d8d5ce"
];

export const BROW_SWATCHES = [
  "#14100d", "#281c14", "#3d2b1f", "#5e432c", "#7f603c", "#9e7e4f", "#8a8680"
];

export const CLOTH_SWATCHES = [
  "#232830", "#3a4533", "#1f2e42", "#4a2729", "#362b24",
  "#685b4c", "#c8c2b4", "#2e4d49", "#5c3e52", "#8a6d43"
];

export const PANTS_SWATCHES = [
  "#1d222b", "#29384a", "#3c4d63", "#2b2724", "#4d453b",
  "#6e614e", "#1a1a1d", "#3a322c"
];

const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5
];

function hexToRgb(hex) {
  const s = (hex || "#e2b591").replace("#", "");
  const n = parseInt(s.length === 3 ? s.split("").map((c) => c + c).join("") : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function mixRgb(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function mulRgb(c, r, g = r, b = r) { return [clamp(c[0] * r, 0, 255), clamp(c[1] * g, 0, 255), clamp(c[2] * b, 0, 255)]; }
function rgba(c, a = 1) { return `rgba(${Math.round(clamp(c[0], 0, 255))},${Math.round(clamp(c[1], 0, 255))},${Math.round(clamp(c[2], 0, 255))},${a})`; }

export function resolveSkinRgb(p) {
  let rgb;
  if (p.skinColor && /^#[0-9a-f]{6}$/i.test(p.skinColor)) {
    rgb = hexToRgb(p.skinColor);
  } else {
    const af = Math.max(0, p.african ?? 0), as = Math.max(0, p.asian ?? 0), ca = Math.max(0, p.caucasian ?? 1);
    const sum = af + as + ca || 1;
    const cAf = [118, 76, 52], cAs = [224, 186, 150], cCa = [235, 194, 164];
    rgb = [
      (cAf[0] * af + cAs[0] * as + cCa[0] * ca) / sum,
      (cAf[1] * af + cAs[1] * as + cCa[1] * ca) / sum,
      (cAf[2] * af + cAs[2] * as + cCa[2] * ca) / sum
    ];
  }
  const tone = clamp(p.tone || 0, -1, 1);
  if (tone > 0) rgb = mixRgb(rgb, [248, 224, 204], tone * 0.34);
  else if (tone < 0) rgb = mixRgb(rgb, [76, 46, 30], -tone * 0.38);
  return rgb;
}

function hash2(x, y, seed = 17) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function quantizePS1(ctx, w, h, levels = 28, dither = 0.45, grain = 0.015, seed = 11) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data, inv = 1 / Math.max(6, levels);
  for (let y = 0; y < h; y++) {
    const row = (y & 3) * 4;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 8) continue;
      const b = (BAYER4[row + (x & 3)] / 16 - 0.48) * dither * inv * 255;
      const g = (hash2(x, y, seed) - 0.5) * grain * 255;
      for (let ch = 0; ch < 3; ch++) {
        const v = clamp(d[i + ch] + b + g, 0, 255);
        d[i + ch] = Math.round((v / 255) * levels) / levels * 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
}

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

function toPS1Tex(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

function softOval(ctx, cx, cy, rx, ry, col, alpha) {
  if (alpha <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / Math.max(0.1, rx));
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(col, alpha));
  g.addColorStop(0.55, rgba(col, alpha * 0.42));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/* ============================================================================
   1. HAND-CODED LOW-RES PS1 FACE & HEAD TEXTURE (96x96)
   Classical attractive face canons:
   - Hairline y = 20 (v = 0.79)
   - Brows    y = 40 (v = 0.58)
   - Eyes     y = 47 (v = 0.51)
   - Nose tip y = 59 (v = 0.385)
   - Mouth    y = 68 (v = 0.292)
   - Chin     y = 80 (v = 0.167)
   ============================================================================ */
export function paintFaceTexture(p) {
  const W = 96, H = 96;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const skin = resolveSkinRgb(p);
  const det = p.detail || {};
  const male = clamp(p.sex ?? 0.5, 0, 1);
  const age = clamp(p.age ?? 28, 18, 80);

  const luma = (skin[0] * 0.299 + skin[1] * 0.587 + skin[2] * 0.114) / 255;
  const hiBoost = luma < 0.45 ? 0.34 : 0.25;
  const skinHi = mixRgb(skin, [255, 240, 224], hiBoost);
  const skinWarm = mulRgb(skin, 0.90, 0.80, 0.74);
  const skinShad = mulRgb(skin, luma < 0.45 ? 0.78 : 0.73, luma < 0.45 ? 0.70 : 0.64, luma < 0.45 ? 0.66 : 0.61);
  const skinDeep = mulRgb(skin, luma < 0.45 ? 0.58 : 0.52, luma < 0.45 ? 0.48 : 0.42, luma < 0.45 ? 0.45 : 0.40);
  const blushCol = mixRgb(skin, [220, 114, 102], 0.40);
  const hairRgb = hexToRgb(p.hairColor || "#d4ad64");
  const browRgb = hexToRgb(p.browColor || p.hairColor || "#7a5c3a");

  // 1) Base skin + soft organic side/temple shading
  ctx.fillStyle = rgba(skin, 1);
  ctx.fillRect(0, 0, W, H);

  const sideGrad = ctx.createLinearGradient(0, 0, W, 0);
  sideGrad.addColorStop(0.00, rgba(skinShad, 0.54));
  sideGrad.addColorStop(0.17, rgba(skinShad, 0.24));
  sideGrad.addColorStop(0.30, rgba(skin, 0));
  sideGrad.addColorStop(0.70, rgba(skin, 0));
  sideGrad.addColorStop(0.83, rgba(skinShad, 0.24));
  sideGrad.addColorStop(1.00, rgba(skinShad, 0.54));
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, W, H);

  // Soft under-chin & neck AO gradient at bottom (y = 81..96)
  const neckGrad = ctx.createLinearGradient(0, 80, 0, H);
  neckGrad.addColorStop(0.0, rgba(skinDeep, 0));
  neckGrad.addColorStop(0.45, rgba(skinShad, 0.34));
  neckGrad.addColorStop(0.78, rgba(skinDeep, 0.26));
  neckGrad.addColorStop(1.0, rgba(skinShad, 0.14));
  ctx.fillStyle = neckGrad;
  ctx.fillRect(0, 80, W, H - 80);

  // Organic arched hairline & scalp roots
  const cx = 48;
  if (p.hair !== "bald") {
    const scalpBase = mixRgb(hairRgb, skinShad, p.hair === "buzz01" ? 0.36 : 0.08);
    ctx.save();
    ctx.fillStyle = rgba(scalpBase, 0.96);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 68);
    ctx.lineTo(84, 64);
    ctx.quadraticCurveTo(80, 28, 70, 22);
    ctx.quadraticCurveTo(48, 17, 26, 22);
    ctx.quadraticCurveTo(16, 28, 12, 64);
    ctx.lineTo(0, 68);
    ctx.closePath();
    ctx.fill();
    softOval(ctx, cx, 22, 26, 5.0, mixRgb(scalpBase, skinShad, 0.55), 0.35);
    if (male > 0.45) {
      ctx.fillStyle = rgba(scalpBase, 0.38);
      ctx.fillRect(18, 30, 3, 18);
      ctx.fillRect(W - 21, 30, 3, 18);
    }
    ctx.restore();
  }

  // 2) Painterly Facial Planes (Forehead, Cheekbones, Jaw Contour, Chin)
  softOval(ctx, cx, 33, 18, 7.5, skinHi, 0.40);

  const cheekProm = 0.30 + clamp(det.cheekbones || 0, -1, 1) * 0.22;
  for (const s of [-1, 1]) {
    softOval(ctx, cx + s * 15.5, 56, 7.6, 4.8, skinHi, 0.34 + cheekProm * 0.36);
    softOval(ctx, cx + s * 17.5, 66, 7.0, 6.0, skinShad, 0.22 + Math.max(0, det.cheekbones || 0) * 0.20);
    const blushAmt = (1 - male) * 0.24 + 0.08 + clamp(p.blush || 0, 0, 1) * 0.24;
    softOval(ctx, cx + s * 14.5, 59, 7.2, 4.8, blushCol, blushAmt);
  }
  softOval(ctx, cx, 78, 7.2, 4.2, skinHi, 0.36);
  softOval(ctx, cx, 84, 14, 3.0, skinShad, 0.30);

  // 3) Orbital Eye Sockets & Subtle Under-Eye Depth
  const eyeY = 47.0;
  const eyeSp = 11.4 + clamp(det.eye_spacing || 0, -1, 1) * 1.5;
  const eyeSz = 1.0 + clamp(det.eye_size || 0, -1, 1) * 0.20;
  const eyeTilt = clamp(det.eye_tilt || 0, -1, 1);
  const underEye = clamp(p.underEye ?? 0.12, 0, 1);

  for (const s of [-1, 1]) {
    const ex = cx + s * eyeSp;
    softOval(ctx, ex - s * 1.0, eyeY - 1.5, 7.6 * eyeSz, 5.2 * eyeSz, skinShad, 0.36);
    softOval(ctx, ex - s * 4.5, eyeY - 0.5, 3.6, 4.0, skinShad, 0.30);
    softOval(ctx, ex, eyeY + 3.9, 6.0 * eyeSz, 2.5 * eyeSz, mixRgb(skinShad, [122, 88, 96], 0.30), 0.14 + underEye * 0.42);
  }

  // 4) Hand-Coded Expressive Pixel-Art Realistic Eyes
  const eyePal = EYE_COLORS[p.eyes] || EYE_COLORS.blue;
  const irisRing = hexToRgb(eyePal.ring);
  const irisMid = hexToRgb(eyePal.mid);
  const irisHi = hexToRgb(eyePal.hi);
  const eyeShape = p.eyeShape || (male > 0.5 ? "sharp" : "almond");

  const ewBase = eyeShape === "wide" ? 6.2 : eyeShape === "narrow" ? 5.8 : 6.0;
  const ehBase = eyeShape === "wide" ? 3.35 : eyeShape === "sharp" ? 2.65 : eyeShape === "hooded" ? 2.45 : eyeShape === "narrow" ? 2.25 : 2.95;
  const ew = ewBase * eyeSz, eh = ehBase * eyeSz;

  for (const s of [-1, 1]) {
    const ex = cx + s * eyeSp;
    const tiltPx = eyeTilt * 1.25;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ex - s * ew, eyeY + 0.45 - tiltPx * 0.35);
    ctx.quadraticCurveTo(ex - s * ew * 0.12, eyeY - eh * 1.32, ex + s * ew, eyeY - 0.25 - tiltPx * 0.85);
    ctx.quadraticCurveTo(ex + s * ew * 0.08, eyeY + eh * 1.18, ex - s * ew, eyeY + 0.45 - tiltPx * 0.35);
    ctx.closePath();

    const scGrad = ctx.createLinearGradient(ex, eyeY - eh, ex, eyeY + eh);
    scGrad.addColorStop(0.0, "#bcb8b2");
    scGrad.addColorStop(0.35, "#f0eee9");
    scGrad.addColorStop(0.85, "#e4ded8");
    scGrad.addColorStop(1.0, "#cab4ac");
    ctx.fillStyle = scGrad;
    ctx.fill();

    ctx.clip();
    const ir = Math.max(2.45, eh * 0.99);
    const ix = ex - s * 0.15, iy = eyeY + 0.05;
    ctx.fillStyle = rgba(irisRing, 0.98);
    ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = rgba(irisMid, 0.98);
    ctx.beginPath(); ctx.arc(ix, iy + 0.12, ir * 0.78, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = rgba(irisHi, 0.88);
    ctx.beginPath(); ctx.arc(ix, iy + ir * 0.34, ir * 0.50, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "#0e0e14";
    ctx.beginPath(); ctx.arc(ix, iy - 0.05, ir * 0.40, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = "rgba(18,14,18,0.22)";
    ctx.fillRect(ex - ew - 1, eyeY - eh - 1, ew * 2 + 2, eh * 0.46);

    ctx.fillStyle = "rgba(255,254,250,0.96)";
    ctx.fillRect(Math.round(ix - 1.3), Math.round(iy - 1.3), 1.4, 1.4);
    ctx.restore();

    ctx.fillStyle = rgba(mixRgb(skinWarm, [208, 120, 114], 0.52), 0.72);
    ctx.fillRect(Math.round(ex - s * (ew - 0.7)) - 0.5, Math.round(eyeY + 0.15), 1.3, 1.2);

    const lashCol = mixRgb(browRgb, [16, 11, 10], 0.74);
    ctx.strokeStyle = rgba(lashCol, 0.94);
    ctx.lineWidth = male > 0.5 ? 1.25 : 1.5;
    ctx.beginPath();
    ctx.moveTo(ex - s * ew, eyeY + 0.35 - tiltPx * 0.35);
    ctx.quadraticCurveTo(ex - s * ew * 0.1, eyeY - eh * 1.35, ex + s * (ew + 0.4), eyeY - 0.3 - tiltPx * 0.85);
    ctx.stroke();

    ctx.strokeStyle = rgba(skinDeep, 0.44);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(ex - s * (ew * 0.82), eyeY - eh * 1.18);
    ctx.quadraticCurveTo(ex, eyeY - eh * 2.02, ex + s * (ew * 0.90), eyeY - eh * 1.18 - tiltPx * 0.5);
    ctx.stroke();

    ctx.strokeStyle = rgba(skinShad, 0.52);
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(ex - s * (ew * 0.76), eyeY + eh * 0.92);
    ctx.quadraticCurveTo(ex, eyeY + eh * 1.30, ex + s * (ew * 0.86), eyeY + eh * 0.65);
    ctx.stroke();
  }

  // 5) Sculpted Customizable Eyebrows
  const browY = eyeY - 5.6 - clamp(det.brow_height || 0, -1, 1) * 1.6 + (male > 0.5 ? 0.5 : -0.4);
  const bStyle = p.brows || (male > 0.5 ? "straight" : "arched");
  const browThick = (bStyle === "thick" ? 2.4 : bStyle === "thin" ? 1.25 : (male > 0.5 ? 1.95 : 1.45)) + clamp(det.brow_thickness || 0, -0.5, 0.5);
  const archAmt = bStyle === "arched" ? 2.0 : bStyle === "angled" ? 1.55 : bStyle === "straight" ? 0.65 : 1.15;

  const drawBrow = mixRgb(browRgb, mulRgb(skinDeep, 0.88), 0.18);
  for (const s of [-1, 1]) {
    const ex = cx + s * eyeSp;
    softOval(ctx, ex + s * 1.4, browY + 2.3, 5.4, 1.5, skinHi, 0.28);
    ctx.lineCap = "round";
    ctx.strokeStyle = rgba(drawBrow, 0.40);
    ctx.lineWidth = browThick + 1.0;
    ctx.beginPath();
    ctx.moveTo(ex - s * 5.8, browY + 0.55);
    ctx.quadraticCurveTo(ex + s * 1.4, browY - archAmt, ex + s * 7.0, browY + 0.35);
    ctx.stroke();

    ctx.strokeStyle = rgba(drawBrow, 0.90);
    ctx.lineWidth = browThick * 0.74;
    ctx.beginPath();
    ctx.moveTo(ex - s * 5.4, browY + 0.45);
    ctx.quadraticCurveTo(ex + s * 1.3, browY - archAmt, ex + s * 6.6, browY + 0.30);
    ctx.stroke();
  }

  // 6) Sculpted Nose Shading
  const noseW = 4.6 + clamp(det.nose_width || 0, -1, 1) * 1.5;
  const noseLen = 12.2 + clamp(det.nose_length || 0, -1, 1) * 1.8;
  const noseTopY = eyeY - 1.5;
  const noseBotY = noseTopY + noseLen;

  for (const s of [-1, 1]) {
    ctx.strokeStyle = rgba(skinShad, 0.36);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + s * 2.6, noseTopY + 1);
    ctx.lineTo(cx + s * (noseW * 0.64), noseBotY - 1.5);
    ctx.stroke();
  }
  ctx.strokeStyle = rgba(skinHi, 0.60);
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(cx, noseTopY + 0.5);
  ctx.lineTo(cx, noseBotY - 1.2);
  ctx.stroke();
  softOval(ctx, cx, noseBotY - 1.4, 2.8, 2.1, skinHi, 0.52);
  softOval(ctx, cx, noseBotY + 1.1, noseW * 0.98, 2.1, skinShad, 0.46);
  for (const s of [-1, 1]) {
    softOval(ctx, cx + s * (noseW * 0.56), noseBotY + 0.5, 1.55, 1.0, skinDeep, 0.62);
  }
  softOval(ctx, cx, noseBotY + 3.6, 1.7, 2.1, skinShad, 0.22);

  // 7) Sculpted Attractive Lips & Expression
  const mouthY = noseBotY + 7.2;
  const mouthW = 7.8 + clamp(det.mouth_width || 0, -1, 1) * 1.8;
  const lipFull = 1.0 + clamp((det.lower_lip || 0) * 0.5 + (det.upper_lip || 0) * 0.5, -0.45, 0.6);
  const expr = p.expression || "neutral";
  const cornerDy = expr === "slight_smile" ? -1.15 : expr === "smirk" ? -0.8 : expr === "serious" ? 0.65 : -0.2;

  const lipBase = mixRgb(skinWarm, male > 0.5 ? [174, 105, 96] : [196, 94, 94], male > 0.5 ? 0.34 : 0.48);
  const lipUpper = mulRgb(lipBase, 0.85, 0.80, 0.82);
  const lipLower = mixRgb(lipBase, skinHi, 0.26);
  const lipLine = mulRgb(skinDeep, 0.66, 0.58, 0.58);

  ctx.fillStyle = rgba(lipUpper, 0.84);
  ctx.beginPath();
  ctx.moveTo(cx - mouthW, mouthY + cornerDy);
  ctx.quadraticCurveTo(cx - mouthW * 0.35, mouthY - 2.0 * lipFull, cx, mouthY - 1.05 * lipFull);
  ctx.quadraticCurveTo(cx + mouthW * 0.35, mouthY - 2.0 * lipFull, cx + mouthW, mouthY + (expr === "smirk" ? -1.5 : cornerDy));
  ctx.quadraticCurveTo(cx, mouthY + 0.6, cx - mouthW, mouthY + cornerDy);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = rgba(lipLower, 0.86);
  ctx.beginPath();
  ctx.moveTo(cx - mouthW * 0.86, mouthY + cornerDy * 0.7);
  ctx.quadraticCurveTo(cx, mouthY + 3.2 * lipFull, cx + mouthW * 0.86, mouthY + (expr === "smirk" ? -1.1 : cornerDy * 0.7));
  ctx.quadraticCurveTo(cx, mouthY + 0.25, cx - mouthW * 0.86, mouthY + cornerDy * 0.7);
  ctx.closePath();
  ctx.fill();
  softOval(ctx, cx, mouthY + 1.5 * lipFull, mouthW * 0.44, 1.1, skinHi, 0.28);

  ctx.strokeStyle = rgba(lipLine, 0.78);
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - mouthW, mouthY + cornerDy);
  ctx.quadraticCurveTo(cx, mouthY + 0.45, cx + mouthW, mouthY + (expr === "smirk" ? -1.4 : cornerDy));
  ctx.stroke();

  softOval(ctx, cx, mouthY + 3.8 * lipFull, mouthW * 0.56, 1.6, skinShad, 0.32);

  // 8) Soft Natural Facial Hair
  const fh = p.facialHair || "none";
  if (fh !== "none") {
    const fhCol = mixRgb(browRgb, skinDeep, 0.22);
    if (fh === "stubble_light" || fh === "stubble") {
      const a = fh === "stubble_light" ? 0.16 : 0.32;
      softOval(ctx, cx, 75, 16.0, 9.0, fhCol, a);
      softOval(ctx, cx - 15, 67, 6.5, 9.0, fhCol, a * 0.82);
      softOval(ctx, cx + 15, 67, 6.5, 9.0, fhCol, a * 0.82);
      softOval(ctx, cx, mouthY - 2.4, mouthW * 0.95, 1.6, fhCol, a * 0.95);
    } else if (fh === "beard") {
      softOval(ctx, cx, 76, 16.5, 10.0, fhCol, 0.80);
      softOval(ctx, cx - 15, 66, 6.5, 10.5, fhCol, 0.74);
      softOval(ctx, cx + 15, 66, 6.5, 10.5, fhCol, 0.74);
      ctx.fillStyle = rgba(fhCol, 0.80);
      ctx.fillRect(cx - mouthW - 1, mouthY - 3.6, mouthW * 2 + 2, 2.3);
      ctx.fillStyle = rgba(lipLower, 0.74);
      ctx.fillRect(cx - mouthW * 0.65, mouthY + 0.4, mouthW * 1.3, 1.8);
    } else if (fh === "goatee") {
      softOval(ctx, cx, mouthY + 5.8, 6.5, 4.8, fhCol, 0.74);
      ctx.fillStyle = rgba(fhCol, 0.74);
      ctx.fillRect(cx - mouthW, mouthY - 3.5, mouthW * 2, 2.2);
    } else if (fh === "mustache") {
      ctx.fillStyle = rgba(fhCol, 0.78);
      ctx.fillRect(cx - mouthW - 1, mouthY - 3.6, mouthW * 2 + 2, 2.4);
    }
  }

  // 9) Optional Freckles & Age Lines
  if (p.freckles) {
    ctx.fillStyle = rgba(mulRgb(skinDeep, 0.95), 0.34);
    for (let i = 0; i < 20; i++) {
      const fx = cx + (hash2(i, 3, 91) - 0.5) * 32;
      const fy = 52 + hash2(i, 7, 91) * 9;
      ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1);
    }
  }
  if (age > 42) {
    const aK = clamp((age - 42) / 38, 0, 1);
    ctx.strokeStyle = rgba(skinShad, 0.28 * aK);
    ctx.lineWidth = 0.9;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath(); ctx.moveTo(cx - 12, 29 + k * 3.5); ctx.quadraticCurveTo(cx, 28 + k * 3.5, cx + 12, 29 + k * 3.5); ctx.stroke();
    }
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + s * 6.0, noseBotY + 0.5); ctx.quadraticCurveTo(cx + s * 11, mouthY - 1, cx + s * 9.5, mouthY + 4.5); ctx.stroke();
    }
  }

  for (const ex of [16, W - 16]) {
    softOval(ctx, ex, 51, 3.6, 6.2, skinWarm, 0.65);
    softOval(ctx, ex, 51, 1.8, 3.8, skinDeep, 0.45);
  }

  quantizePS1(ctx, W, H, 28, 0.42, 0.014, 31);
  return toPS1Tex(c);
}

/* ============================================================================
   2. PURE-CODE PS1 SKIN SHEET FOR NECK / ARMS / HANDS / LEGS (32x32)
   ============================================================================ */
export function paintSkinTexture(p) {
  const W = 32, H = 32;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const skin = resolveSkinRgb(p);
  const hi = mixRgb(skin, [255, 245, 232], 0.14);
  const sh = mulRgb(skin, 0.80, 0.74, 0.72);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, rgba(hi, 1));
  g.addColorStop(0.5, rgba(skin, 1));
  g.addColorStop(1, rgba(sh, 1));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const gx = ctx.createLinearGradient(0, 0, W, 0);
  gx.addColorStop(0, rgba(sh, 0.28));
  gx.addColorStop(0.45, rgba(hi, 0.16));
  gx.addColorStop(1, rgba(sh, 0.30));
  ctx.fillStyle = gx;
  ctx.fillRect(0, 0, W, H);
  quantizePS1(ctx, W, H, 24, 0.42, 0.018, 53);
  return toPS1Tex(c);
}

/* ============================================================================
   3. PURE-CODE PS1 HAIR STRAND TEXTURE (64x64)
   ============================================================================ */
export function paintHairTexture(hairColor) {
  const W = 64, H = 64;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const base = hexToRgb(hairColor || "#d4ad64");
  const dark = mulRgb(base, 0.58, 0.54, 0.50);
  const mid = base;
  const light = mixRgb(base, [255, 250, 230], 0.36);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0.00, rgba(dark, 1));
  grad.addColorStop(0.20, rgba(mid, 1));
  grad.addColorStop(0.36, rgba(light, 1));
  grad.addColorStop(0.56, rgba(mid, 1));
  grad.addColorStop(0.88, rgba(mulRgb(base, 0.78), 1));
  grad.addColorStop(1.00, rgba(dark, 1));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  for (let x = 0; x < W; x++) {
    const r = hash2(x, 1, 77);
    const col = r > 0.66 ? light : r < 0.32 ? dark : mid;
    ctx.fillStyle = rgba(col, 0.24 + hash2(x, 2, 77) * 0.32);
    ctx.fillRect(x, 0, 1 + (r > 0.85 ? 1 : 0), H);
  }
  for (let x = 0; x < W; x += 2) {
    const sy = 18 + Math.round(Math.sin(x * 0.35) * 4 + hash2(x, 9, 77) * 4);
    ctx.fillStyle = rgba(light, 0.36);
    ctx.fillRect(x, sy, 2, 5);
  }
  quantizePS1(ctx, W, H, 22, 0.50, 0.022, 79);
  return toPS1Tex(c);
}

/* ============================================================================
   4. PURE-CODE PS1 OUTFIT TEXTURE (64x64)
   ============================================================================ */
export const OUTFIT_DEFS = {
  male_casualsuit01:   { label: "Leather Bomber & Jeans",  top: "#252932", inner: "#ded8cc", bottom: "#27384f", jacket: true,  skirt: false, shorts: false, tie: false, sleeves: "long" },
  male_casualsuit05:   { label: "Field Jacket & Jeans",    top: "#3e4b36", inner: "#d4cdc0", bottom: "#2c3d52", jacket: true,  skirt: false, shorts: false, tie: false, sleeves: "long" },
  male_casualsuit06:   { label: "White Tee & Jeans",       top: "#ded9ce", inner: "#ded9ce", bottom: "#2b3e57", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "short" },
  male_casualsuit03:   { label: "Button Shirt & Chinos",   top: "#4e6478", inner: "#d8d4ca", bottom: "#6a5c4a", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "short", striped: true },
  male_casualsuit02:   { label: "Knit Sweater & Jeans",    top: "#2b3f54", inner: "#2b3f54", bottom: "#252c36", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "long", knit: true },
  male_elegantsuit01:  { label: "Tailored Suit & Tie",     top: "#1e2129", inner: "#e4e2dc", bottom: "#1c1f26", jacket: true,  skirt: false, shorts: false, tie: true,  sleeves: "long" },
  male_worksuit01:     { label: "Work Shirt & Cargo",      top: "#4c5660", inner: "#3c434a", bottom: "#30353a", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "short", pockets: true },
  female_casualsuit01: { label: "Fitted Tee & Jeans",      top: "#3c5d78", inner: "#3c5d78", bottom: "#2a3c52", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "short" },
  female_casualsuit02: { label: "Tank & Denim Shorts",     top: "#c9b8a6", inner: "#c9b8a6", bottom: "#365070", jacket: false, skirt: false, shorts: true,  tie: false, sleeves: "none" },
  female_sportsuit01:  { label: "Sport Top & Leggings",    top: "#4a2a36", inner: "#4a2a36", bottom: "#1d1e24", jacket: false, skirt: false, shorts: false, tie: false, sleeves: "short" },
  female_elegantsuit01:{ label: "Blouse, Tie & Skirt",     top: "#cbb58e", inner: "#cbb58e", bottom: "#1d1b1a", jacket: false, skirt: true,  shorts: false, tie: true,  sleeves: "short" },
  female_dress01:      { label: "Retro Fitted Dress",      top: "#4a6e4c", inner: "#4a6e4c", bottom: "#3e5c40", jacket: false, skirt: true,  shorts: false, tie: false, sleeves: "short" }
};

export function paintOutfitTexture(p) {
  const def = OUTFIT_DEFS[p.outfit] || OUTFIT_DEFS.male_casualsuit01;
  const W = 64, H = 64;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");

  const topRgb = hexToRgb(p.topColor || def.top);
  const innerRgb = hexToRgb(def.inner);
  const botRgb = hexToRgb(p.pantsColor || def.bottom);

  const topHi = mixRgb(topRgb, [255, 252, 246], 0.18);
  const topSh = mulRgb(topRgb, 0.62);
  const botHi = mixRgb(botRgb, [245, 245, 255], 0.14);
  const botSh = mulRgb(botRgb, 0.58);

  // --- TOP HALF (y = 0..33) ---
  const tg = ctx.createLinearGradient(0, 0, 0, 34);
  tg.addColorStop(0, rgba(topHi, 1));
  tg.addColorStop(0.65, rgba(topRgb, 1));
  tg.addColorStop(1, rgba(topSh, 1));
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, W, 34);

  if (def.striped) {
    ctx.fillStyle = rgba(topHi, 0.25);
    for (let y = 2; y < 33; y += 4) ctx.fillRect(0, y, W, 1);
  } else if (def.knit) {
    ctx.fillStyle = rgba(topSh, 0.22);
    for (let x = 0; x < W; x += 3) ctx.fillRect(x, 0, 1, 34);
  }

  const cx = 32;
  ctx.fillStyle = rgba(mulRgb(topRgb, 0.45), 0.65);
  ctx.fillRect(cx - 6, 0, 12, 3);

  if (def.jacket) {
    // Sleek tailored open jacket with crisp narrow V-collar opening (never a wide white bib!)
    const openW = def.tie ? 2.5 : 3.2;
    ctx.fillStyle = rgba(innerRgb, 1);
    ctx.beginPath();
    ctx.moveTo(cx - openW - 1.5, 2);
    ctx.lineTo(cx + openW + 1.5, 2);
    ctx.lineTo(cx + openW, 32);
    ctx.lineTo(cx - openW, 32);
    ctx.closePath();
    ctx.fill();

    // Subtle shading on inner tee
    ctx.fillStyle = "rgba(40,36,34,0.16)";
    ctx.fillRect(cx - openW, 2, 1, 30);
    ctx.fillRect(cx + openW - 1, 2, 1, 30);

    // Jacket zipper / lapel seams
    ctx.fillStyle = rgba(topSh, 0.92);
    ctx.fillRect(cx - openW - 2, 2, 2, 30);
    ctx.fillRect(cx + openW, 2, 2, 30);
    ctx.fillStyle = rgba(topHi, 0.50);
    ctx.fillRect(cx - openW - 3, 3, 1, 28);
    ctx.fillRect(cx + openW + 2, 3, 1, 28);

    // Jacket breast pockets & subtle shoulder yoke highlight
    for (const s of [-1, 1]) {
      ctx.fillStyle = rgba(topSh, 0.65);
      ctx.fillRect(cx + s * 8 - 2, 11, 5, 4);
      ctx.fillStyle = rgba(topHi, 0.35);
      ctx.fillRect(cx + s * 8 - 2, 11, 5, 1);
    }
  } else {
    ctx.fillStyle = rgba(topSh, 0.40);
    ctx.fillRect(cx - 5, 1, 10, 2);
    for (const s of [-1, 1]) {
      ctx.fillStyle = rgba(topSh, 0.24);
      ctx.fillRect(cx + s * 7, 12, 2, 16);
    }
    if (def.pockets) {
      for (const s of [-1, 1]) {
        ctx.fillStyle = rgba(topSh, 0.65);
        ctx.fillRect(cx + s * 6 - 2, 10, 5, 5);
      }
    }
  }

  if (def.tie) {
    ctx.fillStyle = "#18181c";
    ctx.fillRect(cx - 1, 3, 2, 23);
  }

  // Waist belt & subtle buckle (y = 32..35)
  ctx.fillStyle = "#1c1816";
  ctx.fillRect(0, 32, W, 3);
  ctx.fillStyle = "#9c885c";
  ctx.fillRect(cx - 1.5, 32, 3, 3);

  // --- BOTTOM HALF (y = 35..63) ---
  const bg = ctx.createLinearGradient(0, 35, 0, H);
  bg.addColorStop(0, rgba(botHi, 1));
  bg.addColorStop(0.55, rgba(botRgb, 1));
  bg.addColorStop(1, rgba(botSh, 1));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 35, W, H - 35);

  if (def.skirt) {
    for (let x = 0; x < W; x += 4) {
      ctx.fillStyle = rgba(botSh, 0.55);
      ctx.fillRect(x, 35, 1, H - 35);
      ctx.fillStyle = rgba(botHi, 0.22);
      ctx.fillRect(x + 2, 35, 1, H - 35);
    }
  } else {
    ctx.fillStyle = rgba(botSh, 0.45);
    ctx.fillRect(cx - 1, 35, 2, 7);
    ctx.fillRect(0, 50, W, 2);
    ctx.fillStyle = rgba(botHi, 0.18);
    ctx.fillRect(cx - 11, 39, 6, 10);
    ctx.fillRect(cx + 5, 39, 6, 10);
  }

  quantizePS1(ctx, W, H, 22, 0.52, 0.022, 101);
  return toPS1Tex(c);
}

/* ============================================================================
   5. PURE-CODE PS1 SHOES & HAT TEXTURES (32x32)
   ============================================================================ */
export const SHOE_DEFS = {
  shoes01: { label: "Classic Sneakers", body: "#323a46", sole: "#dfdcdc", accent: "#222832", laces: true },
  shoes02: { label: "Leather Loafers",  body: "#3d281c", sole: "#1e1612", accent: "#2b1c14", laces: false },
  shoes03: { label: "Dark Flats",       body: "#1e1c20", sole: "#121014", accent: "#322e36", laces: false },
  shoes04: { label: "Ankle Boots",      body: "#4a3222", sole: "#1c1816", accent: "#2e1f16", laces: true },
  shoes05: { label: "Work Boots",       body: "#785330", sole: "#26221e", accent: "#4d351e", laces: true },
  shoes06: { label: "White Sneakers",   body: "#d6d2c8", sole: "#eceae4", accent: "#2b384c", laces: true }
};

export function paintShoesTexture(id) {
  const def = SHOE_DEFS[id] || SHOE_DEFS.shoes01;
  const W = 32, H = 32;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const body = hexToRgb(def.body), sole = hexToRgb(def.sole), acc = hexToRgb(def.accent);
  // Radial/vertical wrap: u = 0.5 is top instep (laces!), u near 0/1 is bottom sole!
  ctx.fillStyle = rgba(body, 1);
  ctx.fillRect(0, 0, W, H);
  // Bottom rubber sole strip along u = 0..5 and 27..32
  ctx.fillStyle = rgba(sole, 1);
  ctx.fillRect(0, 0, 5, H);
  ctx.fillRect(W - 5, 0, 5, H);
  // Accent stripe along sides
  ctx.fillStyle = rgba(acc, 0.75);
  ctx.fillRect(6, 0, 3, H);
  ctx.fillRect(W - 9, 0, 3, H);
  // Crisp laces along top center (x = 12..20)
  if (def.laces) {
    ctx.fillStyle = "#e6e2da";
    for (let y = 8; y < 22; y += 3) ctx.fillRect(13, y, 6, 1);
  }
  quantizePS1(ctx, W, H, 20, 0.48, 0.02, 131);
  return toPS1Tex(c);
}

export function paintHatTexture(id) {
  const W = 32, H = 32;
  const c = makeCanvas(W, H), ctx = c.getContext("2d");
  const base = id === "cap01" ? [38, 52, 74] : id === "beanie01" ? [56, 52, 48] : [54, 44, 38];
  ctx.fillStyle = rgba(base, 1);
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = rgba(mulRgb(base, 0.55), 1);
  ctx.fillRect(0, 20, W, 5);
  quantizePS1(ctx, W, H, 18, 0.48, 0.025, 149);
  return toPS1Tex(c);
}
