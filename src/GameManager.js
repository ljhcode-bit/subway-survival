import * as THREE from 'three';
import { BALANCE, PHASES, PHASE_TIMES, STATIONS, TRAIT_TYPES, getRandomTrait, getTraitByIndex } from './Config.js';
import { Passenger } from './Passenger.js';
import { BotAI } from './BotAI.js';
import { CrushBattleManager } from './CrushBattle.js';
import { AisleObstacles } from './AisleObstacles.js';
import { resolveAislePhysics, executeTraitSkill } from './PhysicsAndSkills.js';

export class GameManager {
  constructor(scene, subwayCar, platformStation, sceneryManager, uiManager, soundManager) {
    Object.assign(this, { scene, subwayCar, platform: platformStation, scenery: sceneryManager, ui: uiManager, sound: soundManager });
    this.botAI = new BotAI(this);
    this.obstacles = new AisleObstacles(scene, uiManager);
    this.shakeIntensity = 0;
    this.addShake = (amt) => { this.shakeIntensity = Math.min(1.2, this.shakeIntensity + amt); };
    this.crushManager = new CrushBattleManager(this.ui, this.sound, this.addShake);

    Object.assign(this, {
      passengers: [], player: null, stationIndex: 0, survivedStations: 0,
      phase: PHASES.DRIVE, phaseDuration: PHASE_TIMES.DRIVE, phaseElapsed: 0,
      tellsTriggered: false, brakePulsesDone: 0, currentImpulseX: 0, isGameOver: false,
      keys: {}, spaceDownTime: 0, lastSpaceTapTime: 0, spaceHandledTap: false,
    });
    this._bindInputs();
    this.ui.restartBtn.addEventListener('click', () => this.startNewGame());
    this.ui.muteBtn?.addEventListener('click', () => this.ui.setSoundIcon(this.sound.toggleMute()));
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'Slash' || (e.shiftKey && e.key === '?')) return this.ui.toggleGuideModal();
      if (e.code === 'KeyB') { const z = this.scenery.cycleZone(); if (this.player) this.ui.spawnFloatingText(this.player, `VIEW: ${z}`, 'normal', 1.0); return; }
      if (this.isGameOver) return;
      if (e.code === 'Space') { this.spaceDownTime = performance.now(); this.spaceHandledTap = false; this._handleSpacePress(); }
      else if (e.code === 'KeyE' && this.player) this.useCharacterSkill(this.player);
      else if (/^Digit[1-5]$/.test(e.code) && this.player) { const spec = getTraitByIndex(Number(e.code.slice(5))); this.player.applyTrait(spec); this.player.skillCooldownTimer = 0; this.ui.spawnFloatingText(this.player, spec.name, 'pink', 1.1); }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'Space' && this.player) this.player.isHoldingStrap = false; });
  }
  _handleSpacePress() {
    const p = this.player;
    if (!p || p.isEliminated || p.isExhausted) return;
    if (p.inCrushTower) { this.crushManager.mashSpace(p); this.spaceHandledTap = true; return; }
    if (p.seatSlot) { p.standUp(0.68, 2.0); this.spaceHandledTap = true; return; }
    const emptySlot = this._findNearestSlot(p.position, 0.98, true);
    if (emptySlot) {
      if (p.stunTimer > 0) this.ui.spawnFloatingText(p, '쥐남 스턴!', 'danger', 1.0);
      else if (!p.canFitInSeat(emptySlot)) this.ui.spawnFloatingText(p, '좁아서 착석 불가!', 'warn', 1.2);
      else if (p.sitOnSeat(emptySlot)) { this.onPassengerSeated(p, emptySlot); this.spaceHandledTap = true; }
      return;
    }
    const [now, occ] = [performance.now(), this._findNearestSlot(p.position, 0.96, false)];
    if (occ && !occ.isPlatformBench && now - this.lastSpaceTapTime <= BALANCE.DOUBLE_TAP_MS && this.crushManager.tryMountSeat(p, occ)) { this.spaceHandledTap = true; this.lastSpaceTapTime = 0; return; }
    this.lastSpaceTapTime = now;
  }
  _findNearestSlot(pos, maxR, wantEmpty) {
    let [best, minD] = [null, maxR];
    const allSlots = this.phase === PHASES.STOP && this.platform.isDocked ? [...this.subwayCar.seatSlots, ...this.platform.benchSlots] : this.subwayCar.seatSlots;
    for (const s of allSlots) {
      if (s.isBlocked || (wantEmpty ? !s.available : s.available)) continue;
      const d = Math.hypot(pos.x - s.position.x, pos.z - (s.position.z + Math.cos(s.facingYaw ?? 0) * 0.34));
      if (d <= minD) [best, minD] = [s, d];
    }
    return best;
  }

  startNewGame() {
    this.crushManager.reset();
    for (const p of this.passengers) p.dispose();
    this.passengers = []; this.ui.clearAllBubbles(); this.ui.hideResultModal();
    this.subwayCar.resetSeats(); this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 18;
    this.platform.reset(); this.obstacles.reset();
    Object.assign(this, { stationIndex: 0, survivedStations: 0, isGameOver: false, currentImpulseX: 0, shakeIntensity: 0 });
    this.scenery.setZone(STATIONS[0].zone, true);

    // 16 Dual Facing Seats: 13 occupied at start (leaving 3 open seats for dynamic diagonal dash!)
    const indices = this.subwayCar.seatSlots.map((_, idx) => idx).sort(() => Math.random() - 0.5);
    let seatedCount = 0;
    for (const slotIdx of indices) {
      if (seatedCount >= 13) break;
      const slot = this.subwayCar.seatSlots[slotIdx];
      let trait = slot.isPriority && Math.random() < 0.55 ? getTraitByIndex(3) : getRandomTrait();
      if (trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot && !slot.leftSlot.available && !slot.rightSlot.available) trait = getTraitByIndex(1);
      const npc = new Passenger(this.scene, { id: `npc_${seatedCount}`, trait, x: slot.position.x, z: slot.position.z });
      if (npc.sitOnSeat(slot)) { this.passengers.push(npc); seatedCount++; } else npc.dispose();
    }

    this.player = new Passenger(this.scene, { id: 'player', isPlayer: true, isCompetitor: true, trait: getRandomTrait(), x: -0.6, z: 0.15 });
    this.passengers.push(this.player);
    [-3.8, -2.3, 0.9, 2.4, 3.8].forEach((bx, i) =>
      this.passengers.push(new Passenger(this.scene, { id: `rival_${i + 1}`, isCompetitor: true, trait: getRandomTrait(), x: bx, z: (i % 2 === 0 ? -0.32 : 0.35) }))
    );
    this._enterPhase(PHASES.DRIVE);
  }

  _enterPhase(newPhase) {
    Object.assign(this, { phase: newPhase, phaseElapsed: 0, phaseDuration: PHASE_TIMES[newPhase] });
    const nextStation = STATIONS[(this.stationIndex + 1) % STATIONS.length];

    if (newPhase === PHASES.DRIVE) {
      this.tellsTriggered = false; this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 19;
      this.scenery.setZone(STATIONS[this.stationIndex].zone); this.botAI.assignStationAlighters(this.passengers);
    } else if (newPhase === PHASES.BRAKE) {
      this.brakePulsesDone = 0; this.subwayCar.trainSpeed = 11;
    } else if (newPhase === PHASES.STOP) {
      this.subwayCar.trainSpeed = 0; this.subwayCar.setDoorsOpen(true);
      this.platform.arriveAtStation(nextStation.name);
      this.sound.playDoorChime();
      this.botAI.triggerStopPhaseAlight(this.passengers, this.ui);
      this._sweepExhausted(); this._applyStationShrinkAndVillains();
    } else if (newPhase === PHASES.DEPART) {
      this.subwayCar.setDoorsOpen(false); this.sound.playDoorChime(); this.subwayCar.trainSpeed = 7;
      // Instant Left-Behind Elimination for anyone still outside on the platform (Z < -2.32 or on platform bench)!
      let playerLeftBehind = false;
      for (let i = this.passengers.length - 1; i >= 0; i--) {
        const p = this.passengers[i];
        const leftOutside = p.onPlatformBench || p.position.z < -2.32;
        if (p.isExitingTrain || leftOutside || (!p.isCompetitor && !p.seatSlot && Math.abs(p.position.x) > 4.5)) {
          if (p.isPlayer && leftOutside) playerLeftBehind = true;
          if (p.seatSlot) p.seatSlot.occupant = null;
          p.isEliminated = true; p.dispose(); this.passengers.splice(i, 1);
        }
      }
      this.platform.departStation();
      this.survivedStations++;
      if (playerLeftBehind) return this._endGame(false, '바깥 승강장 벤치에서 힐링하다 문이 닫혀 홀로 낙오(Left Behind)되었습니다!');
      this._checkWinOrLoss();
    }
  }

  _sweepExhausted() {
    for (const p of this.passengers) {
      if (p.isEliminated || !p.isCompetitor || (!p.isExhausted && p.stamina > 0)) continue;
      if (p.seatSlot) p.standUp(0.65, 1.0);
      p.isExitingTrain = true; this.ui.spawnFloatingText(p, '탈진 하차!', 'danger', 1.6);
      if (p.isPlayer) setTimeout(() => { if (!this.isGameOver && this.player?.isExitingTrain) { this.player.isEliminated = true; this._endGame(false, '다리 힘이 풀려 하차 인파에 휩쓸려 내렸습니다!'); } }, 1400);
    }
  }
  _applyStationShrinkAndVillains() {
    const unblocked = this.subwayCar.getUnblockedSeatCount();
    if (unblocked > Math.max(2, this.getAliveCompetitors().length)) {
      for (const s of this.subwayCar.blockRandomSeats(unblocked > 8 ? 2 : 1)) if (s.occupant) { const v = s.occupant; v.standUp(0.72, 2.5); this.ui.spawnFloatingText(v, '좌석 폐쇄 X', 'danger', 1.4); }
    }
    const freeSlots = this.subwayCar.seatSlots.filter((s) => !s.isBlocked && s.available);
    if (freeSlots.length > 1) {
      const doorPos = this.subwayCar.doorPositions[Math.floor(Math.random() * 2)];
      const newcomer = new Passenger(this.scene, { id: `v_${Date.now()}`, trait: [getTraitByIndex(4), getTraitByIndex(2), getTraitByIndex(5)][Math.floor(Math.random() * 3)], x: doorPos.x * 0.72, z: -0.4 });
      this.passengers.push(newcomer);
      const fit = freeSlots.filter((s) => newcomer.canFitInSeat(s));
      if (fit.length) newcomer.sitOnSeat(fit[Math.floor(Math.random() * fit.length)]);
    }
  }

  onPassengerSeated(p, slot) {
    if (slot.isPlatformBench) return this.ui.spawnFloatingText(p, '+FAST HEAL!', 'green', 1.5);
    const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
    if (p.trait.id === TRAIT_TYPES.GYMBRO) neighbors.forEach((n) => this.ui.spawnFloatingText(n, '거구 압박!', 'danger', 1.2));
    else if (p.trait.id === TRAIT_TYPES.DRUNK) neighbors.forEach((n) => this.ui.spawnFloatingText(n, '술냄새!', 'green', 1.2));
    else if (p.trait.id === TRAIT_TYPES.IDOL || neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)) this.ui.spawnFloatingText(p, '심쿵 힐링!', 'pink', 1.3);
  }
  useCharacterSkill(u) { executeTraitSkill(u, this.passengers, this.subwayCar.seatSlots, this.ui, this.sound, this.addShake); }
  getAliveCompetitors() { return this.passengers.filter((p) => p.isCompetitor && !p.isEliminated); }
  _checkWinOrLoss() {
    if (this.isGameOver) return;
    if (!this.player || this.player.isEliminated) return this._endGame(false, '체력이 바닥나 지옥철에서 탈락했습니다!');
    const alive = this.getAliveCompetitors();
    if (alive.length <= 1 && alive[0] === this.player) this._endGame(true, '모든 입석 경쟁자를 물리치고 최후의 좌석 지배자가 되었습니다!');
  }
  _endGame(isWin, desc) {
    this.isGameOver = true;
    this.ui.showResultModal({ isWin, title: isWin ? '최후의 1인 우승!' : '탈락 (GAME OVER)', desc, statsText: `생존 정거장: ${this.survivedStations}개 역 | 역할: ${this.player?.trait.name || '-'}` });
  }

  update(dt) {
    if (!this.player) return;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    const rem = Math.max(0, this.phaseDuration - this.phaseElapsed);

    if (!this.isGameOver) {
      this._updatePhase(dt, rem);
      this._updatePlayerInput(dt);
      this.crushManager.update(dt);
      this.botAI.update(dt, this.phase, this.phaseElapsed, rem, this.subwayCar, this.platform, this.passengers);
      resolveAislePhysics(this.passengers, this.subwayCar.bounds, dt, this.phase === PHASES.STOP, this.platform);
      this.obstacles.update(dt, this.passengers, this.subwayCar.bounds, this.subwayCar.trainSpeed);
    }

    const cbs = { onCramp: (p) => this.ui.spawnFloatingText(p, '쥐났다!', 'danger', 1.4), onStressBurst: (p) => this.ui.spawnFloatingText(p, '멘탈 폭발!', 'danger', 1.4), onExhausted: (p) => { this.ui.spawnFloatingText(p, '탈진!', 'danger', 1.5); if (this.phase === PHASES.STOP) this._sweepExhausted(); } };
    for (const p of this.passengers) p.updateGaugesAndVisuals(dt, cbs);

    this.currentImpulseX = THREE.MathUtils.lerp(this.currentImpulseX, 0, dt * 4.5);
    this.subwayCar.update(dt, this.currentImpulseX);
    this.platform.update(dt);
    this.scenery.update(dt, this.subwayCar.trainSpeed);
    this.sound.updateRailSound(dt, this.subwayCar.trainSpeed, this.scenery.currentZone);
    this._refreshUI(dt, rem);
  }

  _updatePhase(dt, rem) {
    this.phaseElapsed += dt;
    if (this.phase === PHASES.DRIVE) {
      if (!this.tellsTriggered && this.phaseElapsed >= 8.5) { this.tellsTriggered = true; this.botAI.triggerAlightTells(this.passengers); }
      if (rem <= 0) this._enterPhase(PHASES.BRAKE);
    } else if (this.phase === PHASES.BRAKE) {
      if (this.brakePulsesDone === 0 && this.phaseElapsed >= 1.5) { this.brakePulsesDone = 1; this._applyBrake(-11.5); }
      else if (this.brakePulsesDone === 1 && this.phaseElapsed >= 3.6) { this.brakePulsesDone = 2; this._applyBrake(9.5); }
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(12, 1.0, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) this._enterPhase(PHASES.STOP);
    } else if (this.phase === PHASES.STOP && rem <= 0) this._enterPhase(PHASES.DEPART);
    else if (this.phase === PHASES.DEPART) {
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(3, 18, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) { this.stationIndex = (this.stationIndex + 1) % STATIONS.length; this._enterPhase(PHASES.DRIVE); }
    }
  }

  _applyBrake(forceX) {
    this.currentImpulseX = forceX; this.addShake(0.55); this.sound.playBrakeScreech();
    this.crushManager.onEmergencyBrake();
    this.obstacles.applyTrainImpulse(forceX);
    for (const p of this.passengers) if (!p.isEliminated && !p.seatSlot && (!p.isHoldingStrap || p.isExhausted)) { p.velocity.x += forceX * (p.trait.brakeResist || 1.0); p.velocity.z += (Math.random() - 0.5) * 2.2; }
  }

  _updatePlayerInput(dt) {
    const p = this.player;
    if (!p || p.isEliminated || p.isExitingTrain || p.inCrushTower) return;
    p.isHoldingStrap = this.keys['Space'] && !this.spaceHandledTap && !p.seatSlot && !p.isExhausted && p.stunTimer <= 0 && p.position.z > -2.0 && performance.now() - this.spaceDownTime > 160;
    if (p.seatSlot || p.isHoldingStrap) return;
    let mx = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    let mz = (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0);
    if (!mx && !mz) return;
    const len = Math.hypot(mx, mz); mx /= len; mz /= len;
    const spd = p.trait.speed * (p.isExhausted ? 0.34 : 1) * (p.stunTimer > 0 ? 0.45 : 1) * (p.charmSlowTimer > 0 ? 0.35 : 1);
    if (p.trait.id === TRAIT_TYPES.DRUNK) mx += Math.sin(p.animTime * 5.2) * 0.25;
    p.velocity.x = THREE.MathUtils.lerp(p.velocity.x, mx * spd, dt * 18);
    p.velocity.z = THREE.MathUtils.lerp(p.velocity.z, mz * spd, dt * 18);
    p.facingAngle = Math.atan2(mx, mz);
  }

  _refreshUI(dt, rem) {
    const cur = STATIONS[this.stationIndex];
    const next = STATIONS[(this.stationIndex + 1) % STATIONS.length];
    this.ui.updateTopPill({ curName: cur.name, nextName: next.name, phase: this.phase, timer: rem, survivorCount: this.getAliveCompetitors().length, openSeats: this.subwayCar.getAvailableSeatCount() });
    this.ui.updatePlayerHUD(this.player, this.phase === PHASES.BRAKE);
    this.ui.update3DOverlays(this.crushManager.getActiveTowers(), this.subwayCar.doorPositions, this.phase, rem);
    this.ui.updateFloatingBubbles(dt);
  }
}
