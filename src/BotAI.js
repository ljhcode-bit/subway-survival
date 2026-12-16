import * as THREE from 'three';
import { TRAIT_TYPES } from './Passenger.js';

export class BotAI {
  constructor(gameManager) {
    this.gm = gameManager;
    this.decisionTimer = 0;
  }

  /**
   * 페이즈 1 시작 시: 착석 중인 일반 승객(및 필요 시 착석자) 중에서
   * 이번 역 하차 예정자(2~3명, 약 75~80% 진성)와 페이크 낚시꾼(1~2명, 약 20~25% 페이크) 선정
   */
  assignStationAlighters(passengers) {
    // 초기화
    for (const p of passengers) {
      p.willAlightReal = false;
      p.willAlightFake = false;
      p.isShowingTell = false;
    }

    // 비경쟁자(일반 착석 승객 NPC) 우선 대상
    const seatedNPCs = passengers.filter((p) => p.seatSlot && !p.isCompetitor && !p.isEliminated);
    const shuffled = [...seatedNPCs].sort(() => Math.random() - 0.5);

    if (shuffled.length === 0) return;

    const realCount = Math.min(shuffled.length, 2 + (Math.random() < 0.45 ? 1 : 0)); // 2~3명 진성 하차
    for (let i = 0; i < realCount; i++) {
      shuffled[i].willAlightReal = true;
    }

    const remain = shuffled.slice(realCount);
    const fakeCount = Math.min(remain.length, Math.random() < 0.65 ? 1 : 2); // 1~2명 낚시 페이크 (약 80:20 비율)
    for (let i = 0; i < fakeCount; i++) {
      remain[i].willAlightFake = true;
    }
  }

  /**
   * 주행 중반(예: 페이즈 1 9초 경과 시점) 하차 전조 모션 시작
   */
  triggerAlightTells(passengers, ui) {
    for (const p of passengers) {
      if (p.seatSlot && (p.willAlightReal || p.willAlightFake) && !p.isShowingTell) {
        p.isShowingTell = true;
        if (Math.random() < 0.75) {
          ui.spawnFloatingText(p, '내릴까..?', 'warn', 1.7);
        }
      }
    }
  }

  /**
   * 페이즈 3 정차 오픈 시: 진성 하차 승객만 일어나서 출입문으로 나가고, 페이크 승객은 다시 폰 꺼냄!
   */
  triggerStopPhaseAlight(passengers, ui) {
    for (const p of passengers) {
      if (!p.seatSlot) continue;

      if (p.willAlightReal) {
        p.willAlightReal = false;
        p.isShowingTell = false;
        p.standUp(0.75, 1.4);
        p.isExitingTrain = true;
        ui.spawnFloatingText(p, '내립니다!', 'normal', 1.4);
      } else if (p.willAlightFake) {
        p.willAlightFake = false;
        p.isShowingTell = false;
        ui.spawnFloatingText(p, '페이크다! 안 내림ㅋ', 'warn', 1.8);
      }
    }
  }

  update(dt, phase, phaseElapsed, subwayCar, passengers) {
    for (const bot of passengers) {
      if (bot.isPlayer || bot.isEliminated) continue;

      // 1. 문밖으로 하차/탈락 배출 중인 승객 이동 처리
      if (bot.isExitingTrain) {
        this._updateExitingMovement(dt, bot, subwayCar);
        continue;
      }

      // 2. 일반 착석 NPC는 가만히 앉아있음 (스트레스 폭발로 일어선 경우 문 쪽으로 이동해 다음 정차 시 하차)
      if (!bot.isCompetitor) {
        if (!bot.seatSlot) {
          // 어르신 헛기침이나 악취로 자리 뺏긴 일반 승객은 통로 가장자리로 비켜섬
          const waitX = bot.position.x < 0 ? -4.8 : 4.8;
          this._steerTowards(bot, waitX, 1.3, dt, 0.75);
        }
        continue;
      }

      // 3. 서바이벌 경쟁자 AI 봇 (5명) 의사결정
      this._updateCompetitorBot(dt, bot, phase, phaseElapsed, subwayCar, passengers);
    }
  }

  _updateExitingMovement(dt, bot, subwayCar) {
    // 가장 가까운 출입문으로 이동 후 문 통과 시 제거
    let nearestDoor = subwayCar.doorPositions[0];
    let minDist = Infinity;
    for (const dPos of subwayCar.doorPositions) {
      const dist = bot.position.distanceTo(dPos);
      if (dist < minDist) {
        minDist = dist;
        nearestDoor = dPos;
      }
    }

    const speedMult = bot.isExhausted ? 0.55 : 1.05;
    this._steerTowards(bot, nearestDoor.x, nearestDoor.z - 0.35, dt, speedMult, true);

    if (minDist < 0.75 || bot.position.z < -2.1) {
      bot.isEliminated = true;
      bot.mesh.visible = false;
    }
  }

  _updateCompetitorBot(dt, bot, phase, phaseElapsed, subwayCar, passengers) {
    // 탈진 상태면 빈자리를 향해 느리게 기어가기만 함
    if (bot.isExhausted) {
      const freeSlot = this._findBestSeatForBot(bot, subwayCar, true);
      if (freeSlot) {
        this._steerTowards(bot, freeSlot.standFrontPos.x, freeSlot.standFrontPos.z, dt, 0.32);
      }
      return;
    }

    // [착석 중인 경쟁자 AI 봇]
    if (bot.seatSlot) {
      bot.isHoldingStrap = false;

      // 다리 저림이 84 이상이거나 스트레스가 85 이상이면 쥐나기/멘붕 전에 스스로 일어섬!
      if (bot.numbness > 85 || bot.stress > 86) {
        bot.standUp(0.75, 1.6);
        this.gm.ui.spawnFloatingText(bot, '잠깐 일어나자..', 'normal', 1.2);
        return;
      }

      // 착석 중 전용 E 스킬 사용 AI (평범한 직장인: 내릴 척 페이크 / 만취객: 트림 독가스)
      if (bot.skillCooldownTimer <= 0 && Math.random() < dt * 0.35) {
        if (bot.trait.id === TRAIT_TYPES.OFFICE && phase === 'DRIVE' && phaseElapsed > 8) {
          this.gm.useCharacterSkill(bot);
        } else if (bot.trait.id === TRAIT_TYPES.DRUNK) {
          const hasNeighbor =
            (bot.seatSlot.leftSlot && bot.seatSlot.leftSlot.occupant) ||
            (bot.seatSlot.rightSlot && bot.seatSlot.rightSlot.occupant);
          if (hasNeighbor) this.gm.useCharacterSkill(bot);
        }
      }
      return;
    }

    // [입석 중인 경쟁자 AI 봇]
    // 급브레이크 페이즈(BRAKE): 빈자리가 바로 코앞(0.85m)에 있는 게 아니면 약 70% 확률로 손잡이를 잡아 관성을 버팀
    const immediateEmptySeat = this._findBestSeatForBot(bot, subwayCar, true);
    const distToEmpty = immediateEmptySeat
      ? bot.position.distanceTo(immediateEmptySeat.standFrontPos)
      : Infinity;

    if (phase === 'BRAKE' && distToEmpty > 1.15) {
      // 봇마다 반사신경 차이로 일부는 손잡이 잡고 일부는 못 잡아서 날아감!
      const holdChance = (bot.id.charCodeAt(0) % 10) < 7;
      if (holdChance && bot.stunTimer <= 0) {
        bot.isHoldingStrap = true;
        return;
      }
    }
    bot.isHoldingStrap = false;

    if (bot.stunTimer > 0) return;

    // 1순위 타겟: 현재 즉시 비어있는(available) 좌석 중 가장 점수 높은 좌석으로 돌진!
    if (immediateEmptySeat) {
      this._steerTowards(bot, immediateEmptySeat.standFrontPos.x, immediateEmptySeat.standFrontPos.z, dt, 1.0);

      // 좌석 반경 0.88m 이내 도착 시 즉시 착석 시도
      if (bot.position.distanceTo(immediateEmptySeat.position) < 0.92) {
        if (bot.sitOnSeat(immediateEmptySeat)) {
          this.gm.onPassengerSeated(bot, immediateEmptySeat);
          return;
        }
      }

      // 자리 쟁탈전 중 경쟁자가 옆에 붙어있으면 스킬 사용 (헬창 박스아웃 / 아이돌 심쿵 윙크)
      if (bot.skillCooldownTimer <= 0 && distToEmpty < 1.8) {
        const nearbyRival = passengers.find(
          (other) =>
            other !== bot &&
            !other.isEliminated &&
            !other.seatSlot &&
            other.position.distanceTo(bot.position) < 1.25
        );
        if (
          nearbyRival &&
          (bot.trait.id === TRAIT_TYPES.GYMBRO ||
            bot.trait.id === TRAIT_TYPES.IDOL ||
            bot.trait.id === TRAIT_TYPES.DRUNK)
        ) {
          this.gm.useCharacterSkill(bot);
        }
      }
      return;
    }

    // 2순위 타겟: 빈자리가 없을 때 눈치 보기!
    // ① 선남선녀 아이돌이 앉아있는 옆자리가 하차 전조를 보이거나, 아이돌 옆 앞에서 대기 (아이돌 심쿵 버프 최우선 선호!)
    // ② 하차 전조 모션(isShowingTell 또는 직장인의 가짜 하차 유인 fakeBaitTimer > 0) 중인 승객 바로 앞 명당 선점!
    // ③ 등산복 어르신 봇이라면 착석 승객 앞으로 다가가 `[E 스킬 - 에헴! 헛기침]`으로 양보 강요!
    const targetSlot = this._findBestAnticipationSlot(bot, subwayCar);
    if (targetSlot) {
      const targetX = targetSlot.standFrontPos.x;
      const targetZ = targetSlot.standFrontPos.z + 0.12;
      this._steerTowards(bot, targetX, targetZ, dt, 0.92);

      // 등산복 어르신 봇의 헛기침 스킬 사용
      if (
        bot.trait.id === TRAIT_TYPES.ELDER &&
        bot.skillCooldownTimer <= 0 &&
        targetSlot.occupant &&
        targetSlot.occupant.trait.id !== TRAIT_TYPES.ELDER &&
        bot.position.distanceTo(targetSlot.standFrontPos) < 0.95
      ) {
        this.gm.useCharacterSkill(bot);
      }
    }
  }

  _findBestSeatForBot(bot, subwayCar, onlyAvailable = true) {
    let bestSlot = null;
    let bestScore = -Infinity;

    for (const slot of subwayCar.seatSlots) {
      if (slot.isBlocked) continue;
      if (onlyAvailable && !bot.canFitInSeat(slot)) continue;

      let score = 0;
      const dist = bot.position.distanceTo(slot.standFrontPos);
      score -= dist * 2.2;

      // 옆자리 승객 특성 체크: 선남선녀 아이돌 옆자리는 최우선 타겟(+18점!), 만취객/초거구 옆은 기피
      const neighbors = [
        slot.leftSlot ? slot.leftSlot.occupant : null,
        slot.rightSlot ? slot.rightSlot.occupant : null,
      ].filter(Boolean);

      for (const n of neighbors) {
        if (n.trait.id === TRAIT_TYPES.IDOL) score += 18.0; // 아이돌 심쿵 버프 노리고 몰려듦!
        if (n.trait.id === TRAIT_TYPES.DRUNK) score -= 6.5;
        if (n.trait.id === TRAIT_TYPES.GYMBRO) score -= 4.5;
      }

      // 젊은 봇은 체력이 급한 게 아니면 노약자석 약간 기피, 어르신은 노약자석 선호
      if (slot.isPriority) {
        if (bot.trait.id === TRAIT_TYPES.ELDER) score += 8.0;
        else if (bot.stamina > 42) score -= 5.0;
      }

      if (score > bestScore) {
        bestScore = score;
        bestSlot = slot;
      }
    }

    return bestSlot;
  }

  _findBestAnticipationSlot(bot, subwayCar) {
    let bestSlot = null;
    let bestScore = -Infinity;

    for (const slot of subwayCar.seatSlots) {
      if (slot.isBlocked || !slot.occupant) continue;
      const occ = slot.occupant;

      let score = -bot.position.distanceTo(slot.standFrontPos) * 1.1;

      // 하차 전조 모션 또는 직장인의 '내릴 척 페이크' 유인에 봇들이 낚여서 앞으로 몰려듦!
      if (occ.isShowingTell || occ.fakeBaitTimer > 0) {
        score += 22.0;
      }

      // 아이돌 옆자리면 아직 안 일어났어도 미리 앞에서 알짱거림!
      const neighbors = [
        slot.leftSlot ? slot.leftSlot.occupant : null,
        slot.rightSlot ? slot.rightSlot.occupant : null,
      ].filter(Boolean);
      if (neighbors.some((n) => n.trait.id === TRAIT_TYPES.IDOL)) {
        score += 14.0;
      }

      // 등산복 어르신 봇은 노약자석에 앉아있는 젊은 승객이나 일반 승객 앞을 노림
      if (bot.trait.id === TRAIT_TYPES.ELDER && occ.trait.id !== TRAIT_TYPES.ELDER) {
        score += slot.isPriority ? 18.0 : 9.0;
      }

      // 고유 분산을 위해 봇 ID 해시 약간의 오프셋 부여
      score += ((bot.id.charCodeAt(0) + slot.index * 7) % 5) * 0.6;

      if (score > bestScore) {
        bestScore = score;
        bestSlot = slot;
      }
    }

    return bestSlot;
  }

  _steerTowards(bot, targetX, targetZ, dt, speedRatio = 1.0, ignoreBounds = false) {
    const dx = targetX - bot.position.x;
    const dz = targetZ - bot.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.08) return;

    const nx = dx / dist;
    const nz = dz / dist;

    let moveSpeed = bot.trait.speed * speedRatio;
    if (bot.charmSlowTimer > 0) moveSpeed *= 0.35; // 아이돌 심쿵 윙크 감속

    const accel = 16.0;
    bot.velocity.x = THREE.MathUtils.lerp(bot.velocity.x, nx * moveSpeed, dt * accel);
    bot.velocity.z = THREE.MathUtils.lerp(bot.velocity.z, nz * moveSpeed, dt * accel);
    bot.facingAngle = Math.atan2(nx, nz);

    if (ignoreBounds) {
      bot.position.x += bot.velocity.x * dt;
      bot.position.z += bot.velocity.z * dt;
    }
  }
}
