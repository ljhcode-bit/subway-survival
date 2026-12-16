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

export function executeTraitSkill(u, passengers, seatSlots, ui, sound, addShake) {
  if (!u || u.isEliminated || u.isExhausted || u.stunTimer > 0 || u.inCrushTower || u.skillCooldownTimer > 0) return;
  const tid = u.trait.id;

  if (tid === TRAIT_TYPES.OFFICE) {
    if (!u.seatSlot || u.onPlatformBench) return;
    u.fakeBaitTimer = 4.0;
    u.skillCooldownTimer = u.trait.skillCooldown;
    if (u.isPlayer) ui.spawnFloatingText(u, '내릴 척 페이크!', 'warn', 1.2);
  } else if (tid === TRAIT_TYPES.GYMBRO) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    sound.playHit();
    addShake(0.35);
    ui.spawnFloatingText(u, '어깨 박스아웃!', 'danger', 1.2);
    for (const o of passengers) {
      if (o === u || o.isEliminated || o.seatSlot || o.inCrushTower) continue;
      const diff = new THREE.Vector3().subVectors(o.position, u.position).setY(0);
      const d = diff.length();
      if (d < 1.85) {
        o.velocity.addScaledVector(diff.normalize(), (8.8 / o.trait.mass) * (1.15 - d / 2.4));
        o.isHoldingStrap = false;
      }
    }
  } else if (tid === TRAIT_TYPES.ELDER) {
    if (u.seatSlot) return;
    u.skillCooldownTimer = u.trait.skillCooldown;
    ui.spawnFloatingText(u, '에헴! 헛기침!', 'warn', 1.3);
    for (const s of seatSlots) {
      const t = s.occupant;
      if (!t || t === u || t.inCrushTower || u.position.distanceTo(s.standFrontPos) >= 1.5) continue;
      t.stress = Math.min(100, t.stress + (s.isPriority ? 95 : 75));
      if (!t.isCompetitor || t.stress >= 90) {
        t.stress = 20;
        t.standUp(0.76, 2.5);
        t.velocity.x = t.position.x >= u.position.x ? 2.5 : -2.5;
      }
    }
  } else if (tid === TRAIT_TYPES.DRUNK) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    ui.spawnFloatingText(u, '트림 독가스!', 'green', 1.3);
    for (const o of passengers) {
      if (o !== u && !o.isEliminated && o.position.distanceTo(u.position) < 2.2) {
        o.stress = Math.min(100, o.stress + 52);
        if (!o.isCompetitor && o.seatSlot && !o.inCrushTower) o.standUp(0.75, 2.4);
      }
    }
  } else if (tid === TRAIT_TYPES.IDOL) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    ui.spawnFloatingText(u, '심쿵 윙크!', 'pink', 1.3);
    for (const o of passengers) {
      if (o !== u && !o.isEliminated && !o.seatSlot && o.position.distanceTo(u.position) < 2.5) {
        o.charmSlowTimer = 1.6;
        o.velocity.multiplyScalar(0.2);
      }
    }
  }
}
