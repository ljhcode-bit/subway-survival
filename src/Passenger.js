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
const _qPhoneLapForeArm = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.18);
const _qBookReadL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, 0.14, 0.04));
const _qBookReadR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.14, -0.14, -0.04));
const _qDozeRelaxL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, 0.12, 0));
const _qDozeRelaxR = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, -0.12, 0));
const _qLookRestL = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0.14, 0.03));
const _qBagHugL = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.35);
const _qBagHugR = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.35);
const SEATED_BEHAVIORS = ['PHONE', 'BOOK', 'DOZE', 'LOOK_AROUND'];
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
    this.stateCooldown = 0; // >= 1.5s cooldown lock preventing rapid multi-toggles per second!
    this.smoothedSpeed = 0;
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

    // Predictive Steering & Physical Bump/Stagger Reaction State (0.25~0.4s upper-body twist & shoulder recoil!)
    this.desiredDir = new THREE.Vector2(0, 1);
    this.bumpTimer = 0;
    this.bumpDuration = 0.34;
    this.bumpCooldown = 0;
    this.bumpLocalX = 0;
    this.bumpLocalZ = 0;
    this.bumpTwistYaw = 0;
    this.avoidDetourCount = 0;
    this.bumpCount = 0;

    // Individual Seed & Smooth Sub-Behavior Blend Timer (6.5~11.5s relaxed switching cycle, smoothly interpolated!)
    let hash = 0;
    for (let i = 0; i < this.id.length; i++) hash = (hash * 31 + this.id.charCodeAt(i)) | 0;
    this.behaviorSeed = Math.abs(hash) + Math.floor(Math.random() * 997);
    this.seatedBehavior = SEATED_BEHAVIORS[this.behaviorSeed % SEATED_BEHAVIORS.length];
    this.seatedBehaviorTimer = 6.5 + (this.behaviorSeed % 50) * 0.1;
    this.pageFlipTimer = 0;
    this.smoothHeadPitch = 0;
    this.smoothHeadYaw = 0;
    this.smoothHeadRoll = 0;
    this.cachedSeatOffsetY = null;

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

    // 3D Open Paperback Book / Document Prop for 'BOOK' seated sub-behavior!
    this.bookGroup = new THREE.Group();
    const coverMat = new THREE.MeshStandardMaterial({ color: 0x3b4d6b, roughness: 0.75 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf6f3eb, roughness: 0.85 });
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.17, 0.016), coverMat);
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.168, 0.01), coverMat);
    leftWing.position.set(-0.056, 0, 0.012);
    leftWing.rotation.y = 0.26;
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.168, 0.01), coverMat);
    rightWing.position.set(0.056, 0, 0.012);
    rightWing.rotation.y = -0.26;
    const leftPage = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.156), pageMat);
    leftPage.position.set(-0.054, 0, 0.019);
    leftPage.rotation.y = 0.26;
    const rightPage = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.156), pageMat);
    rightPage.position.set(0.054, 0, 0.019);
    rightPage.rotation.y = -0.26;
    this.bookGroup.add(spine, leftWing, rightWing, leftPage, rightPage);
    this.bookGroup.rotation.set(-0.82, 0, 0);
    this.bookGroup.visible = false;
    this.visualRoot.add(this.bookGroup);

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
    this.cachedSeatOffsetY = null;
    this.visualRoot.add(built.container);

    if (this.seatSlot) {
      this.state = 'SITTING';
      this._activateExclusiveClip('Sit', 1.0);
      this._applyPostMixerCalibration(true, 0, false, false, this.seatedBehavior, 0.016);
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

  // HARD STATE-MACHINE ACTION LOCK: Immediate zero-latency exclusive action switch (prevents crossFadeTo auto-disabling next action!)
  _activateExclusiveClip(name, timeScale = 1.0) {
    if (!this.mixer || !this.actions[name]) return;

    for (const [actName, act] of Object.entries(this.actions)) {
      if (!act || actName === name) continue;
      act.enabled = false;
      act.setEffectiveWeight(0);
      act.stop();
    }

    const next = this.actions[name];
    next.enabled = true;
    next.setEffectiveTimeScale(timeScale);
    next.setEffectiveWeight(1);
    if (this.activeActionName !== name || !next.isRunning()) {
      next.reset().play();
      this.activeActionName = name;
    }
  }

  /**
   * Applies physical shoulder-bump stagger & upper-body twist recoil (0.28~0.38s posture recovery)
   * when an unavoidable collision occurs with another passenger, pole, seat, or prop!
   */
  triggerCollisionBump(worldPushX, worldPushZ, intensity = 1.0) {
    if (this.state === 'SITTING' || this.seatSlot || this.isEliminated) return;
    if (this.bumpCooldown > 0) return;
    this.bumpCooldown = 0.24;
    this.bumpDuration = 0.28 + Math.min(0.12, intensity * 0.08);
    this.bumpTimer = this.bumpDuration;
    this.bumpCount++;

    // Transform world impact direction into character's local frame (localX = lateral shoulder, localZ = front/back chest)
    const cosY = Math.cos(-this.facingAngle);
    const sinY = Math.sin(-this.facingAngle);
    const lx = worldPushX * cosY - worldPushZ * sinY;
    const lz = worldPushX * sinY + worldPushZ * cosY;
    const clamped = THREE.MathUtils.clamp(intensity, 0.45, 1.45);
    this.bumpLocalX = THREE.MathUtils.clamp(lx, -1, 1) * 0.22 * clamped;
    this.bumpLocalZ = THREE.MathUtils.clamp(lz, -1, 1) * 0.20 * clamped;
    this.bumpTwistYaw = -THREE.MathUtils.clamp(lx, -1, 1) * 0.28 * clamped;
  }

  canFitInSeat(slot) {
    if (
      !slot ||
      !slot.available ||
      (slot.occupant && slot.occupant !== this) ||
      (slot.occupiedBy && slot.occupiedBy !== this.id) ||
      (!this.isPlayer && this.stateCooldown > 0) ||
      this.stunTimer > 0 ||
      this.isExhausted ||
      this.isEliminated ||
      this.isExitingTrain
    ) return false;
    return slot.isPlatformBench
      ? true
      : this.trait.id === TRAIT_TYPES.GYMBRO && slot.leftSlot && slot.rightSlot
      ? Boolean(slot.leftSlot.available || slot.rightSlot.available)
      : true;
  }

  isStrictlyDockedToSeat() {
    return Boolean(this.seatSlot && !this.isEliminated && !this.isExitingTrain && this.seatSlot.occupant === this);
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    if (this.seatSlot && this.seatSlot !== slot) {
      if (this.seatSlot.occupant === this) this.seatSlot.occupant = null;
      if (this.seatSlot.occupiedBy === this.id) this.seatSlot.occupiedBy = null;
    }
    this.seatSlot = slot;
    this.state = 'SITTING';
    this.stateCooldown = 1.65; // Lock SITTING transition for >= 1.5s!
    this.smoothedSpeed = 0;
    this.bumpTimer = 0;
    this.cachedSeatOffsetY = null;
    this.onPlatformBench = Boolean(slot.isPlatformBench);
    slot.occupant = this;
    slot.occupiedBy = this.id;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    const yaw = slot.facingYaw ?? 0;
    this.position.set(slot.position.x, 0, slot.position.z + Math.cos(yaw) * 0.11);
    this.facingAngle = yaw;
    this.mesh.position.copy(this.position);
    this.visualRoot.rotation.set(0, yaw, 0);
    if (this.trait?.id === TRAIT_TYPES.DRUNK) {
      this.seatedBehavior = 'DOZE';
    } else {
      this.seatedBehavior = SEATED_BEHAVIORS[(slot.index + (this.behaviorSeed % 3)) % SEATED_BEHAVIORS.length];
    }
    this.seatedBehaviorTimer = 6.5 + (this.behaviorSeed % 50) * 0.1;
    this._activateExclusiveClip('Sit', 1.0);
    return true;
  }

  standUp(pushDist = 0.76, impulseMag = 1.8, force = false) {
    if (!this.seatSlot) return false;
    if (!force && !this.isPlayer && this.stateCooldown > 0) return false;
    const [old, dirZ] = [this.seatSlot, Math.cos(this.seatSlot.facingYaw ?? 0)];
    if (old.occupant === this) old.occupant = null;
    if (old.occupiedBy === this.id) old.occupiedBy = null;
    this.seatSlot = null;
    this.state = this.isExitingTrain ? 'EXITING' : impulseMag > 0.5 ? 'WALKING' : 'STANDING';
    this.smoothedSpeed = impulseMag;
    this.stateCooldown = 1.65; // Lock transition for >= 1.5s so character cannot toggle in the same second!
    this.cachedSeatOffsetY = null;
    this.onPlatformBench = this.isShowingTell = false;
    this.tellElapsed = 0;
    this.fakeBaitTimer = 0;
    this.position.set(old.position.x, 0, old.position.z + dirZ * pushDist);
    this.velocity.set((Math.random() - 0.5) * 0.5, 0, dirZ * impulseMag);
    this.visualRoot.position.set(0, 0, 0);
    this.visualRoot.rotation.set(0, this.facingAngle, 0);
    if (this.bones.hips?.userData?.bindPos) {
      this.bones.hips.position.copy(this.bones.hips.userData.bindPos);
    }
    this._activateExclusiveClip(this.state === 'STANDING' ? 'Idle' : 'Walk', 1.0);
    return true;
  }

  /**
   * =========================================================================================
   * UNIFIED SINGLE-FRAME PIPELINE — STEP 1 OF 4:
   * Update gauges & determine exclusive state ('SITTING' | 'WALKING' | 'STANDING' | 'EXITING')
   * ONCE per frame with >= 1.5s state transition cooldown & hysteresis (0 flickering/bouncing!).
   * =========================================================================================
   */
  step1DetermineStateAndGauges(dt, callbacks = {}) {
    if (this.isEliminated) return;
    this.animTime += dt;
    this.stateCooldown = Math.max(0, this.stateCooldown - dt);
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.charmSlowTimer = Math.max(0, this.charmSlowTimer - dt);
    this.skillCooldownTimer = Math.max(0, this.skillCooldownTimer - dt);
    this.fakeBaitTimer = Math.max(0, this.fakeBaitTimer - dt);
    this.reactionTimer = Math.max(0, this.reactionTimer - dt);
    this.bumpTimer = Math.max(0, this.bumpTimer - dt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);

    if (this.squashRecoverTimer > 0) {
      if ((this.squashRecoverTimer -= dt) <= 0) this.squashRatio = 1.0;
    } else if (!this.inCrushTower) {
      this.squashRatio = THREE.MathUtils.lerp(this.squashRatio, 1.0, dt * 8);
    }

    // Revoke stale seat reference immediately if exiting or seat occupant changed
    if (this.seatSlot && (this.isExitingTrain || this.seatSlot.occupant !== this)) {
      if (this.seatSlot.occupant === this) this.seatSlot.occupant = null;
      if (this.seatSlot.occupiedBy === this.id) this.seatSlot.occupiedBy = null;
      this.seatSlot = null;
      this.onPlatformBench = false;
      this.cachedSeatOffsetY = null;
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
          this.standUp(0.76, 2.4, true);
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
            this.standUp(0.78, 2.6, true);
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

    // Smooth horizontal speed & determine canonical state ONCE per frame with hysteresis + >=1.5s stateCooldown!
    const rawSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.smoothedSpeed = THREE.MathUtils.lerp(this.smoothedSpeed, rawSpeed, Math.min(1, dt * 10));

    if (this.seatSlot && this.seatSlot.occupant === this && !this.isExitingTrain) {
      this.state = 'SITTING';
      // Hard-lock SITTING coordinates & zero velocity before physics!
      const yaw = this.seatSlot.facingYaw ?? 0;
      this.position.set(this.seatSlot.position.x, 0, this.seatSlot.position.z + Math.cos(yaw) * 0.11);
      this.velocity.set(0, 0, 0);
      this.facingAngle = yaw;
    } else if (this.isExitingTrain) {
      if (this.state !== 'EXITING') {
        this.state = 'EXITING';
        this.stateCooldown = 1.65;
      }
    } else {
      // Hysteresis between WALKING and STANDING with strict >= 1.5s cooldown on ALL transitions (including after standing up!)
      const wantWalk = this.state === 'WALKING' ? this.smoothedSpeed > 0.10 : this.smoothedSpeed > 0.28;
      const nextMoveState = wantWalk ? 'WALKING' : 'STANDING';
      if (this.state !== nextMoveState) {
        if (this.isPlayer || this.stateCooldown <= 0) {
          this.state = nextMoveState;
          if (!this.isPlayer) this.stateCooldown = 1.6;
        }
      }
    }
  }

  _applyPostMixerCalibration(isSeated, realTellStage, isFakeTell = false, showPhone = false, subBehavior = 'PHONE', dt = 0.016) {
    const b = this.bones;
    if (!b) return;
    let targetHeadPitch = 0;
    let targetHeadYaw = 0;
    let targetHeadRoll = 0;

    if (isSeated) {
      if (b.spine && b.spine.userData?.bindQuat) {
        const spineKeep = isFakeTell ? 0.68 : subBehavior === 'DOZE' && realTellStage === 0 ? 0.72 : 0.86;
        b.spine.quaternion.slerp(b.spine.userData.bindQuat, spineKeep);
      }
      if (b.hips && b.hips.userData?.bindQuat) {
        b.hips.quaternion.slerp(b.hips.userData.bindQuat, 0.65);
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
        if (subBehavior === 'LOOK_AROUND' && realTellStage === 0) {
          const legShift = Math.sin(this.animTime * 0.55 + this.behaviorSeed) * 0.035;
          _qTmpSwing.setFromAxisAngle(new THREE.Vector3(0, 0, 1), legShift);
          b.upLegL.quaternion.multiply(_qTmpSwing);
          b.upLegR.quaternion.multiply(_qTmpSwing);
        }
      } else if (this.modelContainer) {
        this.modelContainer.position.y = -0.34;
      }

      if (realTellStage >= 2) {
        if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qBagHugL);
        if (b.rightForeArm) b.rightForeArm.quaternion.multiply(_qBagHugR);
      } else if (!isFakeTell) {
        const phase = this.animTime + (this.behaviorSeed % 37) * 0.4;
        if (subBehavior === 'PHONE' && showPhone) {
          const scrollTap = Math.sin(phase * 3.6) * 0.025;
          if (b.rightForeArm) {
            b.rightForeArm.quaternion.multiply(_qPhoneLapForeArm);
            _qTmpSwing.setFromAxisAngle(new THREE.Vector3(1, 0, 0), scrollTap);
            b.rightForeArm.quaternion.multiply(_qTmpSwing);
          }
          if (this.behaviorSeed % 2 === 0 && b.leftForeArm) {
            b.leftForeArm.quaternion.multiply(_qLookRestL);
          }
          targetHeadPitch = 0.15 + Math.sin(phase * 1.1) * 0.015;
          targetHeadYaw = Math.sin(phase * 0.55) * 0.025;
        } else if (subBehavior === 'BOOK') {
          const flipFlick = this.pageFlipTimer > 0 ? Math.sin(this.pageFlipTimer * Math.PI * 2.2) * 0.12 : 0;
          if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qBookReadL);
          if (b.rightForeArm) {
            b.rightForeArm.quaternion.multiply(_qBookReadR);
            if (flipFlick !== 0) {
              _qTmpSwing.setFromAxisAngle(new THREE.Vector3(0, 1, 0), flipFlick);
              b.rightForeArm.quaternion.multiply(_qTmpSwing);
            }
          }
          targetHeadPitch = 0.13;
          targetHeadYaw = Math.sin(phase * 0.75) * 0.045;
        } else if (subBehavior === 'DOZE') {
          if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qDozeRelaxL);
          if (b.rightForeArm) b.rightForeArm.quaternion.multiply(_qDozeRelaxR);
          const nodCycle = (phase * 0.28) % 1.0;
          const nodDepth = nodCycle < 0.8 ? (nodCycle / 0.8) * 0.18 : (1.0 - (nodCycle - 0.8) / 0.2) * 0.18;
          targetHeadPitch = 0.04 + nodDepth;
          targetHeadRoll = Math.sin(phase * 0.45) * 0.05;
        } else {
          if (b.leftForeArm) b.leftForeArm.quaternion.multiply(_qLookRestL);
          targetHeadPitch = -0.02 + Math.sin(phase * 0.48) * 0.025;
          targetHeadYaw = Math.sin(phase * 0.58) * 0.18;
        }
      }
    } else {
      // WALKING / STANDING / EXITING: Zero out all sitting pose offsets & blend relaxed natural arms + physical collision bump stagger!
      if (this.bumpTimer > 0 && this.bumpDuration > 0) {
        const p = 1.0 - this.bumpTimer / this.bumpDuration; // 0 -> 1 over 0.28~0.38s
        const env = Math.sin(p * Math.PI) * (1.0 - p * 0.35); // sharp physical recoil -> smooth posture recovery!
        const wobble = Math.sin(p * Math.PI * 3.0) * 0.35 * env;
        _eulerLook.set(-this.bumpLocalZ * env, this.bumpTwistYaw * env + wobble * 0.2, this.bumpLocalX * env);
        _qTmpSwing.setFromEuler(_eulerLook);
        if (b.spine) b.spine.quaternion.multiply(_qTmpSwing);
        if (b.spine2) b.spine2.quaternion.multiply(_qTmpSwing);
        // Reactive shoulder/arm flinch on bumped side
        if (b.leftArm && this.bumpLocalX < 0) {
          _qTmpSwing.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.24 * env);
          b.leftArm.quaternion.multiply(_qTmpSwing);
        } else if (b.rightArm && this.bumpLocalX >= 0) {
          _qTmpSwing.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.24 * env);
          b.rightArm.quaternion.multiply(_qTmpSwing);
        }
      }

      if (!this.actions.Idle && !this.actions.Walk) {
        if (b.leftArm?.userData?.bindQuat) b.leftArm.quaternion.copy(b.leftArm.userData.bindQuat).multiply(_qIdleAdductL);
        if (b.rightArm?.userData?.bindQuat) b.rightArm.quaternion.copy(b.rightArm.userData.bindQuat).multiply(_qIdleAdductR);
      } else {
        const isStaticIdle = this.activeActionName === 'Idle';
        const breathe = Math.sin(this.animTime * 2.1) * 0.025;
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

    // Strict Head / Neck / Spine2 Clamp relative to authentic bindQuat
    for (const bone of [b.spine2, b.neck, b.head]) {
      if (bone && bone.userData?.bindQuat) {
        const bindQ = bone.userData.bindQuat;
        const ang = bindQ.angleTo(bone.quaternion);
        if (ang > 0.07) {
          bone.quaternion.copy(bindQ).slerp(bone.quaternion, 0.07 / ang);
        }
      }
    }

    if (realTellStage >= 1) {
      targetHeadPitch = -0.15;
      targetHeadYaw = Math.sin(this.animTime * 2.6) * 0.20;
      targetHeadRoll = 0;
    }

    // Smoothly damp neck orientation across sub-behavior transitions so head NEVER snaps abruptly!
    const headLerp = Math.min(1, dt * 4.5);
    this.smoothHeadPitch = THREE.MathUtils.lerp(this.smoothHeadPitch, THREE.MathUtils.clamp(targetHeadPitch, -0.15, 0.20), headLerp);
    this.smoothHeadYaw = THREE.MathUtils.lerp(this.smoothHeadYaw, THREE.MathUtils.clamp(targetHeadYaw, -0.22, 0.22), headLerp);
    this.smoothHeadRoll = THREE.MathUtils.lerp(this.smoothHeadRoll, THREE.MathUtils.clamp(targetHeadRoll, -0.07, 0.07), headLerp);

    if (b.neck && b.neck.userData?.bindQuat && (isSeated || Math.abs(this.smoothHeadPitch) > 0.005 || Math.abs(this.smoothHeadYaw) > 0.005)) {
      _eulerLook.set(this.smoothHeadPitch, this.smoothHeadYaw, this.smoothHeadRoll);
      _qLookRot.setFromEuler(_eulerLook);
      b.neck.quaternion.copy(b.neck.userData.bindQuat).multiply(_qLookRot);
    }
  }

  /**
   * =========================================================================================
   * UNIFIED SINGLE-FRAME PIPELINE — STEPS 3 & 4 OF 4 (run AFTER Step 2 Movement & Collisions):
   * Step 3: Select clip matching locked `this.state` & run `mixer.update(dt)` ONCE.
   * Step 4: Immediately post-calibrate pose (`SITTING` -> cushion seatTopY; `WALKING`/`STANDING`/`EXITING` -> 0坐姿 보정).
   * =========================================================================================
   */
  step3And4UpdateMixerAndPose(dt) {
    if (this.isEliminated) return;

    const isSeated = this.state === 'SITTING' && this.seatSlot !== null;
    if (!this.inCrushTower) {
      this.position.y = 0;
    }

    // Relaxed 6.5~11.5s seated sub-behavior interval
    if (isSeated) {
      this.pageFlipTimer = Math.max(0, this.pageFlipTimer - dt);
      if ((this.seatedBehaviorTimer -= dt) <= 0) {
        this.behaviorSeed = (this.behaviorSeed * 1664525 + 1013904223) >>> 0;
        this.seatedBehaviorTimer = 6.5 + (this.behaviorSeed % 50) * 0.1;
        const nextIdx = (SEATED_BEHAVIORS.indexOf(this.seatedBehavior) + 1 + (this.behaviorSeed % 3)) % SEATED_BEHAVIORS.length;
        this.seatedBehavior = SEATED_BEHAVIORS[nextIdx];
      }
      if (this.seatedBehavior === 'BOOK' && this.pageFlipTimer <= 0 && Math.random() < dt * 0.22) {
        this.pageFlipTimer = 0.45;
      }
    }

    const isRealTell = isSeated && this.isShowingTell && this.willAlightReal;
    const isFakeTell = isSeated && ((this.isShowingTell && this.willAlightFake) || this.fakeBaitTimer > 0);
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
    const speed = Math.hypot(this.velocity.x, this.velocity.z);

    // STEP 3A: Select clip strictly from locked `this.state`
    if (isSeated) {
      const yaw = this.seatSlot.facingYaw ?? 0;
      this.facingAngle = yaw;
      this.position.set(this.seatSlot.position.x, 0, this.seatSlot.position.z + Math.cos(yaw) * 0.11);
      this.velocity.set(0, 0, 0);
      if (isFakeTell && this.actions.SitDoze) {
        this._activateExclusiveClip('SitDoze', 1.1);
      } else if (realTellStage >= 3) {
        this._activateExclusiveClip('Sit', 1.6);
        leanX = 0.16;
      } else if (realTellStage >= 1) {
        this._activateExclusiveClip('Sit', 1.25);
        leanX = 0.06;
      } else if (this.seatedBehavior === 'DOZE') {
        this._activateExclusiveClip('Sit', 0.72);
        leanX = 0.06;
      } else if (this.seatedBehavior === 'BOOK') {
        this._activateExclusiveClip('Sit', 0.88);
        leanX = 0.04;
      } else {
        this._activateExclusiveClip('Sit', 1.0);
      }
      this.visualRoot.position.x = this.numbness > 72 ? Math.sin(this.animTime * 28) * 0.015 : 0;
    } else {
      this.visualRoot.position.x = 0;
      if ((this.inCrushTower || this.isPanickedExit) && this.actions.Run) {
        this._activateExclusiveClip('Run', 1.32);
        if (this.isPanickedExit) leanX = 0.12;
      } else if ((this.state === 'WALKING' || this.state === 'EXITING') && this.actions.Walk) {
        this._activateExclusiveClip('Walk', THREE.MathUtils.clamp(Math.max(0.75, speed * 0.48), 0.75, 1.35));
      } else {
        this._activateExclusiveClip('Idle', inCrisis ? 1.35 : 1.0);
      }
      if (this.isExhausted) leanX = 0.16;
    }

    const effectiveBehavior = this.willAlightLate ? 'PHONE' : this.seatedBehavior;
    const showPhone = isSeated && !this.onPlatformBench && !this.inCrushTower && !isFakeTell && realTellStage < 2 && effectiveBehavior === 'PHONE';
    const showBook = isSeated && !this.onPlatformBench && !this.inCrushTower && !isFakeTell && realTellStage < 2 && effectiveBehavior === 'BOOK';

    // STEP 3B: Run AnimationMixer ONCE per frame
    if (this.mixer) this.mixer.update(dt);

    // STEP 4: Post-Mixer Pose Calibration (`SITTING` vs `WALKING`/`STANDING`/`EXITING` strictly separated!)
    if (!isSeated) {
      if (this.actions.Sit) { this.actions.Sit.enabled = false; this.actions.Sit.setEffectiveWeight(0); }
      if (this.actions.SitDoze) { this.actions.SitDoze.enabled = false; this.actions.SitDoze.setEffectiveWeight(0); }
      const standHipY = this.bones.hips?.userData?.standingHipY ?? this.bones.hips?.userData?.bindPos?.y;
      if (standHipY !== undefined && this.bones.hips.position.y < standHipY * 0.82) {
        this.bones.hips.position.y = standHipY;
      }
      if (this.activeActionName === 'Idle') {
        for (const k of ['upLegL', 'upLegR', 'legL', 'legR']) {
          const bone = this.bones[k];
          if (bone?.userData?.bindQuat) bone.quaternion.slerp(bone.userData.bindQuat, 0.85);
        }
        if (this.bones.hips?.userData?.bindPos) {
          this.bones.hips.position.y = THREE.MathUtils.lerp(this.bones.hips.position.y, this.bones.hips.userData.bindPos.y, 0.85);
        }
      }
    }

    this._applyPostMixerCalibration(isSeated, realTellStage, isFakeTell, showPhone, effectiveBehavior, dt);

    const xz = 1 + (1 - this.squashRatio) * 0.48;
    this.visualRoot.scale.set(xz, this.squashRatio, xz);
    const bumpRollZ = !isSeated && this.bumpTimer > 0 ? Math.sin((1 - this.bumpTimer / this.bumpDuration) * Math.PI) * this.bumpLocalX * 0.45 : 0;
    const bumpPitchX = !isSeated && this.bumpTimer > 0 ? Math.sin((1 - this.bumpTimer / this.bumpDuration) * Math.PI) * (-this.bumpLocalZ * 0.45) : 0;
    this.visualRoot.rotation.set(
      THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX + bumpPitchX, dt * 10),
      this.facingAngle,
      THREE.MathUtils.lerp(this.visualRoot.rotation.z, bumpRollZ, dt * 12)
    );
    this.mesh.position.copy(this.position);

    if (isSeated) {
      // Cache ergonomic seat cushion offset once per seated session so vertical height NEVER jitters frame-to-frame!
      if (this.cachedSeatOffsetY === null) {
        this.visualRoot.position.y = 0;
        this.visualRoot.updateMatrixWorld(true);
        const seatTopY = this.seatSlot?.seatTopY ?? 0.355;
        let offset = 0;
        if (this.bones.upLegL) {
          this.bones.upLegL.getWorldPosition(_tmpBonePos);
          offset = seatTopY - (_tmpBonePos.y - 0.065);
        }
        if (this.bones.footL) {
          this.bones.footL.getWorldPosition(_tmpBonePos);
          const footWorldY = _tmpBonePos.y + offset;
          if (footWorldY < 0.015) offset += 0.015 - footWorldY;
        }
        this.cachedSeatOffsetY = THREE.MathUtils.clamp(offset, -0.18, 0.14);
      }
      const tellBob = realTellStage >= 3 ? Math.abs(Math.sin(this.animTime * 6.5)) * 0.014 : 0;
      this.visualRoot.position.y = this.cachedSeatOffsetY + tellBob;
    } else {
      // Zero out all sitting vertical offsets immediately!
      this.cachedSeatOffsetY = null;
      this.visualRoot.position.y = 0;
    }

    this.phoneGroup.visible = showPhone;
    if (showPhone && this.bones.rightHand) {
      this.visualRoot.updateMatrixWorld(true);
      this.bones.rightHand.getWorldPosition(_handWorld);
      this.visualRoot.worldToLocal(_handWorld);
      this.phoneGroup.position.set(_handWorld.x + 0.025, Math.min(0.68, _handWorld.y - 0.04), _handWorld.z + 0.06);
    }

    this.bookGroup.visible = showBook;
    if (showBook) {
      if (this.bones.leftHand && this.bones.rightHand) {
        this.visualRoot.updateMatrixWorld(true);
        this.bones.leftHand.getWorldPosition(_handWorld);
        this.bones.rightHand.getWorldPosition(_tmpBonePos);
        _handWorld.add(_tmpBonePos).multiplyScalar(0.5);
        this.visualRoot.worldToLocal(_handWorld);
        this.bookGroup.position.set(
          THREE.MathUtils.clamp(_handWorld.x, -0.1, 0.1),
          THREE.MathUtils.clamp(_handWorld.y, 0.56, 0.74),
          THREE.MathUtils.clamp(_handWorld.z + 0.04, 0.22, 0.36)
        );
      } else {
        this.bookGroup.position.set(0, 0.68, 0.28);
      }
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
