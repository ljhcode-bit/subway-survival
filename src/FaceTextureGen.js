import * as THREE from 'three';

export const SKIN_TONES = [
  { id: 'pale', hex: '#f4dfd0', num: 0xf4dfd0, shade: '#d9bca8' },     // 창백한 야근톤
  { id: 'apricot', hex: '#f1c6a7', num: 0xf1c6a7, shade: '#d4a17e' },  // 평범한 살구톤
  { id: 'tan', hex: '#d59b72', num: 0xd59b72, shade: '#b5784f' },      // 구릿빛 헬창톤
  { id: 'flushed', hex: '#eb9f96', num: 0xeb9f96, shade: '#cf746b' },  // 술 취한 불타는 홍조톤
  { id: 'tired', hex: '#dfcbb5', num: 0xdfcbb5, shade: '#bda68c' },    // 칙칙한 피로톤
];

export const FACE_PRESETS = [
  'elder_deep',     // 1. 깊은 팔자·이마주름·검버섯·흰눈썹
  'elder_glasses',  // 2. 돋보기안경·처진눈·주름
  'dead_office',    // 3. 영혼 가출 다크서클 충혈 눈
  'pitiful_brows',  // 4. 억울하게 처진 팔자 눈썹
  'smug_squint',    // 5. 얄미운 실눈 미소
  'chubby_chin',    // 6. 볼살 빵빵 투턱
  'stubble_beard',  // 7. 콧수염·덥수룩한 수염 자국
  'drool_doze',     // 8. 입 벌리고 침 흘리며 조는 표정
  'clenched_jaw',   // 9. 꽉 깨문 사각턱 헬창
  'drunk_daze',     // 10. 만취 풀린 눈·불타는 볼터치
  'idol_sparkle',   // 11. 초롱초롱 아이돌 아이라인·애교살
  'angry_auntie',   // 12. 매서운 눈초리·진한 립스틱
  'nerd_thick',     // 13. 두꺼운 뿔테안경·주근깨
];

const texCache = new Map();

export function getFaceTexture(preset, skinIdx, isPanic = false) {
  const key = `${preset}_${skinIdx}_${isPanic ? 1 : 0}`;
  if (texCache.has(key)) return texCache.get(key);

  const skin = SKIN_TONES[skinIdx % SKIN_TONES.length];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Sphere UV mapping: front of face (+Z after rotation.y = -Math.PI/2) centers at U=0.5 (x=128), V=0.5 (y=128)
  ctx.fillStyle = isPanic ? '#e87975' : skin.hex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle cheek/forehead shading & panic red flush gradient
  const grad = ctx.createRadialGradient(128, 132, 10, 128, 128, 95);
  grad.addColorStop(0, isPanic ? 'rgba(220,38,38,0.38)' : 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(0,0,0,0.08)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const cx = 128;
  const eyeY = 122;
  const eyeDX = 26;

  // 1. Wrinkles / Age spots / Stubble / Blush background details
  ctx.lineCap = 'round';
  if (preset.startsWith('elder')) {
    ctx.strokeStyle = 'rgba(110, 72, 48, 0.58)';
    ctx.lineWidth = 2.2;
    for (let wy = 76; wy <= 90; wy += 7) {
      ctx.beginPath(); ctx.moveTo(cx - 26, wy); ctx.quadraticCurveTo(cx, wy - 4, cx + 26, wy); ctx.stroke();
    }
    // Deep nasolabial folds (팔자주름)
    ctx.lineWidth = 2.6;
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.moveTo(cx + d * 11, 136); ctx.quadraticCurveTo(cx + d * 24, 152, cx + d * 21, 168); ctx.stroke();
    });
    // Age spots (검버섯)
    ctx.fillStyle = 'rgba(120, 80, 50, 0.45)';
    ctx.beginPath(); ctx.arc(cx - 34, 124, 3.5, 0, Math.PI * 2); ctx.arc(cx + 31, 96, 2.5, 0, Math.PI * 2); ctx.fill();
  }

  if (preset === 'stubble_beard' || preset === 'clenched_jaw') {
    ctx.fillStyle = 'rgba(55, 65, 81, 0.28)';
    ctx.beginPath(); ctx.ellipse(cx, 164, 34, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
    for (let i = 0; i < 95; i++) ctx.fillRect(cx - 30 + ((i * 19) % 60), 146 + ((i * 13) % 32), 1.6, 1.6);
  }

  if (preset === 'drunk_daze' || preset === 'idol_sparkle' || preset === 'chubby_chin' || isPanic) {
    ctx.fillStyle = preset === 'idol_sparkle' ? 'rgba(244,114,182,0.36)' : 'rgba(239,68,68,0.45)';
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.ellipse(cx + d * 27, 136, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
    });
  }

  if (preset === 'dead_office' || isPanic) {
    // Deep dark circles (다크서클)
    ctx.fillStyle = 'rgba(67, 56, 78, 0.52)';
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.ellipse(cx + d * eyeDX, eyeY + 8, 12, 6, 0, 0, Math.PI); ctx.fill();
    });
  }

  // 2. Eyebrows
  const isWhiteBrow = preset.startsWith('elder');
  ctx.strokeStyle = isWhiteBrow ? '#e5e7eb' : '#1f2937';
  ctx.lineWidth = preset === 'clenched_jaw' || preset === 'stubble_beard' ? 5.2 : 3.6;
  [-1, 1].forEach((d) => {
    const bx = cx + d * eyeDX;
    ctx.beginPath();
    if (isPanic || preset === 'pitiful_brows' || preset === 'dead_office') {
      ctx.moveTo(bx - d * 10, eyeY - 17); ctx.lineTo(bx + d * 11, eyeY - 11);
    } else if (preset === 'clenched_jaw' || preset === 'angry_auntie') {
      ctx.moveTo(bx - d * 11, eyeY - 11); ctx.lineTo(bx + d * 11, eyeY - 18);
    } else {
      ctx.moveTo(bx - 10, eyeY - 14); ctx.quadraticCurveTo(bx, eyeY - 18, bx + 10, eyeY - 14);
    }
    ctx.stroke();
  });

  // 3. Eyes (Panic bulging pop-eyes vs normal/funny presets)
  if (isPanic) {
    // Comic >_< crying & sweating panic expression!
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(cx - eyeDX - 9, eyeY - 7); ctx.lineTo(cx - eyeDX + 7, eyeY); ctx.lineTo(cx - eyeDX - 9, eyeY + 7);
    ctx.moveTo(cx + eyeDX + 9, eyeY - 7); ctx.lineTo(cx + eyeDX - 7, eyeY); ctx.lineTo(cx + eyeDX + 9, eyeY + 7);
    ctx.stroke();
    // Flying tear drops
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath(); ctx.ellipse(cx - eyeDX - 14, eyeY + 8, 6, 3.5, -0.4, 0, Math.PI * 2);
    ctx.ellipse(cx + eyeDX + 14, eyeY + 8, 6, 3.5, 0.4, 0, Math.PI * 2); ctx.fill();
  } else {
    [-1, 1].forEach((d) => {
      const ex = cx + d * eyeDX;

    if (preset === 'smug_squint' || preset === 'drool_doze') {
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 3.2;
      ctx.beginPath();
      const curve = preset === 'smug_squint' ? -7 : 6;
      ctx.moveTo(ex - 10, eyeY); ctx.quadraticCurveTo(ex, eyeY + curve, ex + 10, eyeY); ctx.stroke();
    } else {
      const eh = preset.startsWith('elder') || preset === 'drunk_daze' ? 6.5 : preset === 'idol_sparkle' ? 10 : 8;
      ctx.fillStyle = preset === 'dead_office' ? '#fee2e2' : '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, eyeY, 10, eh, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 2.0; ctx.stroke();

      // Iris & Pupil
      const py = preset === 'drunk_daze' ? eyeY - 2.5 : eyeY;
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(ex, py, preset === 'idol_sparkle' ? 6.2 : 4.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + 2.2, py - 2.2, preset === 'idol_sparkle' ? 2.4 : 1.5, 0, Math.PI * 2); ctx.fill();

      if (preset === 'drunk_daze' || preset.startsWith('elder')) {
        ctx.fillStyle = skin.hex;
        ctx.fillRect(ex - 11, eyeY - 10, 22, 8);
        ctx.strokeStyle = '#374151'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ex - 10, eyeY - 2); ctx.lineTo(ex + 10, eyeY - 1); ctx.stroke();
      }
    }
    });
  }

  // Reading glasses / thick nerd glasses painted + crisp rim
  if (preset === 'elder_glasses' || preset === 'nerd_thick') {
    ctx.strokeStyle = preset === 'nerd_thick' ? '#0f172a' : '#b45309';
    ctx.lineWidth = preset === 'nerd_thick' ? 3.8 : 2.2;
    [-1, 1].forEach((d) => {
      ctx.beginPath(); ctx.roundRect(cx + d * eyeDX - 13, eyeY - 10, 26, 20, 5); ctx.stroke();
    });
    ctx.beginPath(); ctx.moveTo(cx - 10, eyeY); ctx.lineTo(cx + 10, eyeY); ctx.stroke();
  }

  // 4. Mouth & Double-chin / Drool / Mustache
  const my = 166;
  if (isPanic) {
    ctx.fillStyle = '#450a0a';
    ctx.beginPath(); ctx.ellipse(cx, my + 2, 14, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 10, my - 6, 20, 5);
    // Sweat veins on forehead
    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx + 24, 82); ctx.lineTo(cx + 32, 90); ctx.moveTo(cx + 32, 82); ctx.lineTo(cx + 24, 90); ctx.stroke();
  } else if (preset === 'drool_doze') {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath(); ctx.ellipse(cx, my, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath(); ctx.moveTo(cx + 6, my + 6); ctx.quadraticCurveTo(cx + 11, my + 22, cx + 6, my + 25); ctx.quadraticCurveTo(cx + 2, my + 22, cx + 4, my + 6); ctx.fill();
  } else if (preset === 'clenched_jaw') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(cx - 15, my - 6, 30, 12, 3); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 14, my); ctx.lineTo(cx + 14, my); ctx.stroke();
  } else if (preset === 'smug_squint' || preset === 'idol_sparkle') {
    ctx.strokeStyle = preset === 'idol_sparkle' ? '#e11d48' : '#7c2d12';
    ctx.lineWidth = 3.0;
    ctx.beginPath(); ctx.moveTo(cx - 12, my - 2); ctx.quadraticCurveTo(cx, my + 9, cx + 14, my - 4); ctx.stroke();
  } else {
    ctx.strokeStyle = preset === 'angry_auntie' ? '#be123c' : '#573625';
    ctx.lineWidth = preset === 'angry_auntie' ? 4.2 : 2.8;
    ctx.beginPath(); ctx.moveTo(cx - 12, my + 3); ctx.quadraticCurveTo(cx, my - 4, cx + 12, my + 3); ctx.stroke();
  }

  if (preset === 'chubby_chin') {
    ctx.strokeStyle = 'rgba(130, 82, 55, 0.55)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, 170, 16, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}
