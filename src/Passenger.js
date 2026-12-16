import * as THREE from 'three';
import { TRAIT_TYPES, BALANCE } from './Config.js';
import { createCharacterVisual } from './AssetLoader.js';

function makeFloorMeDecal() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.beginPath(); ctx.roundRect(12, 10, 104, 44, 22); ctx.fill();
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#e0f2fe'; ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ME', 64, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Passenger {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.id = options.id || `ped_${Math.random().toString(36).slice(2, 9)}`;
    this.isPlayer = Boolean(options.isPlayer);
    this.isCompetitor = Boolean(options.isCompetitor);
    this.trait = options.trait;
    this.customPersona = options.persona || null;

    this.position = new THREE.Vector3(options.x || 0, 0, options.z || 0);
    this.velocity = new THREE.Vector3();
    this.facingAngle = options.facingAngle || 0;
    this.hasTransferred = false;

    this.stamina = 100;
    this.numbness = 0;
    this.stress = 0;

    this.isExhausted = false;
    this.isEliminated = false;
    this.isHoldingStrap = false;
    this.stunTimer = 0;
    this.charmSlowTimer = 0;
    this.skillCooldownTimer = 0;

    this.seatSlot = null;
    this.onPlatformBench = false;
    this.willAlightReal = false;
    this.willAlightFake = false;
    this.isShowingTell = false;
    this.isExitingTrain = false;
    this.fakeBaitTimer = 0;

    this.inCrushTower = false;
    this.squashRatio = 1.0;
    this.squashRecoverTimer = 0;
    this.reactionTimer = 0;
    this.animTime = Math.random() * 10;

    this.mesh = new THREE.Group();
    this.visualRoot = new THREE.Group();
    this.mesh.add(this.visualRoot);
    this.scene.add(this.mesh);

    this.particles = [];
    this.sweatDrops = [];
    this.mixer = null;
    this.actions = {};
    this.activeActionName = '';

    this._buildOverlays();
    this.applyTrait(this.trait, this.customPersona);
  }

  get collisionRadius() {
    return 0.31 * this.trait.width;
  }

  _buildOverlays() {
    this.phoneGroup = new THREE.Group();
    this.phoneGroup.position.set(0, 0.86, 0.34);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.015), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.078, 0.125),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 2.1 })
    );
    screen.position.set(0, 0.004, 0.009);
    body.rotation.x = screen.rotation.x = -0.58;
    this.phoneGroup.add(body, screen);
    this.visualRoot.add(this.phoneGroup);

    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);
    if (this.isPlayer) {
      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.36, 32),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      this.staminaArcMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide });
      this.staminaArcMesh = new THREE.Mesh(new THREE.RingGeometry(0.41, 0.49, 28), this.staminaArcMat);
      const meDecal = new THREE.Mesh(
        new THREE.PlaneGeometry(0.4, 0.2),
        new THREE.MeshBasicMaterial({ map: makeFloorMeDecal(), transparent: true, depthWrite: false })
      );
      innerRing.rotation.x = this.staminaArcMesh.rotation.x = meDecal.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.02;
      this.staminaArcMesh.position.y = 0.024;
      meDecal.position.set(0, 0.03, 0.52);
      this.effectGroup.add(innerRing, this.staminaArcMesh, meDecal);
    }

    const sweatMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    for (let i = 0; i < 4; i++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 6), sweatMat);
      drop.visible = false;
      this.effectGroup.add(drop);
      this.sweatDrops.push({ mesh: drop, phase: i * 1.5 });
    }

    this.stunEffect = new THREE.Group();
    this.stunEffect.position.y = 1.82;
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), starMat);
      const a = (i / 3) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
      this.stunEffect.add(s);
    }
    this.stunEffect.visible = false;
    this.effectGroup.add(this.stunEffect);
  }

  applyTrait(traitSpec, customPersona = null) {
    this.trait = traitSpec;
    if (this.modelContainer) this.visualRoot.remove(this.modelContainer);
    for (const p of this.particles) this.visualRoot.remove(p.mesh);
    this.particles = [];

    const built = createCharacterVisual(traitSpec, customPersona);
    this.modelContainer = built.container;
    this.mixer = built.mixer;
    this.actions = built.actions;
    this.pedMeta = built.pedMeta;
    this.appearanceSignature = built.appearanceSignature;
    this.heightScale = built.heightScale;
    this.worldHeight = built.worldHeight;
    this.persona = built.persona || customPersona || traitSpec.persona;
    this.activeActionName = 'Idle';
    if (this.actions.Idle) this.actions.Idle.time = Math.random() * 2.5;
    this.visualRoot.add(built.container);

    const isDrunk = traitSpec.id === TRAIT_TYPES.DRUNK;
    if (isDrunk || traitSpec.id === TRAIT_TYPES.IDOL) {
      const mat = new THREE.MeshBasicMaterial({ color: isDrunk ? 0x84cc16 : 0xf472b6, transparent: true, opacity: 0.65 });
      const geo = isDrunk ? new THREE.SphereGeometry(0.038, 8, 8) : new THREE.OctahedronGeometry(0.04, 0);
      for (let i = 0; i < 4; i++) {
        const m = new THREE.Mesh(geo, mat);
        this.visualRoot.add(m);
        this.particles.push({ mesh: m, offset: i * 1.3 });
      }
    }
  }

  _switchClip(name, timeScale = 1.0) {
    if (!this.mixer || !this.actions[name]) return;
    const next = this.actions[name];
    next.timeScale = timeScale;
    if (this.activeActionName === name) return;
    const prev = this.actions[this.activeActionName];
    next.reset().setEffectiveWeight(1).play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.22, false);
    this.activeActionName = name;
  }

  canFitInSeat(slot) {
    if (!slot || !slot.available || this.stunTimer > 0 || this.isExhausted || this.isEliminated) return false;
    return slot.isPlatformBench
      ? true
      : this.trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot
      ? Boolean(slot.leftSlot.available || slot.rightSlot.available)
      : true;
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    this.seatSlot = slot;
    this.onPlatformBench = Boolean(slot.isPlatformBench);
    slot.occupant = this;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    const yaw = slot.facingYaw ?? 0;
    this.position.set(slot.position.x, 0, slot.position.z + Math.cos(yaw) * 0.20);
    this.facingAngle = yaw;
    return true;
  }

  standUp(pushDist = 0.68, impulseMag = 1.9) {
    if (!this.seatSlot) return;
    const [old, dirZ] = [this.seatSlot, Math.cos(this.seatSlot.facingYaw ?? 0)];
    old.occupant = this.seatSlot = null;
    this.onPlatformBench = this.isShowingTell = false;
    this.fakeBaitTimer = 0;
    this.position.set(old.position.x, 0, old.position.z + dirZ * pushDist);
    this.velocity.set((Math.random() - 0.5) * 1.0, 0, dirZ * impulseMag);
  }

  updateGaugesAndVisuals(dt, callbacks = {}) {
    if (this.isEliminated) return;
    this.animTime += dt;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.charmSlowTimer = Math.max(0, this.charmSlowTimer - dt);
    this.skillCooldownTimer = Math.max(0, this.skillCooldownTimer - dt);
    this.fakeBaitTimer = Math.max(0, this.fakeBaitTimer - dt);
    this.reactionTimer = Math.max(0, this.reactionTimer - dt);

    if (this.squashRecoverTimer > 0) {
      if ((this.squashRecoverTimer -= dt) <= 0) this.squashRatio = 1.0;
    } else if (!this.inCrushTower) {
      this.squashRatio = THREE.MathUtils.lerp(this.squashRatio, 1.0, dt * 8);
    }

    if (this.seatSlot) {
      if (this.onPlatformBench) {
        this.stamina = Math.min(100, this.stamina + BALANCE.REGEN_PLATFORM_BENCH * dt);
        this.numbness = Math.max(0, this.numbness - 45.0 * dt);
        this.stress = Math.max(0, this.stress - 45.0 * dt);
        if (this.stamina > 15) this.isExhausted = false;
      } else {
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
          this.standUp(0.72, 2.8);
          callbacks.onCramp?.(this);
        }
        if (this.seatSlot) {
          const sRate =
            (this.seatSlot.isPriority && this.trait.id !== TRAIT_TYPES.ELDER && this.isCompetitor ? BALANCE.STRESS_PRIORITY : 0) +
            (gymNear && this.trait.id !== TRAIT_TYPES.GYMBRO ? BALANCE.STRESS_GYMBRO : 0) +
            (drunkNear && this.trait.id !== TRAIT_TYPES.DRUNK ? BALANCE.STRESS_DRUNK : 0);
          this.stress = sRate > 0 ? Math.min(100, this.stress + sRate * dt) : Math.max(0, this.stress - BALANCE.STRESS_RECOVER * dt);
          if (this.stress >= 100 && !this.inCrushTower) {
            this.stress = 20;
            this.stamina = Math.max(0, this.stamina - 18);
            this.standUp(0.76, 3.2);
            callbacks.onStressBurst?.(this);
          }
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

    this._updateAnimationMixer(dt);
  }

  _updateAnimationMixer(dt) {
    const isSeated = this.seatSlot !== null;
    const isRealTell = isSeated && this.isShowingTell && this.willAlightReal;
    const isFakeTell = isSeated && ((this.isShowingTell && this.willAlightFake) || this.fakeBaitTimer > 0);
    const anyTell = isRealTell || isFakeTell;

    this.phoneGroup.visible = isSeated && !this.onPlatformBench && !anyTell && !this.inCrushTower;
    this.stunEffect.visible = this.stunTimer > 0;
    if (this.stunEffect.visible) this.stunEffect.rotation.y += dt * 7.5;

    if (this.isPlayer && this.staminaArcMesh) {
      this.staminaArcMesh.geometry.dispose();
      this.staminaArcMesh.geometry = new THREE.RingGeometry(0.41, 0.49, 26, 1, -Math.PI / 2, Math.PI * 2 * Math.max(0.03, this.stamina / 100));
      this.staminaArcMat.color.setHex(this.stamina <= 30 ? 0xef4444 : 0x38bdf8);
    }

    const inCrisis = this.isCompetitor && this.stamina <= 30 && !isSeated;
    for (const sw of this.sweatDrops) {
      sw.mesh.visible = inCrisis || this.inCrushTower;
      if (sw.mesh.visible) {
        const t = (this.animTime * 2.8 + sw.phase) % 1.0;
        sw.mesh.position.set(Math.cos(sw.phase) * (0.2 + t * 0.14), 1.48 - t * 0.45, Math.sin(sw.phase) * (0.2 + t * 0.14));
      }
    }

    // Pure Meshy Official AnimationMixer State Machine (ZERO manual bone angle overwrites!)
    const speed = this.velocity.length();
    const isFem = this.pedMeta?.gender === 'F';
    let targetY = 0;
    let leanX = 0;

    if (isSeated) {
      const seatBaseY = isFem ? -0.21 : -0.15;
      if (isFakeTell && this.actions.SitDoze) {
        this._switchClip('SitDoze', 1.15);
        targetY = seatBaseY;
      } else if (isRealTell) {
        this._switchClip('Sit', 1.85);
        targetY = seatBaseY + Math.abs(Math.sin(this.animTime * 7.5)) * 0.025;
        leanX = 0.11;
      } else {
        this._switchClip('Sit', 1.0);
        targetY = seatBaseY;
      }
      this.visualRoot.position.x = this.numbness > 65 ? Math.sin(this.animTime * 38) * 0.02 : 0;
    } else {
      this.visualRoot.position.x = 0;
      if (this.inCrushTower && this.actions.Run) {
        this._switchClip('Run', 1.5);
        targetY = -0.12;
      } else if (speed > 3.1 && this.actions.Run) {
        this._switchClip('Run', THREE.MathUtils.clamp(speed * 0.28, 0.85, 1.4));
      } else if (speed > 0.18 && this.actions.Walk) {
        this._switchClip('Walk', THREE.MathUtils.clamp(speed * 0.52, 0.72, 1.45));
      } else {
        this._switchClip('Idle', inCrisis ? 1.65 : 1.0);
      }
      if (this.isExhausted) {
        targetY = -0.22;
        leanX = 0.25;
      }
    }

    if (this.mixer) this.mixer.update(dt);

    const xz = 1 + (1 - this.squashRatio) * 0.48;
    this.visualRoot.scale.set(xz, this.squashRatio, xz);
    this.visualRoot.position.y = THREE.MathUtils.lerp(this.visualRoot.position.y, targetY, dt * 12);
    this.visualRoot.rotation.set(THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX, dt * 8), this.facingAngle, 0);

    for (const p of this.particles) {
      const t = this.animTime * 2.4 + p.offset;
      p.mesh.position.set(Math.cos(t) * 0.34, 0.85 + ((t * 0.35) % 0.72), Math.sin(t) * 0.34);
    }
    this.mesh.position.copy(this.position);
  }

  dispose() {
    this.scene.remove(this.mesh);
  }
}
