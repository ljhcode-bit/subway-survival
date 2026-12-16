import * as THREE from 'three';

export class SeatSlot {
  constructor(index, x, z, isPriority) {
    this.index = index;
    this.position = new THREE.Vector3(x, 0.46, z);
    this.standFrontPos = new THREE.Vector3(x, 0, z + 0.72);
    this.isPriority = isPriority; // 양끝 각 2석 (0,1, 8,9)
    this.occupant = null;
    this.isBlocked = false; // 자기장 수리중 X 봉쇄 여부
    this.leftSlot = null;
    this.rightSlot = null;
    this.seatMesh = null;
    this.barricadeGroup = null;
    this.highlightMesh = null;
  }

  get available() {
    return !this.isBlocked && this.occupant === null;
  }
}

export class SubwayCar {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.carWidth = 13.6;
    this.carDepth = 4.6;
    this.wallHeight = 2.85;

    // 이동 경계 (객차 내부 통로)
    this.bounds = {
      minX: -6.1,
      maxX: 6.1,
      minZ: -1.18, // 좌석 앞쪽 경계
      maxZ: 1.95,  // 앞쪽 투명 절개선 경계
    };

    // 출입문 위치 (뒷벽 좌/우측에 2개의 양문형 슬라이딩 도어 배치하거나 양 측면 + 뒷벽 도어 배치)
    // 쿼터뷰에서 문이 열리고 승객이 승하차하는 모습이 잘 보이도록 좌/우 측면 도어 + 뒷벽 중앙/측면 출입문 구성:
    // 뒷벽에는 10개 좌석이 배치되므로, 좌석 양옆(좌측 끝 / 우측 끝) 뒷벽~측면 코너와 앞쪽 점선 플랫폼 게이트 대신
    // 뒷벽 좌석 양옆에 큰 슬라이딩 출입문 2개(-5.55, +5.55)를 두면 10석과 겹치지 않고 직관적으로 승하차 연출 가능!
    this.doorPositions = [
      new THREE.Vector3(-5.55, 0, -2.25),
      new THREE.Vector3(5.55, 0, -2.25),
    ];

    this.doors = [];
    this.seatSlots = [];
    this.tunnelLights = [];
    this.handStraps = [];

    this.doorOpenRatio = 0; // 0: 닫힘, 1: 열림
    this.targetDoorOpen = 0;
    this.trainSpeed = 18; // 터널 스크롤 속도
    this.swayTime = 0;

    this._buildFloorAndWalls();
    this._buildDoors();
    this._buildSeats();
    this._buildHandrailsAndStraps();
    this._buildTunnelBackdrop();
  }

  _buildFloorAndWalls() {
    // 바닥 메쉬
    const floorGeo = new THREE.BoxGeometry(this.carWidth, 0.2, this.carDepth);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x3b4252,
      roughness: 0.75,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.1, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // 바닥 중앙 안전 미끄럼방지 라인 및 노약자석 바닥 마킹
    const stripGeo = new THREE.PlaneGeometry(this.carWidth - 0.8, 0.14);
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const strip = new THREE.Mesh(stripGeo, stripMat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.005, 0.45);
    this.group.add(strip);

    // 뒷벽 (창문과 문 구멍을 제외한 프레임 구조)
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.5,
      metalness: 0.15,
    });
    const darkFrameMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.5,
    });

    // 뒷벽 하단 패널 (좌석 뒤쪽 허리 높이 벽: 중앙 9.2m 구간)
    const lowerBackWall = new THREE.Mesh(new THREE.BoxGeometry(9.3, 1.25, 0.18), wallMat);
    lowerBackWall.position.set(0, 0.625, -this.carDepth / 2);
    lowerBackWall.receiveShadow = true;
    lowerBackWall.castShadow = true;
    this.group.add(lowerBackWall);

    // 뒷벽 상단 헤더 패널
    const upperBackWall = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth, 0.55, 0.2), wallMat);
    upperBackWall.position.set(0, this.wallHeight - 0.275, -this.carDepth / 2);
    this.group.add(upperBackWall);

    // 창문 기둥들 & 유리창
    const pillarPositions = [-4.6, -1.55, 1.55, 4.6, -6.5, 6.5];
    pillarPositions.forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, this.wallHeight, 0.2), wallMat);
      pillar.position.set(px, this.wallHeight / 2, -this.carDepth / 2);
      this.group.add(pillar);
    });

    // 유리창 (반투명)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.18,
      roughness: 0.1,
    });
    [-3.07, 0, 3.07].forEach((wx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.12, 0.22), darkFrameMat);
      frame.position.set(wx, 1.8, -this.carDepth / 2);
      // 창문 안쪽 구멍 느낌 대신 유리 패널 배치
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 0.98), glassMat);
      glass.position.set(wx, 1.8, -this.carDepth / 2 + 0.12);
      this.group.add(glass);

      const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.22), darkFrameMat);
      topBar.position.set(wx, 2.32, -this.carDepth / 2);
      const botBar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 0.22), darkFrameMat);
      botBar.position.set(wx, 1.26, -this.carDepth / 2);
      this.group.add(topBar, botBar);
    });

    // 좌/우 끝 측면 벽 (절개형 느낌을 위해 뒤쪽 절반은 높고 앞쪽은 낮게 커팅)
    [-this.carWidth / 2, this.carWidth / 2].forEach((sx) => {
      const sideBack = new THREE.Mesh(new THREE.BoxGeometry(0.2, this.wallHeight, this.carDepth * 0.55), wallMat);
      sideBack.position.set(sx, this.wallHeight / 2, -this.carDepth * 0.225);
      sideBack.castShadow = true;
      this.group.add(sideBack);

      const sideFrontLow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, this.carDepth * 0.45), wallMat);
      sideFrontLow.position.set(sx, 0.325, this.carDepth * 0.275);
      this.group.add(sideFrontLow);
    });

    // 앞쪽 절개선 바닥 림(Cutaway 테두리 표시)
    const frontRim = new THREE.Mesh(
      new THREE.BoxGeometry(this.carWidth + 0.2, 0.22, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1f2937 })
    );
    frontRim.position.set(0, 0.0, this.carDepth / 2);
    this.group.add(frontRim);
  }

  _buildDoors() {
    const doorMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      metalness: 0.45,
      roughness: 0.35,
    });
    const doorWindowMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
    });

    this.doorPositions.forEach((pos) => {
      const doorPair = new THREE.Group();
      doorPair.position.set(pos.x, 0, -this.carDepth / 2 + 0.04);

      const leftLeaf = new THREE.Group();
      const leftPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.28, 0.1), doorMat);
      leftPanel.position.set(-0.39, 1.14, 0);
      const leftWin = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.85), doorWindowMat);
      leftWin.position.set(-0.39, 1.52, 0.06);
      leftLeaf.add(leftPanel, leftWin);

      const rightLeaf = new THREE.Group();
      const rightPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.28, 0.1), doorMat);
      rightPanel.position.set(0.39, 1.14, 0);
      const rightWin = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.85), doorWindowMat);
      rightWin.position.set(0.39, 1.52, 0.06);
      rightLeaf.add(rightPanel, rightWin);

      // 바닥 출입문 유도선
      const threshold = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 0.35),
        new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45 })
      );
      threshold.rotation.x = -Math.PI / 2;
      threshold.position.set(0, 0.008, 0.32);

      doorPair.add(leftLeaf, rightLeaf, threshold);
      this.group.add(doorPair);

      this.doors.push({ leftLeaf, rightLeaf, threshold });
    });
  }

  _buildSeats() {
    // 중앙 9.0m 구간(-4.05 ~ +4.05)에 10개 좌석 슬롯 배치 (간격 0.88m)
    // 인덱스 0,1 및 8,9는 핑크/노랑 '노약자·배려석', 중앙 2~7(6석)은 파란색 '일반석'
    const totalSeats = 10;
    const spacing = 0.88;
    const startX = -((totalSeats - 1) * spacing) / 2; // -3.96
    const seatZ = -1.78;

    // 좌석 하단 스테인리스 받침대
    const baseBench = new THREE.Mesh(
      new THREE.BoxGeometry(totalSeats * spacing + 0.25, 0.36, 0.65),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6, roughness: 0.3 })
    );
    baseBench.position.set(0, 0.18, seatZ);
    baseBench.receiveShadow = true;
    this.group.add(baseBench);

    for (let i = 0; i < totalSeats; i++) {
      const x = startX + i * spacing;
      const isPriority = i < 2 || i >= 8;
      const slot = new SeatSlot(i, x, seatZ, isPriority);

      const seatGroup = new THREE.Group();
      seatGroup.position.set(x, 0, seatZ);

      // 노약자·배려석: 0,9번은 노랑(교통약자), 1,8번은 핫핑크(임산부/배려석)으로 알록달록 구분
      let cushionColor = 0x2563eb; // 일반석 파란색
      if (isPriority) {
        cushionColor = i === 1 || i === 8 ? 0xec4899 : 0xeab308;
      }

      const seatMat = new THREE.MeshStandardMaterial({
        color: cushionColor,
        roughness: 0.45,
      });

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.62), seatMat);
      cushion.position.set(0, 0.41, 0.02);
      cushion.castShadow = true;
      cushion.receiveShadow = true;

      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.56, 0.12), seatMat);
      backrest.position.set(0, 0.73, -0.26);
      backrest.rotation.x = -0.08;
      backrest.castShadow = true;

      seatGroup.add(cushion, backrest);

      // 노약자·배려석 뒷벽 안내 스티커
      if (isPriority) {
        const signMat = new THREE.MeshBasicMaterial({
          color: i === 1 || i === 8 ? 0xf472b6 : 0xfacc15,
        });
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.22), signMat);
        sign.position.set(0, 1.12, -0.41);
        seatGroup.add(sign);
      }

      // 빈 좌석 하이라이트 바닥 링
      const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: isPriority ? 0xfbbf24 : 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      });
      const highlight = new THREE.Mesh(ringGeo, ringMat);
      highlight.rotation.x = -Math.PI / 2;
      highlight.position.set(0, 0.015, 0.65);
      seatGroup.add(highlight);
      slot.highlightMesh = highlight;

      // 자기장 기믹: '수리 중 X' 노란/검정 바리케이드 테이프 메쉬 (초기 숨김)
      const barricade = new THREE.Group();
      const tapeMatYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
      const tapeMatRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3 });

      const cross1 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.11, 0.08), tapeMatYellow);
      cross1.position.set(0, 0.65, 0.12);
      cross1.rotation.z = 0.58;

      const cross2 = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.11, 0.08), tapeMatRed);
      cross2.position.set(0, 0.65, 0.16);
      cross2.rotation.z = -0.58;

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.45, 12), tapeMatRed);
      cone.position.set(0, 0.68, 0.05);

      barricade.add(cross1, cross2, cone);
      barricade.visible = false;
      seatGroup.add(barricade);

      slot.seatMesh = cushion;
      slot.barricadeGroup = barricade;

      this.group.add(seatGroup);
      this.seatSlots.push(slot);
    }

    // 좌석 양끝 스테인리스 칸막이 파이프
    [-4.46, 4.46].forEach((px) => {
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.35, 0.68),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 })
      );
      divider.position.set(px, 0.675, seatZ);
      this.group.add(divider);
    });

    // 인접 슬롯 연결
    for (let i = 0; i < totalSeats; i++) {
      if (i > 0) this.seatSlots[i].leftSlot = this.seatSlots[i - 1];
      if (i < totalSeats - 1) this.seatSlots[i].rightSlot = this.seatSlots[i + 1];
    }
  }

  _buildHandrailsAndStraps() {
    // 천장은 제거하되, 입석 승객 머리 위에 얇은 수평 손잡이 봉(Handrail)과 손잡이 링(Hand straps)을 배치해 시야를 가리지 않으면서 지옥철 디테일 완성
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      metalness: 0.8,
      roughness: 0.2,
    });
    const strapMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.5,
    });

    const barY = 2.28;
    const barZ = -0.35;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 10.6, 10), metalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barY, barZ);
    this.group.add(bar);

    // 기둥 폴대 2개 (시야 방해 최소화)
    [-2.65, 2.65].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, barY, 12), metalMat);
      pole.position.set(px, barY / 2, barZ);
      this.group.add(pole);
    });

    // 손잡이 고리 12개
    for (let i = -5; i <= 5; i++) {
      const strapGroup = new THREE.Group();
      strapGroup.position.set(i * 0.92, barY, barZ);

      const cord = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.02), metalMat);
      cord.position.set(0, -0.12, 0);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.022, 8, 16), strapMat);
      ring.position.set(0, -0.28, 0);

      strapGroup.add(cord, ring);
      this.group.add(strapGroup);
      this.handStraps.push(strapGroup);
    }
  }

  _buildTunnelBackdrop() {
    // 창밖 터널 배경 및 빠르게 스크롤되는 네온 터널 불빛
    const tunnelWall = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 8),
      new THREE.MeshBasicMaterial({ color: 0x05070b })
    );
    tunnelWall.position.set(0, 2.0, -4.5);
    this.scene.add(tunnelWall);

    const lightColors = [0x38bdf8, 0xfbbf24, 0x34d399, 0xf472b6];
    for (let i = 0; i < 16; i++) {
      const isStationLight = i % 4 === 0;
      const geo = new THREE.BoxGeometry(isStationLight ? 2.2 : 1.1, 0.14, 0.1);
      const mat = new THREE.MeshBasicMaterial({
        color: lightColors[i % lightColors.length],
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(-16 + i * 2.3, 1.5 + (i % 3) * 0.42, -3.4);
      this.scene.add(mesh);
      this.tunnelLights.push(mesh);
    }
  }

  setDoorsOpen(isOpen) {
    this.targetDoorOpen = isOpen ? 1 : 0;
  }

  blockRandomSeats(count = 1) {
    // 아직 봉쇄되지 않은 좌석 중 랜덤하게 '수리 중 X' 바리케이드 설치 (만약 누군가 앉아있으면 튕겨냄)
    const candidates = this.seatSlots.filter((s) => !s.isBlocked);
    if (candidates.length <= 1) return []; // 최소 1석은 남김

    const blockedSlots = [];
    for (let k = 0; k < count; k++) {
      const pool = this.seatSlots.filter((s) => !s.isBlocked);
      if (pool.length <= 1) break;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      chosen.isBlocked = true;
      chosen.barricadeGroup.visible = true;
      chosen.seatMesh.material.color.setHex(0x475569);
      blockedSlots.push(chosen);
    }
    return blockedSlots;
  }

  resetSeats() {
    this.seatSlots.forEach((slot, i) => {
      slot.isBlocked = false;
      slot.occupant = null;
      slot.barricadeGroup.visible = false;
      let cushionColor = 0x2563eb;
      if (slot.isPriority) {
        cushionColor = i === 1 || i === 8 ? 0xec4899 : 0xeab308;
      }
      slot.seatMesh.material.color.setHex(cushionColor);
    });
  }

  getAvailableSeatCount() {
    return this.seatSlots.filter((s) => !s.isBlocked).length;
  }

  update(dt, impulseX = 0) {
    this.swayTime += dt;

    // 출입문 슬라이딩 보간
    this.doorOpenRatio = THREE.MathUtils.lerp(this.doorOpenRatio, this.targetDoorOpen, dt * 6.0);
    const slideOffset = this.doorOpenRatio * 0.72;
    this.doors.forEach((d) => {
      d.leftLeaf.position.x = -slideOffset;
      d.rightLeaf.position.x = slideOffset;
      d.threshold.material.opacity = 0.2 + this.doorOpenRatio * 0.55;
    });

    // 창밖 터널 불빛 스크롤
    for (const light of this.tunnelLights) {
      light.position.x -= this.trainSpeed * dt;
      if (light.position.x < -18) {
        light.position.x += 36;
      }
    }

    // 열차 진동 & 손잡이 흔들림 연출
    const strapAngle =
      Math.sin(this.swayTime * 4.5) * 0.06 * (this.trainSpeed / 18) -
      THREE.MathUtils.clamp(impulseX * 0.08, -0.65, 0.65);

    for (const strap of this.handStraps) {
      strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, strapAngle, dt * 10);
    }

    // 빈 좌석 바닥 링 점멸 표시
    const pulse = 0.45 + Math.sin(this.swayTime * 6) * 0.25;
    for (const slot of this.seatSlots) {
      slot.highlightMesh.visible = slot.available;
      if (slot.available) {
        slot.highlightMesh.material.opacity = pulse;
      }
    }
  }
}
