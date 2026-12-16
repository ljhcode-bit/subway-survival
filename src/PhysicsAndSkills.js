import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

export function resolveAislePhysics(passengers, bounds, dt, doorsOpen = false, platform = null) {
  const standing = passengers.filter((p) => !p.isEliminated && !p.seatSlot && !p.isExitingTrain && !p.inCrushTower);
  const damp = Math.exp(-5.5 * dt);

  for (const p of standing) {
    if (p.isHoldingStrap) p.velocity.multiplyScalar(Math.pow(0.001, dt));
    else {
      p.position.x += p.velocity.x * dt;
      p.position.z += p.velocity.z * dt;
      p.velocity.x *= damp;
      p.velocity.z *= damp;
    }
  }

  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < standing.length; i++) {
      for (let j = i + 1; j < standing.length; j++) {
        const a = standing[i];
        const b = standing[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.hypot(dx, dz);
        const minD = a.collisionRadius + b.collisionRadius;
        if (dist < minD) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const over = minD - dist;
          const mA = a.trait.mass * (a.isHoldingStrap ? 3.5 : 1);
          const mB = b.trait.mass * (b.isHoldingStrap ? 3.5 : 1);
          const rA = mB / (mA + mB);
          const rB = mA / (mA + mB);
          a.position.x -= nx * over * rA;
          a.position.z -= nz * over * rA;
          b.position.x += nx * over * rB;
          b.position.z += nz * over * rB;
          const app = (a.velocity.x - b.velocity.x) * nx + (a.velocity.z - b.velocity.z) * nz;
          if (app > 0) {
            const imp = app * 0.85 + 1.1;
            if (!a.isHoldingStrap) { a.velocity.x -= nx * imp * rA; a.velocity.z -= nz * imp * rA; }
            if (!b.isHoldingStrap) { b.velocity.x += nx * imp * rB; b.velocity.z += nz * imp * rB; }
          }
        }
      }
    }
  }

  for (const p of standing) {
    const r = p.collisionRadius * 0.82;
    const isOutOnPlatform = p.position.z < bounds.minZ - 0.15;

    if (!isOutOnPlatform) {
      if (p.position.x < bounds.minX + r) { p.position.x = bounds.minX + r; p.velocity.x *= -0.35; }
      else if (p.position.x > bounds.maxX - r) { p.position.x = bounds.maxX - r; p.velocity.x *= -0.35; }

      // Back wall (-Z) has 2 open doorways when doorsOpen is true!
      const inDoorGap = doorsOpen && platform && platform.isInsideDoorCorridor(p.position.x);
      if (!inDoorGap && p.position.z < bounds.minZ + r) {
        p.position.z = bounds.minZ + r;
        p.velocity.z = Math.max(0, p.velocity.z);
      }
      if (p.position.z > bounds.maxZ - r) {
        p.position.z = bounds.maxZ - r;
        p.velocity.z = Math.min(0, p.velocity.z);
      }
    } else {
      // On station platform outside the car (Z between -5.0 and -2.35)
      p.position.x = THREE.MathUtils.clamp(p.position.x, -7.2, 7.2);
      p.position.z = Math.max(-5.05, p.position.z);
      const inDoorGap = doorsOpen && platform && platform.isInsideDoorCorridor(p.position.x);
      if (!inDoorGap && p.position.z > -2.62) {
        p.position.z = -2.62;
        p.velocity.z = Math.min(0, p.velocity.z);
      }
    }
  }
}

export function executeTraitSkill(u, passengers, seatSlots, vfx, sound, addShake) {
  if (!u || u.isEliminated || u.isExhausted || u.stunTimer > 0 || u.inCrushTower || u.skillCooldownTimer > 0) return;
  const tid = u.trait.id;
  u.reactionTimer = 0.45;

  if (tid === TRAIT_TYPES.OFFICE) {
    if (!u.seatSlot || u.onPlatformBench) return;
    u.fakeBaitTimer = 4.0;
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnShockwave(u.position, 0x38bdf8, 2.5);
  } else if (tid === TRAIT_TYPES.GYMBRO) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    sound.playHit();
    addShake(0.35);
    vfx?.spawnShockwave(u.position, 0xef4444, 5.8);
    for (const o of passengers) {
      if (o === u || o.isEliminated || o.seatSlot || o.inCrushTower) continue;
      const diff = new THREE.Vector3().subVectors(o.position, u.position).setY(0);
      const d = diff.length();
      if (d < 1.85) {
        o.velocity.addScaledVector(diff.normalize(), (8.8 / o.trait.mass) * (1.15 - d / 2.4));
        o.isHoldingStrap = false;
        o.reactionTimer = 0.4;
      }
    }
  } else if (tid === TRAIT_TYPES.ELDER) {
    if (u.seatSlot) return;
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnSonicWave(u.position, u.facingAngle);
    for (const s of seatSlots) {
      const t = s.occupant;
      if (!t || t === u || t.inCrushTower || u.position.distanceTo(s.standFrontPos) >= 1.5) continue;
      t.stress = Math.min(100, t.stress + (s.isPriority ? 95 : 75));
      if (!t.isCompetitor || t.stress >= 90) {
        t.stress = 20;
        t.standUp(0.76, 2.5);
        t.velocity.x = t.position.x >= u.position.x ? 2.5 : -2.5;
        vfx?.spawnSteamBurst(t.position);
      }
    }
  } else if (tid === TRAIT_TYPES.DRUNK) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnGasCloud(u.position);
    for (const o of passengers) {
      if (o !== u && !o.isEliminated && o.position.distanceTo(u.position) < 2.2) {
        o.stress = Math.min(100, o.stress + 52);
        if (!o.isCompetitor && o.seatSlot && !o.inCrushTower) {
          o.standUp(0.75, 2.4);
          vfx?.spawnSteamBurst(o.position);
        }
      }
    }
  } else if (tid === TRAIT_TYPES.IDOL) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnAuraBurst(u.position, 0xf472b6);
    for (const o of passengers) {
      if (o !== u && !o.isEliminated && !o.seatSlot && o.position.distanceTo(u.position) < 2.5) {
        o.charmSlowTimer = 1.6;
        o.velocity.multiplyScalar(0.2);
      }
    }
  }
}
