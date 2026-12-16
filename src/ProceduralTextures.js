import * as THREE from 'three';
import { SCENERY_ZONES } from './Config.js';

export function makeSkyCanvas(zone) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (zone === SCENERY_ZONES.TUNNEL) {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#090d14');
    g.addColorStop(0.5, '#161e2b');
    g.addColorStop(1, '#080b10');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);
    ctx.strokeStyle = '#283548';
    ctx.lineWidth = 10;
    for (let y = 90; y < 440; y += 75) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
    for (let x = 40; x < 1024; x += 256) {
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(x, 150, 98, 56);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('2호선 광고', x + 8, 185);
    }
  } else if (zone === SCENERY_ZONES.HAN_RIVER) {
    const g = ctx.createLinearGradient(0, 0, 0, 340);
    g.addColorStop(0, '#312e81');
    g.addColorStop(0.45, '#c2410c');
    g.addColorStop(0.85, '#fb923c');
    g.addColorStop(1, '#fde047');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 340);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(740, 235, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2e1a36';
    for (let x = 0; x < 1024; x += 48) {
      const h = 40 + ((x * 37) % 75);
      ctx.fillRect(x, 340 - h, 38, h);
    }
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.moveTo(250, 340);
    ctx.lineTo(268, 175);
    ctx.lineTo(305, 175);
    ctx.lineTo(318, 340);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(540, 340);
    ctx.lineTo(562, 105);
    ctx.lineTo(574, 105);
    ctx.lineTo(596, 340);
    ctx.fill();

    const wg = ctx.createLinearGradient(0, 340, 0, 512);
    wg.addColorStop(0, '#ea580c');
    wg.addColorStop(0.35, '#1e3a8a');
    wg.addColorStop(1, '#0f172a');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 340, 1024, 172);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
    for (let i = 0; i < 90; i++) {
      ctx.fillRect((i * 97) % 1000, 346 + ((i * 29) % 150), 28 + (i % 35), 4);
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#050814');
    g.addColorStop(0.6, '#131633');
    g.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    const neonColors = ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#c084fc'];
    const signs = ['치킨맥주', '야근탈출', '24시카페', '노래방', '성수맛집', '헬스클럽'];
    let idx = 0;
    for (let x = 10; x < 1024; x += 84) {
      const bh = 190 + ((x * 53) % 230);
      const by = 512 - bh;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(x, by, 72, bh);
      for (let wy = by + 16; wy < 495; wy += 18) {
        for (let wx = x + 8; wx < x + 62; wx += 14) {
          if ((wx + wy + idx) % 3 !== 0) {
            ctx.fillStyle = (wx + wy) % 5 === 0 ? '#fde047' : '#bae6fd';
            ctx.fillRect(wx, wy, 8, 10);
          }
        }
      }
      ctx.fillStyle = neonColors[idx % neonColors.length];
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(signs[idx % signs.length], x + 6, by + 34);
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
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333b48';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#28303d';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 400; i++) ctx.fillRect((i * 73) % 512, (i * 41) % 256, 2, 2);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 152, 512, 16);
  ctx.fillStyle = '#ca8a04';
  for (let x = 0; x < 512; x += 16) ctx.fillRect(x + 3, 154, 10, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeHeaderBannerTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(310, 12, 404, 104);
  ctx.strokeStyle = '#00a84d';
  ctx.lineWidth = 6;
  ctx.strokeRect(310, 12, 404, 104);
  ctx.beginPath();
  ctx.moveTo(335, 68);
  ctx.lineTo(690, 68);
  ctx.stroke();

  ['신도림', '당산(한강)', '합정', '성수', '잠실'].forEach((s, idx) => {
    const sx = 350 + idx * 80;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, 68, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(s, sx - 22, 45);
  });

  ctx.fillStyle = '#fef08a';
  ctx.fillRect(18, 14, 270, 100);
  ctx.fillStyle = '#b91c1c';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('도장깨기 정형외과', 36, 54);
  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('무릎 압사·다리 저림 전문!', 38, 88);

  ctx.fillStyle = '#dbeafe';
  ctx.fillRect(736, 14, 270, 100);
  ctx.fillStyle = '#1d4ed8';
  ctx.font = 'bold 23px sans-serif';
  ctx.fillText('야근없는 코딩학원', 756, 54);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('앉아서 출근하는 그날까지', 758, 88);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
