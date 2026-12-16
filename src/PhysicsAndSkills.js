import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

const MIN_SEPARATION = 0.43; // Minimum 0.42m+ horizontal separation so bodies never merge!

function clampOutOfBenchBoxes(p, r) {
  // 1. Back bench row + tempered glass windscreens (X in [-3.98, +3.98], Z in [-2.45, -1.32])
  if (p.position.z > -2.5 && p.position.z < -1.32 + r && Math.abs(p.position.x) < 3.98 + r) {
    const penFront = -1.32 + r - p.position.z;
    const penSide = 3.98 + r - Math.abs(p.position.x);
    if (penFront <= penSide + 0.12) {
      p.position.z = -1.32 + r;
      if (p.velocity.z < 0) p.velocity.z = 0;
    } else {
      p.position.x = Math.sign(p.position.x || 1) * (3.98 + r);
      p.velocity.x *= -0.2;
    }
  }

  // 2. Front bench row + tempered glass windscreens (X in [-3.28, +3.28], Z in [+1.32, +2.45])
  if (p.position.z > 1.32 - r && Math.abs(p.position.x) < 3.28 + r) {
    const penFront = p.position.z - (1.32 - r);
    const penSide = 3.28 + r - Math.abs(p.position.x);
    if (penFront <= penSide + 0.12) {
      p.position.z = 1.32 - r;
      if (p.velocity.z > 0) p.velocity.z = 0;
    } else {
      p.position.x = Math.sign(p.position.x || 1) * (3.28 + r);
      p.velocity.x *= -0.2;
    }
  }
}

export function resolveAislePhysics(passengers, bounds, dt, doorsOpen = false, platform = null) {
  // Include exiting passengers while inside cabin/doorway so NO passenger ever walks through benches or walls!
  const activeMovers = passengers.filter((p) => !p.isEliminated && !p.seatSlot && !p.inCrushTower && p.mesh.visible);
  const seated = passengers.filter((p) => !p.isEliminated && p.seatSlot && !p.onPlatformBench);
  const damp = Math.exp(-5.5 * dt);

  for (const p of activeMovers) {
    if (p.isHoldingStrap) {
      p.velocity.multiplyScalar(Math.pow(0.001, dt));
    } else {
      p.position.x += p.velocity.x * dt;
      p.position.z += p.velocity.z * dt;
      p.velocity.x *= damp;
      p.velocity.z *= damp;
    }
  }

  // 3-Iteration Horizontal Separation Force (>= 0.42m radius enforcement, zero body merging!)
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < activeMovers.length; i++) {
      const a = activeMovers[i];
      for (let j = i + 1; j < activeMovers.length; j++) {
        const b = activeMovers[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.hypot(dx, dz);
        const minD = Math.max(MIN_SEPARATION, a.collisionRadius + b.collisionRadius);
        if (dist < minD) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const over = minD - dist;
          const mA = a.trait.mass * (a.isHoldingStrap ? 3.5 : a.isPanickedExit ? 1.6 : 1);
          const mB = b.trait.mass * (b.isHoldingStrap ? 3.5 : b.isPanickedExit ? 1.6 : 1);
          const rA = mB / (mA + mB);
          const rB = mA / (mA + mB);
          a.position.x -= nx * over * rA;
          a.position.z -= nz * over * rA;
          b.position.x += nx * over * rB;
          b.position.z += nz * over * rB;

          const app = (a.velocity.x - b.velocity.x) * nx + (a.velocity.z - b.velocity.z) * nz;
          if (app > -0.2) {
            const imp = Math.max(0, app) * 0.8 + 0.9;
            if (!a.isHoldingStrap) { a.velocity.x -= nx * imp * rA; a.velocity.z -= nz * imp * rA; }
            if (!b.isHoldingStrap) { b.velocity.x += nx * imp * rB; b.velocity.z += nz * imp * rB; }
          }
        }
      }

      // Repel standing walkers from seated passengers' knees so walkers don't clip through seated legs!
      for (const s of seated) {
        const dx = a.position.x - s.position.x;
        const dz = a.position.z - s.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < MIN_SEPARATION) {
          const nx = dist > 0.001 ? dx / dist : 0;
          const nz = dist > 0.001 ? dz / dist : 1;
          const over = MIN_SEPARATION - dist;
          a.position.x += nx * over;
          a.position.z += nz * over;
        }
      }
    }
  }

  // Hard Cabin Inner Walls, Seat/Partition Colliders, and Closed-Door Solid Barrier!
  for (const p of activeMovers) {
    const r = Math.max(0.22, p.collisionRadius * 0.9);
    const inOpenDoorway =
      doorsOpen && (Math.abs(p.position.x - -5.05) < 0.62 || Math.abs(p.position.x - 5.05) < 0.62);
    const isOutOnPlatform = p.position.z < -2.36;

    if (!isOutOnPlatform) {
      clampOutOfBenchBoxes(p, r);

      const minWallX = bounds.minX + r;
      const maxWallX = bounds.maxX - r;
      if (p.position.x < minWallX) { p.position.x = minWallX; p.velocity.x = Math.max(0, p.velocity.x * -0.25); }
      else if (p.position.x > maxWallX) { p.position.x = maxWallX; p.velocity.x = Math.min(0, p.velocity.x * -0.25); }

      // Back wall (-Z = -2.22): SOLID everywhere when doors are closed, and ONLY passable inside open door portals!
      const backWallZ = -2.16 + r;
      if (!inOpenDoorway && p.position.z < backWallZ) {
        p.position.z = backWallZ;
        p.velocity.z = Math.max(0, p.velocity.z);
      }

      // Front cutaway wall (+Z = +2.05 at ends, +1.32 in front of bench)
      const frontWallZ = 2.02 - r;
      if (p.position.z > frontWallZ) {
        p.position.z = frontWallZ;
        p.velocity.z = Math.min(0, p.velocity.z);
      }
    } else {
      // On station platform outside the car (Z between -5.65 and -2.38, allowing Seongsu -5.05 transfer portal)
      p.position.x = THREE.MathUtils.clamp(p.position.x, -6.8, 6.8);
      p.position.z = Math.max(-5.65, p.position.z);
      if (!inOpenDoorway && p.position.z > -2.58) {
        p.position.z = -2.58;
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
      if (o === u || o.isEliminated || o.inCrushTower || o.position.distanceTo(u.position) >= 2.15) continue;
      o.stress = Math.min(100, o.stress + 46);
      o.stamina = Math.max(0, o.stamina - 8);
      if (o.seatSlot && (!o.isCompetitor || o.stress >= 95)) {
        o.stress = 20;
        o.standUp(0.74, 2.5);
        vfx?.spawnSteamBurst(o.position);
      }
    }
  } else if (tid === TRAIT_TYPES.IDOL) {
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnAuraBurst(u.position, 0xf472b6);
    for (const o of passengers) {
      if (o !== u && !o.isEliminated && !o.seatSlot && o.position.distanceTo(u.position) < 2.25) {
        o.charmSlowTimer = 1.9;
        o.velocity.multiplyScalar(0.2);
      }
    }
  }
}
