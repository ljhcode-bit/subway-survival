import * as THREE from 'three';

export function makeHeaderBannerTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(310, 12, 404, 104);
  ctx.strokeStyle = '#00a84d'; ctx.lineWidth = 6; ctx.strokeRect(310, 12, 404, 104);
  ctx.beginPath(); ctx.moveTo(335, 68); ctx.lineTo(690, 68); ctx.stroke();
  ['신도림', '당산(한강)', '을지로', '성수', '사당'].forEach((s, idx) => {
    const sx = 350 + idx * 80;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, 68, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 16px sans-serif'; ctx.fillText(s, sx - 22, 45);
  });
  ctx.fillStyle = '#e2d9c8'; ctx.fillRect(18, 14, 270, 100);
  ctx.fillStyle = '#7f1d1d'; ctx.font = 'bold 23px sans-serif'; ctx.fillText('서울척추정형외과', 36, 54);
  ctx.fillStyle = '#1e293b'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('출퇴근 무릎·허리 통증 클리닉', 38, 86);
  ctx.fillStyle = '#d1dce8'; ctx.fillRect(736, 14, 270, 100);
  ctx.fillStyle = '#1e3a8a'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('을지로 직무아카데미', 754, 54);
  ctx.fillStyle = '#334155'; ctx.font = 'bold 15px sans-serif'; ctx.fillText('국비지원 데이터·AI 야간반', 758, 86);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates wide non-repeating continuous storytelling panorama backdrops (2048x512, clamp/single-span or ultra-long scroll)!
 * ZERO stamped `비상구->` tiles!
 */
export function makePanoramaBackdrop(zone) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 512;
  const ctx = c.getContext('2d');

  if (zone === 'TUNNEL') {
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#090b0f'); g.addColorStop(0.45, '#1b2028'); g.addColorStop(1, '#07090c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 2048, 512);

    // Non-uniform weathered concrete form-work stains & varied expansion joints
    let xCursor = 0;
    let seed = 17;
    while (xCursor < 2048) {
      seed = (seed * 16807) % 2147483647;
      const segW = 90 + (seed % 135);
      ctx.fillStyle = `rgba(255,255,255,${((seed % 7) * 0.004).toFixed(3)})`;
      ctx.fillRect(xCursor, 40, segW - 3, 430);
      ctx.fillStyle = 'rgba(8,10,14,0.75)';
      ctx.fillRect(xCursor + segW - 3, 0, 3, 512);
      // Random moisture seepage streak
      if (seed % 3 === 0) {
        const sg = ctx.createLinearGradient(0, 70, 0, 380);
        sg.addColorStop(0, 'rgba(15,20,25,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg; ctx.fillRect(xCursor + 20, 70, 14 + (seed % 25), 310);
      }
      xCursor += segW;
    }
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect((i * 173) % 2048, (i * 67) % 512, 3, 3);
    }
  } else if (zone === 'HAN_RIVER') {
    // Continuous Journey Panorama: Tunnel Retaining Wall -> Olympic-daero Riverside -> Yeouido 63 Bldg & Twin Towers -> Sunset River -> Downtown Overpass!
    const sky = ctx.createLinearGradient(0, 0, 0, 330);
    sky.addColorStop(0, '#17182f'); sky.addColorStop(0.38, '#5c2826'); sky.addColorStop(0.75, '#c85a28'); sky.addColorStop(1, '#f4b860');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 2048, 330);

    // Low setting sun glow at x=1280
    const sun = ctx.createRadialGradient(1280, 245, 10, 1280, 245, 220);
    sun.addColorStop(0, '#fff7d6'); sun.addColorStop(0.3, 'rgba(251,146,60,0.55)'); sun.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = sun; ctx.fillRect(1020, 40, 520, 290);

    // Distant mountain ridge across entire 2048px span (asymmetric natural spline)
    ctx.fillStyle = 'rgba(32, 22, 38, 0.65)';
    ctx.beginPath(); ctx.moveTo(0, 330);
    [0, 260, 540, 880, 1220, 1580, 1840, 2048].forEach((px, i) => {
      ctx.lineTo(px, [285, 250, 295, 265, 305, 255, 280, 290][i]);
    });
    ctx.lineTo(2048, 330); ctx.fill();

    // Unique Yeouido Skyline Cluster (x = 620..1520): 63 Building, Twin Towers, IFC, Riverside Apartments (each drawn ONCE!)
    ctx.fillStyle = '#211824';
    // 63 Building
    ctx.beginPath(); ctx.moveTo(740, 330); ctx.lineTo(762, 148); ctx.lineTo(804, 148); ctx.lineTo(822, 330); ctx.fill();
    // Parc1 / Twin Towers
    ctx.fillRect(920, 132, 46, 198); ctx.fillRect(976, 156, 42, 174);
    ctx.fillStyle = '#ef4444'; ctx.fillRect(922, 132, 4, 198); ctx.fillRect(978, 156, 4, 174);
    // Asymmetric apartment complexes & office towers
    let bx = 60;
    let bSeed = 41;
    while (bx < 2000) {
      bSeed = (bSeed * 48271) % 2147483647;
      const bw = 24 + (bSeed % 38);
      const bh = (bx > 680 && bx < 1450 ? 55 : 30) + (bSeed % 85);
      if (Math.abs(bx - 780) > 60 && Math.abs(bx - 960) > 70) {
        ctx.fillStyle = '#1e1622';
        ctx.fillRect(bx, 330 - bh, bw, bh);
        ctx.fillStyle = 'rgba(253, 215, 130, 0.28)';
        for (let wy = 330 - bh + 8; wy < 322; wy += 11) ctx.fillRect(bx + 4, wy, bw - 8, 2.5);
      }
      bx += bw + 12 + (bSeed % 34);
    }

    // Han River Water & Shimmering Sunset Path
    const wg = ctx.createLinearGradient(0, 330, 0, 512);
    wg.addColorStop(0, '#9a3c1e'); wg.addColorStop(0.32, '#1d2d44'); wg.addColorStop(1, '#0b1019');
    ctx.fillStyle = wg; ctx.fillRect(0, 330, 2048, 182);
    for (let i = 0; i < 240; i++) {
      const ry = 334 + ((i * 31) % 170);
      const rx = i < 150 ? 1280 + (((i * 73) % 340) - 170) * ((ry - 315) / 140) : (i * 197) % 2020;
      ctx.fillStyle = i < 150 ? 'rgba(254, 232, 138, 0.58)' : 'rgba(234, 118, 55, 0.25)';
      ctx.fillRect(rx, ry, 16 + (i % 34), 2.5);
    }
  } else {
    // CITY_NIGHT: Non-repeating 2048px Asymmetric Seoul Night Metropolis (rooftop spires, water tanks, varied window grids, Korean signs)
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#05070e'); g.addColorStop(0.6, '#0d1322'); g.addColorStop(1, '#171c30');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 2048, 512);

    const signs = ['을지로골뱅이', '24시사우나', '성수수제화', '강남성형외과', '세운전자', '직장인포차', '프리미엄독서실', '한우곱창', '법무법인', '스크린골프', '약국', '편의점'];
    const neonCols = ['#e2e8f0', '#fbbf24', '#38bdf8', '#f87171', '#a7f3d0'];
    let x = 12, sIdx = 0, seed = 97;
    while (x < 2010) {
      seed = (seed * 16807) % 2147483647;
      const bw = 54 + (seed % 68);
      const bh = 165 + ((seed >> 4) % 280);
      const by = 512 - bh;
      ctx.fillStyle = (seed % 3 === 0) ? '#0f141e' : '#151b26';
      ctx.fillRect(x, by, bw, bh);

      // Rooftop antenna spire or water tank
      if (seed % 3 === 0) {
        ctx.fillStyle = '#1e293b'; ctx.fillRect(x + bw * 0.5 - 2, by - 28, 3, 28);
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x + bw * 0.5, by - 30, 2.8, 0, Math.PI * 2); ctx.fill();
      } else if (seed % 4 === 1) {
        ctx.fillStyle = '#1e3a5f'; ctx.fillRect(x + 12, by - 14, 18, 14);
      }

      // Varied architectural window patterns (horizontal office bands vs residential grids)
      const isOfficeCurtain = seed % 2 === 0;
      const stepY = isOfficeCurtain ? 12 : 16;
      const stepX = isOfficeCurtain ? 9 : 14;
      for (let wy = by + 20; wy < 498; wy += stepY) {
        const floorLit = ((wy + seed) % 5) !== 0;
        for (let wx = x + 7; wx < x + bw - 10; wx += stepX) {
          if (floorLit && ((wx * 7 + wy * 3 + seed) % 4 !== 0)) {
            ctx.fillStyle = (wx + wy) % 6 === 0 ? 'rgba(253, 224, 140, 0.78)' : 'rgba(205, 228, 248, 0.65)';
            ctx.fillRect(wx, wy, stepX - 3, stepY - 5);
          }
        }
      }

      if (seed % 2 === 0 || sIdx < 12) {
        const nc = neonCols[sIdx % neonCols.length];
        ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fillRect(x + 5, by + 18, bw - 10, 20);
        ctx.strokeStyle = nc; ctx.lineWidth = 1.5; ctx.strokeRect(x + 5, by + 18, bw - 10, 20);
        ctx.fillStyle = nc; ctx.font = 'bold 11px sans-serif';
        ctx.fillText(signs[sIdx % signs.length], x + 8, by + 32, bw - 16);
        sIdx++;
      }
      x += bw + 8 + (seed % 22);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  // Show only 38% of the 2048px canvas at once so the panorama takes >25 seconds before wrapping!
  tex.repeat.set(0.38, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
