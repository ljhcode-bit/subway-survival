import * as THREE from 'three';
import { BALANCE, TRAIT_TYPES, getRandomTrait, getTraitByIndex } from './Config.js';
import { createCharacterVisual } from './AssetLoader.js';

export { TRAIT_TYPES, getRandomTrait as getRandomTraitSpec, getTraitByIndex as getTraitSpecByIndex };

export class Passenger {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.id = options.id || Math.random().toString(36).slice(2, 9);
    this.isPlayer = Boolean(options.isPlayer);
    this.isCompetitor = Boolean(options.isCompetitor);
    this.trait = options.trait || getRandomTrait();

    Object.assign(this, {
      stamina: 100, numbness: 0, stress: 0, seatSlot: null, inCrushTower: false,
      squashRatio: 1.0, squashRecoverTimer: 0, isHoldingStrap: false, isExhausted: false,
      stunTimer: 0, charmSlowTimer: 0, skillCooldownTimer: 0, fakeBaitTimer: 0,
      willAlightReal: false, willAlightFake: false, isShowingTell: false,
      isExitingTrain: false, isEliminated: false, facingAngle: 0, animTime: Math.random() * 10,
    });
    this.position = new THREE.Vector3(options.x || 0, 0, options.z || 0.6);
    this.velocity = new THREE.Vector3();

    this.mesh = new THREE.Group();
    this.visualRoot = new THREE.Group();
    this.mesh.add(this.visualRoot);
    this.scene.add(this.mesh);
    this.particles = [];
    this.sweatDrops = [];
    this._buildOverlays();
    this.applyTrait(this.trait);
  }

  get collisionRadius() { return 0.31 * this.trait.width; }

  _buildOverlays() {
    this.phoneGroup = new THREE.Group();
    this.phoneGroup.position.set(0, 0.68, 0.3);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.22, 0.024), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.18), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 2.2 }));
    screen.position.set(0, 0.01, 0.014);
    body.rotation.x = screen.rotation.x = -0.6;
    this.phoneGroup.add(body, screen);
    this.visualRoot.add(this.phoneGroup);

    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);
    if (this.isPlayer) {
      const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.43, 32), new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide, transparent: true, opacity: 0.35 }));
      this.staminaArcMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide });
      this.staminaArcMesh = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.52, 24), this.staminaArcMat);
      baseRing.rotation.x = this.staminaArcMesh.rotation.x = -Math.PI / 2;
      baseRing.position.y = 0.018; this.staminaArcMesh.position.y = 0.022;
      this.effectGroup.add(baseRing, this.staminaArcMesh);
    }
    const sweatMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 4; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), sweatMat);
      drop.visible = false; this.effectGroup.add(drop); this.sweatDrops.push({ mesh: drop, phase: i * 1.5 });
    }
    this.stunEffect = new THREE.Group(); this.stunEffect.position.y = 1.48;
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 3; i++) {
      const [s, a] = [new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), starMat), (i / 3) * Math.PI * 2];
      s.position.set(Math.cos(a) * 0.24, 0, Math.sin(a) * 0.24); this.stunEffect.add(s);
    }
    this.stunEffect.visible = false; this.effectGroup.add(this.stunEffect);
  }

  applyTrait(traitSpec) {
    this.trait = traitSpec;
    if (this.modelContainer) this.visualRoot.remove(this.modelContainer);
    for (const p of this.particles) this.visualRoot.remove(p.mesh);
    this.particles = [];

    const { container, rig } = createCharacterVisual(traitSpec);
    this.modelContainer = container;
    this.rig = rig;
    this.visualRoot.add(container);

    const isDrunk = traitSpec.id === TRAIT_TYPES.DRUNK;
    if (isDrunk || traitSpec.id === TRAIT_TYPES.IDOL) {
      const mat = new THREE.MeshBasicMaterial({ color: isDrunk ? 0x84cc16 : 0xf9a8d4, transparent: isDrunk, opacity: isDrunk ? 0.7 : 1 });
      const geo = isDrunk ? new THREE.SphereGeometry(0.05, 8, 8) : new THREE.OctahedronGeometry(0.05, 0);
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(geo, mat);
        this.visualRoot.add(m);
        this.particles.push({ mesh: m, offset: i * 1.3 });
      }
    }
  }

  canFitInSeat(slot) {
    if (!slot || !slot.available || this.stunTimer > 0 || this.isExhausted || this.isEliminated) return false;
    return this.trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot
      ? Boolean(slot.leftSlot.available || slot.rightSlot.available)
      : true;
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    this.seatSlot = slot;
    slot.occupant = this;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    this.position.set(slot.position.x, 0, slot.position.z + 0.08);
    this.facingAngle = 0;
    return true;
  }

  standUp(pushDist = 0.72, impulseZ = 2.0) {
    if (!this.seatSlot) return;
    const old = this.seatSlot;
    old.occupant = this.seatSlot = null;
    this.isShowingTell = false;
    this.fakeBaitTimer = 0;
    this.position.set(old.standFrontPos.x, 0, old.standFrontPos.z + (pushDist - 0.72));
    this.velocity.set((Math.random() - 0.5) * 1.2, 0, impulseZ);
  }

  updateGaugesAndVisuals(dt, callbacks = {}) {
    if (this.isEliminated) return;
    this.animTime += dt;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.charmSlowTimer = Math.max(0, this.charmSlowTimer - dt);
    this.skillCooldownTimer = Math.max(0, this.skillCooldownTimer - dt);
    this.fakeBaitTimer = Math.max(0, this.fakeBaitTimer - dt);

    if (this.squashRecoverTimer > 0) {
      if ((this.squashRecoverTimer -= dt) <= 0) this.squashRatio = 1.0;
    } else if (!this.inCrushTower) this.squashRatio = THREE.MathUtils.lerp(this.squashRatio, 1.0, dt * 8);

    if (this.seatSlot) {
      const neighbors = [this.seatSlot.leftSlot?.occupant, this.seatSlot.rightSlot?.occupant].filter(Boolean);
      const idolHeal = this.trait.id === TRAIT_TYPES.IDOL ? neighbors.length > 0 : neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL);
      const drunkNear = neighbors.some((n) => n.trait.id === TRAIT_TYPES.DRUNK);
      const gymNear = neighbors.some((n) => n.trait.id === TRAIT_TYPES.GYMBRO);

      const regen = drunkNear ? (idolHeal ? 8.5 : BALANCE.REGEN_DRUNK) : idolHeal ? BALANCE.REGEN_IDOL : BALANCE.REGEN_NORMAL;
      this.stamina = Math.min(100, this.stamina + regen * dt);
      if (this.stamina > 15) this.isExhausted = false;

      if (this.isCompetitor && !this.inCrushTower && (this.numbness = Math.min(100, this.numbness + BALANCE.NUMBNESS_GAIN * dt)) >= 100) {
        this.numbness = 0;
        this.stunTimer = 4.0;
        this.standUp(0.78, 3.2);
        callbacks.onCramp?.(this);
      }
      if (this.seatSlot) {
        let sRate = (this.seatSlot.isPriority && this.trait.id !== TRAIT_TYPES.ELDER && this.isCompetitor ? BALANCE.STRESS_PRIORITY : 0) +
          (gymNear && this.trait.id !== TRAIT_TYPES.GYMBRO ? BALANCE.STRESS_GYMBRO : 0) +
          (drunkNear && this.trait.id !== TRAIT_TYPES.DRUNK ? BALANCE.STRESS_DRUNK : 0);
        this.stress = sRate > 0 ? Math.min(100, this.stress + sRate * dt) : Math.max(0, this.stress - BALANCE.STRESS_RECOVER * dt);
        if (this.stress >= 100 && !this.inCrushTower) {
          this.stress = 20;
          this.stamina = Math.max(0, this.stamina - 18);
          this.standUp(0.85, 3.8);
          callbacks.onStressBurst?.(this);
        }
      }
    } else if (!this.isExitingTrain && !this.inCrushTower) {
      if (this.isCompetitor) {
        this.stamina = Math.max(0, this.stamina - BALANCE.STAMINA_DRAIN * this.trait.staminaDrainMult * dt);
        if (this.stamina <= 0 && !this.isExhausted) {
          this.isExhausted = true;
          this.isHoldingStrap = false;
          callbacks.onExhausted?.(this);
        }
      }
      this.numbness = Math.max(0, this.numbness - BALANCE.NUMBNESS_RECOVER * dt);
      this.stress = Math.max(0, this.stress - 6.0 * dt);
    }
    this._animateRig(dt);
  }

  _animateRig(dt) {
    const isSeated = this.seatSlot !== null;
    const showingTell = this.isShowingTell || this.fakeBaitTimer > 0;
    this.phoneGroup.visible = isSeated && !showingTell && !this.inCrushTower;
    this.stunEffect.visible = this.stunTimer > 0;
    if (this.stunEffect.visible) this.stunEffect.rotation.y += dt * 7.5;

    if (this.isPlayer && this.staminaArcMesh) {
      this.staminaArcMesh.geometry.dispose();
      this.staminaArcMesh.geometry = new THREE.RingGeometry(0.44, 0.52, 24, 1, -Math.PI / 2, Math.PI * 2 * Math.max(0.03, this.stamina / 100));
      this.staminaArcMat.color.setHex(this.stamina <= 30 ? 0xef4444 : 0x22d3ee);
    }

    const inCrisis = this.isCompetitor && this.stamina <= 30 && !isSeated;
    const isPanicExpr = inCrisis || this.inCrushTower || this.stress >= 58 || this.stunTimer > 0 || this.numbness >= 80;
    this.rig?.setPanicFace?.(isPanicExpr);
    for (const sw of this.sweatDrops) {
      sw.mesh.visible = inCrisis;
      if (inCrisis) {
        const t = (this.animTime * 2.8 + sw.phase) % 1.0;
        sw.mesh.position.set(Math.cos(sw.phase) * (0.22 + t * 0.16), 1.18 - t * 0.45, Math.sin(sw.phase) * (0.22 + t * 0.16));
      }
    }

    const speed = this.velocity.length();
    let [targetY, leanX, leanZ, headPitch, headYaw] = [0, 0, 0, 0, 0];
    if (isSeated) {
      [targetY, headPitch, headYaw, leanX] = showingTell
        ? [0.06 + Math.abs(Math.sin(this.animTime * 10)) * 0.05, -0.22, Math.sin(this.animTime * 3.6) * 0.48, 0.12]
        : [0.01, 0.16, 0, 0];
      if (!showingTell && this.trait.id === TRAIT_TYPES.IDOL) {
        leanZ = this.seatSlot.leftSlot?.occupant ? 0.16 : this.seatSlot.rightSlot?.occupant ? -0.16 : 0;
      }
      this.visualRoot.position.x = this.numbness > 65 ? Math.sin(this.animTime * 38) * 0.025 : 0;
    } else {
      this.visualRoot.position.x = 0;
      if (this.isExhausted) [targetY, leanX] = [-0.32, 0.45];
      else if (inCrisis) [targetY, headPitch] = [Math.sin(this.animTime * 14) * 0.035, 0.24];
      else if (speed > 0.15) [targetY, leanX] = [Math.abs(Math.sin(this.animTime * 12)) * 0.055, Math.min(0.2, speed * 0.04)];
      if (this.trait.id === TRAIT_TYPES.DRUNK) leanZ = Math.sin(this.animTime * 3.8) * 0.16;
    }

    if (this.rig) {
      if (this.rig.head) {
        this.rig.head.rotation.x = THREE.MathUtils.lerp(this.rig.head.rotation.x, headPitch, dt * 10);
        this.rig.head.rotation.y = THREE.MathUtils.lerp(this.rig.head.rotation.y, headYaw, dt * 10);
      }
      const wc = !isSeated && !this.inCrushTower ? Math.sin(this.animTime * 12) * Math.min(1, speed * 0.35) : 0;
      if (this.rig.legL && this.rig.legR) {
        const fg = showingTell ? Math.sin(this.animTime * 22) * 0.18 : 0;
        this.rig.legL.rotation.x = isSeated ? -1.25 + fg : wc * 0.65;
        this.rig.legR.rotation.x = isSeated ? -1.25 - fg : -wc * 0.65;
      }
      if (this.rig.armR) {
        const tr = this.isHoldingStrap && !isSeated ? -Math.PI * 0.92 : isSeated && !showingTell ? -0.65 : -wc * 0.55;
        this.rig.armR.rotation.x = THREE.MathUtils.lerp(this.rig.armR.rotation.x, tr, dt * 14);
      }
      if (this.rig.armL) this.rig.armL.rotation.x = THREE.MathUtils.lerp(this.rig.armL.rotation.x, isSeated && !showingTell ? -0.75 : wc * 0.55, dt * 12);
    }

    const xz = 1 + (1 - this.squashRatio) * 0.45;
    this.visualRoot.scale.set(xz, this.squashRatio, xz);
    this.visualRoot.position.y = THREE.MathUtils.lerp(this.visualRoot.position.y, targetY, dt * 12);
    this.visualRoot.rotation.set(
      THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX, dt * 10),
      this.facingAngle,
      THREE.MathUtils.lerp(this.visualRoot.rotation.z, leanZ, dt * 10)
    );
    for (const p of this.particles) { const t = this.animTime * 2.4 + p.offset; p.mesh.position.set(Math.cos(t) * 0.36, 0.68 + ((t * 0.35) % 0.75), Math.sin(t) * 0.36); }
    this.mesh.position.copy(this.position);
  }

  dispose() { this.scene.remove(this.mesh); }
}
