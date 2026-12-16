import * as THREE from 'three';
import { PHASES, STATIONS } from './Config.js';
import {
  BOLT_SVG,
  WARN_SVG,
  ARROW_SVG,
  WIN_TROPHY_SVG,
  LOSE_TRAIN_SVG,
  ROLE_SKILL_SVGS,
  LivePortraitRenderer,
} from './ClayPortrait.js';

export class UIManager {
  constructor(camera) {
    this.camera = camera;
    this.projVec = new THREE.Vector3();

    this.floatingLayer = document.getElementById('floating-layer');
    this.vignetteOverlay = document.getElementById('vignette-overlay');

    this.routeLabelEl = document.getElementById('route-label');
    this.districtBadgeEl = document.getElementById('district-badge');
    this.phasePillEl = document.getElementById('phase-pill');
    this.stationDotsEl = document.getElementById('station-dots');
    this.statusSummaryEl = document.getElementById('status-summary');

    this.muteBtn = document.getElementById('mute-btn');
    this.iconSoundOn = document.getElementById('icon-sound-on');
    this.iconSoundOff = document.getElementById('icon-sound-off');
    this.guideBtn = document.getElementById('guide-btn');
    this.guideModal = document.getElementById('guide-modal');
    this.closeGuideBtn = document.getElementById('close-guide-btn');

    this.portraitCanvas = document.getElementById('portrait-canvas');
    this.livePortrait = new LivePortraitRenderer(this.portraitCanvas);
    this.stateChipEl = document.getElementById('state-chip');
    this.traitNameEl = document.getElementById('trait-name');

    this.staminaBarEl = document.getElementById('stamina-bar');
    this.staminaValEl = document.getElementById('stamina-val');
    this.numbnessBarEl = document.getElementById('numbness-bar');
    this.numbnessValEl = document.getElementById('numbness-val');
    this.stressRowEl = document.getElementById('stress-row');
    this.stressBarEl = document.getElementById('stress-bar');
    this.stressValEl = document.getElementById('stress-val');

    this.cdRingProg = document.getElementById('cd-ring-prog');
    this.skillIconBox = document.getElementById('skill-icon-box');
    this.skillCdNum = document.getElementById('skill-cd-num');
    this.skillLabel = document.getElementById('skill-label');

    this.modalEl = document.getElementById('result-modal');
    this.modalSvgWrap = document.getElementById('modal-svg-wrap');
    this.modalTitleEl = document.getElementById('modal-title');
    this.modalDescEl = document.getElementById('modal-desc');
    this.modalStatsEl = document.getElementById('modal-stats');
    this.restartBtn = document.getElementById('restart-btn');

    this.activeBubbles = [];
    this.crushBars = new Map();
    this.doorWarnEls = [];
    this.lastStationIdx = -1;
    this.lastSkillId = '';

    this.guideBtn?.addEventListener('click', () => this.toggleGuideModal());
    this.closeGuideBtn?.addEventListener('click', () => this.guideModal.classList.add('hidden'));
  }

  toggleGuideModal() { this.guideModal?.classList.toggle('hidden'); }
  setSoundIcon(muted) {
    this.iconSoundOn?.classList.toggle('hidden', muted);
    this.iconSoundOff?.classList.toggle('hidden', !muted);
  }

  projectToScreen(worldPos, offsetY = 1.6) {
    this.projVec.set(worldPos.x, worldPos.y + offsetY, worldPos.z).project(this.camera);
    return {
      x: (this.projVec.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.projVec.y * 0.5 + 0.5) * window.innerHeight,
      visible: this.projVec.z < 1.0,
    };
  }

  spawnFloatingText(passenger, text, style = 'normal', duration = 1.2) {
    if (!passenger || passenger.isEliminated) return;
    const el = document.createElement('div');
    el.className = `speech-bubble ${style}`;
    el.textContent = text;
    this.floatingLayer.appendChild(el);
    this.activeBubbles.push({ el, passenger, fixedPos: passenger.position.clone(), ttl: duration });
  }

  _renderStationProgress(stationIdx) {
    if (stationIdx === this.lastStationIdx) return;
    this.lastStationIdx = stationIdx;
    let html = '';
    STATIONS.forEach((st, idx) => {
      if (idx > 0) html += `<span class="st-line ${idx <= stationIdx ? 'done' : ''}"></span>`;
      const cls = [
        'st-node',
        idx < stationIdx ? 'done' : idx === stationIdx ? 'active' : '',
        st.isTransferEvent ? 'transfer' : '',
        idx === STATIONS.length - 1 ? 'final' : '',
      ]
        .filter(Boolean)
        .join(' ');
      html += `<span class="${cls}" title="${st.name}"></span>`;
    });
    this.stationDotsEl.innerHTML = html;
  }

  updateTopPill({ stationIdx = 0, curName, nextName, districtTag, phase, timer, survivorCount, openSeats }) {
    this.routeLabelEl.innerHTML = `${curName} ${ARROW_SVG} ${nextName}`;
    if (this.districtBadgeEl) this.districtBadgeEl.textContent = districtTag || '2호선';
    this._renderStationProgress(stationIdx);
    this.statusSummaryEl.textContent = `생존 ${survivorCount}명 · 잔여 좌석 ${openSeats}석`;

    const tStr = `${Math.max(0, timer).toFixed(1)}s`;
    if (phase === PHASES.TRANSFER) {
      this.phasePillEl.textContent = `환승 ${tStr}`;
      this.phasePillEl.className = 'phase-pill stop-urgent';
    } else if (phase === PHASES.STOP) {
      const urgent = timer <= 3.5;
      this.phasePillEl.textContent = urgent ? `문 닫힘 ${tStr}` : `정차 중 ${tStr}`;
      this.phasePillEl.className = `phase-pill ${urgent ? 'stop-urgent' : 'stop'}`;
    } else if (phase === PHASES.BRAKE) {
      this.phasePillEl.textContent = `급정거 ${tStr}`;
      this.phasePillEl.className = 'phase-pill brake';
    } else if (phase === PHASES.DEPART) {
      this.phasePillEl.textContent = `출발 ${tStr}`;
      this.phasePillEl.className = 'phase-pill stop';
    } else {
      this.phasePillEl.textContent = `주행 중 ${tStr}`;
      this.phasePillEl.className = 'phase-pill drive';
    }
  }

  updatePlayerHUD(player, isBrakeWarning = false) {
    if (!player) return;
    const t = player.trait;
    this.traitNameEl.textContent = t.name;

    const [stam, numb, strs] = [Math.round(player.stamina), Math.round(player.numbness), Math.round(player.stress)];
    const isPanic = stam <= 30 || strs >= 70 || player.inCrushTower || player.stunTimer > 0;
    this.livePortrait.syncAndRender(player, isPanic ? 'panic' : 'normal');

    if (player.onPlatformBench) [this.stateChipEl.textContent, this.stateChipEl.className] = ['초고속 회복', 'state-chip heal'];
    else if (player.inCrushTower) [this.stateChipEl.textContent, this.stateChipEl.className] = ['압사 연타!', 'state-chip danger'];
    else if (player.seatSlot) [this.stateChipEl.textContent, this.stateChipEl.className] = ['착석 중', 'state-chip heal'];
    else if (player.isHoldingStrap) [this.stateChipEl.textContent, this.stateChipEl.className] = ['손잡이 홀드', 'state-chip'];
    else [this.stateChipEl.textContent, this.stateChipEl.className] = [isPanic ? '위기!' : '입석', `state-chip ${isPanic ? 'danger' : ''}`];

    this.staminaBarEl.style.width = this.staminaValEl.textContent = `${stam}%`;
    this.numbnessBarEl.style.width = this.numbnessValEl.textContent = `${numb}%`;
    this.stressBarEl.style.width = this.stressValEl.textContent = `${strs}%`;
    this.stressRowEl.classList.toggle('shake-danger', strs >= 70);

    // Role-specific SVG skill icon & stroke-dashoffset (r=28 -> 175.9)
    if (this.lastSkillId !== t.id) {
      this.lastSkillId = t.id;
      this.skillIconBox.innerHTML = ROLE_SKILL_SVGS[t.id] || ROLE_SKILL_SVGS.OFFICE;
    }
    this.skillLabel.textContent = t.skillName;
    const cd = player.skillCooldownTimer;
    if (cd <= 0.05) {
      this.cdRingProg.style.strokeDashoffset = '0';
      this.skillIconBox.classList.remove('cooling');
      this.skillCdNum.classList.add('hidden');
    } else {
      this.cdRingProg.style.strokeDashoffset = `${(Math.min(1, cd / t.skillCooldown) * 175.9).toFixed(1)}`;
      this.skillIconBox.classList.add('cooling');
      this.skillCdNum.textContent = cd.toFixed(1);
      this.skillCdNum.classList.remove('hidden');
    }

    this.vignetteOverlay.className = player.onPlatformBench
      ? 'vignette-heal'
      : isPanic
        ? 'vignette-danger'
        : isBrakeWarning && !player.seatSlot && !player.isHoldingStrap
          ? 'vignette-brake'
          : '';
  }

  update3DOverlays(crushTowers = [], doorPositions = [], phase = '', timer = 0) {
    const activeIds = new Set(crushTowers.map((t) => t.slot.index));
    for (const [id, el] of this.crushBars.entries()) if (!activeIds.has(id)) { el.remove(); this.crushBars.delete(id); }
    for (const t of crushTowers) {
      let bar = this.crushBars.get(t.slot.index);
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'crush-gauge-box';
        bar.innerHTML = `<div class="crush-title">${BOLT_SVG} SPACE 연타! ${BOLT_SVG}</div><div class="crush-track"><div class="crush-fill"></div></div>`;
        this.floatingLayer.appendChild(bar);
        this.crushBars.set(t.slot.index, bar);
      }
      const scr = this.projectToScreen(t.slot.position, 1.18 + t.members.length * 0.42);
      bar.style.left = `${THREE.MathUtils.clamp(scr.x, 86, window.innerWidth - 86)}px`;
      bar.style.top = `${Math.max(126, scr.y)}px`;
      bar.querySelector('.crush-fill').style.width = `${Math.round(t.gauge)}%`;
    }

    const showDoorWarn = phase === PHASES.STOP || phase === PHASES.TRANSFER;
    while (this.doorWarnEls.length < doorPositions.length) {
      const el = document.createElement('div');
      el.className = 'door-warn-pill hidden';
      this.floatingLayer.appendChild(el);
      this.doorWarnEls.push(el);
    }
    doorPositions.forEach((dPos, idx) => {
      const el = this.doorWarnEls[idx];
      if (!showDoorWarn) return el.classList.add('hidden');
      const scr = this.projectToScreen(dPos, 2.35);
      el.classList.toggle('hidden', !scr.visible);
      el.style.left = `${scr.x}px`; el.style.top = `${scr.y}px`;
      const label = phase === PHASES.TRANSFER ? '환승 마감' : '문 닫힘';
      el.innerHTML = `${WARN_SVG} ${label} ${Math.max(0, timer).toFixed(1)}s`;
    });
  }

  updateFloatingBubbles(dt) {
    for (let i = this.activeBubbles.length - 1; i >= 0; i--) {
      const b = this.activeBubbles[i];
      if ((b.ttl -= dt) <= 0) { b.el.remove(); this.activeBubbles.splice(i, 1); continue; }
      const pos = b.passenger && !b.passenger.isEliminated ? b.passenger.position : b.fixedPos;
      const scr = this.projectToScreen(pos, 1.48);
      b.el.style.left = `${THREE.MathUtils.clamp(scr.x, 76, window.innerWidth - 76)}px`;
      b.el.style.top = `${Math.max(112, scr.y)}px`;
    }
  }

  showResultModal({ isWin, title, desc, statsText }) {
    this.modalSvgWrap.innerHTML = isWin ? WIN_TROPHY_SVG : LOSE_TRAIN_SVG;
    this.modalTitleEl.textContent = title;
    this.modalDescEl.textContent = desc;
    this.modalStatsEl.textContent = statsText;
    this.modalEl.classList.remove('hidden');
  }

  hideResultModal() { this.modalEl.classList.add('hidden'); }
  clearAllBubbles() {
    for (const b of this.activeBubbles) b.el.remove();
    this.activeBubbles = [];
    for (const bar of this.crushBars.values()) bar.remove();
    this.crushBars.clear();
  }
}
