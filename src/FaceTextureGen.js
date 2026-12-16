import * as THREE from 'three';

export const SKIN_TONES = [
  { id: 'pale', hex: '#f7dfd0', num: 0xf7dfd0 },
  { id: 'apricot', hex: '#f4c6a8', num: 0xf4c6a8 },
  { id: 'tan', hex: '#df9e72', num: 0xdf9e72 },
  { id: 'flushed', hex: '#ee9b92', num: 0xee9b92 },
  { id: 'elder', hex: '#f1c09e', num: 0xf1c09e },
];

const texCache = new Map();

/**
 * 512x512 High-Res Clay Facial Expression CanvasTexture!
 * exprState: 'normal' | 'alert' (O_O wide-eyed real alighter!) | 'yawn' (half-closed yawn fake baiter!) | 'panic' (>_< crying crush/crisis!)
 */
export function getFaceTexture(preset, skinIdx, exprState = 'normal') {
  const key = `${preset}_${skinIdx}_${exprState}`;
  if (texCache.has(key)) return texCache.get(key);

  const skin = SKIN_TONES[skinIdx % SKIN_TONES.length];
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = exprState === 'panic' ? '#eb7a76' : skin.hex;
  ctx.fillRect(0, 0, 512, 512);

  // Soft clay subsurface blush & warm forehead glow
  const g = ctx.createRadialGradient(256, 260, 20, 256, 256, 200);
  g.addColorStop(0, exprState === 'panic' ? 'rgba(220,38,38,0.35)' : 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  const cx = 256;
  const eyeY = 244;
  const eyeDX = 52;
  ctx.lineCap = 'round';

  // Soft rosy clay cheeks
  ctx.fillStyle = preset === 'drunk_daze' || exprState === 'panic' ? 'rgba(239,68,68,0.48)' : 'rgba(244,114,182,0.32)';
  [-1, 1].forEach((d) => {
    ctx.beginPath(); ctx.ellipse(cx + d * 64, 286, 26, 16, 0, 0, Math.PI * 2); ctx.fill();
  });

  // Wrinkles / Age spots / Dark circles / Stubble
  if (preset.startsWith('elder')) {
    ctx.strokeStyle = 'rgba(115, 72, 46, 0.62)';
    ctx.lineWidth = 4.2;
    for (let wy = 166; wy <= 194; wy += 14) {
      ctx.beginPath(); ctx.moveTo(cx - 52, wy); ctx.quadraticCurveTo(cx, wy - 8, cx + 52, wy); ctx.stroke();
    }
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.moveTo(cx + d * 24, 280); ctx.quadraticCurveTo(cx + d * 48, 312, cx + d * 42, 344); ctx.stroke();
    });
    ctx.fillStyle = 'rgba(120, 78, 48, 0.45)';
    ctx.beginPath(); ctx.arc(cx - 72, 252, 6.5, 0, Math.PI * 2); ctx.arc(cx + 66, 204, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (preset === 'dead_office' || exprState === 'panic') {
    ctx.fillStyle = 'rgba(67, 56, 82, 0.52)';
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.ellipse(cx + d * eyeDX, eyeY + 18, 24, 12, 0, 0, Math.PI); ctx.fill();
    });
  }
  if (preset === 'stubble_beard' || preset === 'clenched_jaw') {
    ctx.fillStyle = 'rgba(51, 65, 85, 0.25)';
    ctx.beginPath(); ctx.ellipse(cx, 336, 68, 44, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Eyebrows
  ctx.strokeStyle = preset.startsWith('elder') ? '#f1f5f9' : '#1e1b18';
  ctx.lineWidth = preset === 'clenched_jaw' ? 10 : 7.5;
  [-1, 1].forEach((d) => {
    const bx = cx + d * eyeDX;
    ctx.beginPath();
    if (exprState === 'alert') {
      // High raised alert eyebrows!
      ctx.moveTo(bx - 20, eyeY - 38); ctx.quadraticCurveTo(bx, eyeY - 50, bx + 20, eyeY - 38);
    } else if (exprState === 'panic' || preset === 'pitiful_brows' || preset === 'dead_office') {
      ctx.moveTo(bx - d * 20, eyeY - 35); ctx.lineTo(bx + d * 22, eyeY - 22);
    } else if (preset === 'clenched_jaw') {
      ctx.moveTo(bx - d * 22, eyeY - 22); ctx.lineTo(bx + d * 22, eyeY - 36);
    } else {
      ctx.moveTo(bx - 20, eyeY - 28); ctx.quadraticCurveTo(bx, eyeY - 36, bx + 20, eyeY - 28);
    }
    ctx.stroke();
  });

  // Eyes by State: 'panic' (>_< tears) | 'alert' (O_O wide awakened!) | 'yawn' (drowsy half-closed fake!) | 'normal'
  if (exprState === 'panic') {
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(cx - eyeDX - 18, eyeY - 14); ctx.lineTo(cx - eyeDX + 15, eyeY); ctx.lineTo(cx - eyeDX - 18, eyeY + 14);
    ctx.moveTo(cx + eyeDX + 18, eyeY - 14); ctx.lineTo(cx + eyeDX - 15, eyeY); ctx.lineTo(cx + eyeDX + 18, eyeY + 14);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.ellipse(cx - eyeDX - 26, eyeY + 16, 12, 7, -0.4, 0, Math.PI * 2);
    ctx.ellipse(cx + eyeDX + 26, eyeY + 16, 12, 7, 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (exprState === 'alert') {
    // O_O Wide-Open Awakened Eyes (Real Alighter Tell!)
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex, eyeY, 23, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(ex, eyeY - 2, 11.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 4.5, eyeY - 6, 4.5, 0, Math.PI * 2); ctx.fill();
    });
  } else if (exprState === 'yawn') {
    // Half-closed sleepy squinting eyes + tiny tear (Fake Baiter Yawn Tell!)
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(ex - 20, eyeY + 2); ctx.quadraticCurveTo(ex, eyeY - 9, ex + 20, eyeY + 2); ctx.stroke();
    });
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath(); ctx.arc(cx + eyeDX + 21, eyeY + 6, 5.5, 0, Math.PI * 2); ctx.fill();
  } else {
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      if (preset === 'smug_squint') {
        ctx.strokeStyle = '#111827'; ctx.lineWidth = 6.5;
        ctx.beginPath(); ctx.moveTo(ex - 20, eyeY); ctx.quadraticCurveTo(ex, eyeY - 14, ex + 20, eyeY); ctx.stroke();
      } else {
        const eh = preset.startsWith('elder') || preset === 'drunk_daze' ? 14 : preset === 'idol_sparkle' ? 21 : 17;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.ellipse(ex, eyeY, 20, eh, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath(); ctx.arc(ex, eyeY, preset === 'idol_sparkle' ? 12.5 : 10, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(ex + 4.5, eyeY - 4.5, preset === 'idol_sparkle' ? 4.8 : 3.4, 0, Math.PI * 2); ctx.fill();
        if (preset === 'drunk_daze' || preset.startsWith('elder')) {
          ctx.fillStyle = skin.hex; ctx.fillRect(ex - 22, eyeY - 21, 44, 15);
          ctx.strokeStyle = '#374151'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(ex - 20, eyeY - 5); ctx.lineTo(ex + 20, eyeY - 3); ctx.stroke();
        }
      }
    });
  }

  if (preset === 'elder_glasses') {
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 4.5;
    [-1, 1].forEach((d) => { ctx.beginPath(); ctx.roundRect(cx + d * eyeDX - 26, eyeY - 20, 52, 40, 10); ctx.stroke(); });
    ctx.beginPath(); ctx.moveTo(cx - 26, eyeY); ctx.lineTo(cx + 26, eyeY); ctx.stroke();
  }

  // Mouth by State
  const my = 328;
  if (exprState === 'panic') {
    ctx.fillStyle = '#450a0a'; ctx.beginPath(); ctx.ellipse(cx, my + 4, 28, 20, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 20, my - 12, 40, 10);
  } else if (exprState === 'yawn') {
    // Big oval yawning mouth!
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.ellipse(cx, my + 6, 18, 25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f87171'; ctx.beginPath(); ctx.ellipse(cx, my + 17, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  } else if (exprState === 'alert') {
    // Tightly focused 'o' mouth!
    ctx.fillStyle = '#573625'; ctx.beginPath(); ctx.arc(cx, my + 2, 8.5, 0, Math.PI * 2); ctx.fill();
  } else if (preset === 'clenched_jaw') {
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(cx - 28, my - 11, 56, 22, 6); ctx.fill(); ctx.stroke();
  } else {
    ctx.strokeStyle = preset === 'idol_sparkle' ? '#e11d48' : '#573625'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx - 22, my - 3); ctx.quadraticCurveTo(cx, my + 16, cx + 22, my - 3); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}
