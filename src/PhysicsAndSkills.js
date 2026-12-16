import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';

const MIN_SEPARATION = 0.58; // Minimum >= 0.55m horizontal separation across WALKING / STANDING / EXITING movers!
export const CABIN_POLES = [
  { x: -3.5, z: 0.0, r: 0.09 },
  { x: -0.55, z: 0.12, r: 0.09 },
  { x: 3.5, z: 0.0, r: 0.09 },
];

function clampOutOfBenchBoxes(p, r) {
  // 1. Back bench row + tempered glass windscreens (X in [-4.05, +4.05], Z in [-2.45, -1.04])
  if (p.position.z > -2.5 && p.position.z < -1.04 + r && Math.abs(p.position.x) < 4.05 + r) {
    const penFront = -1.04 + r - p.position.z;
    const penSide = 4.05 + r - Math.abs(p.position.x);
    if (penFront <= penSide + 0.16) {
      p.position.z = -1.04 + r;
      if (p.velocity.z < 0) p.velocity.z = 0;
    } else {
      p.position.x = Math.sign(p.position.x || 1) * (4.05 + r);
      p.velocity.x *= -0.2;
    }
  }

  // 2. Front bench row + tempered glass windscreens (X in [-3.35, +3.35], Z in [+1.04, +2.45])
  if (p.position.z > 1.04 - r && Math.abs(p.position.x) < 3.35 + r) {
    const penFront = p.position.z - (1.04 - r);
    const penSide = 3.35 + r - Math.abs(p.position.x);
    if (penFront <= penSide + 0.16) {
      p.position.z = 1.04 - r;
      if (p.velocity.z > 0) p.velocity.z = 0;
    } else {
      p.position.x = Math.sign(p.position.x || 1) * (3.35 + r);
      p.velocity.x *= -0.2;
    }
  }
}

export function resolveAislePhysics(passengers, bounds, dt, doorsOpen = false) {
  // STEP 2 OF 4: Exclude SITTING passengers 100% from velocity, separation, and target movement!
  for (const p of passengers) {
    if (!p.isEliminated && p.state === 'SITTING' && p.seatSlot) {
      const yaw = p.seatSlot.facingYaw ?? 0;
      p.position.set(p.seatSlot.position.x, 0, p.seatSlot.position.z + Math.cos(yaw) * 0.11);
      p.velocity.set(0, 0, 0);
    }
  }

  const activeMovers = passengers.filter(
    (p) => !p.isEliminated && p.state !== 'SITTING' && !p.seatSlot && !p.inCrushTower && p.mesh.visible
  );
  const seated = passengers.filter((p) => !p.isEliminated && p.state === 'SITTING' && p.seatSlot && !p.onPlatformBench);
  const damp = Math.exp(-6.2 * dt);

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

  // Unavoidable Collision Physical Resolution: push out by overlap + damp velocity + short knockback impulse + upper-body bump stagger (0.28~0.38s)!
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < activeMovers.length; i++) {
      const a = activeMovers[i];

      // 1) Passenger vs Passenger unavoidable collision
      for (let j = i + 1; j < activeMovers.length; j++) {
        const b = activeMovers[j];
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const dist = Math.hypot(dx, dz);
        const minD = Math.max(MIN_SEPARATION, a.collisionRadius + b.collisionRadius + 0.08);
        if (dist < minD) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const over = minD - dist;
          const mA = a.trait.mass * (a.isHoldingStrap ? 3.5 : a.isPanickedExit ? 1.5 : 1);
          const mB = b.trait.mass * (b.isHoldingStrap ? 3.5 : b.isPanickedExit ? 1.5 : 1);
          const rA = mB / (mA + mB);
          const rB = mA / (mA + mB);
          a.position.x -= nx * over * rA;
          a.position.z -= nz * over * rA;
          b.position.x += nx * over * rB;
          b.position.z += nz * over * rB;

          if (iter === 0) {
            const closing = (a.velocity.x - b.velocity.x) * nx + (a.velocity.z - b.velocity.z) * nz;
            if (closing > 0.12 || over > 0.04) {
              // Damp existing velocity + apply short physical knockback impulse!
              const kb = Math.min(2.1, Math.max(0.55, closing * 0.65 + over * 3.2));
              if (!a.isHoldingStrap) {
                a.velocity.multiplyScalar(0.65);
                a.velocity.x -= nx * kb * rA;
                a.velocity.z -= nz * kb * rA;
              }
              if (!b.isHoldingStrap) {
                b.velocity.multiplyScalar(0.65);
                b.velocity.x += nx * kb * rB;
                b.velocity.z += nz * kb * rB;
              }
              const hitMag = THREE.MathUtils.clamp(closing * 0.45 + over * 2.5, 0.55, 1.35);
              a.triggerCollisionBump?.(-nx, -nz, hitMag * rA * 1.6);
              b.triggerCollisionBump?.(nx, nz, hitMag * rB * 1.6);
            }
          }
        }
      }

      // 2) Standing Mover vs Cabin Vertical Stainless Poles (`[-3.5, 0]`, `[-0.55, 0.12]`, `[3.5, 0]`)
      for (const pole of CABIN_POLES) {
        const dx = a.position.x - pole.x;
        const dz = a.position.z - pole.z;
        const dist = Math.hypot(dx, dz);
        const minPoleD = a.collisionRadius + pole.r + 0.05;
        if (dist < minPoleD) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const over = minPoleD - dist;
          a.position.x += nx * over;
          a.position.z += nz * over;
          if (iter === 0) {
            const intoPole = -(a.velocity.x * nx + a.velocity.z * nz);
            if (intoPole > 0.15) {
              a.velocity.multiplyScalar(0.58);
              a.velocity.x += nx * Math.min(1.6, intoPole * 0.8 + 0.45);
              a.velocity.z += nz * Math.min(1.6, intoPole * 0.8 + 0.45);
              a.triggerCollisionBump?.(nx, nz, THREE.MathUtils.clamp(intoPole * 0.5, 0.55, 1.25));
            }
          }
        }
      }

      // 3) Standing Mover vs Seated Commuter knees (SITTING commuter is 100% excluded from knockback/movement!)
      for (const s of seated) {
        const dx = a.position.x - s.position.x;
        const dz = a.position.z - s.position.z;
        const dist = Math.hypot(dx, dz);
        const minSeatD = 0.68;
        if (dist < minSeatD) {
          const nx = dist > 0.001 ? dx / dist : 0;
          const nz = dist > 0.001 ? dz / dist : (s.position.z < 0 ? 1 : -1);
          const over = minSeatD - dist;
          a.position.x += nx * over;
          a.position.z += nz * over;
          if (iter === 0) {
            const intoSeat = -(a.velocity.x * nx + a.velocity.z * nz);
            if (intoSeat > 0.15) {
              a.velocity.multiplyScalar(0.6);
              a.velocity.x += nx * Math.min(1.5, intoSeat * 0.6 + 0.4);
              a.velocity.z += nz * Math.min(1.5, intoSeat * 0.6 + 0.4);
              a.triggerCollisionBump?.(nx, nz, THREE.MathUtils.clamp(intoSeat * 0.45, 0.5, 1.15));
            }
          }
        }
      }
    }

    for (const p of activeMovers) {
      const r = Math.max(0.24, p.collisionRadius * 0.9);
      const inOpenDoorway =
        doorsOpen && (Math.abs(p.position.x - -5.05) < 0.62 || Math.abs(p.position.x - 5.05) < 0.62);
      const isOutOnPlatform = p.position.z < -2.36;
      if (!isOutOnPlatform) {
        clampOutOfBenchBoxes(p, r);
        const minWallX = bounds.minX + r;
        const maxWallX = bounds.maxX - r;
        if (p.position.x < minWallX) p.position.x = minWallX;
        else if (p.position.x > maxWallX) p.position.x = maxWallX;
        const backWallZ = -2.16 + r;
        if (!inOpenDoorway && p.position.z < backWallZ) p.position.z = backWallZ;
        const frontWallZ = 2.02 - r;
        if (p.position.z > frontWallZ) p.position.z = frontWallZ;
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
        const dir = diff.normalize();
        o.velocity.addScaledVector(dir, (8.8 / o.trait.mass) * (1.15 - d / 2.4));
        o.isHoldingStrap = false;
        o.reactionTimer = 0.4;
        o.triggerCollisionBump?.(dir.x, dir.z, 1.35);
      }
    }
  } else if (tid === TRAIT_TYPES.ELDER) {
    if (u.seatSlot) return;
    u.skillCooldownTimer = u.trait.skillCooldown;
    vfx?.spawnSonicWave(u.position, u.facingAngle);
    for (const s of seatSlots) {
      const t = s.occupant;
      if (!t || t === u || t.inCrushTower || t.stateCooldown > 0 || u.position.distanceTo(s.standFrontPos) >= 1.5) continue;
      t.stress = Math.min(100, t.stress + (s.isPriority ? 95 : 75));
      if (!t.isCompetitor || t.stress >= 90) {
        t.stress = 20;
        t.standUp(0.76, 2.4, true);
        t.velocity.x = t.position.x >= u.position.x ? 2.2 : -2.2;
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
        o.standUp(0.74, 2.4, true);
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
