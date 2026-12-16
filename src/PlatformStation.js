import * as THREE from 'three';
import { SeatSlot, makeClayMat } from './SubwayCar.js';

function makeStationSignTexture(stationName) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(0, 46, 512, 36);

  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(256, 64, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(256, 64, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(stationName, 256, 73);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('2호선 LINE 2', 95, 70);
  ctx.fillText('FAST HEAL ZONE', 415, 70);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class PlatformStation {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.benchSlots = [];
    this.sparkles = [];
    this.departingFigures = [];
    this.currentX = 28;
    this.targetX = 28;
    this.isDocked = false;
    this.animTime = 0;

    this._buildPlatform();
    this.group.position.set(28, 0, 0);
    this.group.visible = false;
  }

  _buildPlatform() {
    // Platform floor right outside back doors (Z = -2.55 to -5.4)
    const deckMat = makeClayMat(0xcbd5e1, { roughness: 0.55 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16.5, 0.26, 2.95), deckMat);
    deck.position.set(0, -0.11, -4.02);
    deck.receiveShadow = true;

    const safetyLine = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.02, 0.18), makeClayMat(0xfacc15));
    safetyLine.position.set(0, 0.025, -2.72);

    // Opposite Seongsu 7-Seat High-Density Transfer Train Shell across the island platform (Z = -5.85)!
    this.transferCarGroup = new THREE.Group();
    const trShell = new THREE.Mesh(new THREE.BoxGeometry(13.6, 2.5, 1.3), makeClayMat(0xece8df));
    trShell.position.set(0, 1.25, -6.15);
    const trStripe = new THREE.Mesh(new THREE.BoxGeometry(13.7, 0.22, 1.34), makeClayMat(0x22c55e));
    trStripe.position.set(0, 1.15, -6.15);
    [-4.95, 4.95].forEach((dx) => {
      const portal = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 2.15), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }));
      portal.position.set(dx, 1.1, -5.48);
      this.transferCarGroup.add(portal);
    });
    this.transferCarGroup.add(trShell, trStripe);
    this.transferCarGroup.visible = false;
    this.group.add(this.transferCarGroup);
    const tileWall = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.75, 0.22), makeClayMat(0xe2e8f0));
    tileWall.position.set(0, 1.35, -5.45);
    const greenBand = new THREE.Mesh(new THREE.BoxGeometry(16.55, 0.28, 0.25), makeClayMat(0x22c55e));
    greenBand.position.set(0, 1.82, -5.44);
    this.group.add(deck, safetyLine, tileWall, greenBand);

    this.signMat = new THREE.MeshBasicMaterial({ map: makeStationSignTexture('당산') });
    [-4.95, 0, 4.95].forEach((px, idx) => {
      const pillar = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 2.4, 8, 12), makeClayMat(0xf8fafc));
      pillar.position.set(px, 1.35, -5.18);
      this.group.add(pillar);
      if (idx === 1) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), this.signMat);
        sign.position.set(px, 1.82, -4.98);
        this.group.add(sign);
      }
    });

    // Two Metal/Clay Platform Waiting Benches right outside the two open doors (-4.95 and +4.95)!
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 });
    const healMat = makeClayMat(0x22c55e, { roughness: 0.42 });
    const glowRingGeo = new THREE.RingGeometry(0.32, 0.46, 24);
    const sparkleGeo = new THREE.OctahedronGeometry(0.075, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({ color: 0x86efac });

    let bIdx = 100;
    [-4.95, 4.95].forEach((doorX) => {
      const benchBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 0.52), frameMat);
      benchBase.position.set(doorX, 0.19, -4.38);
      this.group.add(benchBase);

      [-0.48, 0.48].forEach((ox) => {
        const sx = doorX + ox;
        const sz = -4.38;
        const slot = new SeatSlot(bIdx++, sx, sz, 0, false, true);

        const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.34, 8, 12), healMat);
        seat.rotation.z = Math.PI / 2;
        seat.scale.set(1, 0.42, 1.05);
        seat.position.set(sx, 0.31, sz);
        seat.castShadow = true;

        const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 8, 12), healMat);
        back.rotation.z = Math.PI / 2;
        back.scale.set(1, 0.95, 0.35);
        back.position.set(sx, 0.59, sz - 0.22);

        const glow = new THREE.Mesh(
          glowRingGeo,
          new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.set(sx, 0.035, sz + 0.52);

        this.group.add(seat, back, glow);
        slot.highlightMesh = glow;
        this.benchSlots.push(slot);

        for (let s = 0; s < 3; s++) {
          const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
          this.group.add(sp);
          this.sparkles.push({ mesh: sp, cx: sx, cz: sz, phase: s * 2.1 });
        }
      });
    });
  }

  clearDepartingCommuters() {
    for (const fig of this.departingFigures) {
      if (fig.parent) fig.parent.remove(fig);
    }
    this.departingFigures.length = 0;
  }

  /**
   * Keeps alighted commuters standing visibly on the platform beside the benches so when doors close
   * and the train departs, they smoothly recede backward behind the glass doors & windows!
   */
  adoptDepartingCommuter(passenger) {
    if (!passenger || !passenger.visualRoot) return;
    const b = passenger.bones;
    if (b?.hips?.userData?.bindPos) {
      b.hips.position.copy(b.hips.userData.bindPos);
    }
    passenger.state = 'STANDING';
    if (passenger.actions?.Walk) {
      passenger._activateExclusiveClip?.('Walk', 1.0);
    } else {
      passenger._activateExclusiveClip?.('Idle', 1.0);
    }
    if (passenger.mixer) passenger.mixer.update(0.25 + Math.random() * 0.5);
    // Guarantee arms are naturally relaxed at sides (never stuck in horizontal bind T-pose!)
    if (!passenger.actions?.Idle && !passenger.actions?.Walk) {
      if (b?.leftArm?.userData?.bindQuat) b.leftArm.quaternion.copy(b.leftArm.userData.bindQuat).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 1.15));
      if (b?.rightArm?.userData?.bindQuat) b.rightArm.quaternion.copy(b.rightArm.userData.bindQuat).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -1.15));
    }
    passenger._applyPostMixerCalibration?.(false, 0, false, false);
    if (passenger.phoneGroup) passenger.phoneGroup.visible = false;
    if (passenger.bookGroup) passenger.bookGroup.visible = false;

    const fig = passenger.visualRoot;
    if (fig.parent) fig.parent.remove(fig);
    const localX = passenger.position.x - this.currentX + (Math.random() - 0.5) * 0.65;
    const localZ = THREE.MathUtils.clamp(passenger.position.z - 0.35 - Math.random() * 0.45, -4.15, -3.15);
    fig.position.set(localX, 0, localZ);
    fig.rotation.set(0, (Math.random() - 0.5) * 0.7, 0);
    fig.scale.set(1, 1, 1);
    this.group.add(fig);
    this.departingFigures.push(fig);
  }

  arriveAtStation(stationName, isTransfer = false) {
    this.clearDepartingCommuters();
    this.signMat.map.dispose();
    this.signMat.map = makeStationSignTexture(isTransfer ? `${stationName} 환승` : stationName);
    this.signMat.needsUpdate = true;
    this.isTransferMode = isTransfer;
    if (this.transferCarGroup) this.transferCarGroup.visible = isTransfer;
    this.isDocked = true;
    this.group.visible = true;
    this.currentX = 12;
    this.targetX = 0;
  }

  departStation() {
    this.isDocked = false;
    this.targetX = -34;
    for (const s of this.benchSlots) { s.occupant = null; s.occupiedBy = null; }
  }

  reset() {
    this.clearDepartingCommuters();
    this.isDocked = false;
    this.currentX = 26;
    this.targetX = 26;
    this.group.visible = false;
    for (const s of this.benchSlots) { s.occupant = null; s.occupiedBy = null; }
  }

  isInsideDoorCorridor(x) {
    return Math.abs(x - -4.95) < 0.86 || Math.abs(x - 4.95) < 0.86;
  }

  update(dt, trainSpeed = 0) {
    if (!this.group.visible) return;
    this.animTime += dt;
    if (this.isDocked) {
      this.currentX = THREE.MathUtils.lerp(this.currentX, this.targetX, dt * 6.5);
    } else {
      // Smoothly recede behind glass doors & windows aligned with train departure acceleration!
      this.currentX -= Math.max(4.8, trainSpeed * 1.15) * dt;
    }
    this.group.position.x = this.currentX;

    if (!this.isDocked && this.currentX < -32) {
      this.clearDepartingCommuters();
      this.group.visible = false;
      return;
    }

    const pulse = 0.55 + Math.sin(this.animTime * 8) * 0.3;
    for (const slot of this.benchSlots) {
      slot.highlightMesh.visible = this.isDocked && slot.available;
      slot.highlightMesh.material.opacity = pulse;
    }

    for (const sp of this.sparkles) {
      const t = (this.animTime * 1.8 + sp.phase) % 1.0;
      sp.mesh.position.set(
        sp.cx + Math.cos(sp.phase + this.animTime * 3) * 0.34,
        0.45 + t * 0.95,
        sp.cz + Math.sin(sp.phase + this.animTime * 3) * 0.28
      );
      sp.mesh.scale.setScalar(1.0 - t * 0.6);
      sp.mesh.rotation.y += dt * 5;
    }
  }
}
