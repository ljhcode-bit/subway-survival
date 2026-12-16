import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

const clothTexCache = new Map();

export function getOutfitTexture(style, primaryHex, subHex) {
  const key = `${style}_${primaryHex}_${subHex}`;
  if (clothTexCache.has(key)) return clothTexCache.get(key);

  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const pCol = `#${primaryHex.toString(16).padStart(6, '0')}`;
  const sCol = `#${subHex.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = pCol; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, 0, 26, 256); ctx.fillRect(230, 0, 26, 256);

  if (style === 'suit' || style === 'trench') {
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(96, 0); ctx.lineTo(160, 0); ctx.lineTo(128, 108); ctx.closePath(); ctx.fill();
    ctx.fillStyle = sCol;
    ctx.beginPath(); ctx.moveTo(121, 14); ctx.lineTo(135, 14); ctx.lineTo(138, 104); ctx.lineTo(128, 118); ctx.lineTo(118, 104); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(94, 0); ctx.lineTo(128, 115); ctx.lineTo(162, 0); ctx.stroke();
    ctx.fillStyle = '#1e293b';
    [138, 168, 198].forEach((by) => { ctx.beginPath(); ctx.arc(128, by, 4.5, 0, Math.PI * 2); ctx.fill(); });
    ctx.strokeRect(152, 74, 34, 8);
  } else if (style === 'puffer') {
    ctx.strokeStyle = 'rgba(0,0,0,0.48)'; ctx.lineWidth = 4;
    for (let y = 36; y < 256; y += 38) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke(); }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.stroke();
  } else if (style === 'plaid') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 256; i += 32) { ctx.fillRect(i, 0, 10, 256); ctx.fillRect(0, i, 256, 10); }
  } else if (style === 'hoodie') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.roundRect(74, 145, 108, 72, 14); ctx.fill();
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(114, 12); ctx.lineTo(114, 72); ctx.moveTo(142, 12); ctx.lineTo(142, 72); ctx.stroke();
  } else if (style === 'hiking') {
    ctx.fillStyle = sCol; ctx.fillRect(0, 0, 256, 68);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 2;
    for (let y = 70; y < 256; y += 28) { ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(236, y); ctx.stroke(); }
    ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.ellipse(128, 22, 38, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde047';
    for (let sx = 104; sx <= 152; sx += 16) { ctx.beginPath(); ctx.arc(sx, 22, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(128, 40); ctx.lineTo(128, 256); ctx.stroke();
  } else if (style === 'drunk_shirt') {
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#eb9f96'; ctx.beginPath(); ctx.moveTo(104, 0); ctx.lineTo(152, 0); ctx.lineTo(128, 76); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(128, 76); ctx.lineTo(134, 256); ctx.stroke();
    ctx.fillStyle = 'rgba(101, 163, 13, 0.25)'; ctx.beginPath(); ctx.arc(156, 132, 18, 0, Math.PI * 2); ctx.fill();
  } else if (style === 'gym_tight') {
    const mg = ctx.createRadialGradient(100, 74, 8, 100, 74, 42);
    mg.addColorStop(0, 'rgba(255,255,255,0.22)'); mg.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = mg; ctx.fillRect(45, 30, 166, 95);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(128, 38); ctx.lineTo(128, 190); ctx.stroke();
    ctx.fillStyle = sCol; ctx.fillRect(60, 52, 136, 9);
  } else if (style === 'tweed') {
    ctx.strokeStyle = 'rgba(255,255,255,0.38)'; ctx.lineWidth = 2;
    for (let i = 0; i < 256; i += 18) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke(); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(108, 0, 40, 220);
    ctx.fillStyle = '#facc15';
    [55, 95, 135, 175].forEach((by) => { ctx.beginPath(); ctx.arc(98, by, 4.5, 0, Math.PI * 2); ctx.arc(158, by, 4.5, 0, Math.PI * 2); ctx.fill(); });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  clothTexCache.set(key, tex);
  return tex;
}

export function buildHairMesh(hairType, hairGroup) {
  const hairColors = {
    granny_perm: 0x3b2f2f, balding_barcode: 0x1f2937, pomade_28: 0x111827, bowl_messy: 0x1c1917,
    bob_cut: 0x271c19, long_wave: 0x291d18, high_bun: 0x1f1712, buzz_cut: 0x111827,
    idol_dyed: [0xf472b6, 0xfde047, 0xc4b5fd][Math.floor(Math.random() * 3)],
  };
  const hMat = new THREE.MeshStandardMaterial({ color: hairColors[hairType] || 0x18181b, roughness: 0.72 });

  if (hairType === 'granny_perm') {
    const puffGeo = new THREE.SphereGeometry(0.058, 8, 8);
    for (let lat = 0.1; lat < 1.85; lat += 0.38) {
      const ringR = Math.sin(lat) * 0.165;
      const y = Math.cos(lat) * 0.175 + 0.16;
      const steps = Math.max(5, Math.round(ringR * 52));
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const gz = Math.sin(a) * ringR;
        if (gz > 0.08 && y < 0.21) continue;
        const p = new THREE.Mesh(puffGeo, hMat);
        p.position.set(Math.cos(a) * ringR, y, gz);
        hairGroup.add(p);
      }
    }
  } else if (hairType === 'balding_barcode') {
    const sideRing = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.036, 8, 18, Math.PI * 1.25), hMat);
    sideRing.rotation.set(Math.PI / 2, 0, Math.PI * 0.88);
    sideRing.position.set(0, 0.19, -0.01);
    hairGroup.add(sideRing);
    for (let i = -1; i <= 1; i++) {
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.01, 0.014), hMat);
      strand.position.set(0, 0.335, i * 0.038);
      hairGroup.add(strand);
    }
  } else if (hairType === 'long_wave' || hairType === 'bob_cut') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.172, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hMat);
    cap.position.y = 0.17;
    const len = hairType === 'long_wave' ? 0.34 : 0.19;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.32, len, 0.16), hMat);
    back.position.set(0, 0.16 - len * 0.42, -0.09);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.06, len * 0.85, 0.16), hMat);
    sideL.position.set(-0.145, 0.15 - len * 0.3, 0.01);
    const sideR = sideL.clone(); sideR.position.x = 0.145;
    hairGroup.add(cap, back, sideL, sideR);
  } else if (hairType === 'high_bun') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), hMat);
    cap.position.y = 0.17;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), hMat);
    bun.position.set(0, 0.36, -0.05);
    hairGroup.add(cap, bun);
  } else if (hairType === 'visor_cap' || hairType === 'cap_sport') {
    const cMat = new THREE.MeshStandardMaterial({ color: hairType === 'visor_cap' ? 0xea580c : 0x1d4ed8, roughness: 0.45 });
    const baseHair = new THREE.Mesh(new THREE.SphereGeometry(0.166, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hMat);
    baseHair.position.y = 0.17;
    const crown = new THREE.Mesh(
      hairType === 'visor_cap' ? new THREE.CylinderGeometry(0.172, 0.172, 0.065, 18, 1, true) : new THREE.SphereGeometry(0.175, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      cMat
    );
    crown.position.y = hairType === 'visor_cap' ? 0.23 : 0.185;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.018, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9), cMat);
    brim.position.set(0, 0.215, 0.09); brim.rotation.x = 0.15;
    hairGroup.add(baseHair, crown, brim);
  } else if (hairType === 'messy_headtie') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.172, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hMat);
    cap.position.y = 0.175;
    const tieMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.042, 18), tieMat);
    band.position.y = 0.225;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.13, 0.02), tieMat);
    tail.position.set(0.16, 0.2, -0.06); tail.rotation.z = -0.5;
    hairGroup.add(cap, band, tail);
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(hairType === 'buzz_cut' ? 0.166 : 0.176, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hMat);
    cap.position.y = 0.172;
    hairGroup.add(cap);
    if (hairType === 'pomade_28' || hairType === 'idol_dyed') {
      const wave = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.14), hMat);
      wave.position.set(0.03, 0.29, 0.09); wave.rotation.z = -0.18;
      hairGroup.add(wave);
    } else if (hairType === 'bowl_messy') {
      const bangs = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.182, 0.08, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84), hMat);
      bangs.position.set(0, 0.22, 0.01);
      hairGroup.add(bangs);
    }
  }
}

export function attachHandProp(piv, traitId) {
  if (traitId === TRAIT_TYPES.DRUNK) {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.034, 0.16, 10), new THREE.MeshPhysicalMaterial({ color: 0x16a34a, roughness: 0.15, transparent: true, opacity: 0.88 }));
    bottle.position.set(0, -0.37, 0.08); bottle.rotation.x = 0.6;
    piv.add(bottle);
  } else if (traitId === TRAIT_TYPES.GYMBRO) {
    const shaker = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    shaker.position.set(0, -0.36, 0.07);
    piv.add(shaker);
  } else if (traitId === TRAIT_TYPES.OFFICE && Math.random() < 0.65) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: Math.random() < 0.5 ? 0x1f2937 : 0xf5f5dc, roughness: 0.7 }));
    bag.position.set(-0.04, -0.44, 0.03);
    piv.add(bag);
  } else if (traitId === TRAIT_TYPES.ELDER && Math.random() < 0.6) {
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.52, 8), new THREE.MeshStandardMaterial({ color: 0x78350f }));
    cane.position.set(0, -0.52, 0.08);
    piv.add(cane);
  }
}
