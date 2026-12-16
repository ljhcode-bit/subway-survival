import * as THREE from 'three';
import { PHASES, TRAIT_TYPES } from './Config.js';
import { CABIN_POLES } from './PhysicsAndSkills.js';

// 9 Candidate Steering Angles (rad): Straight, Left/Right 26 deg, Left/Right 52 deg, Left/Right 78 deg, Wide Sidestep 104 deg!
const STEER_ANGLES = [0, 0.46, -0.46, 0.91, -0.91, 1.36, -1.36, 1.81, -1.81];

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

  /**
   * =========================================================================================
   * PREDICTIVE FREE-SPACE STEERING & OBSTACLE AVOIDANCE (`~1.05m` forward feeler probe):
   * Inspects passengers, benches/partitions, vertical poles, and luggage props ahead.
   * Smoothly rotates `bot.desiredDir` toward the widest open corridor and throttles speed
   * or yields briefly when the aisle is congested so bots never pile onto one spot!
   * =========================================================================================
   */
  _evaluateDirectionClearance(bot, dirX, dirZ, probeDist, passengers, obstacles, doorsOpen) {
    let minClearance = 1.6;
    const px = bot.position.x;
    const pz = bot.position.z;
    const sample1X = px + dirX * (probeDist * 0.52);
    const sample1Z = pz + dirZ * (probeDist * 0.52);
    const sample2X = px + dirX * probeDist;
    const sample2Z = pz + dirZ * probeDist;

    // 1. Check Bench Colliders & Cabin Inner Walls at probe points (when inside cabin)
    if (pz > -2.25) {
      for (const [sx, sz] of [[sample1X, sample1Z], [sample2X, sample2Z]]) {
        const inDoor = doorsOpen && (Math.abs(sx - -5.05) < 0.56 || Math.abs(sx - 5.05) < 0.56);
        if (Math.abs(sx) > 6.08) minClearance = Math.min(minClearance, Math.max(0, 6.22 - Math.abs(sx)));
        if (!inDoor && sz < -0.96 && Math.abs(sx) < 4.1) {
          minClearance = Math.min(minClearance, Math.max(0, sz - -1.04));
        }
        if (sz > 0.96 && Math.abs(sx) < 3.4) {
          minClearance = Math.min(minClearance, Math.max(0, 1.04 - sz));
        }
        if (!inDoor && sz < -1.88) {
          minClearance = Math.min(minClearance, Math.max(0, sz - -1.94));
        }
      }
    }

    // 2. Check Other Passengers within ~1.15m forward cone
    for (const o of passengers) {
      if (o === bot || o.isEliminated || !o.mesh.visible) continue;
      const toX = o.position.x - px;
      const toZ = o.position.z - pz;
      const dCenter = Math.hypot(toX, toZ);
      if (dCenter > probeDist + 0.55) continue;
      const fwdProj = toX * dirX + toZ * dirZ;
      if (fwdProj < -0.15) continue; // Behind us -> ignore!
      const d1 = Math.hypot(o.position.x - sample1X, o.position.z - sample1Z) - (o.seatSlot ? 0.42 : 0.34);
      const d2 = Math.hypot(o.position.x - sample2X, o.position.z - sample2Z) - (o.seatSlot ? 0.42 : 0.34);
      minClearance = Math.min(minClearance, Math.max(0, Math.min(d1, d2)));
    }

    // 3. Check Cabin Vertical Poles (`CABIN_POLES`)
    for (const pole of CABIN_POLES) {
      const fwdProj = (pole.x - px) * dirX + (pole.z - pz) * dirZ;
      if (fwdProj < -0.1 || fwdProj > probeDist + 0.35) continue;
      const d1 = Math.hypot(pole.x - sample1X, pole.z - sample1Z) - 0.22;
      const d2 = Math.hypot(pole.x - sample2X, pole.z - sample2Z) - 0.22;
      minClearance = Math.min(minClearance, Math.max(0, Math.min(d1, d2)));
    }

    // 4. Check Aisle Props (Suitcase & Market Cart)
    if (obstacles?.items) {
      for (const it of obstacles.items) {
        const fwdProj = (it.pos.x - px) * dirX + (it.pos.z - pz) * dirZ;
        if (fwdProj < -0.1 || fwdProj > probeDist + 0.5) continue;
        const d1 = Math.hypot(it.pos.x - sample1X, it.pos.z - sample1Z) - it.radius;
        const d2 = Math.hypot(it.pos.x - sample2X, it.pos.z - sample2Z) - it.radius;
        minClearance = Math.min(minClearance, Math.max(0, Math.min(d1, d2)));
      }
    }

    return minClearance;
  }

  _steerTowards(bot, tx, tz, dt, ratio = 1.0) {
    if (bot.state === 'SITTING' || bot.seatSlot) return;
    const [dx, dz] = [tx - bot.position.x, tz - bot.position.z];
    const dist = Math.hypot(dx, dz);
    if (dist < 0.24) {
      bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, 0, dt * 10);
      bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, 0, dt * 10);
      return;
    }

    const goalDirX = dx / dist;
    const goalDirZ = dz / dist;
    const probeDist = Math.min(1.05, Math.max(0.55, dist));
    const passengers = this.gm?.passengers || [];
    const obstacles = this.gm?.obstacles || null;
    const doorsOpen = this.gm?.phase === PHASES.STOP || this.gm?.phase === PHASES.TRANSFER;

    // Evaluate straight path first (`~1.0m` forward obstacle check)
    const straightClear = this._evaluateDirectionClearance(bot, goalDirX, goalDirZ, probeDist, passengers, obstacles, doorsOpen);
    let bestDirX = goalDirX;
    let bestDirZ = goalDirZ;
    let bestClearance = straightClear;

    // Consistent per-bot left/right tie-breaker bias so oncoming commuters pass cleanly on opposite sides without mirroring!
    const sideBias = ((bot.id || 'b').charCodeAt((bot.id || 'b').length - 1) % 2 === 0 ? 1 : -1) * 0.035;

    if (straightClear < 0.52) {
      // Obstacle ahead within 1.0m -> search left/right/diagonal feelers for the widest open space!
      let bestScore = -999;
      for (let i = 0; i < STEER_ANGLES.length; i++) {
        const ang = STEER_ANGLES[i];
        const cosA = Math.cos(ang);
        const sinA = Math.sin(ang);
        const candX = goalDirX * cosA - goalDirZ * sinA;
        const candZ = goalDirX * sinA + goalDirZ * cosA;
        const clr = this._evaluateDirectionClearance(bot, candX, candZ, probeDist, passengers, obstacles, doorsOpen);
        const alignBonus = Math.cos(ang) * 0.26;
        const consistencyBonus = bot.desiredDir.x * candX + bot.desiredDir.y * candZ;
        const score = clr * 1.45 + alignBonus + consistencyBonus * 0.14 + Math.sign(ang) * sideBias;
        if (score > bestScore) {
          bestScore = score;
          bestDirX = candX;
          bestDirZ = candZ;
          bestClearance = clr;
        }
      }
      if (Math.abs(bestDirX - goalDirX) > 0.12 || Math.abs(bestDirZ - goalDirZ) > 0.12) {
        bot.avoidDetourCount = (bot.avoidDetourCount || 0) + 1;
      }
    }

    // Smoothly rotate `bot.desiredDir` toward the widest open corridor!
    bot.desiredDir.x = THREE.MathUtils.lerp(bot.desiredDir.x, bestDirX, Math.min(1, dt * 8.5));
    bot.desiredDir.y = THREE.MathUtils.lerp(bot.desiredDir.y, bestDirZ, Math.min(1, dt * 8.5));
    const dLen = Math.hypot(bot.desiredDir.x, bot.desiredDir.y) || 1;
    bot.desiredDir.x /= dLen;
    bot.desiredDir.y /= dLen;

    // Congestion Throttle / Polite Yielding: slow down or pause briefly if all forward directions are tightly packed!
    let crowdThrottle = 1.0;
    if (bestClearance < 0.16 && !bot.isPanickedExit) {
      crowdThrottle = 0.08; // Wait calmly for narrow bottleneck to open instead of ramming into a pile!
    } else if (bestClearance < 0.45) {
      crowdThrottle = THREE.MathUtils.lerp(0.28, 1.0, (bestClearance - 0.16) / 0.29);
    }

    const arrivalScale = dist < 0.72 ? (dist - 0.16) / 0.56 : 1.0;
    const spd = bot.trait.speed * ratio * arrivalScale * crowdThrottle * (bot.charmSlowTimer > 0 ? 0.35 : 1.0);
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, bot.desiredDir.x * spd, dt * 8.5);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, bot.desiredDir.y * spd, dt * 8.5);

    if (spd > 0.12) {
      const targetYaw = Math.atan2(bot.desiredDir.x, bot.desiredDir.y);
      let diff = targetYaw - bot.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      bot.facingAngle += diff * Math.min(1, dt * 8.5);
    }
  }
}
