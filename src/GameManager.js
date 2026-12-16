import * as THREE from 'three';
import { BALANCE, PHASES, PHASE_TIMES, STATIONS, TRAIT_TYPES, getRandomTrait, getTraitByIndex } from './Config.js';
import { Passenger } from './Passenger.js';
import { BotAI } from './BotAI.js';
import { CrushBattleManager } from './CrushBattle.js';
import { AisleObstacles } from './AisleObstacles.js';
import { VFXManager } from './VFXManager.js';
import { resolveAislePhysics, executeTraitSkill } from './PhysicsAndSkills.js';
import { resetUniqueCommuterDeck } from './AssetLoader.js';

export class GameManager {
  constructor(scene, subwayCar, platformStation, sceneryManager, uiManager, soundManager) {
    Object.assign(this, { scene, subwayCar, platform: platformStation, scenery: sceneryManager, ui: uiManager, sound: soundManager });
    this.vfx = new VFXManager(scene);
    this.botAI = new BotAI(this);
    this.obstacles = new AisleObstacles(scene, uiManager);
    this.shakeIntensity = 0;
    this.addShake = (amt) => { this.shakeIntensity = Math.min(1.2, this.shakeIntensity + amt); };
    this.crushManager = new CrushBattleManager(this.vfx, this.sound, this.addShake);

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
      if (e.code === 'KeyB') { this.scenery.cycleZone(); return; }
      if (this.isGameOver) return;
      if (e.code === 'Space') { this.spaceDownTime = performance.now(); this.spaceHandledTap = false; this._handleSpacePress(); }
      else if (e.code === 'KeyE' && this.player) this.useCharacterSkill(this.player);
      else if (/^Digit[1-5]$/.test(e.code) && this.player) { const spec = getTraitByIndex(Number(e.code.slice(5))); this.player.applyTrait(spec); this.player.skillCooldownTimer = 0; }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; if (e.code === 'Space' && this.player) this.player.isHoldingStrap = false; });
  }

  _handleSpacePress() {
    const p = this.player;
    if (!p || p.isEliminated || p.isExhausted || p.hasTransferred) return;
    if (p.inCrushTower) { this.crushManager.mashSpace(p); this.spaceHandledTap = true; return; }
    if (p.seatSlot) { p.standUp(0.68, 2.0); this.spaceHandledTap = true; return; }
    const emptySlot = this._findNearestSlot(p.position, 1.32, true);
    if (emptySlot) {
      if (p.stunTimer > 0 || !p.canFitInSeat(emptySlot)) this.vfx.spawnSteamBurst(p.position);
      else if (p.sitOnSeat(emptySlot)) { this.onPassengerSeated(p, emptySlot); this.spaceHandledTap = true; }
      return;
    }
    const [now, occ] = [performance.now(), this._findNearestSlot(p.position, 1.28, false)];
    if (occ && !occ.isPlatformBench && now - this.lastSpaceTapTime <= BALANCE.DOUBLE_TAP_MS && this.crushManager.tryMountSeat(p, occ)) { this.spaceHandledTap = true; this.lastSpaceTapTime = 0; return; }
    this.lastSpaceTapTime = now;
  }

  _findNearestSlot(pos, maxR, wantEmpty) {
    let [best, minD] = [null, maxR];
    const allSlots = this.phase === PHASES.STOP && this.platform.isDocked ? [...this.subwayCar.seatSlots, ...this.platform.benchSlots] : this.subwayCar.seatSlots;
    for (const s of allSlots) {
      if (!s.isActiveSlot || s.isBlocked || (wantEmpty ? !s.available : s.available)) continue;
      const d = Math.hypot(pos.x - s.position.x, pos.z - (s.position.z + Math.cos(s.facingYaw ?? 0) * 0.34));
      if (d <= minD) [best, minD] = [s, d];
    }
    return best;
  }

  startNewGame() {
    resetUniqueCommuterDeck();
    this.vfx.clear();
    this.subwayCar.initGLBProps();
    this.crushManager.reset();
    for (const p of this.passengers) p.dispose();
    this.passengers = []; this.ui.hideResultModal();
    this.subwayCar.configureSeatDensity(16);
    this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 18;
    this.platform.reset(); this.obstacles.reset(1);
    Object.assign(this, { stationIndex: 0, survivedStations: 0, isGameOver: false, currentImpulseX: 0, shakeIntensity: 0 });
    this.scenery.setZone(STATIONS[0].zone, true);

    const personas = ['dev', 'dev', 'student', 'student', 'office', 'office', 'office', 'hipster', 'elder', 'drunk', 'idol', 'gym', 'dev'];
    const indices = this.subwayCar.seatSlots.map((_, idx) => idx).sort(() => Math.random() - 0.5);
    let seatedCount = 0;
    for (const slotIdx of indices) {
      if (seatedCount >= 13) break;
      const slot = this.subwayCar.seatSlots[slotIdx];
      const pType = personas[seatedCount % personas.length];
      let trait = pType === 'elder' ? getTraitByIndex(3) : pType === 'drunk' ? getTraitByIndex(4) : pType === 'idol' ? getTraitByIndex(5) : pType === 'gym' ? getTraitByIndex(2) : getTraitByIndex(1);
      if (trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot && !slot.leftSlot.available && !slot.rightSlot.available) trait = getTraitByIndex(1);
      const npc = new Passenger(this.scene, { id: `npc_${seatedCount}`, trait, persona: pType, x: slot.position.x, z: slot.position.z });
      if (npc.sitOnSeat(slot)) { this.passengers.push(npc); seatedCount++; } else npc.dispose();
    }

    this.player = new Passenger(this.scene, { id: 'player', isPlayer: true, isCompetitor: true, trait: getRandomTrait(), x: -0.35, z: 0.08 });
    this.passengers.push(this.player);
    // Spawn 5 rivals well-spaced (>= 1.25m apart) near straps/poles along central aisle and away from obstacles!
    [
      [-3.55, -0.22],
      [-1.35, 0.26],
      [1.05, -0.22],
      [2.15, 0.28],
      [3.55, -0.18],
    ].forEach(([bx, bz], i) => {
      const rival = new Passenger(this.scene, { id: `rival_${i + 1}`, isCompetitor: true, trait: getRandomTrait(), x: bx, z: bz });
      rival.skillCooldownTimer = 3.5 + i * 0.6;
      this.passengers.push(rival);
    });
    this._enterPhase(PHASES.DRIVE);
  }

  _enterPhase(newPhase) {
    Object.assign(this, { phase: newPhase, phaseElapsed: 0, phaseDuration: PHASE_TIMES[newPhase] });
    const curStation = STATIONS[this.stationIndex];

    if (newPhase === PHASES.DRIVE) {
      this.tellsTriggered = false; this.subwayCar.setDoorsOpen(false); this.subwayCar.trainSpeed = 19;
      this.scenery.setZone(curStation.zone); this.botAI.assignStationAlighters(this.passengers, curStation);
    } else if (newPhase === PHASES.BRAKE) {
      this.brakePulsesDone = 0; this.subwayCar.trainSpeed = 11;
    } else if (newPhase === PHASES.TRANSFER) {
      // Station 4 Seongsu Special All-Out Island Platform Transfer Event (12s)!
      this.crushManager.reset();
      this.subwayCar.trainSpeed = 0; this.subwayCar.setDoorsOpen(true);
      this.platform.arriveAtStation(curStation.name, true);
      this.sound.playDoorChime();
      for (const p of this.passengers) { p.hasTransferred = false; if (p.seatSlot) p.standUp(0.7, 1.8, true); }
      this.vfx.spawnShockwave(this.player.position, 0xf59e0b, 4.5);
    } else if (newPhase === PHASES.STOP) {
      this.subwayCar.trainSpeed = 0; this.subwayCar.setDoorsOpen(true);
      this.platform.arriveAtStation(curStation.name, false);
      this.sound.playDoorChime();
      this.botAI.triggerStopPhaseAlight(this.passengers);
      this._sweepExhausted(); this._applyStationShrinkAndBoarders(curStation);
    } else if (newPhase === PHASES.DEPART) {
      this.subwayCar.setDoorsOpen(false); this.sound.playDoorChime(); this.subwayCar.trainSpeed = 7;
      if (curStation.isTransferEvent) return this._completeSeongsuTransfer();

      let playerLeftBehind = false;
      for (let i = this.passengers.length - 1; i >= 0; i--) {
        const p = this.passengers[i];
        const leftOutside = p.onPlatformBench || p.position.z < -2.32;
        if (p.isExitingTrain || leftOutside || (!p.isCompetitor && !p.seatSlot && Math.abs(p.position.x) > 4.5)) {
          if (p.isPlayer && leftOutside) playerLeftBehind = true;
          if (p.seatSlot) { p.seatSlot.occupant = null; p.seatSlot.occupiedBy = null; }
          if (!p.isPlayer && (leftOutside || p.isExitingTrain)) {
            this.platform.adoptDepartingCommuter(p);
          }
          p.isEliminated = true; p.dispose(); this.passengers.splice(i, 1);
        }
      }
      this.platform.departStation();
      this.survivedStations++;
      if (playerLeftBehind) return this._endGame(false, '승강장 벤치에서 힐링하다 문이 닫혀 낙오(Left Behind)되었습니다!');
      this._checkWinOrLoss();
    }
  }

  _completeSeongsuTransfer() {
    if (!this.player.hasTransferred && this.player.position.z > -4.8) {
      const stayedInside = this.player.position.z > -2.32;
      return this._endGame(false, stayedInside ? '당역 종착 열차에서 내리지 않아 기지창 회송 탈락!' : '맞은편 성수 환승 열차 탑승 시간 초과로 낙오 탈락!');
    }
    // Re-populate inside the dense 7-seat Seongsu train + add Seongsu Hipsters!
    for (let i = this.passengers.length - 1; i >= 0; i--) {
      const p = this.passengers[i];
      if (!p.isCompetitor || (!p.hasTransferred && !p.isPlayer)) { p.isEliminated = true; p.dispose(); this.passengers.splice(i, 1); }
      else { p.hasTransferred = false; p.mesh.visible = true; p.seatSlot = null; p.position.set((i - 2) * 1.1, 0, 0.15); }
    }
    this.subwayCar.configureSeatDensity(7);
    this.obstacles.reset(4);
    const activeSlots = this.subwayCar.seatSlots.filter((s) => s.isActiveSlot);
    for (let k = 0; k < Math.min(5, activeSlots.length); k++) {
      const hip = new Passenger(this.scene, { id: `hip_${k}`, trait: k % 3 === 0 ? getTraitByIndex(5) : getTraitByIndex(1), persona: 'hipster' });
      hip.sitOnSeat(activeSlots[k]); this.passengers.push(hip);
    }
    this.platform.departStation();
    this.survivedStations++;
    this._checkWinOrLoss();
  }

  _sweepExhausted() {
    for (const p of this.passengers) {
      if (p.isEliminated || !p.isCompetitor || (!p.isExhausted && p.stamina > 0)) continue;
      if (p.seatSlot) p.standUp(0.7, 1.0, true);
      p.isExitingTrain = true; this.vfx.spawnSteamBurst(p.position);
      if (p.isPlayer) setTimeout(() => { if (!this.isGameOver && this.player?.isExitingTrain) { this.player.isEliminated = true; this._endGame(false, '다리 힘이 풀려 하차 인파에 휩쓸려 내렸습니다!'); } }, 1400);
    }
  }

  _applyStationShrinkAndBoarders(curStation) {
    const targetOpen = curStation.targetSeats ?? 8;
    const curUnblocked = this.subwayCar.getUnblockedSeatCount();
    if (curUnblocked > targetOpen) {
      for (const s of this.subwayCar.blockRandomSeats(curUnblocked - targetOpen)) {
        if (s.occupant) { const v = s.occupant; v.standUp(0.74, 2.2, true); }
      }
    }
    const freeSlots = this.subwayCar.seatSlots.filter((s) => s.available);
    if (freeSlots.length > 1) {
      const doorPos = this.subwayCar.doorPositions[Math.floor(Math.random() * 2)];
      const persona = curStation.idx >= 3 ? 'hipster' : 'office';
      const newcomer = new Passenger(this.scene, { id: `v_${Date.now()}`, trait: [getTraitByIndex(4), getTraitByIndex(2), getTraitByIndex(5)][Math.floor(Math.random() * 3)], persona, x: doorPos.x * 0.72, z: -0.4 });
      this.passengers.push(newcomer);
      const fit = freeSlots.filter((s) => newcomer.canFitInSeat(s));
      if (fit.length) newcomer.sitOnSeat(fit[Math.floor(Math.random() * fit.length)]);
    }
  }

  onPassengerExitedToPlatform(bot) {
    if (!bot || bot.isEliminated) return;
    if (bot.seatSlot) {
      if (bot.seatSlot.occupant === bot) bot.seatSlot.occupant = null;
      if (bot.seatSlot.occupiedBy === bot.id) bot.seatSlot.occupiedBy = null;
    }
    bot.seatSlot = null;
    bot.isEliminated = true;
    bot.isExitingTrain = false;
    if (!bot.isPlayer) {
      this.platform.adoptDepartingCommuter(bot);
    }
    if (bot.appearanceSignature) {
      // Release model lock once NPC has exited the car so next station's boarder can reuse if needed
      bot.dispose();
    }
    bot.mesh.visible = false;
  }

  upgradeDuplicateNPC(meta) {
    if (!meta || !this.passengers?.length) return;
    const usedIds = new Set(this.passengers.filter((p) => !p.isEliminated).map((p) => p.appearanceSignature));
    if (usedIds.has(meta.id)) return;
    const counts = {};
    for (const p of this.passengers) {
      if (!p.isEliminated) counts[p.appearanceSignature] = (counts[p.appearanceSignature] || 0) + 1;
    }
    const dupTarget =
      this.passengers.find((p) => !p.isPlayer && !p.isEliminated && counts[p.appearanceSignature] > 1 && p.trait?.id === meta.trait) ||
      this.passengers.find((p) => !p.isPlayer && !p.isEliminated && counts[p.appearanceSignature] > 1);
    if (dupTarget && typeof dupTarget.swapToUniquePedMeta === 'function') {
      dupTarget.swapToUniquePedMeta(meta);
      return true;
    }
    return false;
  }

  onPassengerSeated(p, slot) {
    if (slot.isPlatformBench) return this.vfx.spawnAuraBurst(p.position, 0x10b981);
    const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
    if (p.trait.id === TRAIT_TYPES.IDOL || neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)) this.vfx.spawnAuraBurst(p.position, 0xf472b6);
    else if (p.trait.id === TRAIT_TYPES.GYMBRO) this.vfx.spawnShockwave(p.position, 0xef4444, 2.2);
  }
  useCharacterSkill(u) { executeTraitSkill(u, this.passengers, this.subwayCar.seatSlots, this.vfx, this.sound, this.addShake); }
  getAliveCompetitors() { return this.passengers.filter((p) => p.isCompetitor && !p.isEliminated); }
  _checkWinOrLoss() {
    if (this.isGameOver) return;
    if (!this.player || this.player.isEliminated) return this._endGame(false, '체력이 바닥나 지옥철에서 탈락했습니다!');
    const alive = this.getAliveCompetitors();
    if ((alive.length <= 1 && alive[0] === this.player) || this.survivedStations >= STATIONS.length) this._endGame(true, '6정거장 마스터 코스를 완주하고 최후의 좌석 왕좌를 차지했습니다!');
  }
  _endGame(isWin, desc) {
    this.isGameOver = true;
    this.ui.showResultModal({ isWin, title: isWin ? '최후의 1인 우승!' : '탈락 (GAME OVER)', desc, statsText: `통과 역: ${this.survivedStations} / 6 | 역할: ${this.player?.trait.name || '-'}` });
  }

  update(dt) {
    if (!this.player) return;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    const rem = Math.max(0, this.phaseDuration - this.phaseElapsed);
    const doorsOpen = this.phase === PHASES.STOP || this.phase === PHASES.TRANSFER;
    const cbs = {
      onCramp: (p) => this.vfx.spawnSteamBurst(p.position),
      onStressBurst: (p) => this.vfx.spawnSteamBurst(p.position),
      onExhausted: (p) => { this.vfx.spawnSteamBurst(p.position); if (this.phase === PHASES.STOP) this._sweepExhausted(); },
    };

    if (!this.isGameOver) {
      this._updatePhase(dt, rem);
      this._updatePlayerInput(dt);
      if (this.phase === PHASES.TRANSFER && this.player.position.z <= -4.95 && !this.player.hasTransferred) {
        this.player.hasTransferred = true;
        this.vfx.spawnAuraBurst(this.player.position, 0x10b981);
      }
      this.crushManager.update(dt);
      this.botAI.update(dt, this.phase, this.phaseElapsed, rem, this.subwayCar, this.platform, this.passengers);

      // [UNIFIED PIPELINE STEP 1] Determine state ONCE per frame (>=1.5s cooldown lock) & update gauges
      for (const p of this.passengers) p.step1DetermineStateAndGauges(dt, cbs);

      // [UNIFIED PIPELINE STEP 2] Movement & collision separation (SITTING completely excluded; WALKING/STANDING >=0.55m separation)
      resolveAislePhysics(this.passengers, this.subwayCar.bounds, dt, doorsOpen);
      this.obstacles.update(dt, this.passengers, this.subwayCar.bounds, this.subwayCar.trainSpeed);
    } else {
      for (const p of this.passengers) p.step1DetermineStateAndGauges(dt, cbs);
    }

    // [UNIFIED PIPELINE STEPS 3 & 4] mixer.update(dt) ONCE -> immediate post-mixer pose calibration!
    for (const p of this.passengers) p.step3And4UpdateMixerAndPose(dt);
    this.vfx.update(dt);

    this.currentImpulseX = THREE.MathUtils.lerp(this.currentImpulseX, 0, dt * 4.5);
    this.subwayCar.update(dt, this.currentImpulseX);
    this.platform.update(dt, this.subwayCar.trainSpeed);
    this.scenery.update(dt, this.subwayCar.trainSpeed);
    this.sound.updateRailSound(dt, this.subwayCar.trainSpeed, this.scenery.currentZone);
    this._refreshUI(dt, rem);
  }

  _updatePhase(dt, rem) {
    this.phaseElapsed += dt;
    const curStation = STATIONS[this.stationIndex];
    if (this.phase === PHASES.DRIVE) {
      // 12 seconds before stop in 20s DRIVE phase (phaseElapsed >= 8.0s) -> triggers 3-stage alighting tells vs fake yawn bait!
      if (!this.tellsTriggered && this.phaseElapsed >= 8.0) { this.tellsTriggered = true; this.botAI.triggerAlightTells(this.passengers); }
      if (rem <= 0) this._enterPhase(PHASES.BRAKE);
    } else if (this.phase === PHASES.BRAKE) {
      if (this.brakePulsesDone === 0 && this.phaseElapsed >= 1.5) { this.brakePulsesDone = 1; this._applyBrake(-11.5); }
      else if (this.brakePulsesDone === 1 && this.phaseElapsed >= 3.6) { this.brakePulsesDone = 2; this._applyBrake(9.5); }
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(12, 1.0, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) this._enterPhase(curStation.isTransferEvent ? PHASES.TRANSFER : PHASES.STOP);
    } else if ((this.phase === PHASES.STOP || this.phase === PHASES.TRANSFER) && rem <= 0) this._enterPhase(PHASES.DEPART);
    else if (this.phase === PHASES.DEPART) {
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(3, 18, this.phaseElapsed / this.phaseDuration);
      if (rem <= 0) { this.stationIndex = (this.stationIndex + 1) % STATIONS.length; this._enterPhase(PHASES.DRIVE); }
    }
  }

  _applyBrake(forceX) {
    this.currentImpulseX = forceX; this.addShake(0.55); this.sound.playBrakeScreech();
    this.crushManager.onEmergencyBrake(); this.obstacles.applyTrainImpulse(forceX);
    for (const p of this.passengers) if (!p.isEliminated && !p.seatSlot && (!p.isHoldingStrap || p.isExhausted)) { p.velocity.x += forceX * (p.trait.brakeResist || 1.0); p.velocity.z += (Math.random() - 0.5) * 2.2; }
  }

  _updatePlayerInput(dt) {
    const p = this.player;
    if (!p || p.isEliminated || p.isExitingTrain || p.inCrushTower || p.hasTransferred) return;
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
    const nextDisplay = cur.name === '구로디지털' ? '구로디지털단지' : cur.name;
    this.ui.updateTopPill({
      stationIdx: this.stationIndex,
      curName: cur.from,
      nextName: nextDisplay,
      districtTag: cur.tag,
      phase: this.phase,
      timer: rem,
      survivorCount: this.getAliveCompetitors().length,
      openSeats: this.subwayCar.getAvailableSeatCount(),
    });
    this.ui.updatePlayerHUD(this.player, this.phase === PHASES.BRAKE);
    this.ui.update3DOverlays(this.crushManager.getActiveTowers(), this.subwayCar.doorPositions, this.phase, rem);
  }
}
