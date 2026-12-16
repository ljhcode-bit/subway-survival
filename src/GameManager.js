import * as THREE from 'three';
import { BALANCE, PHASES, PHASE_TIMES, STATIONS, TRAIT_TYPES, getRandomTrait, getTraitByIndex } from './Config.js';
import { Passenger } from './Passenger.js';
import { BotAI } from './BotAI.js';
import { CrushBattleManager } from './CrushBattle.js';
import { resolveAislePhysics, executeTraitSkill } from './PhysicsAndSkills.js';

export class GameManager {
  constructor(scene, subwayCar, sceneryManager, uiManager, soundManager) {
    Object.assign(this, { scene, subwayCar, scenery: sceneryManager, ui: uiManager, sound: soundManager });
    this.botAI = new BotAI(this);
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
    this.ui.muteBtn?.addEventListener('click', () => {
      this.ui.muteBtn.textContent = this.sound.toggleMute() ? '🔇 음소거' : '🔊 사운드';
    });
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'KeyB') {
        const z = this.scenery.cycleZone();
        if (this.player) this.ui.spawnFloatingText(this.player, `풍경: ${z}`, 'normal', 1.1);
        return;
      }
      if (this.isGameOver) return;
      if (e.code === 'Space') { this.spaceDownTime = performance.now(); this.spaceHandledTap = false; this._handleSpacePress(); }
      else if (e.code === 'KeyE' && this.player) this.useCharacterSkill(this.player);
      else if (/^Digit[1-5]$/.test(e.code) && this.player) {
        const spec = getTraitByIndex(Number(e.code.slice(5)));
        this.player.applyTrait(spec); this.player.skillCooldownTimer = 0;
        this.ui.spawnFloatingText(this.player, `${spec.emoji} ${spec.name}`, 'pink', 1.2);
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'Space' && this.player) this.player.isHoldingStrap = false; });
  }

  _handleSpacePress() {
    const p = this.player;
    if (!p || p.isEliminated || p.isExhausted) return;
    if (p.inCrushTower) { this.crushManager.mashSpace(p); this.spaceHandledTap = true; return; }
    if (p.seatSlot) { p.standUp(0.75, 2.0); this.spaceHandledTap = true; return; }

    const emptySlot = this._findNearestSlot(p.position, 0.95, true);
    if (emptySlot) {
      if (p.stunTimer > 0) this.ui.spawnFloatingText(p, '쥐나서 착석 불가!', 'danger', 1.1);
      else if (!p.canFitInSeat(emptySlot)) this.ui.spawnFloatingText(p, '좁아서 못 앉음! (거구)', 'warn', 1.3);
      else if (p.sitOnSeat(emptySlot)) { this.onPassengerSeated(p, emptySlot); this.spaceHandledTap = true; }
      return;
    }

    const now = performance.now();
    const occupiedSlot = this._findNearestSlot(p.position, 0.94, false);
    if (occupiedSlot && now - this.lastSpaceTapTime <= BALANCE.DOUBLE_TAP_MS && this.crushManager.tryMountSeat(p, occupiedSlot)) {
      this.spaceHandledTap = true;
      this.lastSpaceTapTime = 0;
      return;
    }
    this.lastSpaceTapTime = now;
  }

  _findNearestSlot(pos, maxR, wantEmpty) {
    let [best, minD] = [null, maxR];
    for (const s of this.subwayCar.seatSlots) {
      if (s.isBlocked || (wantEmpty ? !s.available : s.available)) continue;
      const d = Math.hypot(pos.x - s.position.x, pos.z - (s.position.z + 0.36));
      if (d <= minD) [best, minD] = [s, d];
    }
    return best;
  }

  startNewGame() {
    this.crushManager.reset();
    for (const p of this.passengers) p.dispose();
    this.passengers = []; this.ui.clearAllBubbles(); this.ui.hideResultModal();
    this.subwayCar.resetSeats(); this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 18;
    Object.assign(this, { stationIndex: 0, survivedStations: 0, isGameOver: false, currentImpulseX: 0, shakeIntensity: 0 });
    this.scenery.setZone(STATIONS[0].zone, true);

    let seatedCount = 0;
    for (const slotIdx of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5)) {
      if (seatedCount >= 8) break;
      const slot = this.subwayCar.seatSlots[slotIdx];
      let trait = slot.isPriority && Math.random() < 0.55 ? getTraitByIndex(3) : getRandomTrait();
      if (trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot && !slot.leftSlot.available && !slot.rightSlot.available) trait = getTraitByIndex(1);
      const npc = new Passenger(this.scene, { id: `npc_${seatedCount}`, trait, x: slot.position.x, z: slot.position.z + 0.1 });
      if (npc.sitOnSeat(slot)) { this.passengers.push(npc); seatedCount++; } else npc.dispose();
    }
    this.player = new Passenger(this.scene, { id: 'player', isPlayer: true, isCompetitor: true, trait: getRandomTrait(), x: 0, z: 0.72 });
    this.passengers.push(this.player);
    [-3.5, -1.9, -0.8, 1.4, 3.2].forEach((bx, i) => this.passengers.push(new Passenger(this.scene, { id: `rival_${i + 1}`, isCompetitor: true, trait: getRandomTrait(), x: bx, z: 0.42 + (i % 2) * 0.52 })));
    this._enterPhase(PHASES.DRIVE);
  }

  _enterPhase(newPhase) {
    Object.assign(this, { phase: newPhase, phaseElapsed: 0, phaseDuration: PHASE_TIMES[newPhase] });
    if (newPhase === PHASES.DRIVE) {
      this.tellsTriggered = false; this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 19;
      this.scenery.setZone(STATIONS[this.stationIndex].zone); this.botAI.assignStationAlighters(this.passengers);
    } else if (newPhase === PHASES.BRAKE) {
      this.brakePulsesDone = 0; this.subwayCar.trainSpeed = 11;
    } else if (newPhase === PHASES.STOP) {
      this.subwayCar.trainSpeed = 0; this.subwayCar.setDoorsOpen(true); this.sound.playDoorChime();
      this.botAI.triggerStopPhaseAlight(this.passengers, this.ui);
      this._sweepExhausted(); this._applyStationShrinkAndVillains();
    } else if (newPhase === PHASES.DEPART) {
      this.subwayCar.setDoorsOpen(false); this.sound.playDoorChime(); this.subwayCar.trainSpeed = 7;
      for (let i = this.passengers.length - 1; i >= 0; i--) {
        const p = this.passengers[i];
        if (p.isExitingTrain || (!p.isCompetitor && !p.seatSlot && Math.abs(p.position.x) > 4.2)) { p.isEliminated = true; p.dispose(); this.passengers.splice(i, 1); }
      }
      this.survivedStations++; this._checkWinOrLoss();
    }
  }

  _sweepExhausted() {
    for (const p of this.passengers) {
      if (p.isEliminated || !p.isCompetitor || (!p.isExhausted && p.stamina > 0)) continue;
      if (p.seatSlot) p.standUp(0.7, 1.0);
      p.isExitingTrain = true; this.ui.spawnFloatingText(p, '강제 하차 탈락!!', 'danger', 1.8);
      if (p.isPlayer) setTimeout(() => { if (!this.isGameOver && this.player?.isExitingTrain) { this.player.isEliminated = true; this._endGame(false, '다리 힘이 풀려 하차 인파에 휩쓸려 내렸습니다...'); } }, 1500);
    }
  }
  _applyStationShrinkAndVillains() {
    const openSeats = this.subwayCar.getAvailableSeatCount();
    if (openSeats > Math.max(1, this.getAliveCompetitors().length - 1)) {
      for (const s of this.subwayCar.blockRandomSeats(this.survivedStations >= 1 && openSeats > 5 ? 2 : 1)) if (s.occupant) { const v = s.occupant; v.standUp(0.8, 2.8); this.ui.spawnFloatingText(v, '수리 중 X 폐쇄!', 'danger', 1.5); }
    }
    const doorPos = this.subwayCar.doorPositions[Math.floor(Math.random() * 2)];
    const freeSlots = this.subwayCar.seatSlots.filter((s) => !s.isBlocked && s.available);
    if (freeSlots.length > 1) {
      const newcomer = new Passenger(this.scene, { id: `v_${Date.now()}`, trait: [getTraitByIndex(4), getTraitByIndex(2), getTraitByIndex(5)][Math.floor(Math.random() * 3)], x: doorPos.x * 0.78, z: -0.55 });
      this.passengers.push(newcomer);
      const fit = freeSlots.filter((s) => newcomer.canFitInSeat(s));
      if (fit.length) newcomer.sitOnSeat(fit[Math.floor(Math.random() * fit.length)]); else newcomer.velocity.set(doorPos.x < 0 ? 2.2 : -2.2, 0, 1.2);
    }
  }

  onPassengerSeated(p, slot) {
    const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
    if (p.trait.id === TRAIT_TYPES.GYMBRO) neighbors.forEach((n) => this.ui.spawnFloatingText(n, '거구 압박!!', 'danger', 1.3));
    else if (p.trait.id === TRAIT_TYPES.DRUNK) neighbors.forEach((n) => this.ui.spawnFloatingText(n, '술냄새!!', 'green', 1.3));
    else if (p.trait.id === TRAIT_TYPES.IDOL || neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)) this.ui.spawnFloatingText(p, '심쿵 힐링♥', 'pink', 1.4);
  }

  useCharacterSkill(u) { executeTraitSkill(u, this.passengers, this.subwayCar.seatSlots, this.ui, this.sound, this.addShake); }
  getAliveCompetitors() { return this.passengers.filter((p) => p.isCompetitor && !p.isEliminated); }
  _checkWinOrLoss() {
    if (this.isGameOver) return;
    if (!this.player || this.player.isEliminated) return this._endGame(false, '체력이 바닥나 지옥철 인파에 밀려 하차당했습니다!');
    const alive = this.getAliveCompetitors();
    if (alive.length <= 1 && alive[0] === this.player) this._endGame(true, '모든 입석 경쟁자가 내리고 지옥철 최후의 좌석 지배자가 되었습니다!');
  }
  _endGame(isWin, desc) {
    this.isGameOver = true;
    this.ui.showResultModal({ isWin, title: isWin ? '최후의 1인 우승!' : '강제 하차 (게임 오버)', desc, statsText: `버틴 정거장: ${this.survivedStations}개 역 | 특성: ${this.player?.trait.emoji} ${this.player?.trait.name}` });
  }

  update(dt) {
    if (!this.player) return;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    if (!this.isGameOver) {
      this._updatePhase(dt);
      this._updatePlayerInput(dt);
      this.crushManager.update(dt);
      this.botAI.update(dt, this.phase, this.phaseElapsed, this.subwayCar, this.passengers);
      resolveAislePhysics(this.passengers, this.subwayCar.bounds, dt);
    }
    const cbs = {
      onCramp: (p) => this.ui.spawnFloatingText(p, '쥐났다!!', 'danger', 1.5),
      onStressBurst: (p) => this.ui.spawnFloatingText(p, '멘탈 폭발!!', 'danger', 1.5),
      onExhausted: (p) => { this.ui.spawnFloatingText(p, '탈진!!', 'danger', 1.6); if (this.phase === PHASES.STOP) this._sweepExhausted(); },
    };
    for (const p of this.passengers) p.updateGaugesAndVisuals(dt, cbs);
    this.currentImpulseX = THREE.MathUtils.lerp(this.currentImpulseX, 0, dt * 4.5);
    this.subwayCar.update(dt, this.currentImpulseX);
    this.scenery.update(dt, this.subwayCar.trainSpeed);
    this.sound.updateRailSound(dt, this.subwayCar.trainSpeed, this.scenery.currentZone);
    if (!this.isGameOver && this.player.isEliminated) this._checkWinOrLoss();
    this._refreshUI(dt);
  }

  _updatePhase(dt) {
    this.phaseElapsed += dt;
    const rem = this.phaseDuration - this.phaseElapsed;
    if (this.phase === PHASES.DRIVE) {
      if (!this.tellsTriggered && this.phaseElapsed >= 9.0) { this.tellsTriggered = true; this.botAI.triggerAlightTells(this.passengers); }
      if (rem <= 0) this._enterPhase(PHASES.BRAKE);
    } else if (this.phase === PHASES.BRAKE) {
      if (this.brakePulsesDone === 0 && this.phaseElapsed >= 1.7) { this.brakePulsesDone = 1; this._applyBrake(-11.5); }
      else if (this.brakePulsesDone === 1 && this.phaseElapsed >= 3.9) { this.brakePulsesDone = 2; this._applyBrake(9.5); }
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(12, 1.2, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) this._enterPhase(PHASES.STOP);
    } else if (this.phase === PHASES.STOP && rem <= 0) this._enterPhase(PHASES.DEPART);
    else if (this.phase === PHASES.DEPART) {
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(3, 18, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) { this.stationIndex = (this.stationIndex + 1) % STATIONS.length; this._enterPhase(PHASES.DRIVE); }
    }
  }

  _applyBrake(forceX) {
    this.currentImpulseX = forceX; this.addShake(0.55); this.sound.playBrakeScreech(); this.crushManager.onEmergencyBrake();
    for (const p of this.passengers) if (!p.isEliminated && !p.seatSlot && (!p.isHoldingStrap || p.isExhausted)) { p.velocity.x += forceX * (p.trait.brakeResist || 1.0); p.velocity.z += (Math.random() - 0.5) * 2.4; }
  }

  _updatePlayerInput(dt) {
    const p = this.player;
    if (!p || p.isEliminated || p.isExitingTrain || p.inCrushTower) return;
    p.isHoldingStrap = this.keys['Space'] && !this.spaceHandledTap && !p.seatSlot && !p.isExhausted && p.stunTimer <= 0 && performance.now() - this.spaceDownTime > 160;
    if (p.seatSlot || p.isHoldingStrap) return;
    let mx = (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0) - (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0);
    let mz = (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0) - (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0);
    if (!mx && !mz) return;
    const len = Math.hypot(mx, mz); mx /= len; mz /= len;
    const spd = p.trait.speed * (p.isExhausted ? 0.32 : 1) * (p.stunTimer > 0 ? 0.45 : 1) * (p.charmSlowTimer > 0 ? 0.35 : 1);
    if (p.trait.id === TRAIT_TYPES.DRUNK) mx += Math.sin(p.animTime * 5.2) * 0.28;
    p.velocity.x = THREE.MathUtils.lerp(p.velocity.x, mx * spd, dt * 18);
    p.velocity.z = THREE.MathUtils.lerp(p.velocity.z, mz * spd, dt * 18);
    p.facingAngle = Math.atan2(mx, mz);
  }

  _refreshUI(dt) {
    const cur = STATIONS[this.stationIndex];
    const next = STATIONS[(this.stationIndex + 1) % STATIONS.length];
    const rem = Math.max(0, this.phaseDuration - this.phaseElapsed);
    let [stationText, phaseTag, phaseClass, isAlert] = [`${cur.name} → ${next.name}`, '주행 중', '', false];
    let message = `다음 역은 ${next.name}역! 스마트폰 불빛이 꺼지고 두리번거리는 승객을 관찰하세요!`;
    if (this.phase === PHASES.BRAKE) [phaseTag, phaseClass, isAlert, message] = ['급정거 경고', 'brake', true, '급정거 주의! 손잡이(Space 홀드)를 잡으세요!'];
    else if (this.phase === PHASES.STOP) [stationText, phaseTag, phaseClass, message] = [`${next.name}역 정차`, '출입문 열림', 'stop', `${next.name}역 도착! 빈자리 착석(Space) 또는 남의 무릎 압사 침공(Space 2연타)!`];
    else if (this.phase === PHASES.DEPART) [stationText, phaseTag, phaseClass, message] = [`${next.name}역 출발`, '출입문 닫힘', 'depart', '출입문이 닫힙니다. 생존자를 확인합니다...'];

    this.ui.updateLED({ stationText, survivorCount: this.getAliveCompetitors().length, availableSeats: this.subwayCar.getAvailableSeatCount(), phaseTag, phaseClass, message, isAlert, timer: rem });
    this.ui.updatePlayerHUD(this.player, this.phase === PHASES.BRAKE);
    this.ui.updateOverlays(this.player, this.crushManager.getActiveTowers());
    this.ui.updateFloatingBubbles(dt);
  }
}
