import * as THREE from 'three';
import { clonePropGLB, createCharacterVisual } from './AssetLoader.js';
import { getTraitByIndex } from './Config.js';

export class AisleObstacles {
  constructor(scene, uiManager) {
    this.scene = scene;
    this.ui = uiManager;
    this.items = [];
  }

  reset(stationIdx = 1) {
    for (const it of this.items) this.scene.remove(it.mesh);
    this.items = [];

    // 1. Sculpted Yellow Hard-Shell Suitcase GLB (`suitcase.glb`) - slides on brake/acceleration!
    const suitMesh = clonePropGLB('suitcase.glb');
    this.scene.add(suitMesh);
    this.items.push({
      type: 'suitcase',
      mesh: suitMesh,
      pos: new THREE.Vector3(-1.4, 0, -0.18),
      vel: new THREE.Vector3(0.5, 0, 0),
      radius: 0.33,
      mass: 0.78,
      damping: 1.15,
    });

    // 2. Sculpted Granny Wheeled Market Cart GLB (`cart.glb`) - toned-down charcoal & burgundy fabric
    const cartMesh = clonePropGLB('cart.glb');
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
    const flapMat = new THREE.MeshStandardMaterial({ color: 0x642b35, roughness: 0.65 });
    cartMesh.traverse((c) => {
      if (!c.isMesh) return;
      if (c.name.startsWith('Flower')) c.visible = false;
      else if (c.name === 'CartPouch') c.material = bagMat;
      else if (c.name === 'CartFlap') c.material = flapMat;
    });
    this.scene.add(cartMesh);
    this.items.push({
      type: 'cart',
      mesh: cartMesh,
      pos: new THREE.Vector3(1.45, 0, 0.2),
      vel: new THREE.Vector3(),
      radius: 0.38,
      mass: 2.35,
      damping: 7.2,
    });

    // 3. Giant Hiking Backpack Commuter GLB (Authentic Meshy elder ped with Idle AnimationMixer!)
    const hikerBuilt = createCharacterVisual(getTraitByIndex(3), 'elder');
    this.scene.add(hikerBuilt.container);
    this.items.push({
      type: 'backpacker',
      mesh: hikerBuilt.container,
      mixer: hikerBuilt.mixer,
      pos: new THREE.Vector3(stationIdx >= 4 ? 0.05 : 0.35, 0, -0.05),
      vel: new THREE.Vector3(),
      radius: 0.45,
      mass: 2.1,
      damping: 6.5,
      spinTimer: 2.5,
      spinning: 0,
      yaw: 0,
    });
  }

  applyTrainImpulse(forceX) {
    for (const it of this.items) {
      if (it.type === 'suitcase') {
        it.vel.x += forceX * 1.45;
        it.vel.z += (Math.random() - 0.5) * 2.2;
      } else if (it.type === 'cart') {
        it.vel.x += forceX * 0.22;
      }
    }
  }

  update(dt, passengers, bounds, trainSpeed) {
    for (const it of this.items) {
      if (it.type === 'suitcase' && trainSpeed > 5) {
        it.vel.x += Math.sin(performance.now() * 0.0022) * 1.35 * dt;
      }
      if (it.type === 'backpacker') {
        if (it.mixer) it.mixer.update(dt);
        if ((it.spinTimer -= dt) <= 0) {
          it.spinTimer = 3.5 + Math.random() * 1.8;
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

      it.pos.x += it.vel.x * dt;
      it.pos.z += it.vel.z * dt;
      it.vel.multiplyScalar(Math.exp(-it.damping * dt));

      const r = it.radius;
      if (it.pos.x < bounds.minX + r) { it.pos.x = bounds.minX + r; it.vel.x *= -0.78; }
      else if (it.pos.x > bounds.maxX - r) { it.pos.x = bounds.maxX - r; it.vel.x *= -0.78; }
      if (it.pos.z < -0.92) { it.pos.z = -0.92; it.vel.z *= -0.65; }
      else if (it.pos.z > 0.92) { it.pos.z = 0.92; it.vel.z *= -0.65; }

      for (const p of passengers) {
        if (p.isEliminated || p.seatSlot || p.onPlatformBench || p.inCrushTower) continue;
        const dx = p.position.x - it.pos.x;
        const dz = p.position.z - it.pos.z;
        const dist = Math.hypot(dx, dz);
        const minD = p.collisionRadius + it.radius;
        if (dist < minD) {
          const [nx, nz] = dist > 0.001 ? [dx / dist, dz / dist] : [1, 0];
          const over = minD - dist;
          const pMass = p.trait.mass * (p.isHoldingStrap ? 3.2 : 1.0);
          const [rP, rO] = [it.mass / (pMass + it.mass), pMass / (pMass + it.mass)];

          p.position.x += nx * over * rP; p.position.z += nz * over * rP;
          it.pos.x -= nx * over * rO; it.pos.z -= nz * over * rO;

          const extra = it.type === 'backpacker' && it.spinning > 0 ? 6.0 : it.type === 'suitcase' && Math.abs(it.vel.x) > 3.2 ? 4.2 : 1.2;
          if (!p.isHoldingStrap) {
            p.velocity.x += nx * extra * rP;
            p.velocity.z += nz * extra * rP;
          }
          it.vel.x -= nx * 2.2 * rO;
          it.vel.z -= nz * 2.2 * rO;
        }
      }
      it.mesh.position.copy(it.pos);
    }
  }
}
