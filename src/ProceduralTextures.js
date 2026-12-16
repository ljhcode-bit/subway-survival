import * as THREE from 'three';
import { SCENERY_ZONES } from './Config.js';

export function makeSkyCanvas(zone) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (zone === SCENERY_ZONES.TUNNEL) {
    // Realistic Seoul underground concrete tunnel wall: rough grime panels, expansion joints, steel pipes & emergency exit lamps
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#0f1318');
    g.addColorStop(0.35, '#252b34');
    g.addColorStop(0.7, '#1c2129');
    g.addColorStop(1, '#0b0e12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    // Concrete grain noise & vertical water stain streaks
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect((i * 89) % 1024, (i * 53) % 512, 3 + (i % 5), 3);
    }
    ctx.strokeStyle = 'rgba(15, 20, 28, 0.75)';
    ctx.lineWidth = 4;
    for (let x = 0; x < 1024; x += 128) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x + 2, 0, 18, 512);
    }

    // Industrial horizontal conduit pipes with metallic highlight & brackets
    const pipeYs = [125, 152, 295, 322, 345];
    pipeYs.forEach((py, idx) => {
      const pg = ctx.createLinearGradient(0, py - 8, 0, py + 10);
      pg.addColorStop(0, '#475569'); pg.addColorStop(0.4, '#94a3b8'); pg.addColorStop(1, '#1e293b');
      ctx.fillStyle = pg;
      ctx.fillRect(0, py - 7, 1024, idx % 2 === 0 ? 13 : 9);
      ctx.fillStyle = '#0f172a';
      for (let bx = 32; bx < 1024; bx += 128) ctx.fillRect(bx, py - 10, 8, 19);
    });

    // Realistic warm wall-mounted tunnel maintenance bulbs + green emergency evacuation arrows (NO plain cyan rectangles!)
    for (let x = 64; x < 1024; x += 256) {
      const glow = ctx.createRadialGradient(x, 215, 4, x, 215, 68);
      glow.addColorStop(0, 'rgba(254, 243, 199, 0.85)');
      glow.addColorStop(0.35, 'rgba(245, 158, 11, 0.25)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 70, 145, 140, 140);
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.roundRect(x - 14, 208, 28, 12, 4); ctx.fill();

      // Green Korean subway tunnel emergency distance marker
      ctx.fillStyle = '#065f46';
      ctx.fillRect(x + 96, 238, 56, 24);
      ctx.fillStyle = '#6ee7b7';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('비상구→', x + 100, 254);
    }
  } else if (zone === SCENERY_ZONES.HAN_RIVER) {
    // Rich dusk sunset over Yeouido & Han River
    const g = ctx.createLinearGradient(0, 0, 0, 325);
    g.addColorStop(0, '#1e1b4b');
    g.addColorStop(0.35, '#7c2d12');
    g.addColorStop(0.7, '#ea580c');
    g.addColorStop(0.92, '#fb923c');
    g.addColorStop(1, '#fef08a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 325);

    const sunGlow = ctx.createRadialGradient(730, 235, 12, 730, 235, 150);
    sunGlow.addColorStop(0, '#ffffff');
    sunGlow.addColorStop(0.28, '#fef08a');
    sunGlow.addColorStop(0.65, 'rgba(251, 146, 60, 0.35)');
    sunGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(560, 80, 340, 250);

    // Distant Namsan mountain ridge + Yeouido apartment complexes & 63 Building / Lotte Tower
    ctx.fillStyle = 'rgba(49, 27, 56, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 325); ctx.quadraticCurveTo(180, 245, 420, 310); ctx.quadraticCurveTo(720, 250, 1024, 315); ctx.lineTo(1024, 325); ctx.fill();

    ctx.fillStyle = '#231528';
    for (let x = 8; x < 1024; x += 34) {
      const h = 36 + ((x * 43) % 82);
      ctx.fillRect(x, 325 - h, 26, h);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
      for (let wy = 325 - h + 8; wy < 318; wy += 10) ctx.fillRect(x + 5, wy, 14, 3);
      ctx.fillStyle = '#231528';
    }
    // Golden 63 Building & Lotte Tower silhouettes
    ctx.fillStyle = '#3b1812';
    ctx.beginPath(); ctx.moveTo(246, 325); ctx.lineTo(266, 168); ctx.lineTo(304, 168); ctx.lineTo(318, 325); ctx.fill();
    ctx.beginPath(); ctx.moveTo(542, 325); ctx.lineTo(563, 98); ctx.lineTo(573, 98); ctx.lineTo(594, 325); ctx.fill();

    // Shimmering Han River water & golden sun-path reflections (윤슬)
    const wg = ctx.createLinearGradient(0, 325, 0, 512);
    wg.addColorStop(0, '#c2410c');
    wg.addColorStop(0.28, '#1e3a8a');
    wg.addColorStop(0.75, '#0f172a');
    wg.addColorStop(1, '#090d16');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 325, 1024, 187);

    for (let i = 0; i < 160; i++) {
      const ry = 330 + ((i * 23) % 170);
      const spread = 40 + (ry - 325) * 0.85;
      const rx = i < 95 ? 730 + (((i * 61) % 200) - 100) * (spread / 120) : (i * 103) % 1010;
      ctx.fillStyle = i < 95 ? 'rgba(254, 240, 138, 0.68)' : 'rgba(251, 146, 60, 0.35)';
      ctx.fillRect(rx, ry, 14 + (i % 28), 2.8);
    }
  } else {
    // CITY_NIGHT: Deep layered Seoul metropolis skyline & glowing Korean neon signs
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#040711');
    g.addColorStop(0.55, '#0f172a');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    // Back layer dim towers
    ctx.fillStyle = '#0b1120';
    for (let x = 0; x < 1024; x += 52) ctx.fillRect(x, 120 + ((x * 29) % 140), 44, 400);

    const neonColors = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc'];
    const signs = ['치킨호프', '야근탈출', '24시카페', '코인노래방', '성수맛집', 'PT헬스장', '무한삼겹'];
    let idx = 0;
    for (let x = 8; x < 1024; x += 74) {
      const bh = 210 + ((x * 57) % 235);
      const by = 512 - bh;
      ctx.fillStyle = '#111827';
      ctx.fillRect(x, by, 64, bh);
      ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2; ctx.strokeRect(x, by, 64, bh);

      for (let wy = by + 16; wy < 498; wy += 14) {
        for (let wx = x + 6; wx < x + 56; wx += 11) {
          if ((wx * 3 + wy + idx) % 4 !== 0) {
            ctx.fillStyle = (wx + wy) % 7 === 0 ? '#fef08a' : (wx + wy) % 5 === 0 ? '#fed7aa' : '#bae6fd';
            ctx.fillRect(wx, wy, 7, 8);
          }
        }
      }
      const ncol = neonColors[idx % neonColors.length];
      ctx.strokeStyle = ncol; ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, by + 16, 56, 22);
      ctx.fillStyle = ncol;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(signs[idx % signs.length], x + 6, by + 31);
      idx++;
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2.4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeFloorTexture() {
  // Bright Seoul Subway Light-Grey Granite/Terrazzo Tile Floor so character shoes & pants stand out crisply!
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Light grey terrazzo base (#9ca3af ~ #a8b0bc) with subtle center aisle sheen
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#8d96a5');
  bg.addColorStop(0.5, '#adb5c2');
  bg.addColorStop(1, '#949dab');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 256);

  // Terrazzo granite speckles (white, dark slate, warm quartz chips)
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.35)' : i % 3 === 1 ? 'rgba(30,41,59,0.22)' : 'rgba(148,163,184,0.3)';
    ctx.fillRect((i * 79) % 512, (i * 47) % 256, 2 + (i % 2), 2);
  }

  // Clean terrazzo tile grout grid (64x64)
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x <= 512; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke(); }
  for (let y = 0; y <= 256; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }

  // Crisp vivid yellow tactile safety strip
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 150, 512, 18);
  ctx.strokeStyle = '#854d0e';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 150, 512, 18);
  ctx.fillStyle = '#eab308';
  for (let x = 0; x < 512; x += 16) ctx.fillRect(x + 3, 153, 10, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeHeaderBannerTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f5f9'; ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(310, 12, 404, 104);
  ctx.strokeStyle = '#00a84d'; ctx.lineWidth = 6; ctx.strokeRect(310, 12, 404, 104);
  ctx.beginPath(); ctx.moveTo(335, 68); ctx.lineTo(690, 68); ctx.stroke();
  ['신도림', '당산(한강)', '합정', '성수', '잠실'].forEach((s, idx) => {
    const sx = 350 + idx * 80;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, 68, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(s, sx - 22, 45);
  });
  ctx.fillStyle = '#fef08a'; ctx.fillRect(18, 14, 270, 100);
  ctx.fillStyle = '#b91c1c'; ctx.font = 'bold 24px sans-serif'; ctx.fillText('도장깨기 정형외과', 36, 54);
  ctx.fillStyle = '#1e293b'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('무릎 압사·다리 저림 전문!', 38, 88);
  ctx.fillStyle = '#dbeafe'; ctx.fillRect(736, 14, 270, 100);
  ctx.fillStyle = '#1d4ed8'; ctx.font = 'bold 23px sans-serif'; ctx.fillText('야근없는 코딩학원', 756, 54);
  ctx.fillStyle = '#334155'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('앉아서 출근하는 그날까지', 758, 88);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
