import * as THREE from 'three';
import { TRAIT_TYPES, BALANCE } from './Config.js';
import { createCharacterVisual, instantiatePedByMeta, releasePedModelId, lockPedModelId } from './AssetLoader.js';

function makeContactShadowTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, 'rgba(6, 9, 14, 0.72)');
  g.addColorStop(0.45, 'rgba(10, 14, 20, 0.36)');
  g.addColorStop(1, 'rgba(10, 14, 20, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const _sharedContactShadowMat = new THREE.MeshBasicMaterial({
  map: makeContactShadowTexture(),
  transparent: true,
  depthWrite: false,
});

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

const _qThighRefine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.14);
const _qKneeRefine = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.10);
const _qThighFull90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.46);
const _qKneeFull90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.46);
const _qFemAdductL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.06);
const _qFemAdductR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.06);
const _qPhoneLapForeArm = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.32);
const _qBagHugL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);
const _qBagHugR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.35);
const _qRelaxArmL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.72);
const _qRelaxArmR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.72);
// Subtle arm-drop adduction & gentle elbow bend (NOTE: Mixamo LeftArm +X goes out left, so -Z lowers LeftArm and +Z lowers RightArm!)
const _qIdleAdductL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.14);
const _qIdleAdductR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.14);
const _qIdleElbowL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.12);
const _qIdleElbowR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.14);
const _qSkillRaiseR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.45);
const _qStrapHoldR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -1.15);
const _qTmpSwing = new THREE.Quaternion();
const _qLookRot = new THREE.Quaternion();
const _eulerLook = new THREE.Euler();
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
    this.willAlightLate = false;
    this.willAlightFake = false;
    this.isShowingTell = false;
    this.tellElapsed = 0;
    this.isExitingTrain = false;
    this.isPanickedExit = false;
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
    return 0.24 * this.trait.width;
  }

  _buildOverlays() {
    this.phoneGroup = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.135, 0.011), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
      const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.064, 0.116),
      new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x7dd3fc, emissiveIntensity: 1.05 })
    );
    screen.position.set(0, 0.002, 0.0065);
    body.rotation.set(-0.78, 0.08, 0.05);
    screen.rotation.set(-0.78, 0.08, 0.05);
    this.phoneGroup.add(body, screen);
    this.phoneGroup.visible = false;
    this.visualRoot.add(this.phoneGroup);

    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);

    // Rich grounding contact shadow AO disc under every commuter's shoes so nobody ever floats!
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.62), _sharedContactShadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.008;
    this.effectGroup.add(this.contactShadow);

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

  _installBuiltVisual(built, meta) {
    if (this.modelContainer) this.visualRoot.remove(this.modelContainer);
    this.modelContainer = built.container;
    this.mixer = built.mixer;
    this.actions = built.actions;
    this.bones = built.bones || {};
    this.hasDedicatedSitClip = Boolean(built.hasDedicatedSitClip);
    this.modelScale = built.scale || built.modelScale || 1.85;
    this.pedMeta = meta;
    this.appearanceSignature = meta.id;
    this.heightScale = meta.h / 1.74;
    this.worldHeight = built.worldHeight;
    this.persona = meta.role;
    this.activeActionName = '';
    this.visualRoot.add(built.container);

    if (this.seatSlot) {
      this.state = 'SITTING';
      this._activateExclusiveClip('Sit', 1.0);
      this._applyPostMixerCalibration(true, 0, false);
    } else {
      this.state = 'STANDING';
      this._activateExclusiveClip('Idle', 1.0);
      if (this.actions.Idle) this.actions.Idle.time = Math.random() * 2.5;
    }
  }

  swapToUniquePedMeta(meta) {
    if (this.appearanceSignature && this.appearanceSignature !== meta.id) {
      releasePedModelId(this.appearanceSignature);
    }
    lockPedModelId(meta.id);
    const built = instantiatePedByMeta(meta);
    this._installBuiltVisual(built, meta);
  }

  applyTrait(traitSpec, customPersona = null) {
    this.trait = traitSpec;
    if (this.appearanceSignature) {
      releasePedModelId(this.appearanceSignature);
    }
    for (const p of this.particles) this.visualRoot.remove(p.mesh);
    this.particles = [];

    const built = createCharacterVisual(traitSpec, customPersona);
    this._installBuiltVisual(built, built.pedMeta);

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

  // HARD STATE-MACHINE ACTION LOCK: Guarantees Sitting clips have 0 weight when Standing/Walking (zero seated-walking bug!)
  _activateExclusiveClip(name, timeScale = 1.0) {
    if (!this.mixer || !this.actions[name]) return;
    const isSittingState = this.state === 'SITTING';

    for (const [actName, act] of Object.entries(this.actions)) {
      if (!act) continue;
      const isSitAction = actName === 'Sit' || actName === 'SitDoze';
      // Hard-kill any incompatible state clip immediately so weights can NEVER stick!
      if ((isSittingState && !isSitAction) || (!isSittingState && isSitAction)) {
        act.enabled = false;
        act.setEffectiveWeight(0);
        act.stop();
      }
    }

    const next = this.actions[name];
    next.enabled = true;
    next.timeScale = timeScale;

    if (this.activeActionName !== name) {
      const prev = this.actions[this.activeActionName];
      const sameCategory =
        prev &&
        prev !== next &&
        ((isSittingState && (this.activeActionName === 'Sit' || this.activeActionName === 'SitDoze')) ||
          (!isSittingState && this.activeActionName !== 'Sit' && this.activeActionName !== 'SitDoze'));

      if (sameCategory) {
        next.reset().setEffectiveWeight(1).play();
        prev.crossFadeTo(next, 0.16, false);
      } else {
        if (prev && prev !== next) {
          prev.enabled = false;
          prev.setEffectiveWeight(0);
          prev.stop();
        }
        next.reset().setEffectiveWeight(1).play();
        this.mixer.update(0.016);
      }
      this.activeActionName = name;
    } else if (!next.isRunning()) {
      next.reset().setEffectiveWeight(1).play();
    }
  }

  canFitInSeat(slot) {
    if (
      !slot ||
      !slot.available ||
      (slot.occupant && slot.occupant !== this) ||
      (slot.occupiedBy && slot.occupiedBy !== this.id) ||
      this.stunTimer > 0 ||
      this.isExhausted ||
      this.isEliminated
    ) return false;
    return slot.isPlatformBench
      ? true
      : this.trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot
      ? Boolean(slot.leftSlot.available || slot.rightSlot.available)
      : true;
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    if (this.seatSlot && this.seatSlot !== slot) {
      if (this.seatSlot.occupant === this) this.seatSlot.occupant = null;
      if (this.seatSlot.occupiedBy === this.id) this.seatSlot.occupiedBy = null;
    }
    this.seatSlot = slot;
    this.state = 'SITTING';
    this.onPlatformBench = Boolean(slot.isPlatformBench);
    slot.occupant = this;
    slot.occupiedBy = this.id;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    const yaw = slot.facingYaw ?? 0;
    // Align hips & backrest precisely onto seat cushion center (+0.11m forward from backrest centerline)
    this.position.set(slot.position.x, 0, slot.position.z + Math.cos(yaw) * 0.11);
    this.facingAngle = yaw;
    this.mesh.position.copy(this.position);
    this.visualRoot.rotation.set(0, yaw, 0);
    this._activateExclusiveClip('Sit', 1.0);
    this._applyPostMixerCalibration(true, 0, false);
    return true;
  }

  standUp(pushDist = 0.72, impulseMag = 1.9) {
    if (!this.seatSlot) return;
    const [old, dirZ] = [this.seatSlot, Math.cos(this.seatSlot.facingYaw ?? 0)];
    if (old.occupant === this) old.occupant = null;
    if (old.occupiedBy === this.id) old.occupiedBy = null;
    this.seatSlot = null;
    this.state = 'STANDING';
    this.onPlatformBench = this.isShowingTell = false;
    this.tellElapsed = 0;
    this.fakeBaitTimer = 0;
    this.position.set(old.position.x, 0, old.position.z + dirZ * pushDist);
    this.velocity.set((Math.random() - 0.5) * 0.8, 0, dirZ * impulseMag);
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.rotation.set(0, this.facingAngle, 0);
    // Restore standing hip height immediately so not a single frame looks crouched!
    if (this.bones.hips?.userData?.bindPos) {
      this.bones.hips.position.copy(this.bones.hips.userData.bindPos);
    }
    this._activateExclusiveClip('Idle', 1.0);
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
      if (this.isShowingTell) this.tellElapsed += dt;
      else this.tellElapsed = 0;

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
      this.tellElapsed = 0;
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

  _applyPostMixerCalibration(isSeated, realTellStage, isFakeTell = false, showPhone = false) {
    const b = this.bones;
    if (!b) return;

    if (isSeated) {
      if (!isFakeTell && b.spine && b.spine.userData?.bindQuat) {
        b.spine.quaternion.slerp(b.spine.userData.bindQuat, 0.8);
      }
      if (b.hips && b.upLegL && b.upLegR && b.legL && b.legR) {
        if (this.hasDedicatedSitClip && this.actions.Sit) {
          b.upLegL.quaternion.multiply(_qThighRefine);
          b.upLegR.quaternion.multiply(_qThighRefine);
          b.legL.quaternion.multiply(_qKneeRefine);
          b.legR.quaternion.multiply(_qKneeRefine);
        } else {
          b.hips.position.y = 0.27;
          if (b.upLegL.userData?.bindQuat) b.upLegL.quaternion.copy(b.upLegL.userData.bindQuat).multiply(_qThighFull90);
          if (b.upLegR.userData?.bindQuat) b.upLegR.quaternion.copy(b.upLegR.userData.bindQuat).multiply(_qThighFull90);
          if (b.legL.userData?.bindQuat) b.legL.quaternion.copy(b.legL.userData.bindQuat).multiply(_qKneeFull90);
          if (b.legR.userData?.bindQuat) b.legR.quaternion.copy(b.legR.userData.bindQuat).multiply(_qKneeFull90);
        }
        if (this.pedMeta?.gender === 'F') {
          b.upLegL.quaternion.multiply(_qFemAdductL);
          b.upLegR.quaternion.multiply(_qFemAdductR);
        }
      } else if (this.modelContainer) {
        this.modelContainer.position.y = -0.34;
      }

      // Lower right forearm toward lap when viewing smartphone (keeps phone above lap instead of over mouth/chin!)
      if (showPhone && b.rightForeArm) {
        b.rightForeArm.quaternion.multiply(_qPhoneLapForeArm);
      }
      // Stage 2+ Real Alighting Tell: Hug bag/briefcase with both forearms across lap/chest!
      if (realTellStage >= 2) {
        if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qBagHugL);
        if (b.rightForeArm) b.rightForeArm.quaternion.multiply(_qBagHugR);
      }
    } else {
      // Natural Standing / Walking / Strap-Holding / Skill Gesture Arm Blending
      if (!this.actions.Idle && !this.actions.Walk) {
        if (b.leftArm?.userData?.bindQuat) b.leftArm.quaternion.copy(b.leftArm.userData.bindQuat).multiply(_qIdleAdductL);
        if (b.rightArm?.userData?.bindQuat) b.rightArm.quaternion.copy(b.rightArm.userData.bindQuat).multiply(_qIdleAdductR);
      } else {
        // Only apply subtle inward arm relaxation during static Idle (let Walk/Run play authentic Meshy arm swing untouched!)
        const isStaticIdle = this.activeActionName === 'Idle';
        const breathe = Math.sin(this.animTime * 2.3) * 0.03;
        if (isStaticIdle && b.leftArm) {
          b.leftArm.quaternion.multiply(_qIdleAdductL);
          _qTmpSwing.setFromAxisAngle(new THREE.Vector3(1, 0, 0), breathe);
          b.leftArm.quaternion.multiply(_qTmpSwing);
          if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qIdleElbowL);
        }
        if (b.rightArm) {
          if (this.isHoldingStrap) {
            _qTmpSwing.copy(b.rightArm.quaternion).multiply(_qStrapHoldR);
            b.rightArm.quaternion.slerp(_qTmpSwing, 0.78);
          } else if (this.reactionTimer > 0) {
            const w = Math.min(1, this.reactionTimer * 2.2);
            _qTmpSwing.copy(b.rightArm.quaternion).multiply(_qSkillRaiseR);
            b.rightArm.quaternion.slerp(_qTmpSwing, w);
          } else if (isStaticIdle) {
            b.rightArm.quaternion.multiply(_qIdleAdductR);
            _qTmpSwing.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -breathe);
            b.rightArm.quaternion.multiply(_qTmpSwing);
            if (b.rightForeArm) b.rightForeArm.quaternion.multiply(_qIdleElbowR);
          }
        }
      }
      if (this.modelContainer) {
        this.modelContainer.position.y = 0;
      }
    }

    // Strict Head / Neck / Spine2 Clamp relative to authentic bindQuat (cures all gym-bro neck twists!)
    for (const bone of [b.spine2, b.neck, b.head]) {
      if (bone && bone.userData?.bindQuat) {
        const bindQ = bone.userData.bindQuat;
        const ang = bindQ.angleTo(bone.quaternion);
        if (ang > 0.08) {
          bone.quaternion.copy(bindQ).slerp(bone.quaternion, 0.08 / ang);
        }
      }
    }

    // Stage 1+ Real Alighting Tell: Lift head up (-0.16 pitch) & scan overhead route map above doors!
    if (realTellStage >= 1 && b.neck && b.neck.userData?.bindQuat) {
      const scanYaw = Math.sin(this.animTime * 3.2) * 0.24;
      _eulerLook.set(-0.16, scanYaw, 0);
      _qLookRot.setFromEuler(_eulerLook);
      b.neck.quaternion.copy(b.neck.userData.bindQuat).multiply(_qLookRot);
    }
  }

  _updateAnimationMixer(dt) {
    const isSeated = this.seatSlot !== null;
    const speed = this.velocity.length();
    this.state = isSeated ? 'SITTING' : this.isExhausted ? 'EXHAUSTED' : speed > 0.16 ? 'WALKING' : 'STANDING';

    const isRealTell = isSeated && this.isShowingTell && this.willAlightReal;
    const isFakeTell = isSeated && ((this.isShowingTell && this.willAlightFake) || this.fakeBaitTimer > 0);
    // 3-Stage Real Alight Progression: 1 (0~3s look up at route map) -> 2 (3~6.5s pocket phone & hug bag) -> 3 (6.5s+ lean forward ready to stand!)
    const realTellStage = !isRealTell ? 0 : this.tellElapsed < 3.0 ? 1 : this.tellElapsed < 6.5 ? 2 : 3;

    this.stunEffect.visible = this.stunTimer > 0;
    if (this.stunEffect.visible) this.stunEffect.rotation.y += dt * 7.5;

    if (this.isPlayer && this.staminaArcMesh) {
      this.staminaArcMesh.geometry.dispose();
      this.staminaArcMesh.geometry = new THREE.RingGeometry(0.41, 0.49, 26, 1, -Math.PI / 2, Math.PI * 2 * Math.max(0.03, this.stamina / 100));
      this.staminaArcMat.color.setHex(this.stamina <= 30 ? 0xef4444 : 0x38bdf8);
    }

    const inCrisis = this.isCompetitor && this.stamina <= 30 && !isSeated;
    for (const sw of this.sweatDrops) {
      sw.mesh.visible = inCrisis || this.inCrushTower || this.isPanickedExit;
      if (sw.mesh.visible) {
        const t = (this.animTime * 2.8 + sw.phase) % 1.0;
        sw.mesh.position.set(Math.cos(sw.phase) * (0.2 + t * 0.14), 1.48 - t * 0.45, Math.sin(sw.phase) * (0.2 + t * 0.14));
      }
    }

    let leanX = 0;

    if (this.state === 'SITTING') {
      this.facingAngle = this.seatSlot.facingYaw ?? 0;
      if (isFakeTell && this.actions.SitDoze) {
        this._activateExclusiveClip('SitDoze', 1.15);
      } else if (realTellStage >= 3) {
        this._activateExclusiveClip('Sit', 1.8);
        leanX = 0.18;
      } else if (realTellStage >= 1) {
        this._activateExclusiveClip('Sit', 1.35);
        leanX = 0.06;
      } else {
        this._activateExclusiveClip('Sit', 1.0);
      }
      this.visualRoot.position.x = this.numbness > 65 ? Math.sin(this.animTime * 38) * 0.02 : 0;
    } else {
      this.visualRoot.position.x = 0;
      if ((this.inCrushTower || this.isPanickedExit || speed > 2.9) && this.actions.Run) {
        this._activateExclusiveClip('Run', this.isPanickedExit ? 1.38 : THREE.MathUtils.clamp(speed * 0.3, 0.9, 1.45));
        if (this.isPanickedExit) leanX = 0.14;
      } else if (speed > 0.16 && this.actions.Walk) {
        this._activateExclusiveClip('Walk', THREE.MathUtils.clamp(speed * 0.52, 0.72, 1.45));
      } else {
        this._activateExclusiveClip('Idle', inCrisis ? 1.55 : 1.0);
      }
      if (this.isExhausted) {
        leanX = 0.18; // Keep upright standing legs while tired (zero crouched-sliding look!)
      }
    }

    const showPhone =
      this.state === 'SITTING' &&
      !this.onPlatformBench &&
      !this.inCrushTower &&
      !isFakeTell &&
      realTellStage < 2;

    if (this.mixer) this.mixer.update(dt);
    // HARD GUARANTEE: Whenever NOT sitting, double-check that Sit/SitDoze are disabled and legs/hips are 100% upright!
    if (this.state !== 'SITTING') {
      if (this.actions.Sit) { this.actions.Sit.enabled = false; this.actions.Sit.setEffectiveWeight(0); }
      if (this.actions.SitDoze) { this.actions.SitDoze.enabled = false; this.actions.SitDoze.setEffectiveWeight(0); }
      const standHipY = this.bones.hips?.userData?.standingHipY ?? this.bones.hips?.userData?.bindPos?.y;
      if (standHipY !== undefined && this.bones.hips.position.y < standHipY * 0.82) {
        this.bones.hips.position.y = standHipY;
      }
      // If active standing action hasn't straightened thigh bones yet, prevent any residual 80-deg seated thigh bend!
      for (const k of ['upLegL', 'upLegR', 'legL', 'legR']) {
        const bone = this.bones[k];
        if (bone?.userData?.bindQuat && bone.quaternion.angleTo(bone.userData.bindQuat) > 0.95) {
          bone.quaternion.slerp(bone.userData.bindQuat, 0.85);
        }
      }
    }
    this._applyPostMixerCalibration(this.state === 'SITTING', realTellStage, isFakeTell, showPhone);

    const xz = 1 + (1 - this.squashRatio) * 0.48;
    this.visualRoot.scale.set(xz, this.squashRatio, xz);
    this.visualRoot.rotation.set(THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX, dt * 8), this.facingAngle, 0);
    this.mesh.position.copy(this.position);

    if (this.state === 'SITTING') {
      const savedY = this.visualRoot.position.y;
      this.visualRoot.position.y = 0;
      this.visualRoot.updateMatrixWorld(true);
      const seatTopY = this.seatSlot?.seatTopY ?? 0.355;
      let desiredY = 0;
      if (this.bones.upLegL) {
        this.bones.upLegL.getWorldPosition(_tmpBonePos);
        desiredY = seatTopY - (_tmpBonePos.y - 0.065);
      }
      if (this.bones.footL) {
        this.bones.footL.getWorldPosition(_tmpBonePos);
        const footWorldY = _tmpBonePos.y + desiredY;
        if (footWorldY < 0.02) desiredY += 0.02 - footWorldY;
      }
      if (realTellStage >= 3) desiredY += Math.abs(Math.sin(this.animTime * 8.5)) * 0.025;
      this.visualRoot.position.y = THREE.MathUtils.lerp(savedY, desiredY, Math.min(1, dt * 20));
    } else {
      // Strictly zero vertical offset when STANDING / WALKING!
      this.visualRoot.position.y = THREE.MathUtils.lerp(this.visualRoot.position.y, this.inCrushTower ? -0.1 : 0, dt * 18);
    }

    this.phoneGroup.visible = showPhone;
    if (showPhone && this.bones.rightHand) {
      this.visualRoot.updateMatrixWorld(true);
      this.bones.rightHand.getWorldPosition(_handWorld);
      this.visualRoot.worldToLocal(_handWorld);
      this.phoneGroup.position.set(_handWorld.x + 0.025, Math.min(0.68, _handWorld.y - 0.04), _handWorld.z + 0.06);
    }

    for (const p of this.particles) {
      const t = this.animTime * 2.4 + p.offset;
      p.mesh.position.set(Math.cos(t) * 0.34, 0.85 + ((t * 0.35) % 0.72), Math.sin(t) * 0.34);
    }
  }

  dispose() {
    if (this.appearanceSignature) {
      releasePedModelId(this.appearanceSignature);
    }
    if (this.seatSlot) {
      if (this.seatSlot.occupant === this) this.seatSlot.occupant = null;
      if (this.seatSlot.occupiedBy === this.id) this.seatSlot.occupiedBy = null;
    }
    this.seatSlot = null;
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
  }
}
