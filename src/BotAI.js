import * as THREE from 'three';
import { PHASES, TRAIT_TYPES } from './Config.js';

export class BotAI {
  constructor(gameManager) {
    this.gm = gameManager;
  }

  assignStationAlighters(passengers) {
    for (const p of passengers) {
      p.willAlightReal = p.willAlightFake = p.isShowingTell = false;
    }
    const seatedNPCs = passengers.filter((p) => p.seatSlot && !p.isCompetitor && !p.isEliminated);
    const shuffled = [...seatedNPCs].sort(() => Math.random() - 0.5);
    if (!shuffled.length) return;

    const realCount = Math.min(shuffled.length, 3 + (Math.random() < 0.5 ? 1 : 0));
    for (let i = 0; i < realCount; i++) shuffled[i].willAlightReal = true;

    const remain = shuffled.slice(realCount);
    const fakeCount = Math.min(remain.length, Math.random() < 0.65 ? 1 : 2);
    for (let i = 0; i < fakeCount; i++) remain[i].willAlightFake = true;
  }

  triggerAlightTells(passengers) {
    for (const p of passengers) {
      if (p.seatSlot && (p.willAlightReal || p.willAlightFake)) p.isShowingTell = true;
    }
  }

  triggerStopPhaseAlight(passengers, ui) {
    for (const p of passengers) {
      if (!p.seatSlot) continue;
      if (p.willAlightReal) {
        p.willAlightReal = p.isShowingTell = false;
        p.standUp(0.68, 1.4);
        p.isExitingTrain = true;
      } else if (p.willAlightFake) {
        p.willAlightFake = p.isShowingTell = false;
        ui.spawnFloatingText(p, '페이크다!', 'warn', 1.2);
      }
    }
  }

  update(dt, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers) {
    for (const bot of passengers) {
      if (bot.isPlayer || bot.isEliminated || bot.inCrushTower) continue;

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
    // 1. If bot is outside on platform or sitting on platform bench during STOP: rush back inside before doors close!
    if (bot.onPlatformBench || bot.position.z < -1.5) {
      if (phase !== PHASES.STOP || phaseRemaining < 3.1 || bot.stamina >= 94) {
        if (bot.seatSlot) bot.standUp(0.55, 2.0);
        const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
        if (Math.abs(bot.position.x - door.x) > 0.55) {
          this._steerTowards(bot, door.x, -2.85, dt, 1.15);
        } else {
          this._steerTowards(bot, door.x * 0.7, 0.1, dt, 1.18);
        }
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
      if (bot.numbness > 85 || bot.stress > 86) {
        bot.standUp(0.68, 1.6);
        return;
      }
      if (bot.skillCooldownTimer <= 0 && Math.random() < dt * 0.35) {
        if (bot.trait.id === TRAIT_TYPES.OFFICE && phase === PHASES.DRIVE && phaseElapsed > 8) {
          this.gm.useCharacterSkill(bot);
        } else if (bot.trait.id === TRAIT_TYPES.DRUNK && (bot.seatSlot.leftSlot?.occupant || bot.seatSlot.rightSlot?.occupant)) {
          this.gm.useCharacterSkill(bot);
        }
      }
      return;
    }

    const emptySeat = this._findBestSeat(bot, subwayCar, true);
    const distEmpty = emptySeat ? bot.position.distanceTo(emptySeat.standFrontPos) : Infinity;

    if (phase === PHASES.BRAKE && distEmpty > 1.15) {
      if ((bot.id.charCodeAt(0) % 10) < 7 && bot.stunTimer <= 0) {
        bot.isHoldingStrap = true;
        return;
      }
    }
    bot.isHoldingStrap = false;
    if (bot.stunTimer > 0) return;

    // 2. Inside car empty seat rush
    if (emptySeat) {
      this._steerTowards(bot, emptySeat.standFrontPos.x, emptySeat.standFrontPos.z, dt, 1.0);
      if (bot.position.distanceTo(emptySeat.position) < 0.94 && bot.sitOnSeat(emptySeat)) {
        this.gm.onPassengerSeated(bot, emptySeat);
        return;
      }
      if (bot.skillCooldownTimer <= 0 && distEmpty < 1.8) {
        const rival = passengers.find((o) => o !== bot && !o.isEliminated && !o.seatSlot && o.position.distanceTo(bot.position) < 1.25);
        if (rival && [TRAIT_TYPES.GYMBRO, TRAIT_TYPES.IDOL, TRAIT_TYPES.DRUNK].includes(bot.trait.id)) {
          this.gm.useCharacterSkill(bot);
        }
      }
      return;
    }

    // 3. During STOP phase with >4.6s left & low stamina (<52%): risky sprint outside to Platform Bench for +FAST HEAL!
    if (phase === PHASES.STOP && phaseRemaining > 4.6 && bot.stamina < 52 && platform?.isDocked) {
      const freeBench = platform.benchSlots.find((b) => b.available);
      if (freeBench) {
        const doorX = freeBench.position.x < 0 ? -4.95 : 4.95;
        if (bot.position.z > -1.8 && Math.abs(bot.position.x - doorX) > 0.55) {
          this._steerTowards(bot, doorX, -1.0, dt, 1.08);
        } else {
          this._steerTowards(bot, freeBench.position.x, freeBench.position.z + 0.55, dt, 1.12);
          if (bot.position.distanceTo(freeBench.position) < 0.95 && bot.sitOnSeat(freeBench)) {
            this.gm.onPassengerSeated(bot, freeBench);
          }
        }
        return;
      }
    }

    // 4. Anticipate tell across BOTH facing benches OR launch Lap Crush Battle!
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
      if (slot.isBlocked || (onlyAvailable && !bot.canFitInSeat(slot))) continue;
      let score = -bot.position.distanceTo(slot.standFrontPos) * 2.2;
      const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
      for (const n of neighbors) {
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
      if (slot.isBlocked || !slot.occupant) continue;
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
    const dx = tx - bot.position.x;
    const dz = tz - bot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return;
    const spd = bot.trait.speed * ratio * (bot.charmSlowTimer > 0 ? 0.35 : 1.0);
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, (dx / dist) * spd, dt * 16);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, (dz / dist) * spd, dt * 16);
    bot.facingAngle = Math.atan2(dx / dist, dz / dist);
    if (ignoreBounds) {
      bot.position.x += bot.velocity.x * dt;
      bot.position.z += bot.velocity.z * dt;
    }
  }
}
