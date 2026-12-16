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
      p.willAlightReal = p.willAlightLate = p.willAlightFake = p.isShowingTell = p.isPanickedExit = false;
      p.tellElapsed = 0;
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

    const earlyRealCount = Math.min(scored.length, 2);
    for (let i = 0; i < earlyRealCount; i++) scored[i].p.willAlightReal = true;

    const afterEarly = scored.slice(earlyRealCount);
    for (let k = 0; k < afterEarly.length; k++) {
      // Reserve at least 1 Late-Alighter who stares at phone until door-closing countdown (<= 3.8s)!
      if (k === 0) afterEarly[k].p.willAlightLate = true;
      else if (k === 1) afterEarly[k].p.willAlightFake = true;
    }
  }

  triggerAlightTells(passengers) {
    for (const p of passengers) {
      if (p.seatSlot && (p.willAlightReal || p.willAlightFake)) p.isShowingTell = true;
    }
  }

  // Zero speech bubbles on alight/fake: players deduce purely from 512px facial expression (O_O vs yawn) & bag hugging!
  triggerStopPhaseAlight(passengers) {
    for (const p of passengers) {
      if (p.seatSlot) {
        if (p.willAlightReal) {
          p.willAlightReal = p.isShowingTell = false;
          p.isExitingTrain = true;
          p.standUp(0.74, 1.4, true);
        } else if (p.willAlightFake) {
          p.willAlightFake = p.isShowingTell = false;
        }
      }
    }
  }

  update(dt, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers) {
    // Late-Alighter Door-Closing Urgency: oblivious commuter bolts up in panic at <= 3.8s before doors close!
    if (phase === PHASES.STOP && phaseRemaining <= 3.8) {
      let triggeredAny = false;
      for (const p of passengers) {
        if (p.seatSlot && p.willAlightLate && !p.isEliminated) {
          p.willAlightLate = p.isShowingTell = false;
          p.isPanickedExit = true;
          p.isExitingTrain = true;
          p.standUp(0.76, 2.2, true);
          this.gm.vfx.spawnSteamBurst(p.position);
          triggeredAny = true;
        }
      }
      // Fallback if original late-alighter was pushed up earlier by a rival's cough/gas skill: pick 1 remaining seated NPC!
      if (!triggeredAny && !this._stationLateTriggered) {
        const backup = passengers.find((p) => p.seatSlot && !p.isCompetitor && !p.isEliminated && !p.onPlatformBench);
        if (backup) {
          backup.isPanickedExit = true;
          backup.isExitingTrain = true;
          backup.standUp(0.76, 2.2, true);
          this.gm.vfx.spawnSteamBurst(backup.position);
        }
      }
      this._stationLateTriggered = true;
    } else if (phase === PHASES.DRIVE) {
      this._stationLateTriggered = false;
    }

    for (const bot of passengers) {
      if (bot.isPlayer || bot.isEliminated || bot.inCrushTower || bot.hasTransferred) continue;
      const bid = bot.id || 'b';

      // Station 4 Seongsu Special Island-Platform Transfer Rush (12s) — strictly aisle-first, never cutting across benches!
      if (phase === PHASES.TRANSFER) {
        if (bot.seatSlot) bot.standUp(0.68, 1.8, true);
        const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
        if (bot.position.z > -2.1 && Math.abs(bot.position.x - door.x) > 0.46) {
          this._steerTowards(bot, door.x, -0.35, dt, 1.14);
        } else {
          this._steerTowards(bot, door.x, -5.45, dt, 1.16);
          if (bot.position.z <= -5.02) {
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
          else this._steerTowards(bot, ((bid.charCodeAt(bid.length - 1) % 5) - 2) * 1.1, 0, dt, 0.72);
        }
        continue;
      }

      this._updateCompetitor(dt, bot, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers);
    }
  }

  _updateExit(dt, bot, subwayCar) {
    const door = bot.position.x < 0 ? subwayCar.doorPositions[0] : subwayCar.doorPositions[1];
    const spdRatio = bot.isPanickedExit ? 1.38 : bot.isExhausted ? 0.55 : 1.08;
    if (bot.position.z > -2.1 && Math.abs(bot.position.x - door.x) > 0.46) {
      this._steerTowards(bot, door.x, -0.35, dt, spdRatio);
    } else {
      this._steerTowards(bot, door.x, -3.45, dt, spdRatio);
    }
    if (bot.position.z <= -3.02) {
      this.gm.onPassengerExitedToPlatform(bot);
    }
  }

  _updateCompetitor(dt, bot, phase, phaseElapsed, phaseRemaining, subwayCar, platform, passengers) {
    if (bot.onPlatformBench || bot.position.z < -1.5) {
      if (phase !== PHASES.STOP || phaseRemaining < 3.2 || bot.stamina >= 94) {
        if (bot.seatSlot) bot.standUp(0.62, 1.8, true);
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
      bot.velocity.set(0, 0, 0);
      if ((bot.numbness > 85 || bot.stress > 86) && bot.stateCooldown <= 0) { bot.standUp(0.74, 1.6); return; }
      if (bot.skillCooldownTimer <= 0 && Math.random() < dt * 0.35) {
        if (bot.trait.id === TRAIT_TYPES.OFFICE && phase === PHASES.DRIVE && phaseElapsed > 8) this.gm.useCharacterSkill(bot);
        else if (bot.trait.id === TRAIT_TYPES.DRUNK && (bot.seatSlot.leftSlot?.occupant || bot.seatSlot.rightSlot?.occupant)) this.gm.useCharacterSkill(bot);
      }
      return;
    }

    const emptySeat = this._findBestSeat(bot, subwayCar, true);
    const distEmpty = emptySeat ? bot.position.distanceTo(emptySeat.standFrontPos) : Infinity;

    const bid = bot.id || 'b';
    if (phase === PHASES.BRAKE && distEmpty > 1.15 && (bid.charCodeAt(0) % 10) < 7 && bot.stunTimer <= 0) {
      bot.isHoldingStrap = true;
      return;
    }
    bot.isHoldingStrap = false;
    if (bot.stunTimer > 0) return;

    if (emptySeat) {
      this._steerTowards(bot, emptySeat.standFrontPos.x, emptySeat.standFrontPos.z, dt, 1.0);
      if (bot.position.distanceTo(emptySeat.position) < 1.28 && bot.sitOnSeat(emptySeat)) {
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
      // Assign each standing rival a distinct strap/pole waiting zone along central aisle (Z in [-0.38, +0.38]) >= 1.1m apart!
      const idxNum = parseInt((bot.id || '1').replace(/\D/g, ''), 10) || 1;
      const strapAnchors = [-3.35, -1.65, 0.35, 1.75, 3.25];
      const anchorX = strapAnchors[(idxNum - 1) % strapAnchors.length];
      const waitX = THREE.MathUtils.lerp(anchorX, THREE.MathUtils.clamp(target.standFrontPos.x, -3.6, 3.6), 0.35);
      const waitZ = idxNum % 2 === 0 ? 0.32 : -0.32;
      this._steerTowards(bot, waitX, waitZ, dt, 0.85);
      const dist = bot.position.distanceTo(target.standFrontPos);
      if (bot.trait.id === TRAIT_TYPES.ELDER && bot.skillCooldownTimer <= 0 && target.occupant?.trait.id !== TRAIT_TYPES.ELDER && dist < 1.55) {
        this.gm.useCharacterSkill(bot);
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
      score += (((bot.id || 'b').charCodeAt(0) + slot.index * 7) % 5) * 0.6;
      if (score > bestScore) [bestScore, best] = [score, slot];
    }
    return best;
  }

  _steerTowards(bot, tx, tz, dt, ratio = 1.0) {
    if (bot.state === 'SITTING' || bot.seatSlot) return;
    const [dx, dz] = [tx - bot.position.x, tz - bot.position.z];
    const dist = Math.hypot(dx, dz);
    if (dist < 0.24) {
      // Smooth deadzone arrival damping so standing bots come to a calm halt without oscillating!
      bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, 0, dt * 10);
      bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, 0, dt * 10);
      return;
    }
    const arrivalScale = dist < 0.7 ? (dist - 0.16) / 0.54 : 1.0;
    const spd = bot.trait.speed * ratio * arrivalScale * (bot.charmSlowTimer > 0 ? 0.35 : 1.0);
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, (dx / dist) * spd, dt * 8);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, (dz / dist) * spd, dt * 8);
    const targetYaw = Math.atan2(dx / dist, dz / dist);
    let diff = targetYaw - bot.facingAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    bot.facingAngle += diff * Math.min(1, dt * 8.5);
  }
}
