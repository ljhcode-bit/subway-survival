import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

// 11 Natural Korean Hair Colors (NO neon purple or fluorescent colors!)
export const HAIR_COLORS = [
  0x1c1b1e, // 자연 흑발
  0x2a282b, // 소프트 차콜블랙
  0x3b2b22, // 다크 브라운
  0x543c2c, // 자연 갈색
  0x594e47, // 애쉬 브라운
  0x47382e, // 초코 브라운
  0x5e5d5c, // 중년 새치 흑회색
  0xa8a6a2, // 어르신 은회색/백발
  0x7c5841, // 성수/홍대 웜브라운
  0x633238, // 톤다운 와인 브라운
  0xb59b7c, // 힙스터 애쉬 베이지
];

// 12 Realistic Korean Hairstyles (Smooth contoured helmet + layered bangs/back, ZERO grape spheres or bricks!)
export const HAIR_STYLES = [
  'two_block_dandy',   // 1. 남자 투블럭 댄디컷
  'garma_perm',        // 2. 남자 5:5 / 6:4 가르마펌
  'ivy_crew',          // 3. 깔끔한 짧은 아이비리그/크루컷
  'mid_thinning_28',   // 4. 중년 2:8 가르마 & 자연스러운 M자/숱 감소
  'shadow_perm',       // 5. 남자 소프트 쉐도우펌
  'long_straight',     // 6. 여자 긴 생머리
  'medium_bob',        // 7. 여자 중단발 칼단발/레이어드
  'claw_low_bun',      // 8. 집게핀 로우번 (올림머리)
  'ponytail',          // 9. 깔끔한 포니테일
  'elder_soft_wave',   // 10. 어르신 잔잔한 볼륨 웨이브 파마 (구슬 금지!)
  'ballcap_low',       // 11. 푹 눌러쓴 무지 볼캡 (블랙/네이비/베이지)
  'knit_beanie',       // 12. 깔끔한 니트 비니 (차콜/카키)
];

const clothCache = new Map();

export function getLayeredClothTexture(outfitType, outerHex, innerHex) {
  const key = `${outfitType}_${outerHex}_${innerHex}`;
  if (clothCache.has(key)) return clothCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const outer = `#${outerHex.toString(16).padStart(6, '0')}`;
  const inner = `#${innerHex.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, 256, 256);

  // Cylinder UV front (+Z) is centered at x = 128!
  if (outfitType === 'suit' || outfitType === 'coat') {
    // Inner shirt/knit V-zone + tailored lapels + tie/buttons
    ctx.fillStyle = outfitType === 'suit' ? '#f1f5f9' : inner;
    ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(160, 0); ctx.lineTo(128, 128); ctx.closePath(); ctx.fill();
    if (outfitType === 'suit') {
      ctx.fillStyle = inner;
      ctx.beginPath(); ctx.moveTo(122, 10); ctx.lineTo(134, 10); ctx.lineTo(136, 114); ctx.lineTo(128, 128); ctx.lineTo(120, 114); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(94, 0); ctx.lineTo(128, 130); ctx.lineTo(162, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 130); ctx.lineTo(128, 256); ctx.stroke();
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    [152, 188, 224].forEach((y) => { ctx.beginPath(); ctx.arc(122, y, 4, 0, Math.PI * 2); ctx.fill(); });
  } else if (outfitType === 'puffer') {
    // Realistic matte winter down jacket quilting seams + front zipper
    ctx.strokeStyle = 'rgba(0,0,0,0.36)'; ctx.lineWidth = 3.5;
    for (let y = 42; y < 256; y += 42) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
  } else if (outfitType === 'cardigan' || outfitType === 'elder_vest') {
    // Inner long-sleeve shirt/knit + quilted vest or cardigan front opening
    ctx.fillStyle = inner;
    ctx.fillRect(102, 0, 52, 256);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 3;
    ctx.strokeRect(102, 0, 52, 256);
    if (outfitType === 'elder_vest') {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2;
      for (let y = 32; y < 256; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(102, y); ctx.moveTo(154, y); ctx.lineTo(256, y); ctx.stroke(); }
    }
  } else if (outfitType === 'hoodie') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.roundRect(82, 152, 92, 68, 12); ctx.fill();
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(116, 14); ctx.lineTo(116, 68); ctx.moveTo(140, 14); ctx.lineTo(140, 68); ctx.stroke();
  } else if (outfitType === 'plaid') {
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    for (let i = 0; i < 256; i += 28) { ctx.fillRect(i, 0, 8, 256); ctx.fillRect(0, i, 256, 8); }
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
  } else if (outfitType === 'drunk_shirt') {
    ctx.fillStyle = '#e5e7eb'; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#d6a296';
    ctx.beginPath(); ctx.moveTo(106, 0); ctx.lineTo(150, 0); ctx.lineTo(128, 68); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#991b1b'; // Loosened crooked necktie
    ctx.beginPath(); ctx.moveTo(122, 42); ctx.lineTo(134, 46); ctx.lineTo(146, 158); ctx.lineTo(132, 166); ctx.closePath(); ctx.fill();
  } else if (outfitType === 'gym_comp') {
    // Subtle athletic seam lines (NO sphere breasts!)
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(82, 20); ctx.quadraticCurveTo(96, 110, 92, 240);
    ctx.moveTo(174, 20); ctx.quadraticCurveTo(160, 110, 164, 240); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  clothCache.set(key, tex);
  return tex;
}

export function buildSmoothHair(style, hairHex, capHex = 0x1e293b) {
  const g = new THREE.Group();
  const hMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.74, metalness: 0.05 });

  if (style === 'ballcap_low') {
    const cMat = new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.62 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.151, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), cMat);
    dome.position.set(0, 0.195, -0.008);
    // Visor seamlessly attached to cap rim!
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.15, 0.015, 18, 1, false, -0.78, 1.56), cMat);
    visor.position.set(0, 0.212, 0.055);
    visor.rotation.x = 0.14;
    g.add(dome, visor);
    return g;
  }

  if (style === 'knit_beanie') {
    const bMat = new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.85 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.152, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), bMat);
    dome.position.set(0, 0.22, -0.022); dome.rotation.x = -0.22;
    const fold = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.022, 10, 24), bMat);
    fold.rotation.x = Math.PI / 2 - 0.22; fold.position.set(0, 0.235, -0.015);
    g.add(dome, fold);
    return g;
  }

  // Base cranial hair cap contoured tightly to egg-shaped skull (zero floating blocks!)
  const isThinning = style === 'mid_thinning_28';
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.151, 22, 16, 0, Math.PI * 2, isThinning ? 0.36 : 0, Math.PI * 0.44),
    hMat
  );
  crown.position.set(0, 0.215, -0.028);
  crown.scale.set(0.97, 0.96, 1.03);
  crown.rotation.x = -0.28; // Tilt back so forehead, eyebrows, and eyes are 100% open & unobstructed!
  g.add(crown);

  // Back of head & nape hair coverage
  const backHead = new THREE.Mesh(new THREE.SphereGeometry(0.149, 18, 12, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.28, Math.PI * 0.48), hMat);
  backHead.rotation.y = -Math.PI * 0.5;
  backHead.position.set(0, 0.175, -0.015);
  g.add(backHead);

  if (style === 'two_block_dandy' || style === 'shadow_perm') {
    const bangs = new THREE.Mesh(new THREE.SphereGeometry(0.152, 16, 10, -0.65, 1.3, 0.15, 0.42), hMat);
    bangs.rotation.y = Math.PI * 0.5;
    bangs.position.set(0, 0.21, 0.012);
    g.add(bangs);
  } else if (style === 'garma_perm') {
    [-1, 1].forEach((d) => {
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), hMat);
      lobe.position.set(d * 0.064, 0.275, 0.075);
      lobe.scale.set(0.95, 0.72, 0.88);
      g.add(lobe);
    });
  } else if (style === 'long_straight' || style === 'medium_bob') {
    const isLong = style === 'long_straight';
    const len = isLong ? 0.28 : 0.16;
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.136, isLong ? 0.152 : 0.145, len, 18, 1, false, Math.PI * 0.42, Math.PI * 1.16), hMat);
    drape.position.set(0, isLong ? 0.07 : 0.125, -0.02);
    g.add(drape);
  } else if (style === 'claw_low_bun' || style === 'ponytail') {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), hMat);
    bun.position.set(0, style === 'ponytail' ? 0.22 : 0.14, -0.155);
    bun.scale.set(0.95, style === 'ponytail' ? 1.45 : 0.95, 1.1);
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 0.025), new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.4 }));
    clip.position.set(0, bun.position.y + 0.02, -0.13);
    g.add(bun, clip);
  } else if (style === 'elder_soft_wave') {
    const waveShell = new THREE.Mesh(new THREE.SphereGeometry(0.158, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.46), hMat);
    waveShell.position.set(0, 0.22, -0.025);
    waveShell.rotation.x = -0.25;
    g.add(waveShell);
  }

  return g;
}

export function buildFaceGlassesOrMask(accType, headGroup) {
  if (!accType || accType === 'none') return;
  if (accType === 'chin_mask') {
    const mask = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.115, 0.055, 16, 1, false, -0.85, 1.7),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.8 })
    );
    mask.position.set(0, 0.068, 0.015);
    headGroup.add(mask);
    return;
  }

  const isHorn = accType === 'horn_glasses';
  const rimMat = new THREE.MeshStandardMaterial({
    color: isHorn ? 0x18181b : 0x94a3b8,
    metalness: isHorn ? 0.1 : 0.85,
    roughness: isHorn ? 0.4 : 0.2,
  });
  const frameGroup = new THREE.Group();
  frameGroup.position.set(0, 0.172, 0.138);
  [-0.048, 0.048].forEach((gx) => {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.033, isHorn ? 0.0055 : 0.0035, 8, 20), rimMat);
    rim.position.x = gx;
    rim.scale.y = accType === 'reading_half' ? 0.72 : 0.88;
    frameGroup.add(rim);
  });
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.005, 0.005), rimMat);
  frameGroup.add(bridge);
  headGroup.add(frameGroup);
}
