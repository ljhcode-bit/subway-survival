import * as THREE from 'three';
import { makeFloorTexture, makeHeaderBannerTexture } from './ProceduralTextures.js';

export class SeatSlot {
  constructor(index, x, z, isPriority) {
    this.index = index;
    this.position = new THREE.Vector3(x, 0.46, z);
    this.standFrontPos = new THREE.Vector3(x, 0, z + 0.72);
    this.isPriority = isPriority;
    this.occupant = null;
    this.isBlocked = false;
    this.leftSlot = null;
    this.rightSlot = null;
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
    this.carDepth = 4.5;
    this.wallHeight = 2.95;
    this.bounds = { minX: -6.05, maxX: 6.05, minZ: -1.16, maxZ: 1.9 };
    this.doorPositions = [new THREE.Vector3(-5.55, 0, -2.2), new THREE.Vector3(5.55, 0, -2.2)];
    this.doors = [];
    this.seatSlots = [];
    this.handStraps = [];
    this.doorOpenRatio = 0;
    this.targetDoorOpen = 0;
    this.trainSpeed = 18;
    this.swayTime = 0;
    this._buildStructure();
    this._buildDoors();
    this._buildSeats();
    this._buildPolesAndStraps();
  }

  _buildStructure() {
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(this.carWidth, 0.22, this.carDepth),
      new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.62, metalness: 0.15 })
    );
    floor.position.set(0, -0.11, 0);
    floor.receiveShadow = true;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.18 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
    const backZ = -this.carDepth / 2;

    const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(9.35, 1.08, 0.18), wallMat);
    lowerWall.position.set(0, 0.54, backZ);
    lowerWall.receiveShadow = true;
    const upperWall = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth, 0.56, 0.22), wallMat);
    upperWall.position.set(0, this.wallHeight - 0.28, backZ);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(9.1, 0.46), new THREE.MeshBasicMaterial({ map: makeHeaderBannerTexture() }));
    banner.position.set(0, this.wallHeight - 0.29, backZ + 0.12);
    this.group.add(floor, lowerWall, upperWall, banner);

    const pillarGeo = new THREE.BoxGeometry(0.28, this.wallHeight, 0.22);
    [-6.55, -4.62, -1.54, 1.54, 4.62, 6.55].forEach((px) => {
      const p = new THREE.Mesh(pillarGeo, wallMat);
      p.position.set(px, this.wallHeight / 2, backZ);
      p.castShadow = true;
      this.group.add(p);
    });

    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.13, roughness: 0.08, side: THREE.DoubleSide });
    const winFrameGeo = new THREE.BoxGeometry(2.86, 0.07, 0.24);
    [-3.08, 0, 3.08].forEach((wx) => {
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.82, 1.28), glassMat);
      glass.position.set(wx, 1.74, backZ + 0.05);
      const [topF, botF] = [new THREE.Mesh(winFrameGeo, darkMetal), new THREE.Mesh(winFrameGeo, darkMetal)];
      topF.position.set(wx, 2.39, backZ);
      botF.position.set(wx, 1.09, backZ);
      this.group.add(glass, topF, botF);
    });
    [-this.carWidth / 2, this.carWidth / 2].forEach((sx) => {
      const [sBack, sFront] = [new THREE.Mesh(new THREE.BoxGeometry(0.2, this.wallHeight, this.carDepth * 0.48), wallMat), new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, this.carDepth * 0.52), wallMat)];
      sBack.position.set(sx, this.wallHeight / 2, -this.carDepth * 0.26);
      sFront.position.set(sx, 0.275, this.carDepth * 0.24);
      this.group.add(sBack, sFront);
    });
    const frontRim = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.2, 0.22, 0.14), darkMetal);
    frontRim.position.set(0, -0.02, this.carDepth / 2);
    this.group.add(frontRim);
  }

  _buildDoors() {
    const doorMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.65, roughness: 0.25 });
    const winMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.2, side: THREE.DoubleSide });
    const addBox = (g, w, h, d, x, y, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, 0);
      g.add(m);
    };
    this.doorPositions.forEach((pos) => {
      const pair = new THREE.Group();
      pair.position.set(pos.x, 0, -this.carDepth / 2 + 0.04);
      const makeLeaf = (dir) => {
        const leaf = new THREE.Group();
        const cx = dir * 0.39;
        addBox(leaf, 0.76, 1.02, 0.09, cx, 0.51, doorMat);
        addBox(leaf, 0.76, 0.32, 0.09, cx, 2.22, doorMat);
        addBox(leaf, 0.12, 1.05, 0.09, cx - 0.31, 1.54, doorMat);
        addBox(leaf, 0.12, 1.05, 0.09, cx + 0.31, 1.54, doorMat);
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 1.04), winMat);
        gl.position.set(cx, 1.54, 0);
        leaf.add(gl);
        return leaf;
      };
      const leftLeaf = makeLeaf(-1);
      const rightLeaf = makeLeaf(1);
      const threshold = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.32), new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.4 }));
      threshold.rotation.x = -Math.PI / 2;
      threshold.position.set(0, 0.01, 0.3);
      pair.add(leftLeaf, rightLeaf, threshold);
      this.group.add(pair);
      this.doors.push({ leftLeaf, rightLeaf, threshold });
    });
  }

  _buildSeats() {
    const [total, spacing, seatZ] = [10, 0.88, -1.74];
    const startX = -((total - 1) * spacing) / 2;
    const stainlessMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.82, roughness: 0.2 });
    const bench = new THREE.Mesh(new THREE.BoxGeometry(total * spacing + 0.24, 0.34, 0.62), stainlessMat);
    bench.position.set(0, 0.17, seatZ);
    bench.receiveShadow = true;
    this.group.add(bench);

    const [cushionGeo, backGeo, ringGeo] = [new THREE.BoxGeometry(0.78, 0.12, 0.6), new THREE.BoxGeometry(0.78, 0.52, 0.11), new THREE.RingGeometry(0.24, 0.34, 24)];
    const [tY, tR] = [new THREE.MeshStandardMaterial({ color: 0xfacc15 }), new THREE.MeshStandardMaterial({ color: 0xdc2626 })];

    for (let i = 0; i < total; i++) {
      const x = startX + i * spacing;
      const isPriority = i < 2 || i >= 8;
      const slot = new SeatSlot(i, x, seatZ, isPriority);
      const sg = new THREE.Group();
      sg.position.set(x, 0, seatZ);

      slot.defaultColor = isPriority ? (i === 1 || i === 8 ? 0xec4899 : 0xeab308) : 0x1d4ed8;
      const mat = new THREE.MeshStandardMaterial({ color: slot.defaultColor, roughness: 0.38, metalness: 0.08 });
      const cushion = new THREE.Mesh(cushionGeo, mat);
      cushion.position.set(0, 0.4, 0.03);
      cushion.castShadow = cushion.receiveShadow = true;
      const backrest = new THREE.Mesh(backGeo, mat);
      backrest.position.set(0, 0.71, -0.25);
      backrest.rotation.x = -0.08;
      backrest.castShadow = true;

      const highlight = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: isPriority ? 0xfbbf24 : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }));
      highlight.rotation.x = -Math.PI / 2;
      highlight.position.set(0, 0.015, 0.65);

      const barricade = new THREE.Group();
      const [c1, c2, cone] = [new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.08), tY), new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.08), tR), new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 12), tR)];
      c1.position.set(0, 0.64, 0.12); c1.rotation.z = 0.58;
      c2.position.set(0, 0.64, 0.15); c2.rotation.z = -0.58;
      cone.position.set(0, 0.66, 0.05);
      barricade.add(c1, c2, cone);
      barricade.visible = false;

      sg.add(cushion, backrest, highlight, barricade);
      Object.assign(slot, { seatMesh: cushion, highlightMesh: highlight, barricadeGroup: barricade });
      this.group.add(sg);
      this.seatSlots.push(slot);
    }
    [-4.45, 4.45].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 10), stainlessMat);
      pipe.position.set(px, 0.75, seatZ + 0.18);
      this.group.add(pipe);
    });
    for (let i = 0; i < total; i++) {
      if (i > 0) this.seatSlots[i].leftSlot = this.seatSlots[i - 1];
      if (i < total - 1) this.seatSlots[i].rightSlot = this.seatSlots[i + 1];
    }
  }

  _buildPolesAndStraps() {
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.88, roughness: 0.15 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const [barY, barZ] = [2.34, -0.35];
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 10.8, 12), metalMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barY, barZ);
    this.group.add(bar);

    const poles = [-4.45, -2.2, 2.2, 4.45];
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.038, 0.038, barY, 12), metalMat, poles.length);
    const dummy = new THREE.Object3D();
    poles.forEach((px, idx) => {
      dummy.position.set(px, barY / 2, barZ);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);
    });
    this.group.add(poleInst);

    const [cordGeo, ringGeo] = [new THREE.BoxGeometry(0.03, 0.22, 0.02), new THREE.TorusGeometry(0.08, 0.022, 8, 16)];
    for (let i = -5; i <= 5; i++) {
      const [sg, cord, ring] = [new THREE.Group(), new THREE.Mesh(cordGeo, metalMat), new THREE.Mesh(ringGeo, strapMat)];
      sg.position.set(i * 0.9, barY, barZ); cord.position.y = -0.11; ring.position.y = -0.26;
      sg.add(cord, ring); this.group.add(sg); this.handStraps.push(sg);
    }
  }

  setDoorsOpen(isOpen) { this.targetDoorOpen = isOpen ? 1 : 0; }
  getAvailableSeatCount() { return this.seatSlots.filter((s) => !s.isBlocked).length; }

  blockRandomSeats(count = 1) {
    const blocked = [];
    for (let k = 0; k < count; k++) {
      const pool = this.seatSlots.filter((s) => !s.isBlocked);
      if (pool.length <= 1) break;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      chosen.isBlocked = chosen.barricadeGroup.visible = true;
      chosen.seatMesh.material.color.setHex(0x475569);
      blocked.push(chosen);
    }
    return blocked;
  }

  resetSeats() {
    for (const s of this.seatSlots) {
      s.isBlocked = s.barricadeGroup.visible = false;
      s.occupant = null;
      s.seatMesh.material.color.setHex(s.defaultColor);
    }
  }

  update(dt, impulseX = 0) {
    this.swayTime += dt;
    this.doorOpenRatio = THREE.MathUtils.lerp(this.doorOpenRatio, this.targetDoorOpen, dt * 6.5);
    const slide = this.doorOpenRatio * 0.72;
    for (const d of this.doors) { d.leftLeaf.position.x = -slide; d.rightLeaf.position.x = slide; d.threshold.material.opacity = 0.2 + this.doorOpenRatio * 0.55; }
    const angle = Math.sin(this.swayTime * 4.5) * 0.06 * (this.trainSpeed / 18) - THREE.MathUtils.clamp(impulseX * 0.08, -0.65, 0.65);
    for (const strap of this.handStraps) strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, angle, dt * 10);
    const pulse = 0.42 + Math.sin(this.swayTime * 6) * 0.25;
    for (const slot of this.seatSlots) {
      slot.highlightMesh.visible = slot.available;
      if (slot.available) slot.highlightMesh.material.opacity = pulse;
    }
  }
}
