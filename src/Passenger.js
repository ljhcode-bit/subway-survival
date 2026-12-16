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

// Post-mixer ~80-deg seated thigh/calf calibration + fallback full 80-deg bend if a GLB lacks a dedicated sit clip!
const _qThighRefine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.14);
const _qKneeRefine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.10);
const _qThighFull80 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.40);
const _qKneeFull80 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.40);
const _qFemAdductL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.06);
const _qFemAdductR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.06);
const _qLookYaw = new THREE.Quaternion();
const _vAxisY = new THREE.Vector3(0, 1, 0);
const _handWorld = new THREE.Vector3();
const _tmpBonePos = new THREE.Vector3();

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
    this.state = 'STANDING';
    this.hasDedicatedSitClip = true;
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
    this.bones = {};
    this.modelScale = 1.85;
    this.activeActionName = '';

    this._buildOverlays();
    this.applyTrait(this.trait, this.customPersona);
  }

  get collisionRadius() {
    return 0.31 * this.trait.width;
  }

  _buildOverlays() {
    // Smartphone mesh dynamically tracked to `mixamorigRightHand` bone!
    this.phoneGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.14, 0.012), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.066, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.9 })
    );
    screen.position.set(0, 0.003, 0.007);
    body.rotation.set(-0.75, 0.15, 0.1);
    screen.rotation.set(-0.75, 0.15, 0.1);
    this.phoneGroup.add(body, screen);
    this.phoneGroup.visible = false;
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
    this.bones = built.bones || {};
    this.hasDedicatedSitClip = Boolean(built.hasDedicatedSitClip);
    this.modelScale = built.modelScale || 1.85;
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

    if (this.seatSlot) {
      this._switchClip('Sit', 1.0, true);
      this._applyPostMixerCalibration(true, false, false);
    }
  }

  _switchClip(name, timeScale = 1.0, instant = false) {
    if (!this.mixer || !this.actions[name]) return;
    const next = this.actions[name];
    next.timeScale = timeScale;
    if (this.activeActionName === name && !instant) return;
    const prev = this.actions[this.activeActionName];
    if (instant) {
      if (prev && prev !== next) prev.stop();
      next.reset().setEffectiveWeight(1).play();
      this.mixer.update(0.033);
    } else {
      next.reset().setEffectiveWeight(1).play();
      if (prev && prev !== next) prev.crossFadeTo(next, 0.18, false);
    }
    this.activeActionName = name;
  }

  canFitInSeat(slot) {
    if (!slot || !slot.available || (slot.occupant && slot.occupant !== this) || this.stunTimer > 0 || this.isExhausted || this.isEliminated) return false;
    return slot.isPlatformBench
      ? true
      : this.trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot
      ? Boolean(slot.leftSlot.available || slot.rightSlot.available)
      : true;
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    if (this.seatSlot && this.seatSlot !== slot && this.seatSlot.occupant === this) {
      this.seatSlot.occupant = null;
    }
    this.seatSlot = slot;
    this.state = 'SITTING';
    this.onPlatformBench = Boolean(slot.isPlatformBench);
    slot.occupant = this;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    const yaw = slot.facingYaw ?? 0;
    this.position.set(slot.position.x, 0, slot.position.z + Math.cos(yaw) * 0.16);
    this.facingAngle = yaw;
    this.mesh.position.copy(this.position);
    this.visualRoot.rotation.set(0, yaw, 0);
    this._switchClip('Sit', 1.0, true);
    this._applyPostMixerCalibration(true, false, false);
    return true;
  }

  standUp(pushDist = 0.68, impulseMag = 1.9) {
    if (!this.seatSlot) return;
    const [old, dirZ] = [this.seatSlot, Math.cos(this.seatSlot.facingYaw ?? 0)];
    if (old.occupant === this) old.occupant = null;
    this.seatSlot = null;
    this.state = 'STANDING';
    this.onPlatformBench = this.isShowingTell = false;
    this.fakeBaitTimer = 0;
    this.position.set(old.position.x, 0, old.position.z + dirZ * pushDist);
    this.velocity.set((Math.random() - 0.5) * 1.0, 0, dirZ * impulseMag);
    this.visualRoot.position.y = 0;
    this._switchClip('Idle', 1.0, true);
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

  _applyPostMixerCalibration(isSeated, isRealTell, isFakeTell = false) {
    const b = this.bones;
    if (!b) return;

    // 1. Run AFTER mixer.update(dt): enforce ~80-deg seated thigh & knee bend + upright backrest posture!
    if (isSeated) {
      if (!isFakeTell && b.spine && b.spine.userData?.bindQuat) {
        b.spine.quaternion.slerp(b.spine.userData.bindQuat, 0.78);
      }
      if (b.hips && b.upLegL && b.upLegR && b.legL && b.legR) {
        if (this.hasDedicatedSitClip && this.actions.Sit) {
          b.upLegL.quaternion.multiply(_qThighRefine);
          b.upLegR.quaternion.multiply(_qThighRefine);
          b.legL.quaternion.multiply(_qKneeRefine);
          b.legR.quaternion.multiply(_qKneeRefine);
        } else {
          // Pure procedural ~80-deg seated bone fallback if a GLB has no sit clip
          b.hips.position.y = 0.27;
          if (b.upLegL.userData?.bindQuat) b.upLegL.quaternion.copy(b.upLegL.userData.bindQuat).multiply(_qThighFull80);
          if (b.upLegR.userData?.bindQuat) b.upLegR.quaternion.copy(b.upLegR.userData.bindQuat).multiply(_qThighFull80);
          if (b.legL.userData?.bindQuat) b.legL.quaternion.copy(b.legL.userData.bindQuat).multiply(_qKneeFull80);
          if (b.legR.userData?.bindQuat) b.legR.quaternion.copy(b.legR.userData.bindQuat).multiply(_qKneeFull80);
        }
        if (this.pedMeta?.gender === 'F') {
          b.upLegL.quaternion.multiply(_qFemAdductL);
          b.upLegR.quaternion.multiply(_qFemAdductR);
        }
      } else if (this.modelContainer) {
        // Non-skeletal mesh group fallback
        this.modelContainer.position.y = -0.34;
      }
    } else if (this.modelContainer) {
      this.modelContainer.position.y = 0;
    }

    // 2. Clamp Spine2 / Neck / Head rotations relative to each ped's authentic bindQuat (cures ped_05 & ped_14 tilt!)
    for (const bone of [b.spine2, b.neck, b.head]) {
      if (bone && bone.userData?.bindQuat) {
        const bindQ = bone.userData.bindQuat;
        const ang = bindQ.angleTo(bone.quaternion);
        if (ang > 0.08) {
          bone.quaternion.copy(bindQ).slerp(bone.quaternion, 0.08 / ang);
        }
      }
    }
    if (isRealTell && b.neck && b.neck.userData?.bindQuat) {
      _qLookYaw.setFromAxisAngle(_vAxisY, Math.sin(this.animTime * 3.4) * 0.22);
      b.neck.quaternion.copy(b.neck.userData.bindQuat).multiply(_qLookYaw);
    }
  }

  _updateAnimationMixer(dt) {
    const isSeated = this.seatSlot !== null;
    this.state = isSeated ? 'SITTING' : this.isExhausted ? 'EXHAUSTED' : this.velocity.lengthSq() > 0.04 ? 'WALKING' : 'STANDING';
    const isRealTell = isSeated && this.isShowingTell && this.willAlightReal;
    const isFakeTell = isSeated && ((this.isShowingTell && this.willAlightFake) || this.fakeBaitTimer > 0);
    const anyTell = isRealTell || isFakeTell;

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

    const speed = this.velocity.length();
    let targetY = 0;
    let leanX = 0;

    if (this.state === 'SITTING') {
      this.facingAngle = this.seatSlot.facingYaw ?? 0;
      if (isFakeTell && this.actions.SitDoze) {
        this._switchClip('SitDoze', 1.15);
      } else if (isRealTell) {
        this._switchClip('Sit', 1.75);
        leanX = 0.12;
      } else {
        this._switchClip('Sit', 1.0);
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

    // Always run mixer.update(dt) FIRST, then apply post-mixer sitting pose & seatTopY/floorY grounding!
    if (this.mixer) this.mixer.update(dt);
    this._applyPostMixerCalibration(this.state === 'SITTING', isRealTell, isFakeTell);

    const xz = 1 + (1 - this.squashRatio) * 0.48;
    this.visualRoot.scale.set(xz, this.squashRatio, xz);
    this.visualRoot.rotation.set(THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX, dt * 8), this.facingAngle, 0);
    this.mesh.position.copy(this.position);

    if (this.state === 'SITTING') {
      // Measure actual bone heights with visualRoot.y = 0 to align thigh bottom onto seatTopY (0.355m) AND keep toes >= floorY!
      const savedY = this.visualRoot.position.y;
      this.visualRoot.position.y = 0;
      this.visualRoot.updateMatrixWorld(true);
      const seatTopY = this.seatSlot?.seatTopY ?? 0.355;
      let desiredY = 0;
      if (this.bones.upLegL) {
        this.bones.upLegL.getWorldPosition(_tmpBonePos);
        const thighBottomY = _tmpBonePos.y - 0.065;
        desiredY = seatTopY - thighBottomY;
      }
      if (this.bones.footL) {
        this.bones.footL.getWorldPosition(_tmpBonePos);
        const footWorldY = _tmpBonePos.y + desiredY;
        if (footWorldY < 0.02) desiredY += 0.02 - footWorldY;
      }
      if (isRealTell) desiredY += Math.abs(Math.sin(this.animTime * 7.5)) * 0.02;
      this.visualRoot.position.y = THREE.MathUtils.lerp(savedY, desiredY, Math.min(1, dt * 18));
    } else {
      this.visualRoot.position.y = THREE.MathUtils.lerp(this.visualRoot.position.y, targetY, dt * 14);
    }

    const showPhone = this.state === 'SITTING' && !this.onPlatformBench && !anyTell && !this.inCrushTower;
    this.phoneGroup.visible = showPhone;
    if (showPhone && this.bones.rightHand) {
      this.visualRoot.updateMatrixWorld(true);
      this.bones.rightHand.getWorldPosition(_handWorld);
      this.visualRoot.worldToLocal(_handWorld);
      this.phoneGroup.position.set(_handWorld.x + 0.03, _handWorld.y + 0.035, _handWorld.z + 0.045);
    }

    for (const p of this.particles) {
      const t = this.animTime * 2.4 + p.offset;
      p.mesh.position.set(Math.cos(t) * 0.34, 0.85 + ((t * 0.35) % 0.72), Math.sin(t) * 0.34);
    }
  }

  dispose() {
    if (this.seatSlot && this.seatSlot.occupant === this) {
      this.seatSlot.occupant = null;
    }
    this.seatSlot = null;
    this.scene.remove(this.mesh);
  }
}
