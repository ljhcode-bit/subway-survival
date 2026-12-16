import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

export const BOLT_SVG = `<svg viewBox="0 0 16 16" width="12" height="12"><path fill="#fde047" d="M5 1v7h2.5v7L13 6.5H9.8L12 1z"/></svg>`;
export const WARN_SVG = `<svg viewBox="0 0 16 16" width="12" height="12" style="vertical-align:-2px"><path fill="#fef08a" d="M8 1 1 14h14L8 1zm-.8 5h1.6v4H7.2V6zm0 5.2h1.6v1.6H7.2v-1.6z"/></svg>`;
export const ARROW_SVG = `<span class="arrow-svg"><svg viewBox="0 0 16 16" width="13" height="13"><path fill="currentColor" d="M2 7h8.6L7.3 3.7 8.7 2.3 14.4 8l-5.7 5.7-1.4-1.4L10.6 9H2z"/></svg></span>`;
export const WIN_TROPHY_SVG = `<svg viewBox="0 0 48 48" width="52" height="52"><path fill="#fbbf24" d="M14 6h20v12a10 10 0 0 1-20 0V6zm-6 4h6v6a6 6 0 0 1-6-6zm32 0v6a6 6 0 0 1-6 6v-6h6zM21 28h6v8h7v4H14v-4h7v-8z"/></svg>`;
export const LOSE_TRAIN_SVG = `<svg viewBox="0 0 48 48" width="52" height="52"><path fill="#fb7185" d="M12 6h24a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6l4 4h-6l-4-4H18l-4 4H8l4-4a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6zm2 8v10h20V14H14zm3 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm14 0a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>`;

// Role-Specific Pure SVG Skill Icons!
export const ROLE_SKILL_SVGS = {
  [TRAIT_TYPES.OFFICE]: `<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#60a5fa" d="M12 4V1L8 5l4 4V6c3.3 0 6 2.7 6 6 0 1-.25 1.97-.7 2.8l1.46 1.46A7.93 7.93 0 0 0 20 12c0-4.42-3.58-8-8-8zm-6.76 3.74L3.78 6.28A7.93 7.93 0 0 0 2 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3c-3.3 0-6-2.7-6-6 0-1 .25-1.97.76-2.8z"/></svg>`,
  [TRAIT_TYPES.GYMBRO]: `<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#f87171" d="M4 7v10l-3-5 3-5zm16 0 3 5-3 5V7zM9 6h6l2 5-2 7H9l-2-7 2-5zm-3 4 1.5 2L6 14V10zm12 0v4l-1.5-2L18 10z"/></svg>`,
  [TRAIT_TYPES.ELDER]: `<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#fbbf24" d="M4 9c-1.1 0-2 .9-2 2v2c0 1.1.9 2 2 2h1v4h2v-4h1l5 3V6L8 9H4zm12.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM19 5.5v1.8c2 .86 3.4 2.84 3.4 5.2s-1.4 4.34-3.4 5.2v1.8c3-.95 5.2-3.73 5.2-7s-2.2-6.05-5.2-7z"/></svg>`,
  [TRAIT_TYPES.DRUNK]: `<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#a3e635" d="M7 14a4 4 0 0 1-.8-7.92A5.5 5.5 0 0 1 16.8 5.2 4.5 4.5 0 1 1 18 14H7zm3 3c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm5 1a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/></svg>`,
  [TRAIT_TYPES.IDOL]: `<svg viewBox="0 0 24 24" width="26" height="26"><path fill="#f472b6" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
};

// Dedicated Offscreen Live 3D Head & Shoulders Renderer so the bottom-left portrait 100% matches the player's actual 3D skin, hair, glasses, outfit, and expression!
export class LivePortraitRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setSize(96, 96, false);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 0.1, 10);
    this.camera.position.set(0, 1.16, 1.12);
    this.camera.lookAt(0, 1.11, 0);

    const amb = new THREE.AmbientLight(0xffffff, 0.95);
    const key = new THREE.DirectionalLight(0xfff5eb, 1.35);
    key.position.set(0.6, 1.8, 1.5);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rim.position.set(-0.8, 1.4, -1.0);
    this.scene.add(amb, key, rim);

    this.currentClone = null;
    this.lastSig = '';
  }

  syncAndRender(player, exprState = 'normal') {
    if (!player || !player.modelContainer) return;
    const sig = `${player.appearanceSignature}_${exprState}`;
    if (sig === this.lastSig) return;
    this.lastSig = sig;

    if (this.currentClone) this.scene.remove(this.currentClone);
    this.currentClone = player.modelContainer.clone(true);
    // Normalize heightScale inside portrait frame so short & tall characters both frame cleanly
    const hs = player.heightScale || 1.0;
    this.currentClone.position.set(0, 1.11 * (1 - hs), 0);
    this.currentClone.rotation.y = -0.14;
    this.scene.add(this.currentClone);

    this.renderer.render(this.scene, this.camera);
  }
}
