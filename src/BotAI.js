import * as THREE from 'three';
import { PHASES, TRAIT_TYPES } from './Config.js';

export class BotAI {
  constructor(gameManager) {
    this.gm = gameManager;
  }

  /**
   * 6-Station Commercial District Profiling (75% Real Alighters weighted by station profile / 25% Yawn Fake Baiters!)
   * ZERO speech bubbles during drive/tell!
   */
  assignStationAlighters(passengers, stationCfg) {
    for (const p of passengers) {
      p.willAlightReal = p.willAlightFake = p.isShowingTell = false;
    }
    const seatedNPCs = passengers.filter((p) => p.seatSlot && !p.isCompetitor && !p.isEliminated);
    if (!seatedNPCs.length) return;

    const weights = stationCfg?.weights || {};
    const scored = seatedNPCs
      .map((p) => ({
        p,
        w: (weights[p.persona] || 1.0) * (0.65 + Math.random() * 0.7),
      }))
      .sort((a, b) => b.w - a.w);

    const realCount = Math.min(scored.length, 3);
    for (let i = 0; i < realCount; i++) scored[i].p.willAlightReal = true;

    const remain = scored.slice(realCount);
    const fakeCount = Math.min(remain.length, 1); // ~25% fake baiter (3 real : 1 fake)
    for (let i = 0; i < fakeCount; i++) remain[i].p.willAlightFake = true;
  }

  triggerAlightTells(passengers) {
    for (const p of passengers) {
      if (p.seatSlot && (p.willAlightReal || p.willAlightFake)) p.isShowingTell = true;
    }
  }

  // Zero speech bubbles on alight/fake: players deduce purely from 512px facial expression (O_O vs yawn) & bag hugging!
  triggerStopPhaseAlight(passengers) {
    for (const p of passengers) {
      if (!p.seatSlot) continue;
      if (p.willAlightReal) {
        p.willAlightReal = p.isShowingTell = false;
        p.standUp(0.68, 1.4);
        p.isExitingTrain = true;
      } else if (p.willAlightFake) {
        p.willAlightFake = p.isShowingTell = false;
      }
    }
  }

  update(dt, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers) {
    for (const bot of passengers) {
      if (bot.isPlayer || bot.isEliminated || bot.inCrushTower || bot.hasTransferred) continue;

      // Station 4 Seongsu Special Island-Platform Transfer Rush (12s)!
      if (phase === PHASES.TRANSFER) {
        if (bot.seatSlot) bot.standUp(0.6, 1.8);
        const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
        if (bot.position.z > -2.3 && Math.abs(bot.position.x - door.x) > 0.6) {
          this._steerTowards(bot, door.x, -1.0, dt, 1.1);
        } else {
          this._steerTowards(bot, door.x, -5.45, dt, 1.12, true);
          if (bot.position.z <= -5.05) {
            bot.hasTransferred = true;
            bot.mesh.visible = false;
          }
        }
        continue;
      }

      if (bot.isExitingTrain) {
        this._updateExit(dt, bot, subwayCar);
        continue;
      }

      if (!bot.isCompetitor) {
        if (!bot.seatSlot) {
          if (phase === PHASES.STOP) bot.isExitingTrain = true;
          else this._steerTowards(bot, ((bot.id.charCodeAt(bot.id.length - 1) % 5) - 2) * 1.1, 0, dt, 0.72);
        }
        continue;
      }

      this._updateCompetitor(dt, bot, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers);
    }
  }

  _updateExit(dt, bot, subwayCar) {
    const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
    this._steerTowards(bot, door.x, door.z - 1.1, dt, bot.isExhausted ? 0.55 : 1.05, true);
    if (bot.position.z < -3.2) {
      bot.isEliminated = true;
      bot.mesh.visible = false;
    }
  }

  _updateCompetitor(dt, bot, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers) {
    if (bot.onPlatformBench || bot.position.z < -1.5) {
      if (phase !== PHASES.STOP || phaseRemaining < 3.2 || bot.stamina >= 94) {
        if (bot.seatSlot) bot.standUp(0.55, 2.0);
        const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
        if (Math.abs(bot.position.x - door.x) > 0.55) this._steerTowards(bot, door.x, -2.85, dt, 1.15);
        else this._steerTowards(bot, door.x * 0.7, 0.1, dt, 1.18);
      }
      return;
    }

    if (bot.isExhausted) {
      const free = this._findBestSeat(bot, subwayCar, true);
      if (free) this._steerTowards(bot, free.standFrontPos.x, free.standFrontPos.z, dt, 0.35);
      return;
    }

    if (bot.seatSlot) {
      bot.isHoldingStrap = false;
      if (bot.numbness > 85 || bot.stress > 86) { bot.standUp(0.68, 1.6); return; }
      if (bot.skillCooldownTimer <= 0 && Math.random() < dt * 0.35) {
        if (bot.trait.id === TRAIT_TYPES.OFFICE && phase === PHASES.DRIVE && phaseElapsed > 8) this.gm.useCharacterSkill(bot);
        else if (bot.trait.id === TRAIT_TYPES.DRUNK && (bot.seatSlot.leftSlot?.occupant || bot.seatSlot.rightSlot?.occupant)) this.gm.useCharacterSkill(bot);
      }
      return;
    }

    const emptySeat = this._findBestSeat(bot, subwayCar, true);
    const distEmpty = emptySeat ? bot.position.distanceTo(emptySeat.standFrontPos) : Infinity;

    if (phase === PHASES.BRAKE && distEmpty > 1.15 && (bot.id.charCodeAt(0) % 10) < 7 && bot.stunTimer <= 0) {
      bot.isHoldingStrap = true;
      return;
    }
    bot.isHoldingStrap = false;
    if (bot.stunTimer > 0) return;

    if (emptySeat) {
      this._steerTowards(bot, emptySeat.standFrontPos.x, emptySeat.standFrontPos.z, dt, 1.0);
      if (bot.position.distanceTo(emptySeat.position) < 0.94 && bot.sitOnSeat(emptySeat)) {
        this.gm.onPassengerSeated(bot, emptySeat);
        return;
      }
      if (bot.skillCooldownTimer <= 0 && distEmpty < 1.8) {
        const rival = passengers.find((o) => o !== bot && !o.isEliminated && !o.seatSlot && o.position.distanceTo(bot.position) < 1.25);
        if (rival && [TRAIT_TYPES.GYMBRO, TRAIT_TYPES.IDOL, TRAIT_TYPES.DRUNK].includes(bot.trait.id)) this.gm.useCharacterSkill(bot);
      }
      return;
    }

    if (phase === PHASES.STOP && phaseRemaining > 4.6 && bot.stamina < 52 && platform?.isDocked) {
      const freeBench = platform.benchSlots.find((b) => b.available);
      if (freeBench) {
        const doorX = freeBench.position.x < 0 ? -5.05 : 5.05;
        if (bot.position.z > -1.8 && Math.abs(bot.position.x - doorX) > 0.55) this._steerTowards(bot, doorX, -1.0, dt, 1.08);
        else {
          this._steerTowards(bot, freeBench.position.x, freeBench.position.z + 0.55, dt, 1.12);
          if (bot.position.distanceTo(freeBench.position) < 0.95 && bot.sitOnSeat(freeBench)) this.gm.onPassengerSeated(bot, freeBench);
        }
        return;
      }
    }

    const target = this._findAnticipationSlot(bot, subwayCar);
    if (target) {
      this._steerTowards(bot, target.standFrontPos.x, target.standFrontPos.z, dt, 0.92);
      const dist = bot.position.distanceTo(target.standFrontPos);
      if (bot.trait.id === TRAIT_TYPES.ELDER && bot.skillCooldownTimer <= 0 && target.occupant?.trait.id !== TRAIT_TYPES.ELDER && dist < 0.95) {
        this.gm.useCharacterSkill(bot);
      } else if (bot.stamina < 40 && phase !== PHASES.BRAKE && dist < 0.88 && target.occupant?.trait.id !== TRAIT_TYPES.ELDER && Math.random() < dt * 0.72) {
        this.gm.crushManager.tryMountSeat(bot, target);
      }
    }
  }

  _findBestSeat(bot, subwayCar, onlyAvailable = true) {
    let [best, bestScore] = [null, -Infinity];
    for (const slot of subwayCar.seatSlots) {
      if (!slot.isActiveSlot || slot.isBlocked || (onlyAvailable && !bot.canFitInSeat(slot))) continue;
      let score = -bot.position.distanceTo(slot.standFrontPos) * 2.2;
      for (const n of [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean)) {
        if (n.trait.id === TRAIT_TYPES.IDOL) score += 18.0;
        if (n.trait.id === TRAIT_TYPES.DRUNK) score -= 6.5;
        if (n.trait.id === TRAIT_TYPES.GYMBRO) score -= 4.5;
      }
      if (slot.isPriority) score += bot.trait.id === TRAIT_TYPES.ELDER ? 8.0 : bot.stamina > 42 ? -5.0 : 0;
      if (score > bestScore) [bestScore, best] = [score, slot];
    }
    return best;
  }

  _findAnticipationSlot(bot, subwayCar) {
    let [best, bestScore] = [null, -Infinity];
    for (const slot of subwayCar.seatSlots) {
      if (!slot.isActiveSlot || slot.isBlocked || !slot.occupant) continue;
      const occ = slot.occupant;
      let score = -bot.position.distanceTo(slot.standFrontPos) * 1.05;
      if (occ.isShowingTell || occ.fakeBaitTimer > 0) score += 22.0;
      if ([slot.leftSlot?.occupant, slot.rightSlot?.occupant].some((n) => n?.trait.id === TRAIT_TYPES.IDOL)) score += 14.0;
      if (bot.trait.id === TRAIT_TYPES.ELDER && occ.trait.id !== TRAIT_TYPES.ELDER) score += slot.isPriority ? 18.0 : 9.0;
      score += ((bot.id.charCodeAt(0) + slot.index * 7) % 5) * 0.6;
      if (score > bestScore) [bestScore, best] = [score, slot];
    }
    return best;
  }

  _steerTowards(bot, tx, tz, dt, ratio = 1.0, ignoreBounds = false) {
    const [dx, dz] = [tx - bot.position.x, tz - bot.position.z];
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return;
    const spd = bot.trait.speed * ratio * (bot.charmSlowTimer > 0 ? 0.35 : 1.0);
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, (dx / dist) * spd, dt * 16);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, (dz / dist) * spd, dt * 16);
    bot.facingAngle = Math.atan2(dx / dist, dz / dist);
    if (ignoreBounds) { bot.position.x += bot.velocity.x * dt; bot.position.z += bot.velocity.z * dt; }
  }
}
