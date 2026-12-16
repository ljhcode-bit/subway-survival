import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

export class BotAI {
  constructor(gameManager) {
    this.gm = gameManager;
  }

  assignStationAlighters(passengers) {
    for (const p of passengers) {
      p.willAlightReal = false;
      p.willAlightFake = false;
      p.isShowingTell = false;
    }
    const seatedNPCs = passengers.filter((p) => p.seatSlot && !p.isCompetitor && !p.isEliminated);
    const shuffled = [...seatedNPCs].sort(() => Math.random() - 0.5);
    if (!shuffled.length) return;

    const realCount = Math.min(shuffled.length, 2 + (Math.random() < 0.45 ? 1 : 0));
    for (let i = 0; i < realCount; i++) shuffled[i].willAlightReal = true;

    const remain = shuffled.slice(realCount);
    const fakeCount = Math.min(remain.length, Math.random() < 0.65 ? 1 : 2);
    for (let i = 0; i < fakeCount; i++) remain[i].willAlightFake = true;
  }

  // Sprint 1: NO spoiler speech bubbles ("내릴까..?" removed)! Only physical smartphone-pocketed & looking-around tell!
  triggerAlightTells(passengers) {
    for (const p of passengers) {
      if (p.seatSlot && (p.willAlightReal || p.willAlightFake) && !p.isShowingTell) {
        p.isShowingTell = true;
      }
    }
  }

  triggerStopPhaseAlight(passengers, ui) {
    for (const p of passengers) {
      if (!p.seatSlot) continue;
      if (p.willAlightReal) {
        p.willAlightReal = false;
        p.isShowingTell = false;
        p.standUp(0.75, 1.4);
        p.isExitingTrain = true;
      } else if (p.willAlightFake) {
        p.willAlightFake = false;
        p.isShowingTell = false;
        ui.spawnFloatingText(p, '페이크다! 안 내림ㅋ', 'warn', 1.4);
      }
    }
  }

  update(dt, phase, phaseElapsed, subwayCar, passengers) {
    for (const bot of passengers) {
      if (bot.isPlayer || bot.isEliminated || bot.inCrushTower) continue;

      if (bot.isExitingTrain) {
        this._updateExit(dt, bot, subwayCar);
        continue;
      }

      if (!bot.isCompetitor) {
        if (!bot.seatSlot) {
          if (phase === 'STOP') {
            bot.isExitingTrain = true;
          } else {
            const standX = ((bot.id.charCodeAt(bot.id.length - 1) % 7) - 3) * 1.15;
            this._steerTowards(bot, standX, 0.35, dt, 0.72);
          }
        }
        continue;
      }

      this._updateCompetitor(dt, bot, phase, phaseElapsed, subwayCar, passengers);
    }
  }

  _updateExit(dt, bot, subwayCar) {
    let door = subwayCar.doorPositions[0];
    let minD = Infinity;
    for (const d of subwayCar.doorPositions) {
      const dist = bot.position.distanceTo(d);
      if (dist < minD) {
        minD = dist;
        door = d;
      }
    }
    this._steerTowards(bot, door.x, door.z - 0.35, dt, bot.isExhausted ? 0.55 : 1.05, true);
    if (minD < 0.75 || bot.position.z < -2.05) {
      bot.isEliminated = true;
      bot.mesh.visible = false;
    }
  }

  _updateCompetitor(dt, bot, phase, phaseElapsed, subwayCar, passengers) {
    if (bot.isExhausted) {
      const free = this._findBestSeat(bot, subwayCar, true);
      if (free) this._steerTowards(bot, free.standFrontPos.x, free.standFrontPos.z, dt, 0.32);
      return;
    }

    if (bot.seatSlot) {
      bot.isHoldingStrap = false;
      if (bot.numbness > 85 || bot.stress > 86) {
        bot.standUp(0.75, 1.6);
        return;
      }
      if (bot.skillCooldownTimer <= 0 && Math.random() < dt * 0.35) {
        if (bot.trait.id === TRAIT_TYPES.OFFICE && phase === 'DRIVE' && phaseElapsed > 8) {
          this.gm.useCharacterSkill(bot);
        } else if (bot.trait.id === TRAIT_TYPES.DRUNK) {
          if (bot.seatSlot.leftSlot?.occupant || bot.seatSlot.rightSlot?.occupant) {
            this.gm.useCharacterSkill(bot);
          }
        }
      }
      return;
    }

    const emptySeat = this._findBestSeat(bot, subwayCar, true);
    const distEmpty = emptySeat ? bot.position.distanceTo(emptySeat.standFrontPos) : Infinity;

    if (phase === 'BRAKE' && distEmpty > 1.15) {
      if ((bot.id.charCodeAt(0) % 10) < 7 && bot.stunTimer <= 0) {
        bot.isHoldingStrap = true;
        return;
      }
    }
    bot.isHoldingStrap = false;
    if (bot.stunTimer > 0) return;

    if (emptySeat) {
      this._steerTowards(bot, emptySeat.standFrontPos.x, emptySeat.standFrontPos.z, dt, 1.0);
      if (bot.position.distanceTo(emptySeat.position) < 0.92 && bot.sitOnSeat(emptySeat)) {
        this.gm.onPassengerSeated(bot, emptySeat);
        return;
      }
      if (bot.skillCooldownTimer <= 0 && distEmpty < 1.8) {
        const rival = passengers.find(
          (o) => o !== bot && !o.isEliminated && !o.seatSlot && o.position.distanceTo(bot.position) < 1.25
        );
        if (
          rival &&
          (bot.trait.id === TRAIT_TYPES.GYMBRO ||
            bot.trait.id === TRAIT_TYPES.IDOL ||
            bot.trait.id === TRAIT_TYPES.DRUNK)
        ) {
          this.gm.useCharacterSkill(bot);
        }
      }
      return;
    }

    // No empty seat: anticipate tell OR desperate low-stamina AI initiates CrushBattle lap invasion!
    const target = this._findAnticipationSlot(bot, subwayCar);
    if (target) {
      this._steerTowards(bot, target.standFrontPos.x, target.standFrontPos.z + 0.1, dt, 0.92);
      const dist = bot.position.distanceTo(target.standFrontPos);

      if (
        bot.trait.id === TRAIT_TYPES.ELDER &&
        bot.skillCooldownTimer <= 0 &&
        target.occupant &&
        target.occupant.trait.id !== TRAIT_TYPES.ELDER &&
        dist < 0.95
      ) {
        this.gm.useCharacterSkill(bot);
      } else if (
        bot.stamina < 36 &&
        phase !== 'BRAKE' &&
        dist < 0.85 &&
        target.occupant &&
        target.occupant.trait.id !== TRAIT_TYPES.ELDER &&
        Math.random() < dt * 0.65
      ) {
        this.gm.crushManager.tryMountSeat(bot, target);
      }
    }
  }

  _findBestSeat(bot, subwayCar, onlyAvailable = true) {
    let best = null;
    let bestScore = -Infinity;
    for (const slot of subwayCar.seatSlots) {
      if (slot.isBlocked || (onlyAvailable && !bot.canFitInSeat(slot))) continue;
      let score = -bot.position.distanceTo(slot.standFrontPos) * 2.2;
      const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
      for (const n of neighbors) {
        if (n.trait.id === TRAIT_TYPES.IDOL) score += 18.0;
        if (n.trait.id === TRAIT_TYPES.DRUNK) score -= 6.5;
        if (n.trait.id === TRAIT_TYPES.GYMBRO) score -= 4.5;
      }
      if (slot.isPriority) {
        if (bot.trait.id === TRAIT_TYPES.ELDER) score += 8.0;
        else if (bot.stamina > 42) score -= 5.0;
      }
      if (score > bestScore) {
        bestScore = score;
        best = slot;
      }
    }
    return best;
  }

  _findAnticipationSlot(bot, subwayCar) {
    let best = null;
    let bestScore = -Infinity;
    for (const slot of subwayCar.seatSlots) {
      if (slot.isBlocked || !slot.occupant) continue;
      const occ = slot.occupant;
      let score = -bot.position.distanceTo(slot.standFrontPos) * 1.1;
      if (occ.isShowingTell || occ.fakeBaitTimer > 0) score += 22.0;
      const neighbors = [slot.leftSlot?.occupant, slot.rightSlot?.occupant].filter(Boolean);
      if (neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)) score += 14.0;
      if (bot.trait.id === TRAIT_TYPES.ELDER && occ.trait.id !== TRAIT_TYPES.ELDER) {
        score += slot.isPriority ? 18.0 : 9.0;
      }
      score += ((bot.id.charCodeAt(0) + slot.index * 7) % 5) * 0.6;
      if (score > bestScore) {
        bestScore = score;
        best = slot;
      }
    }
    return best;
  }

  _steerTowards(bot, tx, tz, dt, ratio = 1.0, ignoreBounds = false) {
    const dx = tx - bot.position.x;
    const dz = tz - bot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return;
    let spd = bot.trait.speed * ratio * (bot.charmSlowTimer > 0 ? 0.35 : 1.0);
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, (dx / dist) * spd, dt * 16);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, (dz / dist) * spd, dt * 16);
    bot.facingAngle = Math.atan2(dx / dist, dz / dist);
    if (ignoreBounds) {
      bot.position.x += bot.velocity.x * dt;
      bot.position.z += bot.velocity.z * dt;
    }
  }
}
