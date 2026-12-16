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
    g.addColorStop(0, '#020305'); g.addColorStop(0.48, '#0b0e13'); g.addColorStop(1, '#020305');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 2048, 512);

    // Pitch-black underground concrete segments + subtle warm-orange & cyan-teal tunnel guide beacons!
    let xCursor = 0;
    let seed = 17;
    while (xCursor < 2048) {
      seed = (seed * 16807) % 2147483647;
      const segW = 90 + (seed % 135);
      ctx.fillStyle = `rgba(255,255,255,${((seed % 6) * 0.003).toFixed(3)})`;
      ctx.fillRect(xCursor, 40, segW - 3, 430);
      ctx.fillStyle = 'rgba(2,3,5,0.88)';
      ctx.fillRect(xCursor + segW - 3, 0, 3, 512);
      if (seed % 4 === 0) {
        const isAmber = seed % 8 === 0;
        const glow = ctx.createRadialGradient(xCursor + 42, 220, 2, xCursor + 42, 220, 44);
        glow.addColorStop(0, isAmber ? 'rgba(251, 146, 60, 0.55)' : 'rgba(45, 212, 191, 0.48)');
        glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(xCursor, 170, 90, 100);
      }
      xCursor += segW;
    }
    for (let i = 0; i < 3200; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect((i * 173) % 2048, (i * 67) % 512, 3, 3);
    }
  } else if (zone === 'HAN_RIVER') {
    // Nano-Banana Reference Atmospheric Golden-Hour Horizon (#9BB2C4 upper haze -> #D8D1C5 -> #F3D5B5 warm golden glow)!
    const sky = ctx.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0.0, '#9BB2C4');
    sky.addColorStop(0.42, '#C7CED2');
    sky.addColorStop(0.76, '#EAD4BC');
    sky.addColorStop(1.0, '#F3D5B5');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 2048, 340);

    // Soft diffused golden-hour sun bloom at x=1180 (hdr peak only at sun disc so panoramic sky stays rich #9BB2C4 -> #F3D5B5!)
    const sun = ctx.createRadialGradient(1180, 235, 8, 1180, 235, 190);
    sun.addColorStop(0, '#fffdf7');
    sun.addColorStop(0.22, 'rgba(255, 228, 185, 0.65)');
    sun.addColorStop(1, 'rgba(243, 213, 181, 0)');
    ctx.fillStyle = sun; ctx.fillRect(980, 50, 400, 290);

    // Atmospheric distant hills & Seoul riverside apartments/buildings softened by golden-hour haze!
    ctx.fillStyle = 'rgba(124, 134, 146, 0.45)';
    ctx.beginPath(); ctx.moveTo(0, 340);
    [0, 260, 540, 880, 1220, 1580, 1840, 2048].forEach((px, i) => {
      ctx.lineTo(px, [285, 252, 292, 266, 302, 256, 278, 288][i]);
    });
    ctx.lineTo(2048, 340); ctx.fill();

    // Soft-hazed brick/concrete Seoul urban buildings & 63 Building silhouette matching reference window background!
    ctx.fillStyle = 'rgba(132, 116, 106, 0.72)';
    ctx.beginPath(); ctx.moveTo(740, 340); ctx.lineTo(762, 154); ctx.lineTo(804, 154); ctx.lineTo(822, 340); ctx.fill();
    let bx = 40;
    let bSeed = 41;
    while (bx < 2000) {
      bSeed = (bSeed * 48271) % 2147483647;
      const bw = 38 + (bSeed % 54);
      const bh = 55 + (bSeed % 115);
      if (Math.abs(bx - 780) > 65) {
        ctx.fillStyle = bSeed % 2 === 0 ? 'rgba(138, 118, 106, 0.78)' : 'rgba(118, 124, 132, 0.74)';
        ctx.fillRect(bx, 340 - bh, bw, bh);
        ctx.fillStyle = 'rgba(245, 232, 212, 0.35)';
        for (let wy = 340 - bh + 10; wy < 330; wy += 14) ctx.fillRect(bx + 6, wy, bw - 12, 4);
      }
      bx += bw + 14 + (bSeed % 28);
    }

    // Golden-Hour Han River / Viaduct Parapet & Warm Shimmer
    const wg = ctx.createLinearGradient(0, 340, 0, 512);
    wg.addColorStop(0, '#cbb7a4'); wg.addColorStop(0.38, '#8a99a8'); wg.addColorStop(1, '#586472');
    ctx.fillStyle = wg; ctx.fillRect(0, 340, 2048, 172);
    for (let i = 0; i < 180; i++) {
      const ry = 344 + ((i * 31) % 155);
      const rx = (i * 197) % 2020;
      ctx.fillStyle = 'rgba(255, 244, 218, 0.45)';
      ctx.fillRect(rx, ry, 20 + (i % 34), 2.5);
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
