/**
 * VIFUSOFT 3D Operational Hub — Building Artwork Loader + Large 1/2-Height Rooftop Icons
 * - Central HQ: loads ./assets/buildings/center.png (cropped cleanly below baked-in small mark)
 *   and crowns it with the LARGE official ./assets/vifusoft-logo.png (~1/2 building height).
 * - 6 Departments: loads ./assets/buildings/<id>.png and crowns each with a LARGE, crisp
 *   3D-styled glowing identifying icon medallion (r=72, ~1/2 building height).
 */
import * as THREE from 'three';

const CREST_PALETTE = {
  product_lab: { a: '#34d399', b: '#059669', glow: '#10b981', ring: '#6ee7b7', icon: '#ecfdf5' },
  media_hub: { a: '#fb923c', b: '#ea580c', glow: '#f97316', ring: '#fed7aa', icon: '#fff7ed' },
  sales_orders: { a: '#38bdf8', b: '#0284c7', glow: '#0ea5e9', ring: '#bae6fd', icon: '#f0f9ff' },
  license_center: { a: '#fde047', b: '#eab308', glow: '#facc15', ring: '#fef08a', icon: '#fefce8' },
  cskh_chatbot: { a: '#c4b5fd', b: '#7c3aed', glow: '#8b5cf6', ring: '#ddd6fe', icon: '#f5f3ff' },
  finance_ops: { a: '#fcd34d', b: '#d97706', glow: '#f59e0b', ring: '#fde68a', icon: '#fffbeb' },
};

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawIcon(ctx, id, cx, cy, pal) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = pal?.icon || '#ffffff';
  ctx.fillStyle = pal?.icon || '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = pal?.glow || '#38bdf8';
  ctx.shadowBlur = 12;

  if (id === 'product_lab') {
    // Commonly used 2×2 App Icon Grid (3 crisp white tiles + 1 vibrant emerald-cyan tilted app tile)
    drawRoundRect(ctx, -15, -15, 12, 12, 3.2);
    ctx.fill();
    drawRoundRect(ctx, -15, 3, 12, 12, 3.2);
    ctx.fill();
    drawRoundRect(ctx, 3, 3, 12, 12, 3.2);
    ctx.fill();

    ctx.save();
    ctx.translate(9, -9);
    ctx.rotate(Math.PI / 10);
    ctx.fillStyle = '#34d399';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    drawRoundRect(ctx, -6, -6, 12, 12, 3.2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (id === 'media_hub') {
    // Bold Play button inside rounded video screen + broadcast arcs
    ctx.lineWidth = 3.1;
    drawRoundRect(ctx, -16, -11.5, 32, 23, 5.5);
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(-4.5, -6.8);
    ctx.lineTo(-4.5, 6.8);
    ctx.lineTo(7.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else if (id === 'sales_orders') {
    // Unmistakable Shopping Cart (xe đẩy siêu thị)
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    // Slanted handle + frame
    ctx.moveTo(-18, -11);
    ctx.lineTo(-12.5, -11);
    ctx.lineTo(-7.8, 5.5);
    ctx.lineTo(12.2, 5.5);
    ctx.lineTo(16.2, -6.5);
    ctx.lineTo(-10.8, -6.5);
    ctx.stroke();

    // Basket subtle fill + grid bar
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
    ctx.beginPath();
    ctx.moveTo(-10.8, -6.5);
    ctx.lineTo(16.2, -6.5);
    ctx.lineTo(12.2, 5.5);
    ctx.lineTo(-7.8, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-9.3, -0.5);
    ctx.lineTo(14.2, -0.5);
    ctx.moveTo(2.5, -6.5);
    ctx.lineTo(2.2, 5.5);
    ctx.stroke();

    // Undercarriage bar
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-6.2, 9.8);
    ctx.lineTo(11.5, 9.8);
    ctx.stroke();

    // 2 solid glowing wheels
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    [-4.8, 9.8].forEach((wx) => {
      ctx.beginPath();
      ctx.arc(wx, 13.8, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  } else if (id === 'license_center') {
    // Bold Master Key silhouette
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(-6.5, 0, 8.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-6.5, 0, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fefce8';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(16.5, 0);
    ctx.moveTo(11, 0);
    ctx.lineTo(11, 7.2);
    ctx.moveTo(16, 0);
    ctx.lineTo(16, 5.5);
    ctx.stroke();
  } else if (id === 'cskh_chatbot') {
    // Bold Support Headset + AI Chat Dots
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, -1.5, 12.2, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#c4b5fd';
    drawRoundRect(ctx, -16, -2.5, 6.8, 12.5, 2.8);
    ctx.fill();
    drawRoundRect(ctx, 9.2, -2.5, 6.8, 12.5, 2.8);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(12, 9.5);
    ctx.quadraticCurveTo(9, 15.8, 1.5, 15.8);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    [-5.2, 0, 5.2].forEach((ox) => {
      ctx.beginPath();
      ctx.arc(ox, 2.2, 2.1, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (id === 'finance_ops') {
    // Ultra-bold Golden Dollar Sign
    ctx.font = "800 37px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#92400e';
    ctx.strokeText('$', 0, 2);
    ctx.fillStyle = '#fde047';
    ctx.fillText('$', 0, 2);
  }

  ctx.restore();
}

function drawDepartmentCrest(ctx, id, cx = 256, cy = 84) {
  const pal = CREST_PALETTE[id];
  if (!pal) return;
  const r = 68; // Diameter 136px (~1/2 visual building height)

  ctx.save();
  // Soft outer aura separating crystal lens cleanly from both bright sky & dark galaxy
  const halo = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.48);
  halo.addColorStop(0, pal.glow + '66');
  halo.addColorStop(0.55, pal.glow + '24');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.48, 0, Math.PI * 2);
  ctx.fill();

  // Translucent dark-sapphire crystal glass lens for maximum icon contrast
  const glassGrad = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.34, 6, cx, cy, r);
  glassGrad.addColorStop(0, 'rgba(15, 38, 72, 0.52)');
  glassGrad.addColorStop(0.68, 'rgba(6, 20, 44, 0.62)');
  glassGrad.addColorStop(1, 'rgba(4, 14, 32, 0.78)');
  ctx.fillStyle = glassGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Subtle colored inner wash matching department hue
  const tintGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  tintGrad.addColorStop(0, pal.a + '26');
  tintGrad.addColorStop(1, pal.b + '14');
  ctx.fillStyle = tintGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 2, 0, Math.PI * 2);
  ctx.fill();

  // Crisp glowing neon outer rim
  ctx.shadowColor = pal.glow;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = pal.a;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Fine bright inner glass bevel
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, Math.PI * 0.9, Math.PI * 1.92);
  ctx.stroke();

  // 4 minimal cardinal studs
  ctx.fillStyle = pal.ring;
  for (const ang of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scaled-up crisp functional icon (~2.25x for instant legibility)
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(2.25, 2.25);
  drawIcon(ctx, id, 0, 0, pal);
  ctx.restore();

  ctx.restore();
}

function drawCenterLogoCrown(ctx, logoImg, cx = 320, cy = 128) {
  const logoSize = 208; // ~1/2 of visible HQ building height!
  ctx.save();

  // Radiant VIFUSOFT cyan-emerald-blue circular halo
  const halo = ctx.createRadialGradient(cx, cy, 18, cx, cy, 148);
  halo.addColorStop(0, 'rgba(224, 247, 255, 0.92)');
  halo.addColorStop(0.45, 'rgba(56, 189, 248, 0.52)');
  halo.addColorStop(0.75, 'rgba(16, 185, 129, 0.25)');
  halo.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, 148, 0, Math.PI * 2);
  ctx.fill();

  // Sleek outer luminous ring framing the official logo
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 114, 0, Math.PI * 2);
  ctx.stroke();

  if (logoImg && logoImg.complete && logoImg.naturalWidth > 0) {
    ctx.drawImage(logoImg, cx - logoSize / 2, cy - logoSize / 2, logoSize, logoSize);
  }
  ctx.restore();
}

function drawPlaceholderGlow(ctx, size, id) {
  const cx = size / 2;
  const cy = size * 0.56;
  const pal = CREST_PALETTE[id] || { glow: '#38bdf8' };
  const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, size * 0.34);
  g.addColorStop(0, pal.glow + '66');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

export function createBuildingTexture(id, onReady) {
  const isCenter = id === 'center';
  const size = isCenter ? 640 : 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  drawPlaceholderGlow(ctx, size, id);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  const img = new Image();
  img.crossOrigin = 'anonymous';

  if (isCenter) {
    const logoImg = new Image();
    logoImg.crossOrigin = 'anonymous';
    let bReady = false;
    let lReady = false;
    const renderCenter = () => {
      if (!bReady || !lReady) return;
      ctx.clearRect(0, 0, size, size);
      // Crop just below the small baked-in top mark (sy=136 keeps roof dragon finials intact)
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 136, 640, 504, 48, 206, 544, 428);
      }
      drawCenterLogoCrown(ctx, logoImg, 320, 126);
      tex.needsUpdate = true;
      if (typeof onReady === 'function') onReady();
    };
    img.onload = () => { bReady = true; renderCenter(); };
    img.onerror = () => { bReady = true; renderCenter(); };
    logoImg.onload = () => { lReady = true; renderCenter(); };
    logoImg.onerror = () => { lReady = true; renderCenter(); };
    img.src = `./assets/buildings/center.png?v=25`;
    logoImg.src = `./assets/vifusoft-logo.png?v=25`;
  } else {
    img.onload = () => {
      ctx.clearRect(0, 0, size, size);
      // Draw building neatly in lower portion leaving ample headroom for large 1/2-size rooftop icon
      const drawW = size * 0.78;
      const drawH = size * 0.78;
      const dx = (size - drawW) / 2;
      const dy = size - drawH + 2;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      drawDepartmentCrest(ctx, id, size / 2, 82);
      tex.needsUpdate = true;
      if (typeof onReady === 'function') onReady();
    };
    img.onerror = () => {
      if (typeof onReady === 'function') onReady();
    };
    img.src = `./assets/buildings/${id}.png?v=25`;
  }

  return tex;
}
