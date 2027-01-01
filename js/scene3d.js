/**
 * VIFUSOFT 3D Operational Hub — Cosmic Galaxy Space & Floating Architecture Engine
 * - VIFUSOFT logo-palette cosmic galaxy sky dome (Deep Navy, Royal Blue, Sky Cyan, Emerald Teal)
 * - Luminous spectral aurora / prismatic nebula ribbons + twinkling multi-tinted starfield
 * - 3 procedural 3D background planets (Ringed Cyan-Royal Gas Giant, Emerald Moon, Sapphire Orb)
 * - Double concentric tech-orbital cyan & emerald rings + spirit energy currents + compact comets
 * - Background-only low-power mode hides all buildings/rings/comets behind Login, Kanban & Modals
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PILLARS } from './config.js?v=24';
import { createBuildingTexture } from './buildings.js?v=24';

const PILLAR_R = 14.8;
const BUILD_SIZE = 5.5;
const CENTER_SIZE = 11.4;
const GROUND_FRAC = 0.16;
const DEFAULT_CAMERA_POS = new THREE.Vector3(8.5, 16.8, 40.5);
const DEFAULT_TARGET = new THREE.Vector3(-1.0, 1.5, 0);

function createGlowTexture(inner, mid, outer = 'rgba(0,0,0,0)') {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.38, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetTexture(stops, bandAlpha = 0.24) {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal atmospheric cloud bands
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * h;
    const bh = 3 + ((i * 7) % 8);
    ctx.fillStyle = i % 2 === 0
      ? `rgba(224, 247, 255, ${bandAlpha * 0.65})`
      : `rgba(8, 28, 56, ${bandAlpha * 0.7})`;
    ctx.fillRect(0, y, w, bh);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetRingTexture() {
  const w = 256;
  const h = 32;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, 'rgba(56, 189, 248, 0.0)');
  g.addColorStop(0.18, 'rgba(56, 189, 248, 0.52)');
  g.addColorStop(0.38, 'rgba(16, 185, 129, 0.42)');
  g.addColorStop(0.54, 'rgba(224, 247, 255, 0.68)');
  g.addColorStop(0.72, 'rgba(29, 78, 216, 0.36)');
  g.addColorStop(0.88, 'rgba(45, 212, 191, 0.25)');
  g.addColorStop(1.0, 'rgba(45, 212, 191, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNebulaWispTexture(inner, mid) {
  const w = 256;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const puffs = [
    [68, 72, 46],
    [122, 54, 56],
    [172, 66, 48],
    [206, 80, 36],
    [114, 86, 40],
  ];
  for (const [x, y, r] of puffs) {
    const g = ctx.createRadialGradient(x, y - 6, 4, x, y, r);
    g.addColorStop(0, inner);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createOrbitalRingTexture(variant = 'inner') {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  const cx = s / 2;
  const cy = s / 2;

  ctx.clearRect(0, 0, s, s);
  const isInner = variant === 'inner';

  // Soft wide luminous orbital band
  ctx.strokeStyle = isInner ? 'rgba(56, 189, 248, 0.16)' : 'rgba(16, 185, 129, 0.14)';
  ctx.lineWidth = isInner ? 28 : 22;
  ctx.beginPath();
  ctx.arc(cx, cy, 210, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp double telemetry borders
  ctx.strokeStyle = isInner ? 'rgba(56, 189, 248, 0.88)' : 'rgba(52, 211, 153, 0.78)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = isInner ? 'rgba(45, 212, 191, 0.75)' : 'rgba(96, 165, 250, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 196, 0, Math.PI * 2);
  ctx.stroke();

  // Directional segmented orbital arcs
  ctx.strokeStyle = isInner ? 'rgba(224, 247, 255, 0.72)' : 'rgba(56, 189, 248, 0.65)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const start = (i / 6) * Math.PI * 2 + 0.18;
    const end = start + 0.65;
    ctx.beginPath();
    ctx.arc(cx, cy, 236, start, end);
    ctx.stroke();
  }

  // Clean geometric telemetry ticks
  const count = isInner ? 48 : 60;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const major = i % (isInner ? 4 : 5) === 0;
    ctx.strokeStyle = major ? 'rgba(186, 230, 253, 0.92)' : 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = major ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (major ? 198 : 204), cy + Math.sin(a) * (major ? 198 : 204));
    ctx.lineTo(cx + Math.cos(a) * (major ? 222 : 216), cy + Math.sin(a) * (major ? 222 : 216));
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/** Compact shooting-star comet = bright head + short fading tail */
class Comet {
  constructor(parent, color, n, headSize, tailSize, tex) {
    this.n = n;
    this.headSize = headSize;
    this.tailSize = tailSize;
    this.sprites = [];
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map: tex,
        color: i === 0 ? 0xffffff : color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.frustumCulled = false;
      parent.add(s);
      this.sprites.push(s);
    }
  }

  update(points, alpha) {
    for (let i = 0; i < this.n; i++) {
      const s = this.sprites[i];
      const p = points[i];
      if (!p || alpha <= 0.001) {
        s.visible = false;
        continue;
      }
      const f = 1 - i / this.n;
      s.visible = true;
      s.position.copy(p);
      s.material.opacity = alpha * Math.pow(f, 1.35);
      const size = i === 0 ? this.headSize : this.tailSize * (0.28 + 0.72 * f);
      s.scale.set(size, size, 1);
    }
  }
}

function createHqCylinderTexture(theme = 'light') {
  const isLight = theme === 'light';
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);

  // Subtle translucent glass band gradient (very clear interior so HQ + logo shine inside)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  if (isLight) {
    bg.addColorStop(0.0, 'rgba(2, 132, 199, 0.22)');
    bg.addColorStop(0.16, 'rgba(56, 189, 248, 0.08)');
    bg.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
    bg.addColorStop(0.84, 'rgba(16, 185, 129, 0.08)');
    bg.addColorStop(1.0, 'rgba(2, 132, 199, 0.24)');
  } else {
    bg.addColorStop(0.0, 'rgba(56, 189, 248, 0.26)');
    bg.addColorStop(0.16, 'rgba(14, 165, 233, 0.07)');
    bg.addColorStop(0.5, 'rgba(8, 28, 56, 0.02)');
    bg.addColorStop(0.84, 'rgba(52, 211, 153, 0.08)');
    bg.addColorStop(1.0, 'rgba(56, 189, 248, 0.28)');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Delicate vertical glass sheen lines
  ctx.strokeStyle = isLight ? 'rgba(255, 255, 255, 0.22)' : 'rgba(125, 211, 252, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const x = (i / 16) * w;
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, h - 14);
    ctx.stroke();
  }

  // Luminous top & bottom rims
  const rimTop = ctx.createLinearGradient(0, 0, w, 0);
  rimTop.addColorStop(0.0, isLight ? '#0284c7' : '#38bdf8');
  rimTop.addColorStop(0.5, isLight ? '#059669' : '#34d399');
  rimTop.addColorStop(1.0, isLight ? '#0284c7' : '#38bdf8');
  ctx.fillStyle = rimTop;
  ctx.fillRect(0, 6, w, 6);
  ctx.fillRect(0, h - 12, w, 6);

  // Subtle dashed inner collar lines
  ctx.save();
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.45)' : 'rgba(186, 230, 253, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.lineTo(w, 28);
  ctx.moveTo(0, h - 28);
  ctx.lineTo(w, h - 28);
  ctx.stroke();
  ctx.restore();

  // Curved title wrapped twice (180° apart) NEAR THE TOP EDGE of the cylinder
  ctx.save();
  ctx.font = "700 25px 'Be Vietnam Pro', system-ui, sans-serif";
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = 'TRUNG TÂM ĐIỀU HÀNH VIFUSOFT';
  const textY = 86;
  for (const cx of [256, 768]) {
    ctx.shadowColor = isLight ? 'rgba(8, 28, 56, 0.72)' : 'rgba(56, 189, 248, 0.9)';
    ctx.shadowBlur = isLight ? 8 : 12;
    ctx.lineWidth = 5;
    ctx.strokeStyle = isLight ? 'rgba(8, 28, 56, 0.88)' : 'rgba(4, 18, 42, 0.94)';
    ctx.strokeText(label, cx, textY);
    ctx.fillStyle = isLight ? '#ffffff' : '#e0f7ff';
    ctx.fillText(label, cx, textY);
    ctx.shadowBlur = 0;

    // Tiny emerald separator dot between the two wraps
    ctx.fillStyle = isLight ? '#10b981' : '#34d399';
    ctx.beginPath();
    ctx.arc((cx + 256) % w, textY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function drawNgocLuChimLac(ctx, scale, pal) {
  /**
   * Authentic Ngọc Lũ Đông Sơn Chim Lạc Hồng motif flying counter-clockwise (head facing left).
   * Features: slender upturned beak, circular Đông Sơn eye boss, double swept-back head crest plumes,
   * arched S-neck, spiral-engraved body, two spread multi-feathered wings (5 distinct flight feathers),
   * graceful forked tail plumes, and trailing slender legs.
   */
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Helper to draw both dark engraved relief shadow and bright raised bronze stroke
  const fillAndEngrave = (pathFn, fillCol) => {
    ctx.beginPath();
    pathFn();
    ctx.fillStyle = fillCol;
    ctx.fill();
    ctx.strokeStyle = pal.engrave;
    ctx.lineWidth = 1.65;
    ctx.stroke();
  };

  // Trailing slender legs extending horizontally behind the body
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(6, 5.5); ctx.lineTo(21, 9.5); ctx.lineTo(28, 8.2);
  ctx.moveTo(21, 9.5); ctx.lineTo(27.5, 11.4);
  ctx.moveTo(5, 7.2); ctx.lineTo(18.5, 12.6); ctx.lineTo(25.2, 12.2);
  ctx.moveTo(18.5, 12.6); ctx.lineTo(24.0, 14.8);
  ctx.stroke();
  ctx.strokeStyle = pal.goldHi;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  // Rear / Lower outstretched wing (5 distinct carved flight feathers)
  fillAndEngrave(() => {
    ctx.moveTo(-6, 3.5);
    ctx.bezierCurveTo(-1, 11, 5, 15.5, 11, 19.5);
    ctx.lineTo(7.5, 13.8);
    ctx.lineTo(14.5, 17.5);
    ctx.lineTo(10.2, 11.2);
    ctx.lineTo(17.2, 14.4);
    ctx.lineTo(12.2, 8.6);
    ctx.lineTo(18.8, 10.6);
    ctx.lineTo(12.8, 5.6);
    ctx.lineTo(4.5, 2.5);
    ctx.closePath();
  }, pal.bronzeMid);

  // Upper main wing sweeping high with 5 distinct carved feathers
  fillAndEngrave(() => {
    ctx.moveTo(-7, -2.5);
    ctx.bezierCurveTo(-5, -11, 1, -18.5, 10, -23.5);
    ctx.lineTo(6.5, -16.8);
    ctx.lineTo(14.8, -21.2);
    ctx.lineTo(10.0, -14.0);
    ctx.lineTo(18.2, -17.5);
    ctx.lineTo(12.8, -10.8);
    ctx.lineTo(20.6, -13.0);
    ctx.lineTo(14.0, -7.2);
    ctx.lineTo(21.4, -7.8);
    ctx.bezierCurveTo(13, -4.5, 5, -2.2, -2, -1.5);
    ctx.closePath();
  }, pal.goldHi);

  // Fine engraved feather ribs on upper wing
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(-2, -4.5); ctx.lineTo(9, -18);
  ctx.moveTo(1, -4.0); ctx.lineTo(13, -15.5);
  ctx.moveTo(4, -3.5); ctx.lineTo(16, -12.2);
  ctx.moveTo(7, -3.0); ctx.lineTo(18, -8.8);
  ctx.stroke();

  // Long graceful forked Đông Sơn tail plumes
  fillAndEngrave(() => {
    ctx.moveTo(11, -1.8);
    ctx.bezierCurveTo(21, -5.5, 31, -7.2, 41, -10.5);
    ctx.bezierCurveTo(33, -4.2, 26, -2.0, 22, -0.2);
    ctx.lineTo(38, -2.2);
    ctx.bezierCurveTo(31, 0.8, 25, 1.8, 21, 2.2);
    ctx.lineTo(36, 4.8);
    ctx.bezierCurveTo(26, 4.2, 18, 3.6, 10, 3.2);
    ctx.closePath();
  }, pal.goldMain);

  // Elegant S-curved neck, elongated body, head, upturned long beak & double crest plumes
  fillAndEngrave(() => {
    // Tip of long slender upturned beak
    ctx.moveTo(-46, -5.5);
    // Upper beak curve to forehead
    ctx.bezierCurveTo(-34, -5.0, -25, -4.5, -20.5, -8.0);
    // Head dome -> double swept-back Ngọc Lũ crest plumes
    ctx.bezierCurveTo(-18.5, -10.8, -15.5, -11.5, -13.5, -10.2);
    ctx.bezierCurveTo(-9.0, -14.2, -2.5, -15.8, 4.2, -16.8);
    ctx.bezierCurveTo(-1.0, -12.8, -5.5, -11.4, -9.5, -9.8);
    ctx.bezierCurveTo(-5.8, -10.6, -2.2, -10.6, 0.5, -9.8);
    ctx.bezierCurveTo(-4.0, -8.0, -8.5, -6.8, -11.5, -5.0);
    // Arched neck & sleek streamlined torso
    ctx.bezierCurveTo(-8.0, -3.5, -3.0, -2.5, 3.5, -2.8);
    ctx.bezierCurveTo(9.0, -3.0, 12.5, -2.0, 14.5, 0.4);
    ctx.bezierCurveTo(12.2, 3.4, 7.2, 5.2, 1.2, 5.4);
    ctx.bezierCurveTo(-5.5, 5.5, -11.5, 3.6, -15.2, 0.2);
    ctx.bezierCurveTo(-18.0, -2.2, -20.5, -3.2, -24.0, -2.2);
    // Lower beak taper back to tip
    ctx.bezierCurveTo(-31.5, -2.4, -38.5, -3.4, -46, -5.5);
    ctx.closePath();
  }, pal.goldHi);

  // Authentic Đông Sơn circular boss eye
  ctx.beginPath();
  ctx.arc(-18.2, -6.4, 2.25, 0, Math.PI * 2);
  ctx.fillStyle = pal.engrave;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-18.2, -6.4, 1.1, 0, Math.PI * 2);
  ctx.fillStyle = pal.specular;
  ctx.fill();

  // Traditional Đông Sơn concentric dot-circle & chevron engraving along torso
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.arc(0.8, 1.2, 2.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0.8, 1.2, 1.0, 0, Math.PI * 2);
  ctx.fillStyle = pal.engrave;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-7.2, -0.8); ctx.lineTo(-4.8, 1.4); ctx.lineTo(-7.2, 3.2);
  ctx.moveTo(6.5, -0.6); ctx.lineTo(8.8, 1.2); ctx.lineTo(6.5, 3.0);
  ctx.stroke();

  // Delicate beak ridge line
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-43, -5.0);
  ctx.lineTo(-22.5, -4.4);
  ctx.stroke();

  ctx.restore();
}

function drawDongSonRosette(ctx, scale, pal) {
  // Traditional Đông Sơn diamond + 8-ray sunburst filigree between Chim Lạc birds
  ctx.save();
  ctx.scale(scale, scale);

  // Concentric boss
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fillStyle = pal.bronzeMid;
  ctx.fill();
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // 8-point Dong Son star
  ctx.beginPath();
  for (let k = 0; k < 16; k++) {
    const r = k % 2 === 0 ? 11.2 : 4.2;
    const a = (k / 16) * Math.PI * 2;
    if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = pal.goldHi;
  ctx.fill();
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // Center bright stud
  ctx.beginPath();
  ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = pal.cyan;
  ctx.fill();
  ctx.restore();
}

function createDongSonRingTexture(theme = 'light', maxAniso = 4) {
  const isLight = theme === 'light';
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  // Internal Đông Sơn drawing geometry uses a 2048×2048 virtual grid; scale cleanly to 1024×1024 (75% less VRAM)
  const scale = s / 2048;
  ctx.scale(scale, scale);
  const cx = 1024;
  const cy = 1024;

  const pal = isLight
    ? {
        bronzeDeep: '#6c3807',
        bronzeMid: '#b56e17',
        goldMain: '#d99326',
        goldHi: '#f4c65d',
        specular: '#fff7d6',
        engrave: '#472104',
        cyan: '#0284c7',
      }
    : {
        bronzeDeep: '#3d1c04',
        bronzeMid: '#9a5b0c',
        goldMain: '#e39e1f',
        goldHi: '#fde047',
        specular: '#ffffff',
        engrave: '#2b1202',
        cyan: '#38bdf8',
      };

  // --- Embossed metallic antique bronze-gold circular plate band ---
  const ringR = 824;
  const ringW = 264; // covers r = 692 .. 956
  const plateGrad = ctx.createRadialGradient(cx, cy, ringR - ringW / 2, cx, cy, ringR + ringW / 2);
  if (isLight) {
    plateGrad.addColorStop(0.0, 'rgba(108, 56, 7, 0.78)');
    plateGrad.addColorStop(0.14, 'rgba(217, 147, 38, 0.56)');
    plateGrad.addColorStop(0.45, 'rgba(244, 198, 93, 0.42)');
    plateGrad.addColorStop(0.55, 'rgba(255, 247, 214, 0.54)');
    plateGrad.addColorStop(0.86, 'rgba(181, 110, 23, 0.58)');
    plateGrad.addColorStop(1.0, 'rgba(71, 33, 4, 0.86)');
  } else {
    plateGrad.addColorStop(0.0, 'rgba(61, 28, 4, 0.82)');
    plateGrad.addColorStop(0.18, 'rgba(154, 91, 12, 0.52)');
    plateGrad.addColorStop(0.5, 'rgba(227, 158, 31, 0.32)');
    plateGrad.addColorStop(0.82, 'rgba(253, 224, 71, 0.45)');
    plateGrad.addColorStop(1.0, 'rgba(43, 18, 2, 0.88)');
  }
  ctx.strokeStyle = plateGrad;
  ctx.lineWidth = ringW;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // Helper for crisp concentric relief grooves (dark shadow + gold highlight)
  const drawGrooveRing = (r, lw, col) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  };

  // Concentric bronze divider ribs separating the 5 authentic Ngọc Lũ bands
  const ribs = [692, 698, 720, 744, 774, 780, 874, 880, 910, 934, 948, 954];
  ribs.forEach((r, idx) => {
    drawGrooveRing(r, idx === 0 || idx === ribs.length - 1 ? 4.5 : 2.6, pal.engrave);
    drawGrooveRing(r + 1.8, 1.5, pal.goldHi);
  });

  // --- BAND A (Inner Comb-Teeth `Vạch ngắn song song` + Sawtooth `Răng cưa`) ---
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 699, cy + Math.sin(a) * 699);
    ctx.lineTo(cx + Math.cos(a) * 719, cy + Math.sin(a) * 719);
    ctx.stroke();
  }
  for (let i = 0; i < 72; i++) {
    const a0 = (i / 72) * Math.PI * 2;
    const a1 = ((i + 0.5) / 72) * Math.PI * 2;
    const a2 = ((i + 1) / 72) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 721, cy + Math.sin(a0) * 721);
    ctx.lineTo(cx + Math.cos(a1) * 743, cy + Math.sin(a1) * 743);
    ctx.lineTo(cx + Math.cos(a2) * 721, cy + Math.sin(a2) * 721);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? pal.goldHi : pal.goldMain;
    ctx.fill();
    ctx.strokeStyle = pal.engrave;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Raised tiny pearl dot inside each sawtooth peak
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a1) * 729, cy + Math.sin(a1) * 729, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = pal.engrave;
    ctx.fill();
  }

  // --- BAND B & D (Tangent Concentric Circles `Vòng tròn đồng tâm tiếp tuyến`) ---
  const drawTangentBand = (rMid, count) => {
    const step = (Math.PI * 2) / count;
    for (let i = 0; i < count; i++) {
      const a = i * step;
      const x = cx + Math.cos(a) * rMid;
      const y = cy + Math.sin(a) * rMid;
      // Tangent S-connector line to next boss
      const aNext = (i + 1) * step;
      ctx.strokeStyle = pal.engrave;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a + 0.015) * (rMid - 9), cy + Math.sin(a + 0.015) * (rMid - 9));
      ctx.lineTo(cx + Math.cos(aNext - 0.015) * (rMid + 9), cy + Math.sin(aNext - 0.015) * (rMid + 9));
      ctx.stroke();
      ctx.strokeStyle = pal.goldHi;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Double concentric embossed boss circles
      ctx.beginPath();
      ctx.arc(x, y, 10.6, 0, Math.PI * 2);
      ctx.fillStyle = pal.goldMain;
      ctx.fill();
      ctx.strokeStyle = pal.engrave;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 6.2, 0, Math.PI * 2);
      ctx.strokeStyle = pal.engrave;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = pal.specular;
      ctx.fill();
    }
  };
  drawTangentBand(759, 44);
  drawTangentBand(895, 52);

  // --- BAND C (Grand Central Frieze: 14 Authentic Ngọc Lũ Chim Lạc Hồng) ---
  const birds = 14;
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(71, 33, 4, 0.35)' : 'rgba(253, 224, 71, 0.48)';
  ctx.shadowBlur = isLight ? 6 : 12;
  for (let i = 0; i < birds; i++) {
    const a = (i / birds) * Math.PI * 2;
    const bx = cx + Math.cos(a) * 826;
    const by = cy + Math.sin(a) * 826;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(a + Math.PI / 2);
    drawNgocLuChimLac(ctx, 1.92, pal);
    ctx.restore();

    // Alternating Đông Sơn diamond star rosette between birds
    const ra = a + Math.PI / birds;
    const rx = cx + Math.cos(ra) * 826;
    const ry = cy + Math.sin(ra) * 826;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(ra);
    drawDongSonRosette(ctx, 1.25, pal);
    ctx.restore();
  }
  ctx.restore();

  // --- BAND D outer sawtooth & fine comb-teeth ---
  for (let i = 0; i < 96; i++) {
    const a0 = (i / 96) * Math.PI * 2;
    const a1 = ((i + 0.5) / 96) * Math.PI * 2;
    const a2 = ((i + 1) / 96) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 933, cy + Math.sin(a0) * 933);
    ctx.lineTo(cx + Math.cos(a1) * 911, cy + Math.sin(a1) * 911);
    ctx.lineTo(cx + Math.cos(a2) * 933, cy + Math.sin(a2) * 933);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? pal.goldHi : pal.goldMain;
    ctx.fill();
    ctx.strokeStyle = pal.engrave;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.strokeStyle = pal.engrave;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 220; i++) {
    const a = (i / 220) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 935, cy + Math.sin(a) * 935);
    ctx.lineTo(cx + Math.cos(a) * 948, cy + Math.sin(a) * 948);
    ctx.stroke();
  }

  // Subtle gilded outer glow border
  drawGrooveRing(958, 3.5, isLight ? 'rgba(245, 158, 11, 0.72)' : 'rgba(253, 224, 71, 0.85)');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(4, maxAniso || 4);
  return tex;
}

function createDongSonSheenTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, s, s);
  const cx = s / 2;
  const cy = s / 2;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const grad = ctx.createRadialGradient(cx, cy, 175, cx, cy, 240);
    grad.addColorStop(0, 'rgba(255, 250, 220, 0)');
    grad.addColorStop(0.5, 'rgba(255, 245, 190, 0.42)');
    grad.addColorStop(1, 'rgba(255, 250, 220, 0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 60;
    ctx.beginPath();
    ctx.arc(cx, cy, 206, a, a + 0.55);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class OperationalHubScene {
  constructor(container, { theme = 'light', onSelectPillar, onSelectHq, onHoverPillar, onUpdateBadges } = {}) {
    this.container = container;
    this.theme = theme;
    this.onSelectPillar = onSelectPillar || (() => {});
    this.onSelectHq = onSelectHq || (() => {});
    this.onHoverPillar = onHoverPillar || (() => {});
    this.onUpdateBadges = onUpdateBadges || (() => {});

    this.paused = false;
    this.backgroundOnly = false;
    this.autoRotate = false;
    this.rotateSpeed = 0.6;
    this.isLoggedIn = false;
    this.hoveredPillarId = null;
    this.selectedPillarId = null;
    this.disposed = false;

    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.rafId = null;

    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2(-10, -10);
    this.pointerDownPos = { x: 0, y: 0 };
    this.cameraTween = null;
    this.pillarNodes = [];
    this.interactiveMeshes = [];
    this.pathComets = [];
    this.streamLines = [];
    this.skyComets = [];
    this.nebulaWisps = [];
    this.stardustOrbs = [];
    this.planets = [];
    this.planetHalos = [];
    this.dongSonSparkles = [];
    this.projVec = new THREE.Vector3();
    this.hqProjVec = new THREE.Vector3();

    this._initRenderer();
    this._initScene();
    this._initSkyDome();
    this._initPlanets();
    this._initLights();
    this._initWorldGroup();
    this._initOrbitalRings();
    this._initAtmosphere();
    this._initHQ();
    this._initPillars();
    this._initTransmission();
    this._bindEvents();
    this.setTheme(this.theme);
    this._startLoop();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, window.innerWidth <= 768 ? 1.25 : 1.5));
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x061933, 0.0052);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const framing = this._getResponsiveFraming(w, h);
    this.camera = new THREE.PerspectiveCamera(framing.fov, w / h, 0.2, 460);
    this.camera.position.copy(framing.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(framing.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enablePan = false;
    this.controls.minDistance = 12;
    this.controls.maxDistance = framing.maxDistance;
    this.controls.minPolarAngle = Math.PI * 0.14;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.autoRotate = this.autoRotate;
    this.controls.autoRotateSpeed = this.rotateSpeed;
    this.controls.update();
    this.controls.addEventListener('start', () => {
      this.cameraTween = null;
    });
  }

  /* ---------------- VIFUSOFT LOGO-PALETTE GALAXY + SPECTRUM ---------------- */
  _initSkyDome() {
    this.skyUniforms = {
      uTime: { value: 0 },
      uBase: { value: new THREE.Color(0x030b1d) },
      uNavy: { value: new THREE.Color(0x0d3360) },
      uRoyal: { value: new THREE.Color(0x1d4ed8) },
      uCyan: { value: new THREE.Color(0x0ea5e9) },
      uEmerald: { value: new THREE.Color(0x10b981) },
      uBrightness: { value: 1.0 },
      uLightMode: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uBase;
        uniform vec3 uNavy;
        uniform vec3 uRoyal;
        uniform vec3 uCyan;
        uniform vec3 uEmerald;
        uniform float uBrightness;
        uniform float uLightMode;
        varying vec3 vWorldPos;

        float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
        float noise(vec3 x){
          vec3 i = floor(x); vec3 f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),
                         mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                         mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
        }
        float fbm(vec3 p){
          float v = 0.0; float a = 0.5;
          for (int i = 0; i < 3; i++) { v += a*noise(p); p *= 2.04; a *= 0.5; }
          return v;
        }

        void main() {
          vec3 d = normalize(vWorldPos);
          vec3 rd = d;
          float c = cos(uTime * 0.004); float s = sin(uTime * 0.004);
          rd.xz = mat2(c, -s, s, c) * rd.xz;

          // Sky base gradient (Deep navy in Dark Mode, radiant cerulean -> pearl white in Light Mode)
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uNavy, uBase, smoothstep(0.14, 0.88, h));

          // Tilted Milky Way galaxy band in Royal Blue -> Sky Cyan -> Emerald Teal
          float b = dot(rd, normalize(vec3(0.32, 0.86, 0.34)));
          float band = exp(-b * b * 6.5);
          float core = exp(-b * b * 24.0);
          float n1 = fbm(rd * 3.1 + vec3(1.2, 0.4, 2.0));
          float n2 = fbm(rd * 6.2 + n1 * 1.4);

          // Soft shimmering prismatic spectrum ribbons
          float wave = sin(rd.x * 5.2 + rd.z * 3.4 + n1 * 2.6 + uTime * 0.14);
          float specMask = exp(-pow(rd.y - 0.12 - 0.18 * wave, 2.0) * 16.0) * (0.45 + 0.55 * n2);
          float p = clamp(wave * 0.5 + 0.5, 0.0, 1.0);
          vec3 specCol = mix(uRoyal, uCyan, smoothstep(0.0, 0.45, p));
          specCol = mix(specCol, uEmerald, smoothstep(0.45, 0.85, p));
          specCol = mix(specCol, vec3(0.75, 0.97, 1.0), smoothstep(0.82, 1.0, p));
          float neb = smoothstep(0.46, 0.84, fbm(rd * 2.4 + vec3(5.0, 1.2, 3.3)));

          if (uLightMode > 0.5) {
            // Radiant Daylight Spectrum Galaxy (Bright Sky + Vivid Prism Aurora + Pearlescent Clouds)
            vec3 brightBand = mix(vec3(0.18, 0.56, 0.98), vec3(0.06, 0.78, 0.84), smoothstep(0.2, 0.8, n1));
            col = mix(col, brightBand, band * (0.16 + 0.24 * n2));
            col = mix(col, vec3(0.95, 0.99, 1.0), core * (0.35 + 0.25 * n2));
            col = mix(col, specCol * 1.08, specMask * 0.36);
            col = mix(col, vec3(0.97, 0.995, 1.0), neb * 0.34);
            // Warm sunlit radiant zenith halo
            float sunDir = max(0.0, dot(d, normalize(vec3(-0.45, 0.62, -0.64))));
            col += vec3(1.0, 0.97, 0.88) * pow(sunDir, 6.0) * 0.42;
            col += vec3(0.92, 0.98, 1.0) * pow(sunDir, 2.0) * 0.22;
          } else {
            col += mix(uRoyal, uCyan, smoothstep(0.25, 0.78, n1)) * band * (0.35 + 0.75 * n2) * uBrightness;
            col += mix(uCyan, uEmerald, smoothstep(0.3, 0.75, n2)) * core * 0.52 * uBrightness;
            col += specCol * specMask * 0.46 * uBrightness;
            col += mix(uEmerald, uRoyal, n1) * neb * 0.24 * uBrightness;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(200, 28, 18), skyMat);
    this.scene.add(this.skyDome);

    // Multi-tinted twinkling starfield (white, cyan, emerald)
    const starCount = 460;
    const pos = new Float32Array(starCount * 3);
    const phase = new Float32Array(starCount);
    const size = new Float32Array(starCount);
    const tint = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 135 + Math.random() * 48;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      phase[i] = Math.random() * Math.PI * 2;
      size[i] = 1.4 + Math.pow(Math.random(), 2.8) * 3.4;
      const k = Math.random();
      if (k < 0.35) {
        // Sky cyan star
        tint[i * 3] = 0.56; tint[i * 3 + 1] = 0.88; tint[i * 3 + 2] = 1.0;
      } else if (k < 0.58) {
        // Emerald aqua star
        tint[i * 3] = 0.55; tint[i * 3 + 1] = 0.96; tint[i * 3 + 2] = 0.82;
      } else {
        // Crisp ice-white star
        tint[i * 3] = 0.94; tint[i * 3 + 1] = 0.98; tint[i * 3 + 2] = 1.0;
      }
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    sg.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    this.starUniforms = { uTime: { value: 0 }, uAlpha: { value: 1.0 } };
    this.stars = new THREE.Points(
      sg,
      new THREE.ShaderMaterial({
        uniforms: this.starUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float aPhase; attribute float aSize; attribute vec3 aTint;
          uniform float uTime; varying float vA; varying vec3 vT;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * (1.0 + 0.32 * sin(uTime * 1.8 + aPhase));
            vA = 0.45 + 0.55 * sin(uTime * 1.5 + aPhase * 1.7);
            vT = aTint;
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform float uAlpha; varying float vA; varying vec3 vT;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            gl_FragColor = vec4(vT, smoothstep(0.5, 0.0, d) * vA * uAlpha);
          }
        `,
      })
    );
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);

    // Compact sky shooting stars (2)
    this.cometTex = createGlowTexture(
      'rgba(255,255,255,1)',
      'rgba(56,189,248,0.55)',
      'rgba(16,185,129,0)'
    );
    for (let i = 0; i < 2; i++) {
      const c = new Comet(this.scene, 0x38bdf8, 10, 2.2, 1.4, this.cometTex);
      this.skyComets.push({
        comet: c,
        active: false,
        life: 0,
        duration: 1.05,
        timer: 3.2 + i * 4.4,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(),
        speed: 64,
        pts: Array.from({ length: 10 }, () => new THREE.Vector3()),
      });
    }
  }

  /* ---------------- 3D COSMIC PLANETS (VIFUSOFT PALETTE) ---------------- */
  _initPlanets() {
    this.planetGroup = new THREE.Group();
    this.scene.add(this.planetGroup);

    // 1. Ringed Cyan-Royal Gas Giant (upper-left / far)
    const p1Group = new THREE.Group();
    p1Group.position.set(-34, 21, -78);
    const p1Mesh = new THREE.Mesh(
      new THREE.SphereGeometry(8.2, 28, 20),
      new THREE.MeshBasicMaterial({
        map: createPlanetTexture([
          [0.0, '#082f49'],
          [0.24, '#1d4ed8'],
          [0.48, '#0284c7'],
          [0.72, '#0d9488'],
          [1.0, '#081c38'],
        ]),
      })
    );
    p1Group.add(p1Mesh);

    const p1RingGeo = new THREE.RingGeometry(10.8, 17.6, 56);
    // Remap ring UVs radially from inner to outer edge
    const posAttr = p1RingGeo.attributes.position;
    const uvAttr = p1RingGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const rad = Math.hypot(x, y);
      uvAttr.setXY(i, (rad - 10.8) / (17.6 - 10.8), 0.5);
    }
    const p1Ring = new THREE.Mesh(
      p1RingGeo,
      new THREE.MeshBasicMaterial({
        map: createPlanetRingTexture(),
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    p1Ring.rotation.x = Math.PI * 0.42;
    p1Ring.rotation.y = Math.PI * 0.14;
    p1Group.add(p1Ring);

    const p1Halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture('rgba(56,189,248,0.45)', 'rgba(13,148,136,0.18)', 'rgba(0,0,0,0)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    p1Halo.scale.set(28, 28, 1);
    p1Group.add(p1Halo);
    this.planetGroup.add(p1Group);
    this.planetHalos.push(p1Halo);
    this.planets.push({ mesh: p1Mesh, speed: 0.04 });

    // 2. Emerald-Aqua Planet (upper-right / far)
    const p2Group = new THREE.Group();
    p2Group.position.set(42, 18, -74);
    const p2Mesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.0, 24, 18),
      new THREE.MeshBasicMaterial({
        map: createPlanetTexture([
          [0.0, '#064e3b'],
          [0.32, '#10b981'],
          [0.62, '#2dd4bf'],
          [0.85, '#0284c7'],
          [1.0, '#082f49'],
        ]),
      })
    );
    p2Group.add(p2Mesh);
    const p2Halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture('rgba(52,211,153,0.48)', 'rgba(56,189,248,0.16)', 'rgba(0,0,0,0)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    p2Halo.scale.set(17, 17, 1);
    p2Group.add(p2Halo);
    this.planetGroup.add(p2Group);
    this.planetHalos.push(p2Halo);
    this.planets.push({ mesh: p2Mesh, speed: -0.06 });

    // 3. Distant Sapphire-Cyan Ice Orb (opposite side when orbiting 360°)
    const p3Group = new THREE.Group();
    p3Group.position.set(-54, 8, 42);
    const p3Mesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 20, 14),
      new THREE.MeshBasicMaterial({
        map: createPlanetTexture([
          [0.0, '#1e3a8a'],
          [0.5, '#38bdf8'],
          [1.0, '#0d3360'],
        ]),
      })
    );
    p3Group.add(p3Mesh);
    const p3Halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture('rgba(125,211,252,0.52)', 'rgba(29,78,216,0.15)', 'rgba(0,0,0,0)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    p3Halo.scale.set(12, 12, 1);
    p3Group.add(p3Halo);
    this.planetGroup.add(p3Group);
    this.planetHalos.push(p3Halo);
    this.planets.push({ mesh: p3Mesh, speed: 0.05 });
  }

  _initLights() {
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x0d3360, 1.25);
    this.scene.add(this.hemiLight);
    this.sunLight = new THREE.DirectionalLight(0xe0f2fe, 1.35);
    this.sunLight.position.set(-16, 22, 14);
    this.scene.add(this.sunLight);
  }

  _initWorldGroup() {
    this.islandGroup = new THREE.Group();
    this.scene.add(this.islandGroup);
  }

  /* ---------------- DOUBLE LUMINOUS TECH-ORBITAL RINGS ---------------- */
  _initOrbitalRings() {
    this.innerOrbitRing = new THREE.Mesh(
      new THREE.PlaneGeometry(17.2, 17.2),
      new THREE.MeshBasicMaterial({
        map: createOrbitalRingTexture('inner'),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.innerOrbitRing.rotation.x = -Math.PI / 2;
    this.innerOrbitRing.position.y = -0.35;
    this.islandGroup.add(this.innerOrbitRing);

    // Đông Sơn Bronze Drum & Chim Lạc Hồng Shimmering Ring (crisp 1024px relief, VRAM-friendly)
    const maxAniso = Math.min(4, this.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    this.dongSonTexLight = createDongSonRingTexture('light', maxAniso);
    this.dongSonTexDark = createDongSonRingTexture('dark', maxAniso);
    this.dongSonRing = new THREE.Mesh(
      new THREE.PlaneGeometry(25.2, 25.2),
      new THREE.MeshBasicMaterial({
        map: this.theme === 'light' ? this.dongSonTexLight : this.dongSonTexDark,
        transparent: true,
        opacity: 0.96,
        blending: THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.dongSonRing.rotation.x = -Math.PI / 2;
    this.dongSonRing.position.y = -0.52;
    this.islandGroup.add(this.dongSonRing);

    // Sweeping specular golden shimmer sheen rotating smoothly across the bronze relief
    this.dongSonSheen = new THREE.Mesh(
      new THREE.PlaneGeometry(25.2, 25.2),
      new THREE.MeshBasicMaterial({
        map: createDongSonSheenTexture(),
        transparent: true,
        opacity: this.theme === 'light' ? 0.52 : 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.dongSonSheen.rotation.x = -Math.PI / 2;
    this.dongSonSheen.position.y = -0.49;
    this.islandGroup.add(this.dongSonSheen);

    // 36 shimmering golden star glints orbiting along the Chim Lạc frieze
    const sparkTex = createGlowTexture('rgba(255,255,255,1)', 'rgba(253,224,71,0.78)', 'rgba(56,189,248,0)');
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const rad = 10.12 + (i % 2 === 0 ? 0.5 : -0.48);
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: sparkTex,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const sz = i % 3 === 0 ? 0.85 : 0.5;
      sp.scale.set(sz, sz, 1);
      sp.position.set(Math.cos(a) * rad, -0.36, Math.sin(a) * rad);
      sp.userData = { a, rad, phase: i * 0.61, speed: 0.026 };
      this.islandGroup.add(sp);
      this.dongSonSparkles.push(sp);
    }

    this.outerOrbitRing = new THREE.Mesh(
      new THREE.PlaneGeometry(PILLAR_R * 2.15, PILLAR_R * 2.15),
      new THREE.MeshBasicMaterial({
        map: createOrbitalRingTexture('outer'),
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.outerOrbitRing.rotation.x = -Math.PI / 2;
    this.outerOrbitRing.position.y = -0.7;
    this.islandGroup.add(this.outerOrbitRing);
  }

  /* ---------------- COSMIC NEBULA WISPS & SPECTRUM ORBS ---------------- */
  _initAtmosphere() {
    const cyanCloudTex = createNebulaWispTexture('rgba(56, 189, 248, 0.34)', 'rgba(13, 148, 136, 0.16)');
    const emeraldCloudTex = createNebulaWispTexture('rgba(52, 211, 153, 0.28)', 'rgba(29, 78, 216, 0.14)');
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.SpriteMaterial({
        map: i % 2 === 0 ? cyanCloudTex : emeraldCloudTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const r = 10 + (i / 16) * 24 + Math.random() * 5;
      const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
      const y = -4.2 + Math.random() * 2.6;
      sprite.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const sx = 12 + Math.random() * 14;
      sprite.scale.set(sx, sx * 0.46, 1);
      sprite.userData = { angle, r, speed: 0.006 + Math.random() * 0.007, baseY: y };
      this.islandGroup.add(sprite);
      this.nebulaWisps.push(sprite);
    }

    // Subtle rising cyan / emerald cosmic stardust orbs
    const orbTexs = [
      createGlowTexture('rgba(224,247,255,1)', 'rgba(56,189,248,0.55)', 'rgba(0,0,0,0)'),
      createGlowTexture('rgba(209,250,229,1)', 'rgba(16,185,129,0.55)', 'rgba(0,0,0,0)'),
    ];
    for (let i = 0; i < 16; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: orbTexs[i % 2],
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const r = 7 + Math.random() * 14;
      const y = -2 + Math.random() * 10;
      const sc = 0.42 + Math.random() * 0.44;
      sp.scale.set(sc, sc, 1);
      sp.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      sp.userData = { a, r, y, speed: 0.28 + Math.random() * 0.35, phase: Math.random() * 6.28 };
      this.islandGroup.add(sp);
      this.stardustOrbs.push(sp);
    }
  }

  _makeBuildingSprite(textureId, size) {
    const tex = createBuildingTexture(textureId, () => {
      if (!this.disposed) this.renderer.render(this.scene, this.camera);
    });
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.04,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.center.set(0.5, GROUND_FRAC);
    sprite.scale.set(size, size, 1);
    return sprite;
  }

  _initHQ() {
    const hq = this._makeBuildingSprite('center', CENTER_SIZE);
    hq.center.set(0.5, 0.16);
    hq.position.set(0, 0.45, 0);
    hq.userData = { isHq: true };
    this.islandGroup.add(hq);
    this.interactiveMeshes.push(hq);
    this.hqSprite = hq;

    // Transparent hollow glass cylinder (2× taller) surrounding HQ with top-rim curved text (FrontSide only)
    this.hqCylTexLight = createHqCylinderTexture('light');
    this.hqCylTexDark = createHqCylinderTexture('dark');
    const cylGeo = new THREE.CylinderGeometry(5.65, 5.65, 9.8, 64, 1, true);
    this.hqCylinderBack = new THREE.Mesh(
      cylGeo,
      new THREE.MeshBasicMaterial({
        color: this.theme === 'light' ? 0x38bdf8 : 0x0ea5e9,
        transparent: true,
        opacity: this.theme === 'light' ? 0.08 : 0.1,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.hqCylinderBack.position.set(0, 4.85, 0);
    this.islandGroup.add(this.hqCylinderBack);

    this.hqCylinder = new THREE.Mesh(
      cylGeo,
      new THREE.MeshBasicMaterial({
        map: this.theme === 'light' ? this.hqCylTexLight : this.hqCylTexDark,
        transparent: true,
        opacity: 0.94,
        side: THREE.FrontSide,
        depthWrite: false,
      })
    );
    this.hqCylinder.position.set(0, 4.85, 0);
    this.hqCylinder.renderOrder = 3;
    this.islandGroup.add(this.hqCylinder);

    this.hqHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture('rgba(56, 189, 248, 0.42)', 'rgba(16, 185, 129, 0.2)', 'rgba(0,0,0,0)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.hqHalo.scale.set(14.5, 14.5, 1);
    this.hqHalo.position.set(0, 4.4, -0.6);
    this.islandGroup.add(this.hqHalo);
  }

  _initPillars() {
    const total = PILLARS.length;
    PILLARS.forEach((pillar, idx) => {
      const angle = (idx / total) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * PILLAR_R;
      const z = Math.sin(angle) * PILLAR_R;

      const aura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createGlowTexture(`${pillar.colorHex}88`, `${pillar.colorHex}26`, 'rgba(0,0,0,0)'),
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      aura.scale.set(7.4, 4.2, 1);
      aura.position.set(x, -0.1, z);
      this.islandGroup.add(aura);

      const sprite = this._makeBuildingSprite(pillar.id, BUILD_SIZE);
      sprite.position.set(x, 0.2, z);
      sprite.userData = { pillarId: pillar.id };
      this.islandGroup.add(sprite);
      this.interactiveMeshes.push(sprite);

      this.pillarNodes.push({
        pillar,
        angle,
        sprite,
        aura,
        baseY: 0.2,
        hoverLift: 0,
        pos: new THREE.Vector3(x, 0, z),
      });
    });
  }

  /* ---------------- LUMINOUS DATA STREAMS + COMPACT COMETS ---------------- */
  _initTransmission() {
    const lineMat = (color) =>
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

    this.pillarNodes.forEach((node, idx) => {
      const { pos, pillar } = node;
      const start = new THREE.Vector3(0, 2.2, 0);
      const end = new THREE.Vector3(pos.x, 1.4, pos.z);
      const ctrl = new THREE.Vector3(pos.x * 0.5, 4.4, pos.z * 0.5);
      const curve = new THREE.QuadraticBezierCurve3(start, ctrl, end);
      node.curve = curve;

      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(curve.getPoints(36)),
        lineMat(pillar.colorInt)
      );
      this.streamLines.push({ line, baseColor: pillar.colorInt });
      this.islandGroup.add(line);

      [1, -1].forEach((dir, k) => {
        const comet = new Comet(this.islandGroup, pillar.colorInt, 10, 0.56, 0.36, this.cometTex);
        this.pathComets.push({
          comet,
          curve,
          dir,
          t: (idx * 0.19 + k * 0.5) % 1,
          speed: 0.22 + (idx % 3) * 0.04,
          pts: Array.from({ length: 10 }, () => new THREE.Vector3()),
          spacing: 0.016,
        });
      });
    });
  }

  setTheme(theme) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    const u = this.skyUniforms;
    const isLight = this.theme === 'light';
    u.uLightMode.value = isLight ? 1.0 : 0.0;

    if (!isLight) {
      // Deep VIFUSOFT Galaxy (Dark Mode)
      u.uBase.value.set(0x020816);
      u.uNavy.value.set(0x081c38);
      u.uRoyal.value.set(0x1d4ed8);
      u.uCyan.value.set(0x0284c7);
      u.uEmerald.value.set(0x0d9488);
      u.uBrightness.value = 0.88;
      this.starUniforms.uAlpha.value = 1.0;
      this.scene.fog.color.set(0x061933);
      this.scene.fog.density = 0.0052;

      this.innerOrbitRing.material.blending = THREE.AdditiveBlending;
      this.innerOrbitRing.material.color.set(0xffffff);
      this.innerOrbitRing.material.opacity = 0.92;
      this.innerOrbitRing.material.needsUpdate = true;

      this.outerOrbitRing.material.blending = THREE.AdditiveBlending;
      this.outerOrbitRing.material.color.set(0xffffff);
      this.outerOrbitRing.material.opacity = 0.84;
      this.outerOrbitRing.material.needsUpdate = true;

      if (this.dongSonRing) {
        this.dongSonRing.material.map = this.dongSonTexDark;
        this.dongSonRing.material.blending = THREE.NormalBlending;
        this.dongSonRing.material.opacity = 0.96;
        this.dongSonRing.material.needsUpdate = true;
      }
      if (this.dongSonSheen) {
        this.dongSonSheen.material.opacity = 0.72;
      }
      if (this.hqCylinder) {
        this.hqCylinder.material.map = this.hqCylTexDark;
        this.hqCylinder.material.opacity = 0.95;
        this.hqCylinder.material.needsUpdate = true;
      }
      if (this.hqCylinderBack) {
        this.hqCylinderBack.material.color.set(0x0ea5e9);
        this.hqCylinderBack.material.opacity = 0.1;
      }

      for (const s of this.streamLines) {
        s.line.material.blending = THREE.AdditiveBlending;
        s.line.material.color.set(s.baseColor);
        s.line.material.opacity = 0.36;
        s.line.material.needsUpdate = true;
      }
      for (const w of this.nebulaWisps) {
        w.material.blending = THREE.AdditiveBlending;
        w.material.opacity = 0.42;
        w.material.color.set(0xffffff);
        w.material.needsUpdate = true;
      }
      for (const h of this.planetHalos) {
        h.material.opacity = 0.85;
      }
      this.hqHalo.material.opacity = 0.72;
      this.hemiLight.intensity = 1.08;
      this.sunLight.intensity = 1.1;
      this.renderer.toneMappingExposure = 1.04;
    } else {
      // Truly Radiant Daylight Spectrum Galaxy (Light Mode)
      u.uBase.value.set(0x38bdf8);
      u.uNavy.value.set(0xe8f8ff);
      u.uRoyal.value.set(0x3b82f6);
      u.uCyan.value.set(0x06b6d4);
      u.uEmerald.value.set(0x10b981);
      u.uBrightness.value = 1.0;
      this.starUniforms.uAlpha.value = 0.38;
      this.scene.fog.color.set(0xcceeff);
      this.scene.fog.density = 0.0026;

      // Switch rings & streams to NormalBlending so they stay crisp & saturated on bright sky
      this.innerOrbitRing.material.blending = THREE.NormalBlending;
      this.innerOrbitRing.material.color.set(0x1d4ed8);
      this.innerOrbitRing.material.opacity = 0.78;
      this.innerOrbitRing.material.needsUpdate = true;

      this.outerOrbitRing.material.blending = THREE.NormalBlending;
      this.outerOrbitRing.material.color.set(0x0284c7);
      this.outerOrbitRing.material.opacity = 0.72;
      this.outerOrbitRing.material.needsUpdate = true;

      if (this.dongSonRing) {
        this.dongSonRing.material.map = this.dongSonTexLight;
        this.dongSonRing.material.blending = THREE.NormalBlending;
        this.dongSonRing.material.opacity = 0.96;
        this.dongSonRing.material.needsUpdate = true;
      }
      if (this.dongSonSheen) {
        this.dongSonSheen.material.opacity = 0.52;
      }
      if (this.hqCylinder) {
        this.hqCylinder.material.map = this.hqCylTexLight;
        this.hqCylinder.material.opacity = 0.94;
        this.hqCylinder.material.needsUpdate = true;
      }
      if (this.hqCylinderBack) {
        this.hqCylinderBack.material.color.set(0x38bdf8);
        this.hqCylinderBack.material.opacity = 0.08;
      }

      for (const s of this.streamLines) {
        s.line.material.blending = THREE.NormalBlending;
        s.line.material.color.set(s.baseColor);
        s.line.material.opacity = 0.68;
        s.line.material.needsUpdate = true;
      }
      for (const w of this.nebulaWisps) {
        w.material.blending = THREE.NormalBlending;
        w.material.opacity = 0.28;
        w.material.color.set(0xffffff);
        w.material.needsUpdate = true;
      }
      for (const h of this.planetHalos) {
        h.material.opacity = 0.35;
      }
      this.hqHalo.material.opacity = 0.38;
      this.hemiLight.intensity = 1.5;
      this.sunLight.intensity = 1.55;
      this.renderer.toneMappingExposure = 1.08;
    }
    if (this.paused || this.backgroundOnly) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  setBackgroundOnly(bgOnly) {
    this.backgroundOnly = Boolean(bgOnly);
    this.islandGroup.visible = !this.backgroundOnly;
    if (this.backgroundOnly) {
      for (const sc of this.skyComets) {
        sc.active = false;
        sc.comet.update([], 0);
      }
      this.paused = true;
      this._stopLoop();
      this.renderer.render(this.scene, this.camera);
    } else {
      this.paused = false;
      this.clock.getDelta();
      this.renderer.render(this.scene, this.camera);
      this._updateBadgeProjections();
      this._resumeLoop();
    }
  }

  setAutoRotate(enabled, speed = this.rotateSpeed) {
    this.autoRotate = Boolean(enabled);
    this.rotateSpeed = Number(speed) || 0.6;
    this.controls.autoRotate = this.autoRotate && this.isLoggedIn && !this.selectedPillarId;
    this.controls.autoRotateSpeed = this.rotateSpeed;
  }

  setLoggedIn(loggedIn) {
    this.isLoggedIn = Boolean(loggedIn);
    this.controls.autoRotate = this.autoRotate && this.isLoggedIn && !this.selectedPillarId;
    if (!this.isLoggedIn) {
      this.selectedPillarId = null;
      this.hoveredPillarId = null;
      this.resetCamera();
    }
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (this.paused) {
      this._stopLoop();
    } else {
      this.clock.getDelta();
      this._resumeLoop();
    }
  }

  setSelectedPillar(pillarId) {
    this.selectedPillarId = pillarId || null;
    this.controls.autoRotate = this.autoRotate && this.isLoggedIn && !this.selectedPillarId;
  }

  focusPillar(pillarId) {
    const node = this.pillarNodes.find((n) => n.pillar.id === pillarId);
    if (!node) return;
    this.setSelectedPillar(pillarId);
    const p = node.pos;
    const radial = new THREE.Vector3(p.x, 0, p.z).normalize();
    const right = new THREE.Vector3(radial.z, 0, -radial.x);
    const shift = window.innerWidth > 900 ? 2.6 : 0;
    const goalTarget = new THREE.Vector3(p.x, 2.2, p.z).addScaledVector(right, shift);
    const goalPos = new THREE.Vector3(p.x, 4.6, p.z)
      .addScaledVector(radial, 12.2)
      .addScaledVector(right, shift);
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos: goalPos,
      startTarget: this.controls.target.clone(),
      endTarget: goalTarget,
      elapsed: 0,
      duration: 0.85,
    };
  }

  _getResponsiveFraming(w = this.container.clientWidth || window.innerWidth, h = this.container.clientHeight || window.innerHeight) {
    const aspect = Math.max(0.32, w / Math.max(1, h));
    if (aspect >= 1.05) {
      return {
        fov: 44,
        pos: DEFAULT_CAMERA_POS.clone(),
        target: DEFAULT_TARGET.clone(),
        maxDistance: 60,
        isPortrait: false,
      };
    }
    // Mobile / portrait: center scene horizontally and widen framing so all 6 pillars + badges fit cleanly inside viewport width
    const fov = 50;
    const target = new THREE.Vector3(0, 0.8, 0);
    const dir = new THREE.Vector3(0.08, 0.46, 0.88).normalize();
    const halfSpan = 23.2; // encompasses PILLAR_R (14.8) + outer buildings + 2D badge pill width
    const tanHalfH = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect;
    const dist = Math.max(46, Math.min(126, halfSpan / Math.max(0.14, tanHalfH)));
    return {
      fov,
      pos: target.clone().addScaledVector(dir, dist),
      target,
      maxDistance: Math.max(60, dist * 1.45),
      isPortrait: true,
    };
  }

  resetCamera(immediate = false) {
    this.setSelectedPillar(null);
    const framing = this._getResponsiveFraming();
    if (this.camera && this.camera.fov !== framing.fov) {
      this.camera.fov = framing.fov;
      this.camera.updateProjectionMatrix();
    }
    if (this.controls) {
      this.controls.maxDistance = framing.maxDistance;
    }
    if (immediate) {
      this.cameraTween = null;
      this.camera.position.copy(framing.pos);
      this.controls.target.copy(framing.target);
      this.controls.update();
      return;
    }
    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos: framing.pos,
      startTarget: this.controls.target.clone(),
      endTarget: framing.target,
      elapsed: 0,
      duration: 0.8,
    };
  }

  _bindEvents() {
    const dom = this.renderer.domElement;
    this._domRect = dom.getBoundingClientRect();
    this._lastHoverCheck = 0;
    this._lastBgFrame = 0;

    const initW = this.container.clientWidth || window.innerWidth;
    const initH = this.container.clientHeight || window.innerHeight;
    this._lastPortrait = initW < initH;
    this._lastW = initW;
    this._onResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const framing = this._getResponsiveFraming(w, h);
      this.camera.fov = framing.fov;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, w <= 768 ? 1.25 : 1.5));
      this.renderer.setSize(w, h);
      this._domRect = dom.getBoundingClientRect();
      const nowPortrait = w < h;
      const widthChanged = Math.abs(w - (this._lastW || w)) > 24;
      if (nowPortrait !== this._lastPortrait || (nowPortrait && widthChanged)) {
        this._lastPortrait = nowPortrait;
        this._lastW = w;
        if (!this.selectedPillarId) {
          this.resetCamera(true);
        }
      } else {
        this._lastW = w;
      }
      if (this.paused || this.backgroundOnly) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    window.addEventListener('resize', this._onResize);

    this._onContextLost = (e) => {
      e.preventDefault();
      this._contextLost = true;
      this._stopLoop();
      document.getElementById('webgl-fallback')?.classList.remove('hidden');
    };
    this._onContextRestored = () => {
      this._contextLost = false;
      document.getElementById('webgl-fallback')?.classList.add('hidden');
      this.clock.getDelta();
      this._resumeLoop();
    };
    dom.addEventListener('webglcontextlost', this._onContextLost, false);
    dom.addEventListener('webglcontextrestored', this._onContextRestored, false);

    this._onPointerDown = (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      this._domRect = dom.getBoundingClientRect();
    };
    this._onPointerMove = (e) => {
      if (!this.isLoggedIn || this.paused || this.backgroundOnly) return;
      const now = performance.now();
      if (now - this._lastHoverCheck < 40) return;
      this._lastHoverCheck = now;
      const rect = this._domRect || dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._checkHover();
    };
    this._onPointerUp = (e) => {
      if (!this.isLoggedIn || this.paused || this.backgroundOnly) return;
      if (Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y) >= 6) return;
      const rect = this._domRect || dom.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
      if (hits.length > 0) {
        const ud = hits[0].object.userData || {};
        if (ud.pillarId) {
          this.focusPillar(ud.pillarId);
          this.onSelectPillar(ud.pillarId);
        } else if (ud.isHq) {
          this.resetCamera();
          this.onSelectHq();
        }
      }
    };
    this._onVisibility = () => {
      if (document.hidden) {
        this._stopLoop();
      } else {
        this.clock.getDelta();
        this._resumeLoop();
      }
    };
    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointermove', this._onPointerMove);
    dom.addEventListener('pointerup', this._onPointerUp);
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  _checkHover() {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.interactiveMeshes, false);
    const next = hits.length > 0 ? hits[0].object.userData.pillarId : null;
    if (next !== this.hoveredPillarId) {
      this.hoveredPillarId = next;
      this.container.classList.toggle('is-hovering-node', Boolean(next));
      this.onHoverPillar(next);
    }
  }

  _updateSkyComets(dt) {
    for (const sc of this.skyComets) {
      if (!sc.active) {
        sc.timer -= dt;
        if (sc.timer <= 0) {
          sc.active = true;
          sc.life = 0;
          sc.duration = 0.95 + Math.random() * 0.45;
          const th = Math.random() * Math.PI * 2;
          const el = 0.25 + Math.random() * 0.45;
          const r = 112;
          sc.start.set(
            Math.cos(th) * Math.cos(el) * r,
            Math.sin(el) * r + 10,
            Math.sin(th) * Math.cos(el) * r
          );
          sc.dir.set(-Math.sin(th), -0.3 - Math.random() * 0.18, Math.cos(th)).normalize();
          sc.speed = 62 + Math.random() * 24;
          sc.timer = 4.5 + Math.random() * 4.5;
        }
        sc.comet.update([], 0);
        continue;
      }
      sc.life += dt;
      const p = sc.life / sc.duration;
      if (p >= 1) {
        sc.active = false;
        sc.comet.update([], 0);
        continue;
      }
      for (let i = 0; i < sc.comet.n; i++) {
        sc.pts[i].copy(sc.start).addScaledVector(sc.dir, sc.speed * sc.life - i * 1.3);
      }
      sc.comet.update(sc.pts, Math.sin(p * Math.PI) * 0.85);
    }
  }

  _updatePathComets(dt) {
    for (const pc of this.pathComets) {
      pc.t += pc.speed * dt;
      if (pc.t > 1.32) pc.t -= 1.32;
      const base = pc.dir > 0 ? pc.t : 1 - pc.t;
      const fadeIn = Math.min(1, pc.t / 0.12);
      const fadeOut = pc.t <= 1.0 ? 1 : Math.max(0, 1 - (pc.t - 1.0) / 0.28);
      const alpha = fadeIn * fadeOut;
      const arr = [];
      for (let i = 0; i < pc.comet.n; i++) {
        const tt = base - pc.dir * i * pc.spacing;
        if (tt < 0 || tt > 1) {
          arr.push(null);
        } else {
          pc.curve.getPoint(tt, pc.pts[i]);
          arr.push(pc.pts[i]);
        }
      }
      pc.comet.update(arr, alpha);
    }
  }

  _updateBadgeProjections() {
    if (!this.isLoggedIn || this.backgroundOnly) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const badges = this.pillarNodes.map((node) => {
      node.sprite.getWorldPosition(this.projVec);
      this.projVec.y += BUILD_SIZE * 0.98 + 0.52;
      this.projVec.project(this.camera);
      const visible = this.projVec.z >= -1 && this.projVec.z <= 1;
      return {
        id: node.pillar.id,
        x: (this.projVec.x * 0.5 + 0.5) * w,
        y: (-this.projVec.y * 0.5 + 0.5) * h,
        visible,
        hovered: node.pillar.id === this.hoveredPillarId,
        selected: node.pillar.id === this.selectedPillarId,
      };
    });

    this.hqProjVec.set(0, -0.55, 0).project(this.camera);
    const hqPos = {
      x: (this.hqProjVec.x * 0.5 + 0.5) * w,
      y: (-this.hqProjVec.y * 0.5 + 0.5) * h,
      visible: this.hqProjVec.z >= -1 && this.hqProjVec.z <= 1,
    };

    this.onUpdateBadges(badges, hqPos);
  }

  _stopLoop() {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  _resumeLoop() {
    if (this.disposed || this.paused || document.hidden || this._contextLost) return;
    if (!this.rafId && this._animateFn) {
      this.rafId = requestAnimationFrame(this._animateFn);
    }
  }

  _startLoop() {
    this._animateFn = (nowMs) => {
      this.rafId = 0;
      if (this.disposed || this.paused || document.hidden || this._contextLost) return;
      this.rafId = requestAnimationFrame(this._animateFn);

      // Throttle background-only views (Login, Kanban, Chat, Settings) to ~20 FPS for silky UI & cool GPU
      if (this.backgroundOnly) {
        if (nowMs - (this._lastBgFrame || 0) < 50) return;
        this._lastBgFrame = nowMs;
      }

      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;
      const t = this.elapsed;

      this.skyUniforms.uTime.value = t;
      this.starUniforms.uTime.value = t;

      // Subtle planet rotation
      for (const p of this.planets) {
        p.mesh.rotation.y += p.speed * dt;
      }

      // Skip all hidden island/building animations while background-only mode is active
      if (!this.backgroundOnly) {
        // Gentle float for central HQ
        this.hqSprite.position.y = 0.45 + Math.sin(t * 0.85) * 0.18;
        this.hqHalo.position.y = 4.4 + Math.sin(t * 0.85) * 0.18;
        this.hqHalo.material.opacity = this.theme === 'light'
          ? 0.28 + 0.12 * Math.sin(t * 1.4)
          : 0.68 + 0.24 * Math.sin(t * 1.4);

        // Slow counter-rotating orbital telemetry rings + Đông Sơn Chim Lạc ring & HQ cylinder
        this.innerOrbitRing.rotation.z += dt * 0.048;
        this.outerOrbitRing.rotation.z -= dt * 0.028;
        if (this.dongSonRing) {
          this.dongSonRing.rotation.z += dt * 0.026;
        }
        if (this.dongSonSheen) {
          this.dongSonSheen.rotation.z -= dt * 0.12;
        }
        if (this.hqCylinder) {
          this.hqCylinder.rotation.y += dt * 0.14;
        }
        for (const sp of this.dongSonSparkles) {
          sp.userData.a -= sp.userData.speed * dt;
          sp.position.x = Math.cos(sp.userData.a) * sp.userData.rad;
          sp.position.z = Math.sin(sp.userData.a) * sp.userData.rad;
          const pulse = 0.25 + 0.75 * Math.pow(Math.sin(t * 2.4 + sp.userData.phase) * 0.5 + 0.5, 2.0);
          sp.material.opacity = this.theme === 'light' ? pulse * 0.72 : pulse * 0.95;
        }

        // Drifting cyan/emerald nebula wisps
        for (const c of this.nebulaWisps) {
          c.userData.angle += c.userData.speed * dt;
          c.position.x = Math.cos(c.userData.angle) * c.userData.r;
          c.position.z = Math.sin(c.userData.angle) * c.userData.r;
          c.position.y = c.userData.baseY + Math.sin(t * 0.4 + c.userData.angle) * 0.18;
        }

        // Rising cosmic stardust orbs
        for (const l of this.stardustOrbs) {
          l.userData.y += l.userData.speed * dt;
          if (l.userData.y > 9.5) l.userData.y = -3.0;
          l.position.y = l.userData.y;
          l.position.x = Math.cos(l.userData.a) * l.userData.r + Math.sin(t * 0.7 + l.userData.phase) * 0.35;
        }

        // Floating buildings bobbing + hover lift
        for (const node of this.pillarNodes) {
          const hot =
            node.pillar.id === this.hoveredPillarId || node.pillar.id === this.selectedPillarId;
          node.hoverLift += ((hot ? 0.46 : 0) - node.hoverLift) * Math.min(1, dt * 8);
          const bob = Math.sin(t * 1.05 + node.angle) * 0.15;
          node.sprite.position.y = node.baseY + node.hoverLift + bob;
          node.aura.position.y = -0.1 + node.hoverLift * 0.5 + bob * 0.5;
          node.sprite.material.color.setScalar(hot ? 1.18 : 1);
          node.aura.material.opacity = hot ? 0.96 : 0.65;
        }

        this._updatePathComets(dt);

        if (this.cameraTween) {
          this.cameraTween.elapsed += dt;
          const p = Math.min(1, this.cameraTween.elapsed / this.cameraTween.duration);
          const e = easeOutCubic(p);
          this.camera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, e);
          this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, e);
          if (p >= 1) this.cameraTween = null;
        }

        this.controls.update();
      }

      this._updateSkyComets(dt);
      this.renderer.render(this.scene, this.camera);
      this._updateBadgeProjections();
    };
    this._resumeLoop();
  }

  dispose() {
    this.disposed = true;
    this._stopLoop();
    window.removeEventListener('resize', this._onResize);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this._onPointerDown);
    dom.removeEventListener('pointermove', this._onPointerMove);
    dom.removeEventListener('pointerup', this._onPointerUp);
    dom.removeEventListener('webglcontextlost', this._onContextLost, false);
    dom.removeEventListener('webglcontextrestored', this._onContextRestored, false);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
        mats.forEach((m) => {
          if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
          if (typeof m.dispose === 'function') m.dispose();
        });
      });
    }
    this.dongSonTexLight?.dispose?.();
    this.dongSonTexDark?.dispose?.();
    this.controls.dispose();
    this.renderer.dispose();
    if (dom.parentNode) dom.parentNode.removeChild(dom);
  }
}
