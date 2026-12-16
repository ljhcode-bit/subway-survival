import * as THREE from 'three';
import { makeClayMat } from './SubwayCar.js';
import { buildClayHuman } from './ClayHumanGen.js';
import { getTraitByIndex } from './Config.js';

function makeFloralCartTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#7e22ce'; ctx.fillRect(0, 0, 128, 128);
  const cols = ['#f43f5e', '#fde047', '#f9a8d4', '#4ade80'];
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = cols[i % 4];
    ctx.beginPath();
    ctx.arc((i * 37) % 120 + 4, (i * 53) % 120 + 4, 7 + (i % 4), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class AisleObstacles {
  constructor(scene, uiManager) {
    this.scene = scene;
    this.ui = uiManager;
    this.items = [];
  }

  reset() {
    for (const it of this.items) this.scene.remove(it.mesh);
    this.items = [];

    // 1. Rolling Yellow Hard-Shell Suitcase (slides wildly across aisle on brake/acceleration!)
    const suitGroup = new THREE.Group();
    const yellowMat = makeClayMat(0xfacc15, { roughness: 0.35, clearcoat: 0.35 });
    const darkMat = makeClayMat(0x1e293b);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 10, 16), yellowMat);
    body.position.y = 0.34;
    body.scale.set(1.15, 1.0, 0.72);
    body.castShadow = true;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 14, Math.PI), darkMat);
    handle.position.set(0, 0.64, 0);
    suitGroup.add(body, handle);
    [-0.12, 0.12].forEach((wx) => {
      [-0.08, 0.08].forEach((wz) => {
        const w = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
        w.position.set(wx, 0.04, wz);
        suitGroup.add(w);
      });
    });
    this.scene.add(suitGroup);
    this.items.push({
      type: 'suitcase',
      mesh: suitGroup,
      pos: new THREE.Vector3(-1.8, 0, -0.15),
      vel: new THREE.Vector3(0.6, 0, 0),
      radius: 0.34,
      mass: 0.75,
       damping: 1.1,
    });

    // 2. Heavy Granny Floral Wheeled Market Cart (must be pushed aside with body mass!)
    const cartGroup = new THREE.Group();
    const bagMat = makeClayMat(0xffffff, { map: makeFloralCartTexture(), roughness: 0.65 });
    const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 10, 16), bagMat);
    bag.position.y = 0.38;
    bag.scale.set(1.05, 1.0, 0.88);
    bag.castShadow = true;
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 8, 14, Math.PI), makeClayMat(0x94a3b8, { metalness: 0.6 }));
    frame.position.set(0, 0.74, -0.1);
    cartGroup.add(bag, frame);
    [-0.18, 0.18].forEach((wx) => {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 12), darkMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.08, -0.08);
      cartGroup.add(wheel);
    });
    this.scene.add(cartGroup);
    this.items.push({
      type: 'cart',
      mesh: cartGroup,
      pos: new THREE.Vector3(1.65, 0, 0.22),
      vel: new THREE.Vector3(),
      radius: 0.39,
      mass: 2.35,
      damping: 7.5,
    });

    // 3. Giant Hiking Backpack Commuter (periodically rotates torso 180° & knocks nearby people away!)
    const { container: hikerMesh } = buildClayHuman(getTraitByIndex(3), true);
    this.scene.add(hikerMesh);
    this.items.push({
      type: 'backpacker',
      mesh: hikerMesh,
      pos: new THREE.Vector3(0.15, 0, -0.05),
      vel: new THREE.Vector3(),
      radius: 0.46,
      mass: 2.1,
      damping: 6.5,
      spinTimer: 2.4,
      spinning: 0,
      yaw: 0,
    });
  }

  applyTrainImpulse(forceX) {
    for (const it of this.items) {
      if (it.type === 'suitcase') {
        it.vel.x += forceX * 1.45;
        it.vel.z += (Math.random() - 0.5) * 2.5;
      } else if (it.type === 'cart') {
        it.vel.x += forceX * 0.22;
      }
    }
  }

  update(dt, passengers, bounds, trainSpeed) {
    for (const it of this.items) {
      // Gentle train sway drift on rolling suitcase
      if (it.type === 'suitcase' && trainSpeed > 5) {
        it.vel.x += Math.sin(performance.now() * 0.0022) * 1.35 * dt;
      }

      // Giant Backpacker periodic turn-around knockback!
      if (it.type === 'backpacker') {
        it.spinTimer -= dt;
        if (it.spinTimer <= 0) {
          it.spinTimer = 3.4 + Math.random() * 1.8;
          it.spinning = 0.55;
        }
        if (it.spinning > 0) {
          it.spinning -= dt;
          it.yaw += dt * 11.5;
        }
        it.mesh.rotation.y = it.yaw;
      } else {
        it.mesh.rotation.z = THREE.MathUtils.clamp(-it.vel.x * 0.04, -0.25, 0.25);
      }

      const damp = Math.exp(-it.damping * dt);
      it.pos.x += it.vel.x * dt;
      it.pos.z += it.vel.z * dt;
      it.vel.multiplyScalar(damp);

      // Keep obstacles inside aisle bounds
      const r = it.radius;
      if (it.pos.x < bounds.minX + r) { it.pos.x = bounds.minX + r; it.vel.x *= -0.78; }
      else if (it.pos.x > bounds.maxX - r) { it.pos.x = bounds.maxX - r; it.vel.x *= -0.78; }
      if (it.pos.z < -0.95) { it.pos.z = -0.95; it.vel.z *= -0.65; }
      else if (it.pos.z > 0.95) { it.pos.z = 0.95; it.vel.z *= -0.65; }

      // Slapstick collision with standing passengers!
      for (const p of passengers) {
        if (p.isEliminated || p.seatSlot || p.onPlatformBench || p.inCrushTower) continue;
        const dx = p.position.x - it.pos.x;
        const dz = p.position.z - it.pos.z;
        const dist = Math.hypot(dx, dz);
        const minD = p.collisionRadius + it.radius;
        if (dist < minD) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const nz = dist > 0.001 ? dz / dist : 0;
          const over = minD - dist;
          const pMass = p.trait.mass * (p.isHoldingStrap ? 3.2 : 1.0);
          const rP = it.mass / (pMass + it.mass);
          const rO = pMass / (pMass + it.mass);

          p.position.x += nx * over * rP;
          p.position.z += nz * over * rP;
          it.pos.x -= nx * over * rO;
          it.pos.z -= nz * over * rO;

          const extraKnock = it.type === 'backpacker' && it.spinning > 0 ? 6.2 : it.type === 'suitcase' && Math.abs(it.vel.x) > 3.2 ? 4.4 : 1.2;
          if (!p.isHoldingStrap) {
            p.velocity.x += nx * extraKnock * rP;
            p.velocity.z += nz * extraKnock * rP;
            if (extraKnock > 3.5 && p.isPlayer) {
              this.ui.spawnFloatingText(p, it.type === 'backpacker' ? '백팩 어택!' : '캐리어 주의!', 'warn', 0.9);
            }
          }
          it.vel.x -= nx * 2.2 * rO;
          it.vel.z -= nz * 2.2 * rO;
        }
      }

      it.mesh.position.copy(it.pos);
    }
  }
}
