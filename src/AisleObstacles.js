import * as THREE from 'three';
import { clonePropGLB } from './AssetLoader.js';

export class AisleObstacles {
  constructor(scene, uiManager) {
    this.scene = scene;
    this.ui = uiManager;
    this.items = [];
  }

  reset(stationIdx = 1) {
    for (const it of this.items) this.scene.remove(it.mesh);
    this.items = [];

    // 1. Sculpted Yellow Hard-Shell Suitcase GLB (`suitcase.glb`) - placed in open left-center aisle away from seats!
    const suitMesh = clonePropGLB('suitcase.glb');
    suitMesh.scale.setScalar(0.84);
    this.scene.add(suitMesh);
    this.items.push({
      type: 'suitcase',
      mesh: suitMesh,
      pos: new THREE.Vector3(-2.45, 0, -0.05),
      vel: new THREE.Vector3(0.35, 0, 0),
      radius: 0.34,
      mass: 0.78,
      damping: 1.35,
    });

    // 2. Sculpted Granny Wheeled Market Cart GLB (`cart.glb`) - placed in open right-center aisle away from seated legs!
    const cartMesh = clonePropGLB('cart.glb');
    cartMesh.scale.setScalar(0.84);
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
      pos: new THREE.Vector3(stationIdx >= 4 ? 1.55 : 2.55, 0, 0.05),
      vel: new THREE.Vector3(),
      radius: 0.38,
      mass: 2.35,
      damping: 7.5,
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
      // Keep aisle props strictly inside central aisle (Z in [-0.48, +0.48]) so they NEVER overlap bench seats or seated commuters' legs!
      if (it.pos.x < -3.65 + r) { it.pos.x = -3.65 + r; it.vel.x *= -0.75; }
      else if (it.pos.x > 3.65 - r) { it.pos.x = 3.65 - r; it.vel.x *= -0.75; }
      if (it.pos.z < -0.46) { it.pos.z = -0.46; it.vel.z *= -0.65; }
      else if (it.pos.z > 0.46) { it.pos.z = 0.46; it.vel.z *= -0.65; }

      // Prop-to-prop separation so suitcase and cart never stack
      for (const other of this.items) {
        if (other === it) continue;
        const dx = it.pos.x - other.pos.x;
        const dz = it.pos.z - other.pos.z;
        const d = Math.hypot(dx, dz);
        const minP = it.radius + other.radius + 0.12;
        if (d < minP) {
          const nx = d > 0.001 ? dx / d : 1;
          const nz = d > 0.001 ? dz / d : 0;
          it.pos.x += nx * (minP - d) * 0.5;
          it.pos.z += nz * (minP - d) * 0.5;
        }
      }

      for (const p of passengers) {
        if (p.isEliminated || p.onPlatformBench || p.inCrushTower) continue;
        const dx = p.position.x - it.pos.x;
        const dz = p.position.z - it.pos.z;
        const dist = Math.hypot(dx, dz);
        const minD = (p.seatSlot ? 0.54 : p.collisionRadius) + it.radius + 0.06;
        if (dist < minD) {
          const [nx, nz] = dist > 0.001 ? [dx / dist, dz / dist] : [1, 0];
          const over = minD - dist;
          if (p.seatSlot) {
            // Seated commuter is immovable — push prop cleanly away from seated legs!
            it.pos.x -= nx * over;
            it.pos.z -= nz * over;
            it.vel.x -= nx * 1.6;
            it.vel.z -= nz * 1.6;
          } else {
            const pMass = p.trait.mass * (p.isHoldingStrap ? 3.2 : 1.0);
            const [rP, rO] = [it.mass / (pMass + it.mass), pMass / (pMass + it.mass)];

            p.position.x += nx * over * rP; p.position.z += nz * over * rP;
            it.pos.x -= nx * over * rO; it.pos.z -= nz * over * rO;

            const extra = it.type === 'suitcase' && Math.abs(it.vel.x) > 3.2 ? 4.2 : 1.3;
            if (!p.isHoldingStrap) {
              p.velocity.multiplyScalar(0.68);
              p.velocity.x += nx * extra * rP;
              p.velocity.z += nz * extra * rP;
            }
            p.triggerCollisionBump?.(nx, nz, THREE.MathUtils.clamp(extra * 0.45, 0.55, 1.35));
            it.vel.x -= nx * 2.2 * rO;
            it.vel.z -= nz * 2.2 * rO;
          }
        }
      }
      it.mesh.position.copy(it.pos);
    }
  }
}
