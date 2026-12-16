import * as THREE from 'three';
import { TRAIT_TYPES } from './Passenger.js';

export class UIManager {
  constructor(camera) {
    this.camera = camera;
    this.projVec = new THREE.Vector3();

    this.floatingLayer = document.getElementById('floating-layer');
    this.vignetteOverlay = document.getElementById('vignette-overlay');

    // Top LED HUD
    this.stationNameEl = document.getElementById('station-name');
    this.survivorCountEl = document.getElementById('survivor-count');
    this.seatCountEl = document.getElementById('seat-count');
    this.phaseTagEl = document.getElementById('led-phase-tag');
    this.ledMessageEl = document.getElementById('led-message');
    this.ledTimerEl = document.getElementById('led-timer');

    // Bottom-Left Player ID Card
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

    // Modal
    this.modalEl = document.getElementById('result-modal');
    this.modalIconEl = document.getElementById('modal-icon');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalDescEl = document.getElementById('modal-desc');
    this.modalStatsEl = document.getElementById('modal-stats');
    this.restartBtn = document.getElementById('restart-btn');

    this.activeBubbles = [];
    this.competitorLabels = new Map();
  }

  projectToScreen(worldPos, offsetY = 1.65) {
    this.projVec.set(worldPos.x, worldPos.y + offsetY, worldPos.z);
    this.projVec.project(this.camera);

    const x = (this.projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-(this.projVec.y * 0.5) + 0.5) * window.innerHeight;
    return { x, y, visible: this.projVec.z < 1.0 };
  }

  spawnFloatingText(passenger, text, style = 'normal', duration = 1.5) {
    if (!passenger || passenger.isEliminated) return;
    const el = document.createElement('div');
    el.className = `speech-bubble ${style}`;
    el.textContent = text;
    this.floatingLayer.appendChild(el);

    this.activeBubbles.push({
      el,
      passenger,
      fixedPos: passenger.position.clone(),
      ttl: duration,
    });
  }

  updateCompetitorMarkers(passengers) {
    // 제거된 승객 라벨 정리
    for (const [id, el] of this.competitorLabels.entries()) {
      const found = passengers.find((p) => p.id === id && p.isCompetitor && !p.isEliminated);
      if (!found) {
        el.remove();
        this.competitorLabels.delete(id);
      }
    }

    // 생존 경쟁자 6인(플레이어 + 봇 5명) 머리 위 미니 이름/체력 표시
    for (const p of passengers) {
      if (!p.isCompetitor || p.isEliminated) continue;
      let labelEl = this.competitorLabels.get(p.id);
      if (!labelEl) {
        labelEl = document.createElement('div');
        labelEl.className = `competitor-marker ${p.isPlayer ? 'is-player' : ''}`;
        this.floatingLayer.appendChild(labelEl);
        this.competitorLabels.set(p.id, labelEl);
      }

      const scr = this.projectToScreen(p.position, p.isPlayer ? 1.88 : 1.76);
      if (!scr.visible) {
        labelEl.style.display = 'none';
      } else {
        labelEl.style.display = 'block';
        labelEl.style.left = `${scr.x}px`;
        labelEl.style.top = `${scr.y}px`;
        const hp = Math.ceil(p.stamina);
        labelEl.textContent = p.isPlayer
          ? `ME · ${p.trait.emoji} ${hp}%`
          : `${p.trait.emoji} 경쟁자 ${hp}%`;
      }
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
      const scr = this.projectToScreen(pos, 2.02);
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

    // 현재 상태 뱃지
    if (player.isExhausted) {
      this.stateBadgeEl.textContent = '탈진 (주저앉음!)';
      this.stateBadgeEl.className = 'state-badge exhausted';
    } else if (player.stunTimer > 0) {
      this.stateBadgeEl.textContent = `다리 쥐남 (${player.stunTimer.toFixed(1)}s)`;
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

    // 3대 게이지 바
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

    // 스킬 쿨타임
    this.skillNameEl.textContent = t.skillName;
    this.skillDescEl.textContent = t.skillDesc;
    if (player.skillCooldownTimer <= 0.05) {
      this.skillCooldownEl.textContent = 'READY';
      this.skillCooldownEl.className = 'skill-cd ready';
    } else {
      this.skillCooldownEl.textContent = `${player.skillCooldownTimer.toFixed(1)}s`;
      this.skillCooldownEl.className = 'skill-cd';
    }

    // 상태이상 화면 비네팅 연출
    let vignetteClass = '';
    if (player.seatSlot) {
      const leftOcc = player.seatSlot.leftSlot ? player.seatSlot.leftSlot.occupant : null;
      const rightOcc = player.seatSlot.rightSlot ? player.seatSlot.rightSlot.occupant : null;
      const neighbors = [leftOcc, rightOcc].filter(Boolean);
      const hasIdolHealing =
        (player.trait.id === TRAIT_TYPES.IDOL && neighbors.length > 0) ||
        neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL);
      const hasDrunkNeighbor = neighbors.some((n) => n.trait.id === TRAIT_TYPES.DRUNK);

      if (hasIdolHealing) {
        vignetteClass = 'vignette-pink';
      } else if (hasDrunkNeighbor) {
        vignetteClass = 'vignette-stink';
      }
    }

    if (player.stamina <= 25 || player.stress >= 78 || player.numbness >= 82 || player.stunTimer > 0) {
      vignetteClass = 'vignette-danger';
    } else if (!vignetteClass && isBrakeWarning && !player.seatSlot && !player.isHoldingStrap) {
      vignetteClass = 'vignette-brake';
    }

    this.vignetteOverlay.className = vignetteClass;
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
    for (const el of this.competitorLabels.values()) el.remove();
    this.competitorLabels.clear();
  }
}
