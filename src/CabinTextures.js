import * as THREE from 'three';

function heightToNormalCanvas(heightCanvas, strength = 2.4) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const outC = document.createElement('canvas');
  outC.width = w;
  outC.height = h;
  const ctx = outC.getContext('2d');
  const img = ctx.createImageData(w, h);
  const dst = img.data;

  const sample = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      dst[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(outC);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function makeWeatheredFloorPBR() {
  const w = 512, h = 512;
  const colC = document.createElement('canvas'); colC.width = w; colC.height = h;
  const rghC = document.createElement('canvas'); rghC.width = w; rghC.height = h;
  const aoC = document.createElement('canvas'); aoC.width = w; aoC.height = h;
  const hgtC = document.createElement('canvas'); hgtC.width = w; hgtC.height = h;

  const cCtx = colC.getContext('2d');
  const rCtx = rghC.getContext('2d');
  const aCtx = aoC.getContext('2d');
  const hCtx = hgtC.getContext('2d');

  // 1. Base Cool-Grey Granite Floor (#7C8084) + Specular Polish & Aisle Scuffs
  cCtx.fillStyle = '#7C8084'; cCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#7a7a7a'; rCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#808080'; hCtx.fillRect(0, 0, w, h);

  // AO Map: Rich contact ambient occlusion under back/front benches, heater grilles & wall corners!
  const aoGrad = aCtx.createLinearGradient(0, 0, 0, h);
  aoGrad.addColorStop(0.0, '#1e1e1e');
  aoGrad.addColorStop(0.14, '#5a5a5a');
  aoGrad.addColorStop(0.24, '#d4d4d4');
  aoGrad.addColorStop(0.5, '#ffffff');
  aoGrad.addColorStop(0.76, '#d4d4d4');
  aoGrad.addColorStop(0.86, '#5a5a5a');
  aoGrad.addColorStop(1.0, '#1c1c1c');
  aCtx.fillStyle = aoGrad; aCtx.fillRect(0, 0, w, h);

  // Fine mineral stone speckles
  for (let i = 0; i < 3600; i++) {
    const x = (i * 97) % w, y = (i * 53) % h;
    cCtx.fillStyle = i % 3 === 0 ? 'rgba(225,232,240,0.22)' : i % 3 === 1 ? 'rgba(25,32,42,0.28)' : 'rgba(120,130,142,0.25)';
    cCtx.fillRect(x, y, 2, 2);
    hCtx.fillStyle = i % 2 === 0 ? '#8c8c8c' : '#747474';
    hCtx.fillRect(x, y, 2, 2);
  }

  // Shoe scuffs, muddy footprints & micro-scratches along center aisle (roughnessMap variation!)
  for (let i = 0; i < 140; i++) {
    const sx = (i * 71) % w;
    const sy = 135 + ((i * 43) % 240);
    cCtx.fillStyle = 'rgba(30, 34, 40, 0.12)';
    cCtx.beginPath(); cCtx.ellipse(sx, sy, 10 + (i % 8), 5, (i % 6) * 0.5, 0, Math.PI * 2); cCtx.fill();
    rCtx.fillStyle = i % 2 === 0 ? '#d8d8d8' : '#646464';
    rCtx.beginPath(); rCtx.ellipse(sx, sy, 12, 6, (i % 6) * 0.5, 0, Math.PI * 2); rCtx.fill();
  }

  // Tile seam grooves
  cCtx.strokeStyle = 'rgba(30, 36, 44, 0.45)'; cCtx.lineWidth = 2;
  hCtx.strokeStyle = '#303030'; hCtx.lineWidth = 3;
  for (let i = 0; i <= w; i += 64) {
    cCtx.beginPath(); cCtx.moveTo(i, 0); cCtx.lineTo(i, h); cCtx.stroke();
    cCtx.beginPath(); cCtx.moveTo(0, i); cCtx.lineTo(w, i); cCtx.stroke();
    hCtx.beginPath(); hCtx.moveTo(i, 0); hCtx.lineTo(i, h); hCtx.stroke();
    hCtx.beginPath(); hCtx.moveTo(0, i); hCtx.lineTo(w, i); hCtx.stroke();
  }

  // 2. Dual Embossed 3D Mustard-Yellow Tactile Safety Blocks (#D4A82A) along BOTH bench rows + doorway path (matching reference!)
  const drawTactileStrip = (sy, sh) => {
    cCtx.fillStyle = '#D4A82A'; cCtx.fillRect(0, sy, w, sh);
    cCtx.strokeStyle = 'rgba(72, 54, 12, 0.65)'; cCtx.lineWidth = 1.5; cCtx.strokeRect(0, sy, w, sh);
    rCtx.fillStyle = '#6e6e6e'; rCtx.fillRect(0, sy, w, sh);
    for (let bx = 16; bx < w; bx += 32) {
      cCtx.beginPath(); cCtx.moveTo(bx, sy); cCtx.lineTo(bx, sy + sh); cCtx.stroke();
    }
    for (let bx = 6; bx < w; bx += 11) {
      for (let by = sy + 6; by <= sy + sh - 5; by += 9) {
        cCtx.fillStyle = '#e5bc42';
        cCtx.beginPath(); cCtx.arc(bx, by, 3.0, 0, Math.PI * 2); cCtx.fill();
        cCtx.fillStyle = 'rgba(110, 78, 12, 0.35)';
        cCtx.beginPath(); cCtx.arc(bx + 0.9, by + 0.9, 3.0, 0, Math.PI * 2); cCtx.fill();
        hCtx.fillStyle = '#ffffff';
        hCtx.beginPath(); hCtx.arc(bx, by, 3.6, 0, Math.PI * 2); hCtx.fill();
      }
    }
  };
  drawTactileStrip(162, 24);
  drawTactileStrip(326, 24);

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rghC);
  const aoMap = new THREE.CanvasTexture(aoC);
  const normalMap = heightToNormalCanvas(hgtC, 3.0);

  for (const t of [map, roughnessMap, normalMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(3, 1);
  }
  return { map, roughnessMap, aoMap, normalMap };
}

export function makeMoquetteFabricPBR(baseHex) {
  const s = 256;
  const colC = document.createElement('canvas'); colC.width = s; colC.height = s;
  const hgtC = document.createElement('canvas'); hgtC.width = s; hgtC.height = s;
  const rghC = document.createElement('canvas'); rghC.width = s; rghC.height = s;

  const cCtx = colC.getContext('2d');
  const hCtx = hgtC.getContext('2d');
  const rCtx = rghC.getContext('2d');

  cCtx.fillStyle = baseHex; cCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#c4c4c4'; rCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080'; hCtx.fillRect(0, 0, s, s);

  // Subtle realistic velvet-moquette weave (no loud checkerboard dots — fine micro-plush fabric like reference!)
  for (let y = 0; y < s; y += 2) {
    for (let x = 0; x < s; x += 2) {
      const n = ((x * 17 + y * 31) % 13) - 6;
      cCtx.fillStyle = n > 0 ? `rgba(255,255,255,${(n * 0.0045).toFixed(4)})` : `rgba(0,0,0,${(-n * 0.007).toFixed(4)})`;
      cCtx.fillRect(x, y, 2, 2);
      hCtx.fillStyle = (x + y) % 4 === 0 ? '#a8a8a8' : '#5e5e5e';
      hCtx.fillRect(x, y, 2, 1);
    }
  }

  // Ergonomic bucket seat cushion seam & seated indentation shading + crease wrinkles
  cCtx.strokeStyle = 'rgba(8, 14, 24, 0.42)';
  cCtx.lineWidth = 3;
  cCtx.strokeRect(10, 10, s - 20, s - 20);
  hCtx.strokeStyle = '#2e2e2e';
  hCtx.lineWidth = 4;
  hCtx.strokeRect(10, 10, s - 20, s - 20);

  const wear = cCtx.createRadialGradient(128, 138, 14, 128, 138, 118);
  wear.addColorStop(0, 'rgba(0, 0, 0, 0.26)');
  wear.addColorStop(0.62, 'rgba(0, 0, 0, 0.05)');
  wear.addColorStop(1, 'rgba(255, 255, 255, 0.07)');
  cCtx.fillStyle = wear; cCtx.fillRect(0, 0, s, s);

  hCtx.strokeStyle = '#555555'; hCtx.lineWidth = 2;
  for (let wy = 118; wy <= 156; wy += 18) {
    hCtx.beginPath(); hCtx.moveTo(58, wy); hCtx.quadraticCurveTo(128, wy + 7, 198, wy); hCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightToNormalCanvas(hgtC, 2.2);
  const roughnessMap = new THREE.CanvasTexture(rghC);
  return { map, normalMap, roughnessMap };
}

export function makeBrushedMetalPBR(baseHex = '#868e96', withSeams = false) {
  const s = 256;
  const colC = document.createElement('canvas'); colC.width = s; colC.height = s;
  const rghC = document.createElement('canvas'); rghC.width = s; rghC.height = s;
  const hgtC = document.createElement('canvas'); hgtC.width = s; hgtC.height = s;
  const cCtx = colC.getContext('2d'), rCtx = rghC.getContext('2d'), hCtx = hgtC.getContext('2d');

  cCtx.fillStyle = baseHex; cCtx.fillRect(0, 0, s, s);
  rCtx.fillStyle = '#585858'; rCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#808080'; hCtx.fillRect(0, 0, s, s);

  // Fine hairline brushed metal streaks & matte grain
  for (let y = 0; y < s; y += 2) {
    const v = ((y * 37) % 19) - 9;
    cCtx.fillStyle = v > 0 ? `rgba(255,255,255,${v * 0.004})` : `rgba(0,0,0,${-v * 0.004})`;
    cCtx.fillRect(0, y, s, 1);
    rCtx.fillStyle = v > 0 ? '#6c6c6c' : '#484848';
    rCtx.fillRect(0, y, s, 1);
  }

  if (withSeams) {
    cCtx.strokeStyle = 'rgba(20,25,32,0.55)'; cCtx.lineWidth = 2;
    hCtx.strokeStyle = '#252525'; hCtx.lineWidth = 3;
    for (let x = 64; x < s; x += 64) {
      cCtx.beginPath(); cCtx.moveTo(x, 0); cCtx.lineTo(x, s); cCtx.stroke();
      hCtx.beginPath(); hCtx.moveTo(x, 0); hCtx.lineTo(x, s); hCtx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(colC);
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = new THREE.CanvasTexture(rghC);
  const normalMap = heightToNormalCanvas(hgtC, 1.8);
  map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  return { map, roughnessMap, normalMap };
}

export function makeTreadPlatePBR() {
  const s = 128;
  const colC = document.createElement('canvas'); colC.width = s; colC.height = s;
  const hgtC = document.createElement('canvas'); hgtC.width = s; hgtC.height = s;
  const cCtx = colC.getContext('2d'), hCtx = hgtC.getContext('2d');
  cCtx.fillStyle = '#6c757d'; cCtx.fillRect(0, 0, s, s);
  hCtx.fillStyle = '#606060'; hCtx.fillRect(0, 0, s, s);

  for (let y = 8; y < s; y += 16) {
    for (let x = 8; x < s; x += 16) {
      const ang = ((x + y) / 16) % 2 === 0 ? 0.78 : -0.78;
      cCtx.save(); cCtx.translate(x, y); cCtx.rotate(ang);
      cCtx.fillStyle = '#adb5bd'; cCtx.fillRect(-5, -1.6, 10, 3.2); cCtx.restore();
      hCtx.save(); hCtx.translate(x, y); hCtx.rotate(ang);
      hCtx.fillStyle = '#ffffff'; hCtx.fillRect(-5, -2, 10, 4); hCtx.restore();
    }
  }
  const map = new THREE.CanvasTexture(colC); map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightToNormalCanvas(hgtC, 2.8);
  map.wrapS = map.wrapT = normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 2); normalMap.repeat.set(6, 2);
  return { map, normalMap };
}

export function makePerforatedGrillePBR() {
  const w = 256, h = 64;
  const colC = document.createElement('canvas'); colC.width = w; colC.height = h;
  const hgtC = document.createElement('canvas'); hgtC.width = w; hgtC.height = h;
  const cCtx = colC.getContext('2d'), hCtx = hgtC.getContext('2d');
  cCtx.fillStyle = '#2d3136'; cCtx.fillRect(0, 0, w, h);
  hCtx.fillStyle = '#909090'; hCtx.fillRect(0, 0, w, h);
  cCtx.strokeStyle = '#181b1e'; cCtx.lineWidth = 3; cCtx.strokeRect(1, 1, w - 2, h - 2);
  for (let y = 12; y <= h - 12; y += 10) {
    for (let x = 10; x <= w - 10; x += 14) {
      cCtx.fillStyle = '#0a0c0e';
      cCtx.fillRect(x, y, 8, 4);
      hCtx.fillStyle = '#101010';
      hCtx.fillRect(x, y, 8, 4);
    }
  }
  const map = new THREE.CanvasTexture(colC); map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = heightToNormalCanvas(hgtC, 2.5);
  map.wrapS = map.wrapT = normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 1); normalMap.repeat.set(6, 1);
  return { map, normalMap };
}
