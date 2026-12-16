import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

export class UIManager {
  constructor(camera) {
    this.camera = camera;
    this.projVec = new THREE.Vector3();

    this.floatingLayer = document.getElementById('floating-layer');
    this.vignetteOverlay = document.getElementById('vignette-overlay');

    this.stationNameEl = document.getElementById('station-name');
    this.survivorCountEl = document.getElementById('survivor-count');
    this.seatCountEl = document.getElementById('seat-count');
    this.phaseTagEl = document.getElementById('led-phase-tag');
    this.ledMessageEl = document.getElementById('led-message');
    this.ledTimerEl = document.getElementById('led-timer');
    this.muteBtn = document.getElementById('mute-btn');

    this.traitAvatarEl = document.getElementById('trait-avatar');
    this.traitNameEl = document.getElementById('trait-name');
    this.traitDescEl = document.getElementById('trait-desc');
    this.stateBadgeEl = document.getElementById('player-state-badge');

    this.staminaValEl = document.getElementById('stamina-val');
    this.staminaBarEl = document.getElementById('stamina-bar');
    this.numbnessValEl = document.getElementById('numbness-val');
    this.numbnessBarEl = document.getElementById('numbness-bar');
    this.stressValEl = document.getElementById('stress-val');
    this.stressBarEl = document.getElementById('stress-bar');

    this.skillNameEl = document.getElementById('skill-name');
    this.skillDescEl = document.getElementById('skill-desc');
    this.skillCooldownEl = document.getElementById('skill-cooldown');

    this.modalEl = document.getElementById('result-modal');
    this.modalIconEl = document.getElementById('modal-icon');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalDescEl = document.getElementById('modal-desc');
    this.modalStatsEl = document.getElementById('modal-stats');
    this.restartBtn = document.getElementById('restart-btn');

    this.activeBubbles = [];
    this.crushBars = new Map();
    this.meTagEl = null;
  }

  projectToScreen(worldPos, offsetY = 1.65) {
    this.projVec.set(worldPos.x, worldPos.y + offsetY, worldPos.z);
    this.projVec.project(this.camera);
    return {
      x: (this.projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.projVec.y * 0.5 + 0.5) * window.innerHeight,
      visible: this.projVec.z < 1.0,
    };
  }

  spawnFloatingText(passenger, text, style = 'normal', duration = 1.35) {
    if (!passenger || passenger.isEliminated) return;
    const el = document.createElement('div');
    el.className = `speech-bubble ${style}`;
    el.textContent = text;
    this.floatingLayer.appendChild(el);
    this.activeBubbles.push({ el, passenger, fixedPos: passenger.position.clone(), ttl: duration });
  }

  // Sprint 1: Only render clean compact 'ME' indicator (no black competitor % tags!) + Sprint 4 Crush Battle gauges
  updateOverlays(player, crushTowers = []) {
    if (player && !player.isEliminated) {
      if (!this.meTagEl) {
        this.meTagEl = document.createElement('div');
        this.meTagEl.className = 'competitor-marker is-player';
        this.floatingLayer.appendChild(this.meTagEl);
      }
      const scr = this.projectToScreen(player.position, 1.52);
      this.meTagEl.style.display = scr.visible ? 'block' : 'none';
      this.meTagEl.style.left = `${scr.x}px`;
      this.meTagEl.style.top = `${scr.y}px`;
      this.meTagEl.textContent = `ME`;
    } else if (this.meTagEl) {
      this.meTagEl.style.display = 'none';
    }

    // Crush Battle Overhead Tug-of-War Bars
    const activeSlots = new Set(crushTowers.map((t) => t.slot.index));
    for (const [slotIdx, el] of this.crushBars.entries()) {
      if (!activeSlots.has(slotIdx)) {
        el.remove();
        this.crushBars.delete(slotIdx);
      }
    }

    for (const t of crushTowers) {
      let bar = this.crushBars.get(t.slot.index);
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'crush-gauge-box';
        bar.innerHTML = `<div class="crush-title">⚡ SPACE 연타! ⚡</div><div class="crush-track"><div class="crush-fill"></div></div>`;
        this.floatingLayer.appendChild(bar);
        this.crushBars.set(t.slot.index, bar);
      }
      const topY = 1.25 + t.members.length * 0.55;
      const scr = this.projectToScreen(t.slot.position, topY);
      bar.style.left = `${scr.x}px`;
      bar.style.top = `${scr.y}px`;
      const fill = bar.querySelector('.crush-fill');
      fill.style.width = `${Math.round(t.gauge)}%`;
    }
  }

  updateFloatingBubbles(dt) {
    for (let i = this.activeBubbles.length - 1; i >= 0; i--) {
      const b = this.activeBubbles[i];
      b.ttl -= dt;
      if (b.ttl <= 0) {
        b.el.remove();
        this.activeBubbles.splice(i, 1);
        continue;
      }
      const pos = b.passenger && !b.passenger.isEliminated ? b.passenger.position : b.fixedPos;
      const scr = this.projectToScreen(pos, 1.78);
      b.el.style.left = `${scr.x}px`;
      b.el.style.top = `${scr.y}px`;
    }
  }

  updateLED({ stationText, survivorCount, availableSeats, phaseTag, phaseClass, message, isAlert, timer }) {
    this.stationNameEl.textContent = stationText;
    this.survivorCountEl.textContent = `생존 경쟁자: ${survivorCount}명`;
    this.seatCountEl.textContent = `가용 좌석: ${availableSeats}석`;
    this.phaseTagEl.textContent = phaseTag;
    this.phaseTagEl.className = `phase-tag ${phaseClass || ''}`;
    this.ledMessageEl.textContent = message;
    this.ledMessageEl.className = `led-text ${isAlert ? 'alert' : ''}`;
    this.ledTimerEl.textContent = `${Math.max(0, timer).toFixed(1)}s`;
  }

  updatePlayerHUD(player, isBrakeWarning = false) {
    if (!player) return;
    const t = player.trait;
    this.traitAvatarEl.textContent = t.emoji;
    this.traitNameEl.textContent = t.name;
    this.traitDescEl.textContent = t.desc;

    if (player.inCrushTower) {
      this.stateBadgeEl.textContent = '⚡ 압사 배틀 중!';
      this.stateBadgeEl.className = 'state-badge stunned';
    } else if (player.isExhausted) {
      this.stateBadgeEl.textContent = '탈진 (주저앉음!)';
      this.stateBadgeEl.className = 'state-badge exhausted';
    } else if (player.stunTimer > 0) {
      this.stateBadgeEl.textContent = `스턴 (${player.stunTimer.toFixed(1)}s)`;
      this.stateBadgeEl.className = 'state-badge stunned';
    } else if (player.seatSlot) {
      this.stateBadgeEl.textContent = player.seatSlot.isPriority ? '노약자석 착석' : '일반석 착석';
      this.stateBadgeEl.className = 'state-badge seated';
    } else if (player.isHoldingStrap) {
      this.stateBadgeEl.textContent = '손잡이 홀드 중';
      this.stateBadgeEl.className = 'state-badge strap';
    } else {
      this.stateBadgeEl.textContent = '입석 이동 중';
      this.stateBadgeEl.className = 'state-badge standing';
    }

    const stam = Math.round(player.stamina);
    const numb = Math.round(player.numbness);
    const strs = Math.round(player.stress);

    this.staminaValEl.textContent = `${stam}%`;
    this.staminaBarEl.style.width = `${stam}%`;
    this.staminaBarEl.className = `gauge-fill stamina-fill ${stam <= 30 ? 'low' : ''}`;
    this.numbnessValEl.textContent = `${numb}%`;
    this.numbnessBarEl.style.width = `${numb}%`;
    this.stressValEl.textContent = `${strs}%`;
    this.stressBarEl.style.width = `${strs}%`;

    this.skillNameEl.textContent = t.skillName;
    this.skillDescEl.textContent = t.skillDesc;
    if (player.skillCooldownTimer <= 0.05) {
      this.skillCooldownEl.textContent = 'READY';
      this.skillCooldownEl.className = 'skill-cd ready';
    } else {
      this.skillCooldownEl.textContent = `${player.skillCooldownTimer.toFixed(1)}s`;
      this.skillCooldownEl.className = 'skill-cd';
    }

    let vig = '';
    if (player.seatSlot) {
      const neighbors = [player.seatSlot.leftSlot?.occupant, player.seatSlot.rightSlot?.occupant].filter(Boolean);
      if (
        (player.trait.id === TRAIT_TYPES.IDOL && neighbors.length > 0) ||
        neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)
      ) {
        vig = 'vignette-pink';
      } else if (neighbors.some((n) => n.trait.id === TRAIT_TYPES.DRUNK)) {
        vig = 'vignette-stink';
      }
    }
    if (player.stamina <= 25 || player.stress >= 78 || player.numbness >= 82 || player.inCrushTower) {
      vig = 'vignette-danger';
    } else if (!vig && isBrakeWarning && !player.seatSlot && !player.isHoldingStrap) {
      vig = 'vignette-brake';
    }
    this.vignetteOverlay.className = vig;
  }

  showResultModal({ isWin, title, desc, statsText }) {
    this.modalIconEl.textContent = isWin ? '🏆' : '🚇';
    this.modalTitleEl.textContent = title;
    this.modalDescEl.textContent = desc;
    this.modalStatsEl.textContent = statsText;
    this.modalEl.classList.remove('hidden');
  }

  hideResultModal() {
    this.modalEl.classList.add('hidden');
  }

  clearAllBubbles() {
    for (const b of this.activeBubbles) b.el.remove();
    this.activeBubbles = [];
    for (const bar of this.crushBars.values()) bar.remove();
    this.crushBars.clear();
  }
}
