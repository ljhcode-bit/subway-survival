import * as THREE from 'three';

export const TRAIT_TYPES = {
  OFFICE: 'OFFICE',
  GYMBRO: 'GYMBRO',
  ELDER: 'ELDER',
  DRUNK: 'DRUNK',
  IDOL: 'IDOL',
};

export const TRAIT_SPECS = [
  {
    id: TRAIT_TYPES.OFFICE,
    index: 1,
    name: '평범한 직장인',
    emoji: '👔',
    desc: '기동성 우수 / 노약자석 착석 시 눈치 급증',
    width: 1.0,
    mass: 1.0,
    speed: 3.35,
    staminaDrainMult: 1.0,
    brakeResist: 1.0,
    bodyColor: 0x334155,
    headColor: 0xfcd34d,
    skillName: '내릴 척 페이크',
    skillDesc: '착석 중 가짜 하차 모션으로 주변 입석 봇 유인',
    skillCooldown: 8.0,
  },
  {
    id: TRAIT_TYPES.GYMBRO,
    index: 2,
    name: '초거구 헬창남',
    emoji: '💪',
    desc: '몸싸움 최강·급정거 저항 / 양옆 꽉 찬 좁은 자리 착석 불가',
    width: 1.45,
    mass: 1.8,
    speed: 2.95,
    staminaDrainMult: 1.35,
    brakeResist: 0.42,
    bodyColor: 0xdc2626,
    headColor: 0xfdba74,
    skillName: '어깨 박스아웃',
    skillDesc: '주변 반경 캐릭터들을 강하게 튕겨냄',
    skillCooldown: 7.0,
  },
  {
    id: TRAIT_TYPES.ELDER,
    index: 3,
    name: '등산복 어르신',
    emoji: '🥾',
    desc: '노약자석 합법 착석(스트레스 0) / 이동 약간 느림',
    width: 0.85,
    mass: 0.7,
    speed: 2.7,
    staminaDrainMult: 0.95,
    brakeResist: 1.15,
    bodyColor: 0x16a34a,
    headColor: 0xfde68a,
    skillName: '에헴! 헛기침',
    skillDesc: '입석 중 앞 착석 승객에게 양심 스트레스 폭발시켜 기립 유도',
    skillCooldown: 7.5,
  },
  {
    id: TRAIT_TYPES.DRUNK,
    index: 4,
    name: '만취한 직장인',
    emoji: '🍺',
    desc: '비틀거림 / 착석 시 옆 승객 회복 반감 & 악취 스트레스 유발',
    width: 1.0,
    mass: 1.0,
    speed: 2.95,
    staminaDrainMult: 1.0,
    brakeResist: 1.25,
    bodyColor: 0x65a30d,
    headColor: 0xfca5a5,
    skillName: '트림 독가스',
    skillDesc: '주변 광역 악취 스트레스 대량 유발',
    skillCooldown: 8.5,
  },
  {
    id: TRAIT_TYPES.IDOL,
    index: 5,
    name: '선남선녀 아이돌',
    emoji: '💖',
    desc: '착석 중 옆 사람 & 본인 체력 2.5배 폭풍 충전(봇들이 몰려듦)',
    width: 0.95,
    mass: 0.9,
    speed: 3.25,
    staminaDrainMult: 1.0,
    brakeResist: 1.0,
    bodyColor: 0xf472b6,
    headColor: 0xfef3c7,
    skillName: '심쿵 윙크',
    skillDesc: '주변 경쟁자 1.5초간 넋 놓음(강한 감속)',
    skillCooldown: 8.0,
  },
];

export function getRandomTraitSpec() {
  return TRAIT_SPECS[Math.floor(Math.random() * TRAIT_SPECS.length)];
}

export function getTraitSpecByIndex(idx1to5) {
  return TRAIT_SPECS[(idx1to5 - 1 + TRAIT_SPECS.length) % TRAIT_SPECS.length];
}

export class Passenger {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.id = options.id || Math.random().toString(36).slice(2, 9);
    this.isPlayer = Boolean(options.isPlayer);
    this.isCompetitor = Boolean(options.isCompetitor); // 생존 경쟁자 6인(플레이어 1 + AI 봇 5) 여부
    this.name = options.name || (this.isPlayer ? '나 (Player)' : '승객');

    this.trait = options.trait || getRandomTraitSpec();

    // 3대 게이지
    this.stamina = 100;
    this.numbness = 0;
    this.stress = 0;

    // 상태 플래그
    this.seatSlot = null;
    this.isHoldingStrap = false;
    this.isExhausted = false; // stamina <= 0 주저앉음
    this.stunTimer = 0; // 다리 쥐남 스턴 (4초 착석 불가)
    this.charmSlowTimer = 0; // 아이돌 심쿵 윙크 감속 타이머
    this.skillCooldownTimer = 0;
    this.fakeBaitTimer = 0; // 직장인 E스킬 가짜 하차 유인 타이머

    // 착석 NPC 하차 전조/진성 하차 상태
    this.willAlightReal = false;
    this.willAlightFake = false;
    this.isShowingTell = false; // 스마트폰 집어넣고 들썩거림
    this.isExitingTrain = false; // 문밖으로 나가는 중
    this.isEliminated = false; // 영구 탈락 / 하차 완료

    // 물리 변수
    this.position = new THREE.Vector3(options.x || 0, 0, options.z || 0.6);
    this.velocity = new THREE.Vector3();
    this.facingAngle = 0;
    this.animTime = Math.random() * 10;

    // 3D 메쉬 구성
    this.mesh = new THREE.Group();
    this.visualRoot = new THREE.Group();
    this.mesh.add(this.visualRoot);
    this.scene.add(this.mesh);

    this.particles = [];
    this._buildCharacterMesh();
    this.applyTrait(this.trait);
  }

  get collisionRadius() {
    return 0.31 * this.trait.width;
  }

  _buildCharacterMesh() {
    this.bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
    this.headMat = new THREE.MeshStandardMaterial({ color: 0xfcd34d, roughness: 0.45 });

    // 몸통 캡슐
    this.torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.46, 8, 16), this.bodyMat);
    this.torso.position.y = 0.58;
    this.torso.castShadow = true;
    this.visualRoot.add(this.torso);

    // 머리
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.12, 0);
    this.visualRoot.add(this.headGroup);

    this.headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), this.headMat);
    this.headMesh.castShadow = true;
    this.headGroup.add(this.headMesh);

    // 눈 2개 (보는 방향 식별용)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    leftEye.position.set(-0.07, 0.03, 0.185);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    rightEye.position.set(0.07, 0.03, 0.185);
    this.headGroup.add(leftEye, rightEye);

    // 오른팔 (손잡이 잡을 때 위로 번쩍 드는 시각 표시)
    this.rightArmPivot = new THREE.Group();
    this.rightArmPivot.position.set(0.28, 0.82, 0);
    const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.34, 6, 10), this.bodyMat);
    armMesh.position.set(0, -0.16, 0);
    this.rightArmPivot.add(armMesh);
    this.visualRoot.add(this.rightArmPivot);

    // 왼팔 + 스마트폰 소품
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(-0.28, 0.82, 0);
    const leftArmMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.3, 6, 10), this.bodyMat);
    leftArmMesh.position.set(0, -0.14, 0.08);
    leftArmMesh.rotation.x = -0.6;
    this.leftArmPivot.add(leftArmMesh);
    this.visualRoot.add(this.leftArmPivot);

    // 스마트폰 박스 (착석 중 기본으로 들고 있고, 하차 전조 모션 시 집어넣음!)
    this.phoneGroup = new THREE.Group();
    this.phoneGroup.position.set(0, 0.72, 0.31);
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.23, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    const phoneScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.13, 0.19),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    phoneScreen.position.z = 0.015;
    phoneBody.rotation.x = -0.55;
    phoneScreen.rotation.x = -0.55;
    phoneScreen.position.y = 0.01;
    this.phoneGroup.add(phoneBody, phoneScreen);
    this.visualRoot.add(this.phoneGroup);

    // 악세서리 컨테이너 (특성별 차별화)
    this.accessoryGroup = new THREE.Group();
    this.visualRoot.add(this.accessoryGroup);

    // 상태 이펙트 (스턴 별 / 플레이어 발밑 링 / 생존 경쟁자 마커 / 오라)
    this.effectGroup = new THREE.Group();
    this.mesh.add(this.effectGroup);

    if (this.isPlayer) {
      const playerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.35, 0.46, 28),
        new THREE.MeshBasicMaterial({ color: 0x3b82f6, side: THREE.DoubleSide })
      );
      playerRing.rotation.x = -Math.PI / 2;
      playerRing.position.y = 0.02;
      this.effectGroup.add(playerRing);

      // 머리 위 파란 다이아몬드 마커
      this.markerMesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.12, 0),
        new THREE.MeshBasicMaterial({ color: 0x60a5fa })
      );
      this.markerMesh.position.y = 1.65;
      this.effectGroup.add(this.markerMesh);
    } else if (this.isCompetitor) {
      // 경쟁자 AI 봇: 머리 위 작은 주황색 서바이벌 마커 (과하지 않게)
      this.markerMesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.08, 0.16, 4),
        new THREE.MeshBasicMaterial({ color: 0xf97316 })
      );
      this.markerMesh.rotation.x = Math.PI;
      this.markerMesh.position.y = 1.58;
      this.effectGroup.add(this.markerMesh);
    }

    // 스턴/쥐남 회전 별 이펙트
    this.stunEffect = new THREE.Group();
    this.stunEffect.position.y = 1.48;
    for (let i = 0; i < 3; i++) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.065, 0),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      const ang = (i / 3) * Math.PI * 2;
      star.position.set(Math.cos(ang) * 0.24, 0, Math.sin(ang) * 0.24);
      this.stunEffect.add(star);
    }
    this.stunEffect.visible = false;
    this.effectGroup.add(this.stunEffect);
  }

  applyTrait(traitSpec) {
    this.trait = traitSpec;
    this.bodyMat.color.setHex(traitSpec.bodyColor);
    this.headMat.color.setHex(traitSpec.headColor);

    // 체형 스케일 조절
    const w = traitSpec.width;
    const h = traitSpec.id === TRAIT_TYPES.GYMBRO ? 1.1 : traitSpec.id === TRAIT_TYPES.ELDER ? 0.92 : 1.0;
    this.visualRoot.scale.set(w, h, w);

    // 기존 악세서리/파티클 초기화
    while (this.accessoryGroup.children.length > 0) {
      this.accessoryGroup.remove(this.accessoryGroup.children[0]);
    }
    this.particles = [];

    // 특성별 악세서리 및 파티클 추가
    if (traitSpec.id === TRAIT_TYPES.OFFICE) {
      // 파란 넥타이
      const tie = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.3, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6 })
      );
      tie.position.set(0, 0.68, 0.23);
      this.accessoryGroup.add(tie);
    } else if (traitSpec.id === TRAIT_TYPES.GYMBRO) {
      // 근육질 덤벨/헤드밴드
      const headband = new THREE.Mesh(
        new THREE.CylinderGeometry(0.218, 0.218, 0.07, 16),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      headband.position.set(0, 1.18, 0);
      this.accessoryGroup.add(headband);
    } else if (traitSpec.id === TRAIT_TYPES.ELDER) {
      // 등산 모자(바이저) + 배낭
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.27, 0.03, 16),
        new THREE.MeshStandardMaterial({ color: 0xea580c })
      );
      visor.position.set(0, 1.24, 0.03);
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.215, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xea580c })
      );
      crown.position.set(0, 1.15, 0);
      const backpack = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.38, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xd97706 })
      );
      backpack.position.set(0, 0.66, -0.24);
      this.accessoryGroup.add(visor, crown, backpack);
    } else if (traitSpec.id === TRAIT_TYPES.DRUNK) {
      // 머리에 묶은 넥타이 + 초록색 알코올/악취 파티클 구슬들
      const headTie = new THREE.Mesh(
        new THREE.CylinderGeometry(0.218, 0.218, 0.05, 16),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      headTie.position.set(0, 1.18, 0);
      this.accessoryGroup.add(headTie);

      const bubbleMat = new THREE.MeshBasicMaterial({
        color: 0x84cc16,
        transparent: true,
        opacity: 0.72,
      });
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.055 + (i % 2) * 0.025, 8, 8), bubbleMat);
        this.accessoryGroup.add(b);
        this.particles.push({ mesh: b, offset: i * 1.1, type: 'drunk' });
      }
    } else if (traitSpec.id === TRAIT_TYPES.IDOL) {
      // 핑크 오라 링 & 반짝이 하트/스타 파티클
      const aura = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.52, 24),
        new THREE.MeshBasicMaterial({
          color: 0xf472b6,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
        })
      );
      aura.rotation.x = -Math.PI / 2;
      aura.position.y = 0.04;
      this.accessoryGroup.add(aura);

      const starMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), starMat);
        this.accessoryGroup.add(s);
        this.particles.push({ mesh: s, offset: i * 1.25, type: 'idol' });
      }
    }
  }

  canFitInSeat(slot) {
    if (!slot || !slot.available) return false;
    if (this.stunTimer > 0 || this.isExhausted || this.isEliminated) return false;

    // 초거구 헬창남 좌석 제한:
    // 양옆이 모두 꽉 찬(점유되었거나 봉쇄된) 좁은 1칸 빈자리에는 엉덩이가 안 들어가 못 앉음!
    // 끝자리(index 0 또는 9, 한쪽이 null)이거나, 왼쪽/오른쪽 중 최소 1칸 이상 비어있어야(available) 착석 가능!
    if (this.trait.id === TRAIT_TYPES.GYMBRO) {
      const isEdgeSeat = slot.leftSlot === null || slot.rightSlot === null;
      if (isEdgeSeat) return true;
      const leftEmpty = slot.leftSlot && slot.leftSlot.available;
      const rightEmpty = slot.rightSlot && slot.rightSlot.available;
      return Boolean(leftEmpty || rightEmpty);
    }

    return true;
  }

  sitOnSeat(slot) {
    if (!this.canFitInSeat(slot)) return false;
    this.seatSlot = slot;
    slot.occupant = this;
    this.isHoldingStrap = false;
    this.velocity.set(0, 0, 0);
    this.position.set(slot.position.x, 0, slot.position.z + 0.08);
    this.facingAngle = 0; // 정면(+Z) 바라봄
    return true;
  }

  standUp(pushForwardDist = 0.72, impulseZ = 2.0) {
    if (!this.seatSlot) return;
    const oldSlot = this.seatSlot;
    oldSlot.occupant = null;
    this.seatSlot = null;
    this.isShowingTell = false;
    this.fakeBaitTimer = 0;
    this.position.set(oldSlot.standFrontPos.x, 0, oldSlot.standFrontPos.z + (pushForwardDist - 0.72));
    this.velocity.set((Math.random() - 0.5) * 1.2, 0, impulseZ);
  }

  updateGaugesAndVisuals(dt, callbacks = {}) {
    if (this.isEliminated) return;
    this.animTime += dt;

    if (this.stunTimer > 0) this.stunTimer = Math.max(0, this.stunTimer - dt);
    if (this.charmSlowTimer > 0) this.charmSlowTimer = Math.max(0, this.charmSlowTimer - dt);
    if (this.skillCooldownTimer > 0) this.skillCooldownTimer = Math.max(0, this.skillCooldownTimer - dt);
    if (this.fakeBaitTimer > 0) this.fakeBaitTimer = Math.max(0, this.fakeBaitTimer - dt);

    // 1. 경쟁자(플레이어 + 5봇)만 3대 게이지 작동 (일반 배경 착석 NPC도 어르신 에헴!이나 옆자리 스트레스에는 반응)
    const isSeated = this.seatSlot !== null;

    if (isSeated) {
      const leftOcc = this.seatSlot.leftSlot ? this.seatSlot.leftSlot.occupant : null;
      const rightOcc = this.seatSlot.rightSlot ? this.seatSlot.rightSlot.occupant : null;
      const neighbors = [leftOcc, rightOcc].filter(Boolean);

      const hasIdolNeighbor =
        this.trait.id === TRAIT_TYPES.IDOL
          ? neighbors.length > 0
          : neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL);
      const hasDrunkNeighbor = neighbors.some((n) => n.trait.id === TRAIT_TYPES.DRUNK);
      const hasGymbroNeighbor = neighbors.some((n) => n.trait.id === TRAIT_TYPES.GYMBRO);

      // 체력 회복: 기본 +7.0/s, 선남선녀 옆(또는 아이돌 본인이 옆사람 어깨 기댐) +17.0/s, 만취객 옆 +2.5/s
      let regenRate = 7.0;
      if (hasIdolNeighbor) regenRate = 17.0;
      if (hasDrunkNeighbor) regenRate = hasIdolNeighbor ? 8.5 : 2.5;

      this.stamina = Math.min(100, this.stamina + regenRate * dt);
      if (this.stamina > 15) this.isExhausted = false;

      // 다리 저림 (존버 방지): 착석 중에만 초당 +2.8 상승 (생존 경쟁자들에게 적용)
      if (this.isCompetitor) {
        this.numbness = Math.min(100, this.numbness + 2.8 * dt);
        if (this.numbness >= 100) {
          this.numbness = 0;
          this.stunTimer = 4.0;
          this.standUp(0.78, 3.2);
          if (callbacks.onCramp) callbacks.onCramp(this);
        }
      }

      // 불쾌/눈치 스트레스 계산
      if (this.seatSlot) {
        let stressRate = 0;
        // ① 젊은 캐릭터(어르신 제외)가 노약자석에 불법 착석 중일 때 +12/초
        if (this.seatSlot.isPriority && this.trait.id !== TRAIT_TYPES.ELDER && this.isCompetitor) {
          stressRate += 12.0;
        }
        // ② 옆자리가 초거구(+8/초) 또는 만취객(+10/초)
        if (hasGymbroNeighbor && this.trait.id !== TRAIT_TYPES.GYMBRO) {
          stressRate += 8.0;
        }
        if (hasDrunkNeighbor && this.trait.id !== TRAIT_TYPES.DRUNK) {
          stressRate += 10.0;
        }

        if (stressRate > 0) {
          this.stress = Math.min(100, this.stress + stressRate * dt);
        } else {
          this.stress = Math.max(0, this.stress - 5.0 * dt);
        }

        if (this.stress >= 100) {
          this.stress = 20;
          this.stamina = Math.max(0, this.stamina - 18);
          this.standUp(0.85, 3.8);
          if (callbacks.onStressBurst) callbacks.onStressBurst(this);
        }
      }
    } else if (!this.isExitingTrain) {
      // 입석 중
      if (this.isCompetitor) {
        const drain = 3.0 * this.trait.staminaDrainMult;
        this.stamina = Math.max(0, this.stamina - drain * dt);
        if (this.stamina <= 0 && !this.isExhausted) {
          this.isExhausted = true;
          this.isHoldingStrap = false;
          if (callbacks.onExhausted) callbacks.onExhausted(this);
        }
      }
      // 입석 시 다리 저림 초당 -12로 빠르게 해소, 스트레스도 서서히 감소
      this.numbness = Math.max(0, this.numbness - 12.0 * dt);
      this.stress = Math.max(0, this.stress - 6.0 * dt);
    }

    this._updateTransformAndAnim(dt);
  }

  _updateTransformAndAnim(dt) {
    const isSeated = this.seatSlot !== null;
    const showingTell = this.isShowingTell || this.fakeBaitTimer > 0;

    // 스마트폰 표시: 착석 중이면서 하차 전조(들썩거림)가 아닐 때는 스마트폰을 보고 있고, 하차 전조 시 스마트폰을 집어넣음!
    this.phoneGroup.visible = isSeated && !showingTell;

    // 스턴 별 회전
    this.stunEffect.visible = this.stunTimer > 0;
    if (this.stunEffect.visible) {
      this.stunEffect.rotation.y += dt * 7.5;
    }

    // 마커 상하 부유
    if (this.markerMesh) {
      const baseH = this.isPlayer ? 1.66 : 1.56;
      this.markerMesh.position.y = baseH + Math.sin(this.animTime * 5) * 0.06;
      this.markerMesh.rotation.y += dt * 2.5;
    }

    // 오른팔 손잡이 홀드 모션
    if (this.isHoldingStrap && !isSeated && !this.isExhausted) {
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, -Math.PI * 0.92, dt * 14);
    } else {
      const walkSwing = !isSeated ? Math.sin(this.animTime * 10) * this.velocity.length() * 0.12 : 0;
      this.rightArmPivot.rotation.x = THREE.MathUtils.lerp(this.rightArmPivot.rotation.x, walkSwing, dt * 10);
    }

    // 자세(착석 / 하차 전조 들썩거림 / 탈진 주저앉기 / 아이돌 어깨 기대기 / 만취 비틀거림)
    let targetY = 0;
    let leanZ = 0;
    let leanX = 0;

    if (isSeated) {
      targetY = -0.16;
      if (showingTell) {
        // 스마트폰 집어넣고 엉덩이를 들썩이며 내릴 준비 모션!
        targetY = -0.08 + Math.abs(Math.sin(this.animTime * 11)) * 0.11;
        leanX = 0.22;
      } else if (this.trait.id === TRAIT_TYPES.IDOL) {
        // 옆 사람 어깨에 살짝 기대기
        const hasLeft = this.seatSlot.leftSlot && this.seatSlot.leftSlot.occupant;
        const hasRight = this.seatSlot.rightSlot && this.seatSlot.rightSlot.occupant;
        if (hasLeft) leanZ = 0.18;
        else if (hasRight) leanZ = -0.18;
      }
    } else if (this.isExhausted) {
      // 체력 0으로 바닥에 주저앉아 기어감
      targetY = -0.34;
      leanX = 0.48;
    } else {
      const speed = this.velocity.length();
      if (speed > 0.15) {
        targetY = Math.abs(Math.sin(this.animTime * 12)) * 0.05;
      }
      if (this.trait.id === TRAIT_TYPES.DRUNK) {
        leanZ = Math.sin(this.animTime * 3.8) * 0.16;
      }
    }

    this.visualRoot.position.y = THREE.MathUtils.lerp(this.visualRoot.position.y, targetY, dt * 12);
    this.visualRoot.rotation.x = THREE.MathUtils.lerp(this.visualRoot.rotation.x, leanX, dt * 10);
    this.visualRoot.rotation.z = THREE.MathUtils.lerp(this.visualRoot.rotation.z, leanZ, dt * 10);

    // 파티클 애니메이션
    for (const p of this.particles) {
      const t = this.animTime * 2.4 + p.offset;
      if (p.type === 'drunk') {
        p.mesh.position.set(
          Math.cos(t) * 0.36,
          0.7 + ((t * 0.35) % 0.85),
          Math.sin(t) * 0.36
        );
      } else if (p.type === 'idol') {
        p.mesh.position.set(
          Math.cos(t * 1.3) * 0.42,
          0.65 + Math.sin(t * 2) * 0.35,
          Math.sin(t * 1.3) * 0.42
        );
        p.mesh.rotation.y += dt * 4;
      }
    }

    this.mesh.position.copy(this.position);
    this.visualRoot.rotation.y = this.facingAngle;
  }

  dispose() {
    this.scene.remove(this.mesh);
  }
}
