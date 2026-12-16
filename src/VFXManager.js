import * as THREE from 'three';

/**
 * Pure 3D Diegetic Skill & Status VFX System (100% ZERO HTML Text Speech Bubbles!)
 * Renders shockwave rings, toxic gas clouds, sonic cough waves, healing auras, and steam bursts!
 */
export class VFXManager {
  constructor(scene) {
    this.scene = scene;
    this.effects = [];

    this.ringGeo = new THREE.RingGeometry(0.18, 0.34, 28);
    this.sphereGeo = new THREE.SphereGeometry(0.14, 10, 10);
    this.octGeo = new THREE.OctahedronGeometry(0.08, 0);
  }

  clear() {
    for (const fx of this.effects) this.scene.remove(fx.mesh);
    this.effects = [];
  }

  _addFX(mesh, ttl, onUpdate) {
    this.scene.add(mesh);
    this.effects.push({ mesh, age: 0, ttl, onUpdate });
  }

  // Gymbro E-Skill / Crush Impact Shockwave Ring
  spawnShockwave(pos, colorHex = 0xef4444, maxScale = 5.5) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(this.ringGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, 0.14, pos.z);
    this._addFX(ring, 0.48, (p) => {
      ring.scale.setScalar(1 + p * maxScale);
      mat.opacity = (1 - p) * 0.9;
    });
  }

  // Elder E-Skill: Sonic Cough Concentric Soundwaves forward!
  spawnSonicWave(pos, yaw = 0) {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
      const wave = new THREE.Mesh(this.ringGeo, mat);
      wave.position.set(pos.x, 1.15, pos.z);
      wave.rotation.y = yaw;
      const dirX = Math.sin(yaw), dirZ = Math.cos(yaw);
      this._addFX(wave, 0.55, (p) => {
        const delayP = Math.max(0, p - i * 0.14);
        wave.position.set(pos.x + dirX * delayP * 1.6, 1.15, pos.z + dirZ * delayP * 1.6);
        wave.scale.setScalar(0.6 + delayP * 3.4);
        mat.opacity = Math.max(0, (1 - p) * 0.85);
      });
    }
  }

  // Drunk E-Skill: Volumetric Green Toxic Gas Puff Cloud!
  spawnToxicCloud(pos) {
    this.spawnGasCloud(pos);
  }

  spawnGasCloud(pos) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.95, pos.z);
    const puffs = [];
    for (let i = 0; i < 9; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.65 });
      const m = new THREE.Mesh(this.sphereGeo, mat);
      const ang = (i / 9) * Math.PI * 2;
      puffs.push({ m, mat, dx: Math.cos(ang), dz: Math.sin(ang), dy: 0.3 + (i % 3) * 0.25 });
      group.add(m);
    }
    this._addFX(group, 0.95, (p) => {
      for (const pf of puffs) {
        pf.m.position.set(pf.dx * p * 1.85, pf.dy * p * 0.9, pf.dz * p * 1.85);
        pf.m.scale.setScalar(0.9 + p * 2.1);
        pf.mat.opacity = (1 - p) * 0.58;
      }
    });
  }

  // Idol E-Skill / Platform Bench Heal: Rising Aura Pillars & Sparkles!
  spawnAuraBurst(pos, colorHex = 0xf472b6) {
    const group = new THREE.Group();
    group.position.set(pos.x, 0.2, pos.z);
    const items = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
      const sp = new THREE.Mesh(this.octGeo, mat);
      const ang = (i / 8) * Math.PI * 2;
      items.push({ sp, mat, ang });
      group.add(sp);
    }
    this._addFX(group, 0.85, (p) => {
      for (const it of items) {
        const r = 0.35 + p * 0.55;
        it.sp.position.set(Math.cos(it.ang + p * 3) * r, p * 1.45, Math.sin(it.ang + p * 3) * r);
        it.sp.scale.setScalar(1.1 - p * 0.7);
        it.mat.opacity = 1 - p;
      }
    });
    this.spawnShockwave(pos, colorHex, 3.8);
  }

  // Stress Burst / Leg Cramp Steam Smoke!
  spawnSteamBurst(pos) {
    const group = new THREE.Group();
    group.position.set(pos.x, 1.28, pos.z);
    const puffs = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.75 });
      const m = new THREE.Mesh(this.sphereGeo, mat);
      const ang = (i / 6) * Math.PI * 2;
      puffs.push({ m, mat, dx: Math.cos(ang) * 0.5, dz: Math.sin(ang) * 0.5 });
      group.add(m);
    }
    this._addFX(group, 0.65, (p) => {
      for (const pf of puffs) {
        pf.m.position.set(pf.dx * p, p * 0.85, pf.dz * p);
        pf.m.scale.setScalar(0.6 + p * 1.4);
        pf.mat.opacity = (1 - p) * 0.75;
      }
    });
  }

  update(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.age += dt;
      const p = Math.min(1, fx.age / fx.ttl);
      fx.onUpdate(p);
      if (fx.age >= fx.ttl) {
        this.scene.remove(fx.mesh);
        this.effects.splice(i, 1);
      }
    }
  }
}
