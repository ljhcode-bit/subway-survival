import { TRAIT_TYPES } from './Config.js';

export const BOLT_SVG = `<svg viewBox="0 0 16 16" width="13" height="13"><path fill="#fde047" d="M5 1v7h2.5v7L13 6.5H9.8L12 1z"/></svg>`;
export const WARN_SVG = `<svg viewBox="0 0 16 16" width="13" height="13" style="vertical-align:-2px"><path fill="#fef08a" d="M8 1 1 14h14L8 1zm-.8 5h1.6v4H7.2V6zm0 5.2h1.6v1.6H7.2v-1.6z"/></svg>`;
export const ARROW_SVG = `<span class="arrow-svg"><svg viewBox="0 0 16 16" width="14" height="14"><path fill="currentColor" d="M2 7h8.6L7.3 3.7 8.7 2.3 14.4 8l-5.7 5.7-1.4-1.4L10.6 9H2z"/></svg></span>`;
export const WIN_TROPHY_SVG = `<svg viewBox="0 0 48 48" width="56" height="56"><path fill="#facc15" d="M14 6h20v12a10 10 0 0 1-20 0V6zm-6 4h6v6a6 6 0 0 1-6-6zm32 0v6a6 6 0 0 1-6 6v-6h6zM21 28h6v8h7v4H14v-4h7v-8z"/></svg>`;
export const LOSE_TRAIN_SVG = `<svg viewBox="0 0 48 48" width="56" height="56"><path fill="#f87171" d="M12 6h24a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6l4 4h-6l-4-4H18l-4 4H8l4-4a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6zm2 8v10h20V14H14zm3 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm14 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>`;

export function drawClayPortrait(canvas, trait, isPanic) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 92, 92);

  const bg = ctx.createRadialGradient(40, 32, 8, 46, 46, 46);
  bg.addColorStop(0, isPanic ? '#7f1d1d' : '#334155');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 92, 92);

  const bodyHex = `#${trait.bodyColor.toString(16).padStart(6, '0')}`;
  const subHex = `#${trait.subColor.toString(16).padStart(6, '0')}`;
  const skinHex = isPanic ? '#f87171' : `#${trait.headColor.toString(16).padStart(6, '0')}`;

  ctx.fillStyle = bodyHex;
  ctx.beginPath(); ctx.ellipse(46, 86, trait.id === TRAIT_TYPES.GYMBRO ? 36 : 29, 24, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = subHex;
  ctx.beginPath(); ctx.ellipse(46, 70, 14, 7, 0, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = skinHex;
  ctx.beginPath(); ctx.arc(21, 47, 7, 0, Math.PI * 2); ctx.arc(71, 47, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(46, 46, 24, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.beginPath(); ctx.ellipse(37, 34, 8, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(244, 63, 94, 0.36)';
  ctx.beginPath(); ctx.ellipse(30, 51, 6, 3.8, 0, 0, Math.PI * 2); ctx.ellipse(62, 51, 6, 3.8, 0, 0, Math.PI * 2); ctx.fill();

  if (trait.id === TRAIT_TYPES.ELDER) {
    ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(46, 33, 23, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(22, 30, 48, 5);
  } else if (trait.id === TRAIT_TYPES.GYMBRO) {
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(46, 29, 17, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(23, 28, 46, 6);
  } else if (trait.id === TRAIT_TYPES.DRUNK) {
    ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.arc(46, 32, 23, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ef4444'; ctx.fillRect(23, 30, 46, 5);
  } else if (trait.id === TRAIT_TYPES.IDOL) {
    ctx.fillStyle = '#f472b6'; ctx.beginPath(); ctx.arc(46, 36, 25, Math.PI * 0.92, Math.PI * 0.08); ctx.fill();
  } else {
    ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(46, 33, 23.5, Math.PI, 0); ctx.fill();
  }

  ctx.strokeStyle = ctx.fillStyle = '#111827';
  ctx.lineWidth = 2.6;
  if (isPanic) {
    ctx.beginPath();
    ctx.moveTo(32, 41); ctx.lineTo(39, 45); ctx.lineTo(32, 49);
    ctx.moveTo(60, 41); ctx.lineTo(53, 45); ctx.lineTo(60, 49);
    ctx.stroke();
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.ellipse(46, 58, 7, 5, 0, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(36, 45, 3.4, 0, Math.PI * 2); ctx.arc(56, 45, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(37.2, 43.8, 1.2, 0, Math.PI * 2); ctx.arc(57.2, 43.8, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(46, 55, 5, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
  }
  ctx.fillStyle = trait.id === TRAIT_TYPES.DRUNK ? '#ef4444' : '#e09f7d';
  ctx.beginPath(); ctx.arc(46, 49, 3.5, 0, Math.PI * 2); ctx.fill();
}
