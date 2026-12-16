import * as THREE from 'three';
import {
  Passenger,
  TRAIT_TYPES,
  getRandomTraitSpec,
  getTraitSpecByIndex,
} from './Passenger.js';
import { BotAI } from './BotAI.js';

const STATIONS = [
  '신도림',
  '대림',
  '구로디지털단지',
  '신대방',
  '신림',
  '봉천',
  '서울대입구',
  '낙성대',
  '사당',
  '방배',
  '서초',
  '교대',
  '강남',
];

const PHASES = {
  DRIVE: 'DRIVE',   // 페이즈 1: 주행 및 관찰 (22초)
  BRAKE: 'BRAKE',   // 페이즈 2: 감속 및 급브레이크 (6초)
  STOP: 'STOP',     // 페이즈 3: 정차 및 의자 뺏기 & 탈락 배출 (9초)
  DEPART: 'DEPART', // 페이즈 4: 출발 및 생존 판정 (3초)
};

export class GameManager {
  constructor(scene, subwayCar, uiManager) {
    this.scene = scene;
    this.subwayCar = subwayCar;
    this.ui = uiManager;
    this.botAI = new BotAI(this);

    this.passengers = [];
    this.player = null;

    this.stationIndex = 0;
    this.survivedStations = 0;
    this.phase = PHASES.DRIVE;
    this.phaseDuration = 22.0;
    this.phaseElapsed = 0;
    this.tellsTriggered = false;
    this.brakePulsesDone = 0;
    this.currentImpulseX = 0;
    this.isGameOver = false;

    // 키보드 입력 상태
    this.keys = {};
    this.spaceDownTime = 0;
    this.spaceHandledTap = false;

    this._bindInputs();
    this.ui.restartBtn.addEventListener('click', () => this.startNewGame());
  }

  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const code = e.code;
      this.keys[code] = true;

      if (this.isGameOver) return;

      if (code === 'Space') {
        e.preventDefault();
        this.spaceDownTime = performance.now();
        this.spaceHandledTap = false;
        this._handleSpacePress();
      } else if (code === 'KeyE') {
        if (this.player) {
          this.useCharacterSkill(this.player);
        }
      } else if (
        code === 'Digit1' ||
        code === 'Digit2' ||
        code === 'Digit3' ||
        code === 'Digit4' ||
        code === 'Digit5'
      ) {
        // 개발자 테스트 편의 키 1~5: 내 캐릭터 특성 즉시 변경
        const idx = parseInt(code.replace('Digit', ''), 10);
        if (this.player) {
          const spec = getTraitSpecByIndex(idx);
          this.player.applyTrait(spec);
          this.player.skillCooldownTimer = 0;
          this.ui.spawnFloatingText(this.player, `[DEV] ${spec.emoji} ${spec.name} 변신!`, 'pink', 1.6);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const code = e.code;
      this.keys[code] = false;
      if (code === 'Space' && this.player) {
        this.player.isHoldingStrap = false;
      }
    });
  }

  _handleSpacePress() {
    if (!this.player || this.player.isEliminated || this.player.isExhausted) return;

    // 1. 착석 중 짧게 누름 -> 스스로 일어서기 (다리 저림이나 옆자리 빌런 피할 때)
    if (this.player.seatSlot) {
      this.player.standUp(0.75, 2.0);
      this.ui.spawnFloatingText(this.player, '일어서기!', 'normal', 1.0);
      this.spaceHandledTap = true;
      return;
    }

    // 2. 입석 중 빈 좌석 반경 0.9m(거리 여유 포함 평면 거리 0.95m) 이내에서 누름 -> 즉시 착석
    const nearestEmpty = this._findNearestEmptySlot(this.player.position, 0.96);
    if (nearestEmpty) {
      if (this.player.stunTimer > 0) {
        this.ui.spawnFloatingText(this.player, '쥐나서 못 앉음!!', 'danger', 1.2);
        return;
      }
      if (!this.player.canFitInSeat(nearestEmpty)) {
        this.ui.spawnFloatingText(this.player, '자리가 너무 좁아!! (거구 제한)', 'warn', 1.5);
        return;
      }
      if (this.player.sitOnSeat(nearestEmpty)) {
        this.onPassengerSeated(this.player, nearestEmpty);
        this.spaceHandledTap = true;
      }
    }
  }

  _findNearestEmptySlot(pos, maxRadius = 0.96) {
    let best = null;
    let minD = maxRadius;
    for (const slot of this.subwayCar.seatSlots) {
      if (!slot.available) continue;
      // 좌석 쿠션 중심 또는 좌석 바로 앞 지점과의 평면 거리 계산
      const dx = pos.x - slot.position.x;
      const dz = pos.z - (slot.position.z + 0.35);
      const dist2D = Math.hypot(dx, dz);
      if (dist2D <= minD) {
        minD = dist2D;
        best = slot;
      }
    }
    return best;
  }

  startNewGame() {
    // 기존 승객 정리
    for (const p of this.passengers) {
      p.dispose();
    }
    this.passengers = [];
    this.ui.clearAllBubbles();
    this.ui.hideResultModal();

    this.subwayCar.resetSeats();
    this.subwayCar.setDoorsOpen(false);
    this.subwayCar.trainSpeed = 18;

    this.stationIndex = 0;
    this.survivedStations = 0;
    this.isGameOver = false;
    this.currentImpulseX = 0;

    // 1. 시작 시 총 10좌석 중 8석에 일반 승객 NPC 착석 배치
    const seatIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
    const occupiedIndices = seatIndices.slice(0, 8);

    occupiedIndices.forEach((slotIdx, idx) => {
      const slot = this.subwayCar.seatSlots[slotIdx];
      // 노약자석에는 어르신이 앉아있을 확률 높임, 일반석에도 가끔 만취객/아이돌/거구 빌런 배치
      let npcTrait = getRandomTraitSpec();
      if (slot.isPriority && Math.random() < 0.55) {
        npcTrait = getTraitSpecByIndex(3); // 등산복 어르신
      }
      const npc = new Passenger(this.scene, {
        id: `npc_${idx}`,
        isPlayer: false,
        isCompetitor: false,
        name: `승객 ${idx + 1}`,
        trait: npcTrait,
      });
      npc.sitOnSeat(slot);
      this.passengers.push(npc);
    });

    // 2. 통로에 플레이어 1명 + 서바이벌 경쟁자 AI 봇 5명 (총 6명의 생존 경쟁자) 배치
    const playerTrait = getRandomTraitSpec();
    this.player = new Passenger(this.scene, {
      id: 'player',
      isPlayer: true,
      isCompetitor: true,
      name: '나',
      trait: playerTrait,
      x: 0,
      z: 0.75,
    });
    this.passengers.push(this.player);

    const botPositions = [-3.6, -2.0, -0.9, 1.4, 3.3];
    for (let i = 0; i < 5; i++) {
      const bot = new Passenger(this.scene, {
        id: `rival_${i + 1}`,
        isPlayer: false,
        isCompetitor: true,
        name: `경쟁자 ${i + 1}`,
        trait: getRandomTraitSpec(),
        x: botPositions[i],
        z: 0.45 + (i % 2) * 0.55,
      });
      this.passengers.push(bot);
    }

    this.ui.spawnFloatingText(
      this.player,
      `이번 생은 [${playerTrait.emoji} ${playerTrait.name}]!`,
      'pink',
      2.2
    );

    this._enterPhase(PHASES.DRIVE);
  }

  _enterPhase(newPhase) {
    this.phase = newPhase;
    this.phaseElapsed = 0;

    if (newPhase === PHASES.DRIVE) {
      this.phaseDuration = 22.0;
      this.tellsTriggered = false;
      this.subwayCar.setDoorsOpen(false);
      this.subwayCar.trainSpeed = 19;
      this.botAI.assignStationAlighters(this.passengers);
    } else if (newPhase === PHASES.BRAKE) {
      this.phaseDuration = 6.0;
      this.brakePulsesDone = 0;
      this.subwayCar.trainSpeed = 10;
    } else if (newPhase === PHASES.STOP) {
      this.phaseDuration = 9.0;
      this.subwayCar.trainSpeed = 0;
      this.subwayCar.setDoorsOpen(true);

      // ① 진성 하차 승객 기립 & 페이크 승객 본색 드러냄
      this.botAI.triggerStopPhaseAlight(this.passengers, this.ui);

      // ② stamina <= 0 으로 바닥에 주저앉은(exhausted) 경쟁자는 하차 인파에 휩쓸려 문밖으로 배출(영구 탈락)!
      this._sweepExhaustedCompetitors();

      // ③ 정거장이 지날수록 자기장 기믹으로 좌석에 '수리 중 X' 바리케이드가 생겨 가용 의자 수가 1~2개씩 영구 감소 + 빌런 NPC 탑승
      this._applyStationMagneticFieldAndVillains();
    } else if (newPhase === PHASES.DEPART) {
      this.phaseDuration = 3.0;
      this.subwayCar.setDoorsOpen(false);
      this.subwayCar.trainSpeed = 7;

      // 아직 다 못 빠져나간 하차/탈락 인원 즉시 배출 마무리
      for (const p of this.passengers) {
        if (p.isExitingTrain && !p.isEliminated) {
          p.isEliminated = true;
          p.mesh.visible = false;
        }
      }

      this.survivedStations++;
      this._checkWinOrLoss();
    }
  }

  _sweepExhaustedCompetitors() {
    for (const p of this.passengers) {
      if (p.isEliminated || !p.isCompetitor) continue;
      if (p.isExhausted || p.stamina <= 0) {
        if (p.seatSlot) p.standUp(0.7, 1.0);
        p.isExitingTrain = true;
        this.ui.spawnFloatingText(p, '인파에 휩쓸려 강제 하차!!', 'danger', 2.2);

        if (p.isPlayer) {
          // 플레이어가 정차 페이즈에 탈진 배출되면 문 밖으로 밀려나며 즉시 탈락 예약
          setTimeout(() => {
            if (!this.isGameOver && this.player && this.player.isExitingTrain) {
              this.player.isEliminated = true;
              this._triggerGameEnd(false, '다리 힘이 풀려 하차 인파에 휩쓸려 내렸습니다...');
            }
          }, 1600);
        }
      }
    }
  }

  _applyStationMagneticFieldAndVillains() {
    // 매 정거장 정차 시 좌석 1~2개 영구 폐쇄 ('수리 중 X' 자기장)
    const aliveRivals = this.getAliveCompetitors().length;
    const currentOpenSeats = this.subwayCar.getAvailableSeatCount();

    if (currentOpenSeats > Math.max(1, aliveRivals - 1)) {
      const closeCount = this.survivedStations >= 1 && currentOpenSeats > 5 ? 2 : 1;
      const blockedSlots = this.subwayCar.blockRandomSeats(closeCount);
      for (const slot of blockedSlots) {
        if (slot.occupant) {
          const victim = slot.occupant;
          victim.standUp(0.8, 2.8);
          this.ui.spawnFloatingText(victim, '좌석 파손! 수리 중 X', 'danger', 1.8);
        }
      }
    }

    // 새로운 빌런 NPC(만취객 또는 초거구 헬창 또는 등산복 어르신) 1명이 출입문으로 탑승해 빈자리를 노리거나 민폐 유발
    const doorPos = this.subwayCar.doorPositions[Math.floor(Math.random() * this.subwayCar.doorPositions.length)];
    const villainTraits = [
      getTraitSpecByIndex(4), // 만취객
      getTraitSpecByIndex(2), // 초거구 헬창
      getTraitSpecByIndex(5), // 선남선녀 아이돌 (힐링 스팟 생성!)
    ];
    const chosenTrait = villainTraits[Math.floor(Math.random() * villainTraits.length)];
    const newcomer = new Passenger(this.scene, {
      id: `villain_${Date.now()}`,
      isPlayer: false,
      isCompetitor: false,
      name: '탑승객',
      trait: chosenTrait,
      x: doorPos.x,
      z: doorPos.z + 0.45,
    });
    this.passengers.push(newcomer);

    // 새로 탄 NPC가 비어있는 좌석 하나에 빠르게 앉거나 통로로 진입
    const emptySlots = this.subwayCar.seatSlots.filter((s) => newcomer.canFitInSeat(s));
    if (emptySlots.length > 2) {
      const pick = emptySlots[Math.floor(Math.random() * emptySlots.length)];
      newcomer.sitOnSeat(pick);
      this.ui.spawnFloatingText(newcomer, `${chosenTrait.emoji} 신규 승객 착석!`, 'normal', 1.5);
    } else {
      newcomer.velocity.set(doorPos.x < 0 ? 2.5 : -2.5, 0, 2.2);
    }
  }

  onPassengerSeated(passenger, slot) {
    // 착석 시 주변 반응 플로팅 텍스트 출력
    const neighbors = [
      slot.leftSlot ? slot.leftSlot.occupant : null,
      slot.rightSlot ? slot.rightSlot.occupant : null,
    ].filter(Boolean);

    if (passenger.trait.id === TRAIT_TYPES.GYMBRO) {
      neighbors.forEach((n) => this.ui.spawnFloatingText(n, '압박!! (거구 옆자리)', 'danger', 1.6));
    } else if (passenger.trait.id === TRAIT_TYPES.DRUNK) {
      neighbors.forEach((n) => this.ui.spawnFloatingText(n, '으악 술냄새!!', 'green', 1.6));
    } else if (
      passenger.trait.id === TRAIT_TYPES.IDOL ||
      neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)
    ) {
      this.ui.spawnFloatingText(passenger, '심쿵 힐링♥ (체력 2.5배)', 'pink', 1.7);
    } else if (slot.isPriority && passenger.trait.id !== TRAIT_TYPES.ELDER) {
      this.ui.spawnFloatingText(passenger, '노약자석 눈치 보인다..', 'warn', 1.5);
    } else {
      this.ui.spawnFloatingText(passenger, '나이스 착석!', 'normal', 1.1);
    }
  }

  useCharacterSkill(user) {
    if (!user || user.isEliminated || user.isExhausted || user.stunTimer > 0) return;
    if (user.skillCooldownTimer > 0) return;

    const traitId = user.trait.id;

    // 1. 평범한 직장인: [내릴 척 페이크] (착석 중 사용 시 가짜 하차 모션을 취해 주변 입석 봇들을 내 앞으로 유인)
    if (traitId === TRAIT_TYPES.OFFICE) {
      if (!user.seatSlot) {
        if (user.isPlayer) {
          this.ui.spawnFloatingText(user, '착석 중에만 사용 가능!', 'warn', 1.2);
        }
        return;
      }
      user.fakeBaitTimer = 4.0;
      user.skillCooldownTimer = user.trait.skillCooldown;
      this.ui.spawnFloatingText(user, '내릴 척 페이크!! ㅋ', 'warn', 1.6);
      return;
    }

    // 2. 초거구 헬창남: [어깨 박스아웃] (주변 반경 캐릭터들을 강하게 튕겨냄)
    if (traitId === TRAIT_TYPES.GYMBRO) {
      user.skillCooldownTimer = user.trait.skillCooldown;
      this.ui.spawnFloatingText(user, '어깨 박스아웃!! 💪', 'danger', 1.5);

      for (const other of this.passengers) {
        if (other === user || other.isEliminated || other.seatSlot) continue;
        const diff = new THREE.Vector3().subVectors(other.position, user.position);
        diff.y = 0;
        const dist = diff.length();
        if (dist < 1.85) {
          const dir = dist > 0.01 ? diff.normalize() : new THREE.Vector3(1, 0, 0.5).normalize();
          const force = (8.8 / Math.max(0.6, other.trait.mass)) * (1.15 - dist / 2.4);
          other.velocity.addScaledVector(dir, force);
          other.isHoldingStrap = false;
          this.ui.spawnFloatingText(other, '으악!!', 'warn', 1.0);
        }
      }
      return;
    }

    // 3. 등산복 어르신: [에헴! 헛기침] (서 있을 때 바로 앞 착석 승객에게 강한 양심 스트레스를 즉시 먹여 자리에서 벌떡 일어나게 유도)
    if (traitId === TRAIT_TYPES.ELDER) {
      if (user.seatSlot) {
        if (user.isPlayer) {
          this.ui.spawnFloatingText(user, '서 있을 때 앞좌석에 사용하세요!', 'warn', 1.3);
        }
        return;
      }
      user.skillCooldownTimer = user.trait.skillCooldown;
      this.ui.spawnFloatingText(user, '에헴!! 요즘 젊은것들이!!', 'warn', 1.8);

      // 반경 1.65m 이내 착석 승객 타겟팅
      let hitSomeone = false;
      for (const slot of this.subwayCar.seatSlots) {
        if (!slot.occupant) continue;
        const target = slot.occupant;
        if (target === user) continue;
        const dist = user.position.distanceTo(slot.standFrontPos);
        if (dist < 1.45) {
          hitSomeone = true;
          const bonusStress = slot.isPriority ? 95 : 75;
          target.stress = Math.min(100, target.stress + bonusStress);
          // 일반 배경 승객이거나 스트레스가 가득 차면 즉시 벌떡 일어남!
          if (!target.isCompetitor || target.stress >= 90) {
            target.stress = 20;
            target.standUp(0.85, 2.8);
            // 옆으로 비켜나게 속도 부여
            target.velocity.x = target.position.x >= user.position.x ? 2.6 : -2.6;
            this.ui.spawnFloatingText(target, '헉.. 양보하겠습니다!!', 'danger', 1.6);
          } else {
            this.ui.spawnFloatingText(target, '양심 찔림!! (+스트레스)', 'danger', 1.4);
          }
        }
      }
      if (!hitSomeone && user.isPlayer) {
        this.ui.spawnFloatingText(user, '(앉은 승객 바로 앞에서 쓰세요)', 'normal', 1.2);
      }
      return;
    }

    // 4. 만취한 직장인: [트림 독가스] (주변 광역 스트레스 유발)
    if (traitId === TRAIT_TYPES.DRUNK) {
      user.skillCooldownTimer = user.trait.skillCooldown;
      this.ui.spawnFloatingText(user, '꺼어억~ 트림 독가스!! 🤢', 'green', 1.7);

      for (const other of this.passengers) {
        if (other === user || other.isEliminated) continue;
        const dist = other.position.distanceTo(user.position);
        if (dist < 2.2) {
          other.stress = Math.min(100, other.stress + 52);
          if (!other.isCompetitor && other.seatSlot) {
            other.standUp(0.8, 2.6);
            this.ui.spawnFloatingText(other, '우웩 도망가자!!', 'green', 1.5);
          } else {
            this.ui.spawnFloatingText(other, '악취 스트레스!!', 'green', 1.3);
          }
        }
      }
      return;
    }

    // 5. 선남선녀 아이돌: [심쿵 윙크] (주변 경쟁자 1.5초간 넋 놓음 감속)
    if (traitId === TRAIT_TYPES.IDOL) {
      user.skillCooldownTimer = user.trait.skillCooldown;
      this.ui.spawnFloatingText(user, '심쿵 윙크~ 😉💖', 'pink', 1.6);

      for (const other of this.passengers) {
        if (other === user || other.isEliminated || other.seatSlot) continue;
        const dist = other.position.distanceTo(user.position);
        if (dist < 2.5) {
          other.charmSlowTimer = 1.6;
          other.velocity.multiplyScalar(0.2);
          this.ui.spawnFloatingText(other, '심쿵.. 넋 놓음♥', 'pink', 1.5);
        }
      }
    }
  }

  getAliveCompetitors() {
    return this.passengers.filter((p) => p.isCompetitor && !p.isEliminated);
  }

  _checkWinOrLoss() {
    if (this.isGameOver) return;

    if (!this.player || this.player.isEliminated) {
      this._triggerGameEnd(false, '체력이 바닥나 지옥철 인파에 밀려 하차당했습니다!');
      return;
    }

    const aliveCompetitors = this.getAliveCompetitors();
    if (aliveCompetitors.length <= 1 && aliveCompetitors[0] === this.player) {
      this._triggerGameEnd(
        true,
        '모든 입석 경쟁자들이 지쳐 내리고, 당신이 지옥철 최후의 좌석 지배자가 되었습니다!'
      );
    }
  }

  _triggerGameEnd(isWin, reasonDesc) {
    if (this.isGameOver) return;
    this.isGameOver = true;
    const traitName = this.player ? `${this.player.trait.emoji} ${this.player.trait.name}` : '-';
    this.ui.showResultModal({
      isWin,
      title: isWin ? '최후의 1인 우승!' : '강제 하차 (게임 오버)',
      desc: reasonDesc,
      statsText: `버틴 정거장: ${this.survivedStations}개 역 | 내 캐릭터: ${traitName}`,
    });
  }

  update(dt) {
    if (!this.player) return;

    if (!this.isGameOver) {
      this._updatePhaseLoop(dt);
      this._updatePlayerControl(dt);
      this.botAI.update(dt, this.phase, this.phaseElapsed, this.subwayCar, this.passengers);
      this._updatePhysicsAndCollisions(dt);
    }

    // 각 승객 게이지 & 애니메이션 업데이트
    const callbacks = {
      onCramp: (p) => {
        this.ui.spawnFloatingText(p, '쥐났다!! (4초 스턴)', 'danger', 1.9);
      },
      onStressBurst: (p) => {
        this.ui.spawnFloatingText(p, '멘탈 폭발!! (체력 -18)', 'danger', 1.9);
      },
      onExhausted: (p) => {
        this.ui.spawnFloatingText(p, '다리 풀림.. 주저앉음!!', 'danger', 2.0);
        // 정차 중에 체력이 0이 되면 즉시 인파에 휩쓸림!
        if (this.phase === PHASES.STOP) {
          this._sweepExhaustedCompetitors();
        }
      },
    };

    for (const p of this.passengers) {
      p.updateGaugesAndVisuals(dt, callbacks);
    }

    // 지하철 객차 애니메이션 업데이트
    this.currentImpulseX = THREE.MathUtils.lerp(this.currentImpulseX, 0, dt * 4.5);
    this.subwayCar.update(dt, this.currentImpulseX);

    // 정차 중 실시간 생존 판정 체크 (모든 경쟁자 봇이 문밖으로 나갔을 때 빠르게 우승 반영 가능, 단 정식 판정은 페이즈 4에서도 확인)
    if (!this.isGameOver && this.player.isEliminated) {
      this._checkWinOrLoss();
    }

    // UI 갱신
    this._refreshUI(dt);
  }

  _updatePhaseLoop(dt) {
    this.phaseElapsed += dt;
    const remaining = this.phaseDuration - this.phaseElapsed;

    if (this.phase === PHASES.DRIVE) {
      // 주행 중반(9.5초 시점)에 하차 예정자 + 페이크 낚시꾼의 스마트폰 수납 & 들썩거림 모션 발동
      if (!this.tellsTriggered && this.phaseElapsed >= 9.5) {
        this.tellsTriggered = true;
        this.botAI.triggerAlightTells(this.passengers, this.ui);
      }
      if (remaining <= 0) {
        this._enterPhase(PHASES.BRAKE);
      }
    } else if (this.phase === PHASES.BRAKE) {
      // 6초 동안 강한 X축 관성 충격(impulse)을 2회(1.8초, 4.1초) 가함
      if (this.brakePulsesDone === 0 && this.phaseElapsed >= 1.8) {
        this.brakePulsesDone = 1;
        this._applyBrakeImpulse(-11.5); // 왼쪽으로 급제동 쏠림!
      } else if (this.brakePulsesDone === 1 && this.phaseElapsed >= 4.0) {
        this.brakePulsesDone = 2;
        this._applyBrakeImpulse(9.5); // 반동으로 오른쪽 쏠림!
      }

      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(12, 1.5, this.phaseElapsed / this.phaseDuration);

      if (remaining <= 0) {
        this._enterPhase(PHASES.STOP);
      }
    } else if (this.phase === PHASES.STOP) {
      if (remaining <= 0) {
        this._enterPhase(PHASES.DEPART);
      }
    } else if (this.phase === PHASES.DEPART) {
      this.subwayCar.trainSpeed = THREE.MathUtils.lerp(3, 18, this.phaseElapsed / this.phaseDuration);
      if (remaining <= 0) {
        this.stationIndex = (this.stationIndex + 1) % STATIONS.length;
        this._enterPhase(PHASES.DRIVE);
      }
    }
  }

  _applyBrakeImpulse(forceX) {
    this.currentImpulseX = forceX;
    for (const p of this.passengers) {
      if (p.isEliminated || p.seatSlot) continue;
      if (p.isHoldingStrap && !p.isExhausted) {
        // 손잡이를 꽉 잡고 있으면 관성에 밀리지 않음!
        if (p.isPlayer) {
          this.ui.spawnFloatingText(p, '손잡이 방어 성공!', 'normal', 1.1);
        }
        continue;
      }

      // 손잡이를 안 잡은 입석 승객은 한쪽으로 크게 미끄러지며 부딪힘
      const resist = p.trait.brakeResist || 1.0;
      p.velocity.x += forceX * resist;
      p.velocity.z += (Math.random() - 0.5) * 2.5;
      if (p.isPlayer || Math.random() < 0.45) {
        this.ui.spawnFloatingText(p, '으아악 급정거!!', 'danger', 1.2);
      }
    }
  }

  _updatePlayerControl(dt) {
    const p = this.player;
    if (!p || p.isEliminated || p.isExitingTrain) return;

    // Space 홀드 감지: 착석/기립 탭 처리가 아니었고 입석 중 Space를 170ms 이상 누르고 있으면 손잡이 잡기
    if (this.keys['Space'] && !this.spaceHandledTap && !p.seatSlot && !p.isExhausted && p.stunTimer <= 0) {
      if (performance.now() - this.spaceDownTime > 150) {
        p.isHoldingStrap = true;
      }
    } else {
      p.isHoldingStrap = false;
    }

    // 착석 중이거나 손잡이를 잡고 있으면 이동 불가
    if (p.seatSlot || p.isHoldingStrap) return;

    let moveX = 0;
    let moveZ = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) moveZ -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) moveZ += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) moveX -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) moveX += 1;

    if (moveX !== 0 || moveZ !== 0) {
      const len = Math.hypot(moveX, moveZ);
      moveX /= len;
      moveZ /= len;

      let speed = p.trait.speed;
      if (p.isExhausted) speed *= 0.32; // 탈진 시 기어가기만 가능
      if (p.stunTimer > 0) speed *= 0.45;
      if (p.charmSlowTimer > 0) speed *= 0.35;

      // 만취한 직장인은 이동 시 약간 비틀거림 부여
      if (p.trait.id === TRAIT_TYPES.DRUNK) {
        moveX += Math.sin(p.animTime * 5.2) * 0.28;
      }

      const accel = 18.0;
      p.velocity.x = THREE.MathUtils.lerp(p.velocity.x, moveX * speed, dt * accel);
      p.velocity.z = THREE.MathUtils.lerp(p.velocity.z, moveZ * speed, dt * accel);
      p.facingAngle = Math.atan2(moveX, moveZ);
    }
  }

  _updatePhysicsAndCollisions(dt) {
    const activeStanding = this.passengers.filter(
      (p) => !p.isEliminated && !p.seatSlot && !p.isExitingTrain
    );

    // 1. 속도 적분 & 마찰 감쇠
    for (const p of activeStanding) {
      if (p.isHoldingStrap) {
        p.velocity.multiplyScalar(Math.pow(0.001, dt));
      } else {
        p.position.x += p.velocity.x * dt;
        p.position.z += p.velocity.z * dt;
        // 바닥 마찰 (급브레이크 슬라이딩 손맛을 살리도록 적당한 감쇠)
        const damping = Math.exp(-5.5 * dt);
        p.velocity.x *= damping;
        p.velocity.z *= damping;
      }
    }

    // 2. 원형 충돌 기반 질량 비례 밀치기 (박스아웃 손맛!)
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < activeStanding.length; i++) {
        for (let j = i + 1; j < activeStanding.length; j++) {
          const a = activeStanding[i];
          const b = activeStanding[j];

          const dx = b.position.x - a.position.x;
          const dz = b.position.z - a.position.z;
          const dist = Math.hypot(dx, dz);
          const minDist = a.collisionRadius + b.collisionRadius;

          if (dist < minDist) {
            const nx = dist > 0.001 ? dx / dist : 1;
            const nz = dist > 0.001 ? dz / dist : 0;
            const overlap = minDist - dist;

            // 손잡이를 잡은 승객은 버티는 힘이 강해 잘 안 밀림
            const massA = a.trait.mass * (a.isHoldingStrap ? 3.5 : 1.0);
            const massB = b.trait.mass * (b.isHoldingStrap ? 3.5 : 1.0);
            const totalMass = massA + massB;

            const ratioA = massB / totalMass;
            const ratioB = massA / totalMass;

            a.position.x -= nx * overlap * ratioA;
            a.position.z -= nz * overlap * ratioA;
            b.position.x += nx * overlap * ratioB;
            b.position.z += nz * overlap * ratioB;

            // 탄성/질량 밀치기 속도 전달 (박스아웃 타격감)
            const relVx = a.velocity.x - b.velocity.x;
            const relVz = a.velocity.z - b.velocity.z;
            const approachSpeed = relVx * nx + relVz * nz;

            if (approachSpeed > 0) {
              const pushImpulse = approachSpeed * 0.85 + 1.1;
              if (!a.isHoldingStrap) {
                a.velocity.x -= nx * pushImpulse * ratioA;
                a.velocity.z -= nz * pushImpulse * ratioA;
              }
              if (!b.isHoldingStrap) {
                b.velocity.x += nx * pushImpulse * ratioB;
                b.velocity.z += nz * pushImpulse * ratioB;
              }
            }
          }
        }
      }
    }

    // 3. 객차 내부 벽/좌석 라인 경계 클램핑
    const b = this.subwayCar.bounds;
    for (const p of activeStanding) {
      const r = p.collisionRadius * 0.8;
      if (p.position.x < b.minX + r) {
        p.position.x = b.minX + r;
        p.velocity.x *= -0.35;
      } else if (p.position.x > b.maxX - r) {
        p.position.x = b.maxX - r;
        p.velocity.x *= -0.35;
      }

      if (p.position.z < b.minZ + r) {
        p.position.z = b.minZ + r;
        p.velocity.z = Math.max(0, p.velocity.z);
      } else if (p.position.z > b.maxZ - r) {
        p.position.z = b.maxZ - r;
        p.velocity.z = Math.min(0, p.velocity.z);
      }
    }
  }

  _refreshUI(dt) {
    const curStation = STATIONS[this.stationIndex];
    const nextStation = STATIONS[(this.stationIndex + 1) % STATIONS.length];
    const remaining = Math.max(0, this.phaseDuration - this.phaseElapsed);

    let stationText = `${curStation} → ${nextStation}`;
    let phaseTag = '주행 중';
    let phaseClass = '';
    let message = `다음 역은 ${nextStation}역입니다. 스마트폰을 넣는 하차 승객 앞을 선점하세요!`;
    let isAlert = false;

    if (this.phase === PHASES.DRIVE && this.tellsTriggered) {
      message = `주의! 누군가 스마트폰을 집어넣고 내릴 준비를 합니다! (20% 페이크 주의)`;
    } else if (this.phase === PHASES.BRAKE) {
      phaseTag = '급정거 경고';
      phaseClass = 'brake';
      message = '급정거 주의! 손잡이(Space 홀드)를 잡으세요!!';
      isAlert = true;
    } else if (this.phase === PHASES.STOP) {
      stationText = `${nextStation}역 정차`;
      phaseTag = '출입문 열림';
      phaseClass = 'stop';
      message = `${nextStation}역 도착! 빈자리에 앉으세요(Space)! 탈진자는 인파에 밀려 하차됩니다!`;
    } else if (this.phase === PHASES.DEPART) {
      stationText = `${nextStation}역 출발`;
      phaseTag = '출입문 닫힘';
      phaseClass = 'depart';
      message = '출입문이 닫힙니다. 생존자를 확인합니다...';
    }

    this.ui.updateLED({
      stationText,
      survivorCount: this.getAliveCompetitors().length,
      availableSeats: this.subwayCar.getAvailableSeatCount(),
      phaseTag,
      phaseClass,
      message,
      isAlert,
      timer: remaining,
    });

    this.ui.updatePlayerHUD(this.player, this.phase === PHASES.BRAKE);
    this.ui.updateCompetitorMarkers(this.passengers);
    this.ui.updateFloatingBubbles(dt);
  }
}
