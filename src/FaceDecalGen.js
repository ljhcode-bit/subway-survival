import * as THREE from 'three';

// 8 Realistic East-Asian / Korean Skin Tones (NO chalky flour white!)
export const SKIN_TONES = [
  { id: 'warm_apricot', hex: '#F2D2BD', num: 0xf2d2bd, shadow: '#d6ae95' },
  { id: 'calm_beige', hex: '#E6BC9F', num: 0xe6bc9f, shadow: '#c89b7c' },
  { id: 'natural_tan', hex: '#D9A787', num: 0xd9a787, shadow: '#b98565' },
  { id: 'bronze_tan', hex: '#C28B6B', num: 0xc28b6b, shadow: '#a16c4e' },
  { id: 'cool_beige', hex: '#DEC0AE', num: 0xdec0ae, shadow: '#be9d8a' },
  { id: 'drunk_flush', hex: '#E3A698', num: 0xe3a698, shadow: '#c48374' },
  { id: 'soft_honey', hex: '#E5B89B', num: 0xe5b89b, shadow: '#c59577' },
  { id: 'mature_olive', hex: '#D8B196', num: 0xd8b196, shadow: '#b68e73' },
];

// 20 Distinct Realistic Facial Feature Combinations
export const FACE_FEATURES = [
  { id: 'mono_calm', eye: 'monolid', brow: 'straight', mouth: 'neutral', age: 0, beard: false },
  { id: 'inner_gentle', eye: 'inner_double', brow: 'soft', mouth: 'slight_smile', age: 0, beard: false },
  { id: 'droopy_kind', eye: 'droopy', brow: 'arch', mouth: 'slight_smile', age: 0, beard: false },
  { id: 'sharp_focus', eye: 'sharp', brow: 'angled', mouth: 'firm', age: 0, beard: false },
  { id: 'tired_dark', eye: 'half_tired', brow: 'droop', mouth: 'flat', age: 0, darkCircle: true },
  { id: 'ot_zombie', eye: 'half_tired', brow: 'straight', mouth: 'pout', age: 0, darkCircle: true, beard: true },
  { id: 'mid_gentle', eye: 'droopy', brow: 'soft', mouth: 'neutral', age: 1, beard: false },
  { id: 'mid_stern', eye: 'sharp', brow: 'thick', mouth: 'firm', age: 1, beard: true },
  { id: 'mid_tired', eye: 'monolid', brow: 'droop', mouth: 'flat', age: 1, darkCircle: true },
  { id: 'elder_kind', eye: 'elder_smile', brow: 'grey_soft', mouth: 'slight_smile', age: 2 },
  { id: 'elder_strict', eye: 'elder_narrow', brow: 'grey_thick', mouth: 'firm', age: 2 },
  { id: 'elder_deep', eye: 'droopy', brow: 'grey_soft', mouth: 'neutral', age: 2 },
  { id: 'idol_clear', eye: 'bright_double', brow: 'neat', mouth: 'coral_lips', age: 0 },
  { id: 'hipster_cool', eye: 'sharp', brow: 'straight', mouth: 'smirk', age: 0 },
  { id: 'student_pure', eye: 'round_mono', brow: 'soft', mouth: 'neutral', age: 0 },
  { id: 'gym_intense', eye: 'sharp', brow: 'thick', mouth: 'clench', age: 0, beard: true },
  { id: 'drunk_tipsy', eye: 'drowsy', brow: 'droop', mouth: 'open_daze', age: 1, blush: true },
  { id: 'chubby_warm', eye: 'round_mono', brow: 'arch', mouth: 'slight_smile', age: 1 },
  { id: 'cynical_sub', eye: 'narrow', brow: 'angled', mouth: 'flat', age: 0 },
  { id: 'sleepy_commute', eye: 'half_tired', brow: 'soft', mouth: 'neutral', age: 0, darkCircle: true },
];

const decalCache = new Map();

/**
 * Generates a transparent 512x512 Front-Only 80-Degree Curved Face Decal Texture!
 * Zero 360-degree UV stretching: eyes, nostrils, wrinkles, and lips stay crisply proportioned on the front face!
 * exprState: 'normal' | 'alert' (O_O real alighter) | 'yawn' (fake baiter) | 'panic' (crush/low-HP)
 */
export function getFaceDecalTexture(featIdx, skinIdx, exprState = 'normal') {
  const f = FACE_FEATURES[featIdx % FACE_FEATURES.length];
  const skin = SKIN_TONES[skinIdx % SKIN_TONES.length];
  const key = `${f.id}_${skin.id}_${exprState}`;
  if (decalCache.has(key)) return decalCache.get(key);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);

  const cx = 256;
  const eyeY = 232;
  const eyeDX = 88;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Subtle natural blush / drunk flush / panic flush
  if (f.blush || f.id === 'idol_clear' || exprState === 'panic') {
    ctx.fillStyle = exprState === 'panic' || f.blush ? 'rgba(210, 68, 68, 0.34)' : 'rgba(225, 112, 130, 0.2)';
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.ellipse(cx + d * 108, 298, 44, 24, 0, 0, Math.PI * 2); ctx.fill();
    });
  }

  // 2. Stubble / Beard shadow
  if (f.beard) {
    ctx.fillStyle = 'rgba(45, 52, 62, 0.16)';
    ctx.beginPath(); ctx.ellipse(cx, 392, 108, 64, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(35, 40, 48, 0.35)';
    for (let i = 0; i < 80; i++) {
      ctx.fillRect(cx - 76 + ((i * 23) % 152), 350 + ((i * 17) % 68), 2.2, 2.2);
    }
  }

  // 3. Age lines (Middle-age / Elder forehead, crow's feet, nasolabial folds)
  if (f.age >= 1) {
    ctx.strokeStyle = f.age === 2 ? 'rgba(105, 68, 48, 0.52)' : 'rgba(115, 78, 56, 0.3)';
    ctx.lineWidth = f.age === 2 ? 4.2 : 2.8;
    if (f.age === 2) {
      for (let wy = 122; wy <= 152; wy += 15) {
        ctx.beginPath(); ctx.moveTo(cx - 76, wy); ctx.quadraticCurveTo(cx, wy - 7, cx + 76, wy); ctx.stroke();
      }
    }
    [-1, 1].forEach((d) => {
      // Nasolabial folds (팔자주름)
      ctx.beginPath(); ctx.moveTo(cx + d * 36, 306); ctx.quadraticCurveTo(cx + d * 74, 344, cx + d * 68, 384); ctx.stroke();
      // Crow's feet (눈가 주름)
      if (f.age === 2) {
        ctx.beginPath(); ctx.moveTo(cx + d * (eyeDX + 44), eyeY - 4); ctx.lineTo(cx + d * (eyeDX + 62), eyeY - 12);
        ctx.moveTo(cx + d * (eyeDX + 44), eyeY + 4); ctx.lineTo(cx + d * (eyeDX + 62), eyeY + 11); ctx.stroke();
      }
    });
  }

  // 4. Dark circles
  if (f.darkCircle || exprState === 'panic') {
    ctx.fillStyle = 'rgba(72, 58, 76, 0.36)';
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.ellipse(cx + d * eyeDX, eyeY + 22, 38, 15, 0, 0, Math.PI); ctx.fill();
    });
  }

  // 5. Eyebrows
  const isGrey = f.brow.startsWith('grey');
  ctx.strokeStyle = isGrey ? '#9ca3af' : '#231f20';
  ctx.lineWidth = f.brow.includes('thick') ? 12 : 8.5;
  [-1, 1].forEach((d) => {
    const bx = cx + d * eyeDX;
    ctx.beginPath();
    if (exprState === 'alert') {
      ctx.moveTo(bx - 38, eyeY - 48); ctx.quadraticCurveTo(bx, eyeY - 62, bx + 38, eyeY - 48);
    } else if (exprState === 'panic' || f.brow === 'droop') {
      ctx.moveTo(bx - d * 36, eyeY - 46); ctx.lineTo(bx + d * 38, eyeY - 30);
    } else if (f.brow === 'angled' || f.brow === 'thick') {
      ctx.moveTo(bx - d * 38, eyeY - 31); ctx.lineTo(bx + d * 38, eyeY - 46);
    } else {
      ctx.moveTo(bx - 36, eyeY - 38); ctx.quadraticCurveTo(bx, eyeY - 47, bx + 36, eyeY - 38);
    }
    ctx.stroke();
  });

  // 6. Realistic East-Asian Eyes (No wide stretched distortion!)
  if (exprState === 'panic') {
    ctx.strokeStyle = '#18181b'; ctx.lineWidth = 10;
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      ctx.beginPath(); ctx.moveTo(ex - d * 32, eyeY - 18); ctx.lineTo(ex + d * 24, eyeY); ctx.lineTo(ex - d * 32, eyeY + 18); ctx.stroke();
    });
  } else if (exprState === 'alert') {
    // Wide awakened eyes (Real Alighter Tell!)
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 36, 28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#18181b'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath(); ctx.arc(ex, eyeY - 1, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 6, eyeY - 7, 5.5, 0, Math.PI * 2); ctx.fill();
    });
  } else if (exprState === 'yawn') {
    // Drowsy squinting yawn eyes (Fake Baiter Tell!)
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 8;
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      ctx.beginPath(); ctx.moveTo(ex - 34, eyeY + 4); ctx.quadraticCurveTo(ex, eyeY - 12, ex + 34, eyeY + 4); ctx.stroke();
    });
  } else {
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;
      const eh = f.eye === 'bright_double' ? 23 : f.eye === 'round_mono' ? 21 : f.eye === 'narrow' || f.eye.startsWith('elder') ? 14 : 17;
      const ew = 34;

      // Double-eyelid crease line if applicable
      if (f.eye === 'bright_double' || f.eye === 'inner_double') {
        ctx.strokeStyle = 'rgba(90, 60, 45, 0.55)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(ex, eyeY + 4, ew - 2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      }

      ctx.fillStyle = '#fbfbfc';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, ew, eh, d * (f.eye === 'droopy' ? 0.08 : f.eye === 'sharp' ? -0.08 : 0), 0, Math.PI * 2); ctx.fill();

      // Dark brown/black natural iris
      ctx.fillStyle = '#231915';
      ctx.beginPath(); ctx.arc(ex, eyeY, Math.min(eh + 1, 15.5), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.beginPath(); ctx.arc(ex, eyeY, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 5, eyeY - 5, 3.8, 0, Math.PI * 2); ctx.fill();

      // Half-closed tired / drowsy upper lid mask
      if (f.eye === 'half_tired' || f.eye === 'drowsy') {
        ctx.fillStyle = skin.hex;
        ctx.fillRect(ex - ew - 4, eyeY - eh - 6, (ew + 4) * 2, eh + 2);
      }

      // Crisp upper lash line
      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = f.eye === 'bright_double' ? 6.5 : 5.5;
      ctx.beginPath();
      if (f.eye === 'half_tired' || f.eye === 'drowsy') {
        ctx.moveTo(ex - ew, eyeY - 3); ctx.lineTo(ex + ew, eyeY - 2);
      } else {
        ctx.ellipse(ex, eyeY, ew, eh, 0, Math.PI * 1.05, Math.PI * 1.95);
      }
      ctx.stroke();
    });
  }

  // 7. Nostril shadow under 3D nose bridge
  ctx.fillStyle = 'rgba(110, 70, 50, 0.42)';
  ctx.beginPath(); ctx.ellipse(cx - 13, 306, 6, 3.5, 0.2, 0, Math.PI * 2);
  ctx.ellipse(cx + 13, 306, 6, 3.5, -0.2, 0, Math.PI * 2); ctx.fill();

  // 8. Natural Lips & Mouth
  const my = 366;
  if (exprState === 'panic') {
    ctx.fillStyle = '#5c1919'; ctx.beginPath(); ctx.ellipse(cx, my + 4, 34, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(cx - 22, my - 12, 44, 9);
  } else if (exprState === 'yawn') {
    ctx.fillStyle = '#6b2020'; ctx.beginPath(); ctx.ellipse(cx, my + 8, 24, 32, 0, 0, Math.PI * 2); ctx.fill();
  } else if (exprState === 'alert') {
    ctx.fillStyle = '#7c3f34'; ctx.beginPath(); ctx.ellipse(cx, my + 2, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
  } else if (f.mouth === 'clench') {
    ctx.strokeStyle = '#573628'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx - 32, my); ctx.lineTo(cx + 32, my); ctx.stroke();
  } else {
    // Soft lower lip tint + mouth line
    ctx.fillStyle = f.mouth === 'coral_lips' ? 'rgba(215, 90, 105, 0.65)' : 'rgba(175, 105, 95, 0.42)';
    ctx.beginPath(); ctx.ellipse(cx, my + 3, 28, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5c382c'; ctx.lineWidth = 5.2;
    ctx.beginPath();
    const curve = f.mouth === 'slight_smile' || f.mouth === 'coral_lips' ? 11 : f.mouth === 'smirk' ? 6 : f.mouth === 'pout' ? -7 : 0;
    ctx.moveTo(cx - 30, my); ctx.quadraticCurveTo(cx, my + curve, cx + 30, my - (f.mouth === 'smirk' ? 6 : 0)); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  decalCache.set(key, tex);
  return tex;
}
