import * as THREE from 'three';
import { makeFloorTexture, makeHeaderBannerTexture } from './ProceduralTextures.js';
import { clonePropGLB } from './AssetLoader.js';

export function makeClayMat(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.04,
    clearcoat: opts.clearcoat ?? 0.18,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.45,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffffff),
    ...opts,
  });
}

export class SeatSlot {
  constructor(index, x, z, facingYaw, isPriority, isPlatformBench = false) {
    this.index = index;
    this.position = new THREE.Vector3(x, 0.44, z);
    const dirZ = Math.cos(facingYaw);
    this.standFrontPos = new THREE.Vector3(x, 0, z + dirZ * 0.68);
    this.facingYaw = facingYaw;
    this.isPriority = isPriority;
    this.isPlatformBench = isPlatformBench;
    this.occupant = null;
    this.isBlocked = false;
    this.isActiveSlot = true;
    this.leftSlot = null;
    this.rightSlot = null;
  }
  get available() {
    return this.isActiveSlot && !this.isBlocked && this.occupant === null;
  }
}

export class SubwayCar {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.carWidth = 14.4;
    this.carDepth = 4.85;
    this.wallHeight = 3.25;
    this.bounds = { minX: -6.35, maxX: 6.35, minZ: -1.16, maxZ: 1.16 };
    this.doorPositions = [new THREE.Vector3(-5.05, 0, -2.38), new THREE.Vector3(5.05, 0, -2.38)];

    this.doors = [];
    this.seatSlots = [];
    this.handStraps = [];
    this.doorOpenRatio = 0;
    this.targetDoorOpen = 0;
    this.trainSpeed = 18;
    this.swayTime = 0;
    this.propsBuilt = false;

    this._buildInteriorArchitecture();
    this._buildDoors();
  }

  _buildInteriorArchitecture() {
    // Rich Seoul Subway Terrazzo Granite Floor + Stainless Kickboards (NO exterior gravel clutter!)
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(this.carWidth, 0.24, this.carDepth),
      new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.32, metalness: 0.16, envMapIntensity: 0.85 })
    );
    floor.position.set(0, -0.12, 0);
    floor.receiveShadow = true;

    const ivoryPanel = new THREE.MeshStandardMaterial({ color: 0xcfd5dc, roughness: 0.55, metalness: 0.08 });
    const warmMold = new THREE.MeshStandardMaterial({ color: 0xbec6cf, roughness: 0.58, metalness: 0.1 });
    const stainless = new THREE.MeshStandardMaterial({ color: 0x8a929a, metalness: 0.75, roughness: 0.3 });
    const darkFrame = new THREE.MeshStandardMaterial({ color: 0x242c37, roughness: 0.42, metalness: 0.25 });
    const backZ = -this.carDepth / 2;
    const frontZ = this.carDepth / 2;

    // Extended outer wall mask around the car so NO exterior sky/buildings ever leak around the ceiling or sides!
    // Scenery is ONLY visible through the 3 panoramic back windows and the 2 sliding glass doors!
    const maskMat = new THREE.MeshBasicMaterial({ color: 0x161922 });
    const topMask = new THREE.Mesh(new THREE.PlaneGeometry(46, 16), maskMat);
    topMask.position.set(0, this.wallHeight + 7.9, backZ - 0.18);
    const botMask = new THREE.Mesh(new THREE.PlaneGeometry(46, 8), maskMat);
    botMask.position.set(0, -4.0, backZ - 0.18);
    const leftMask = new THREE.Mesh(new THREE.PlaneGeometry(18, 28), maskMat);
    leftMask.position.set(-this.carWidth / 2 - 8.9, 4, backZ - 0.18);
    const rightMask = new THREE.Mesh(new THREE.PlaneGeometry(18, 28), maskMat);
    rightMask.position.set(this.carWidth / 2 + 8.9, 4, backZ - 0.18);
    this.group.add(floor, topMask, botMask, leftMask, rightMask);

    // Molded Back Wall + Stainless Baseboard + Curved Ceiling Cove + 3D Framed Ad Panels!
    const lowerBack = new THREE.Mesh(new THREE.BoxGeometry(8.36, 1.06, 0.22), ivoryPanel);
    lowerBack.position.set(0, 0.53, backZ);
    lowerBack.castShadow = lowerBack.receiveShadow = true;

    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(8.38, 0.16, 0.25), stainless);
    baseboard.position.set(0, 0.08, backZ + 0.02);

    const waistTrim = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 8.32, 8, 12), warmMold);
    waistTrim.rotation.z = Math.PI / 2;
    waistTrim.position.set(0, 1.05, backZ + 0.08);

    // Upper Curved Cove Molding & Framed 3D Ad/Route Boxes
    const upperCove = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, this.carWidth + 0.2, 16, 1, false, 0, Math.PI * 0.55), warmMold);
    upperCove.rotation.z = Math.PI / 2;
    upperCove.position.set(0, this.wallHeight - 0.52, backZ + 0.42);

    const upperBack = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.2, 0.85, 0.24), ivoryPanel);
    upperBack.position.set(0, this.wallHeight - 0.42, backZ);

    const adFrame = new THREE.Mesh(new THREE.BoxGeometry(8.35, 0.56, 0.09), stainless);
    adFrame.position.set(0, this.wallHeight - 0.43, backZ + 0.15);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.18, 0.46), new THREE.MeshBasicMaterial({ map: makeHeaderBannerTexture() }));
    banner.position.set(0, this.wallHeight - 0.43, backZ + 0.205);
    this.group.add(lowerBack, baseboard, waistTrim, upperCove, upperBack, adFrame, banner);

    // Sculpted Rounded Window Pillars (cast warm sunset window-frame shadows across the terrazzo floor!)
    const pillarGeo = new THREE.CapsuleGeometry(0.16, this.wallHeight - 0.2, 8, 14);
    [-7.05, -5.92, -4.16, -1.38, 1.38, 4.16, 5.92, 7.05].forEach((px) => {
      const p = new THREE.Mesh(pillarGeo, ivoryPanel);
      p.position.set(px, this.wallHeight / 2, backZ);
      p.castShadow = p.receiveShadow = true;
      this.group.add(p);
    });

    // 3 Large Rounded Subway Windows with Molded Dark Bezels
    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.11, roughness: 0.06, clearcoat: 0.8, side: THREE.DoubleSide });
    [-2.77, 0, 2.77].forEach((wx) => {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.54, 1.34), glassMat);
      gl.position.set(wx, 1.74, backZ + 0.04);
      const topB = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 2.58, 8, 12), darkFrame);
      topB.rotation.z = Math.PI / 2; topB.position.set(wx, 2.41, backZ + 0.04); topB.castShadow = true;
      const botB = topB.clone(); botB.position.y = 1.07;
      this.group.add(gl, topB, botB);
    });

    // Heavy Interior Side Walls & Low Front Cutaway Sill (frames the close-up interior snugly!)
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, this.wallHeight, this.carDepth), ivoryPanel);
    leftWall.position.set(-this.carWidth / 2, this.wallHeight / 2, 0);
    const rightWall = leftWall.clone();
    rightWall.position.x = this.carWidth / 2;

    const frontSill = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.28, 0.72, 0.22), ivoryPanel);
    frontSill.position.set(0, 0.36, frontZ);
    const frontTrim = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, this.carWidth + 0.1, 8, 12), darkFrame);
    frontTrim.rotation.z = Math.PI / 2;
    frontTrim.position.set(0, 0.73, frontZ);
    this.group.add(leftWall, rightWall, frontSill, frontTrim);
  }

  _buildDoors() {
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x8a929a, metalness: 0.75, roughness: 0.3 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });
    const winMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0x7b848d, metalness: 0.8, roughness: 0.28 });

    this.doorPositions.forEach((pos) => {
      const pair = new THREE.Group();
      pair.position.set(pos.x, 0, -this.carDepth / 2 + 0.05);
      const makeLeaf = (dir) => {
        const leaf = new THREE.Group();
        const cx = dir * 0.4;
        // Hollow window frame so outside scenery/platform is clearly visible through door glass!
        const bot = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.04, 0.09), doorMat); bot.position.set(cx, 0.52, 0);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.36, 0.09), doorMat); top.position.set(cx, 2.24, 0);
        const sL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.09), doorMat); sL.position.set(cx - 0.32, 1.55, 0);
        const sR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.09), doorMat); sR.position.set(cx + 0.32, 1.55, 0);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.04, 0.1), trimMat); bezel.position.set(cx, 1.55, 0);
        // Cut window pane
        bezel.visible = false;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.0), winMat); win.position.set(cx, 1.55, 0.01);
        leaf.add(bot, top, sL, sR, win);
        return leaf;
      };
      const [leftLeaf, rightLeaf] = [makeLeaf(-1), makeLeaf(1)];
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.025, 0.48), plateMat);
      plate.position.set(0, 0.012, 0.34);
      pair.add(leftLeaf, rightLeaf, plate);
      this.group.add(pair);
      this.doors.push({ leftLeaf, rightLeaf });
    });
  }

  initGLBProps() {
    if (this.propsBuilt) return;
    this.propsBuilt = true;
    const stainless = new THREE.MeshStandardMaterial({ color: 0x8a929a, metalness: 0.75, roughness: 0.3 });
    const ringGeo = new THREE.RingGeometry(0.24, 0.33, 26);
    const tY = new THREE.MeshStandardMaterial({ color: 0xdfa32c, roughness: 0.5 });
    const tR = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });

    let idxCounter = 0;
    const createRow = (count, spacing, rowZ, yaw) => {
      const startX = -((count - 1) * spacing) / 2;
      const rowSlots = [];
      for (let i = 0; i < count; i++) {
        const [x, isPriority] = [startX + i * spacing, i === 0 || i === count - 1];
        const slot = new SeatSlot(idxCounter++, x, rowZ, yaw, isPriority);
        const sg = new THREE.Group();
        sg.position.set(x, 0, rowZ);
        sg.rotation.y = yaw;

        // Authentic Seoul Metro Navy Blue (#28527A) & Muted Coral Burgundy Priority Seat (#A64458)!
        slot.defaultColor = isPriority ? 0xa64458 : 0x28527a;
        const benchGLB = clonePropGLB('seat_bench.glb');
        const seatMeshes = [];
        benchGLB.traverse((c) => {
          if (c.isMesh && c.name !== 'Pedestal') {
            c.material = new THREE.MeshStandardMaterial({ color: slot.defaultColor, roughness: 0.62, metalness: 0.05 });
            seatMeshes.push(c);
          } else if (c.isMesh) {
            c.material = stainless;
          }
        });

        const highlight = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({ color: isPriority ? 0xfde047 : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
        );
        highlight.rotation.x = -Math.PI / 2;
        highlight.position.set(0, 0.016, 0.64);

        const [barricade, c1, c2] = [
          new THREE.Group(),
          new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.72, 6, 10), tY),
          new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.72, 6, 10), tR),
        ];
        c1.position.set(0, 0.62, 0.1); c1.rotation.z = 0.95;
        c2.position.set(0, 0.62, 0.14); c2.rotation.z = -0.95;
        barricade.add(c1, c2); barricade.visible = false;

        sg.add(benchGLB, highlight, barricade);
        Object.assign(slot, { seatRoot: sg, seatMeshes, highlightMesh: highlight, barricadeGroup: barricade });
        this.group.add(sg);
        this.seatSlots.push(slot);
        rowSlots.push(slot);
      }
      for (let i = 0; i < rowSlots.length; i++) {
        if (i > 0) rowSlots[i].leftSlot = rowSlots[i - 1];
        if (i < rowSlots.length - 1) rowSlots[i].rightSlot = rowSlots[i + 1];
      }
    };

    createRow(9, 0.86, -1.88, 0);
    createRow(7, 0.92, 1.88, Math.PI);

    // Stainless Handrails, Reflective Poles & Sculpted `hand_strap.glb` Straps
    const barY = 2.28;
    [-0.58, 0.58].forEach((bz) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 10.8, 12), stainless);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, barY, bz);
      this.group.add(bar);
    });
    [-3.5, 0, 3.5].forEach((px) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, barY + 0.4, 16), stainless);
      pole.position.set(px, barY / 2, 0);
      this.group.add(pole);
    });
    for (let i = -4; i <= 4; i++) {
      const strap = clonePropGLB('hand_strap.glb');
      strap.position.set(i * 0.96, barY, -0.58);
      this.group.add(strap);
      this.handStraps.push(strap);
    }
  }

  configureSeatDensity(activeCount = 16) {
    // Used in Station 4 Seongsu Transfer to switch into a dense 7-seat train, or shrink seats per station!
    this.resetSeats();
    if (activeCount >= 16) return;
    const keepIndices = new Set([2, 3, 4, 5, 6, 11, 12]); // Center 7 seats for high-density Seongsu transfer train!
    this.seatSlots.forEach((s, idx) => {
      const active = keepIndices.has(idx);
      s.isActiveSlot = active;
      s.seatRoot.visible = active;
    });
  }

  setDoorsOpen(isOpen) { this.targetDoorOpen = isOpen ? 1 : 0; }
  getAvailableSeatCount() { return this.seatSlots.filter((s) => s.available).length; }
  getUnblockedSeatCount() { return this.seatSlots.filter((s) => s.isActiveSlot && !s.isBlocked).length; }

  blockRandomSeats(count = 1) {
    const blocked = [];
    for (let k = 0; k < count; k++) {
      const pool = this.seatSlots.filter((s) => s.isActiveSlot && !s.isBlocked);
      if (pool.length <= 1) break;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      chosen.isBlocked = chosen.barricadeGroup.visible = true;
      chosen.seatMeshes?.forEach((m) => m.material.color.setHex(0x475569));
      blocked.push(chosen);
    }
    return blocked;
  }

  resetSeats() {
    for (const s of this.seatSlots) {
      s.isActiveSlot = true;
      if (s.seatRoot) s.seatRoot.visible = true;
      s.isBlocked = s.barricadeGroup.visible = false;
      s.occupant = null;
      s.seatMeshes?.forEach((m) => m.material.color.setHex(s.defaultColor));
    }
  }

  update(dt, impulseX = 0) {
    this.swayTime += dt;
    this.doorOpenRatio = THREE.MathUtils.lerp(this.doorOpenRatio, this.targetDoorOpen, dt * 6.5);
    const slide = this.doorOpenRatio * 0.74;
    for (const d of this.doors) { d.leftLeaf.position.x = -slide; d.rightLeaf.position.x = slide; }
    const angle = Math.sin(this.swayTime * 4.5) * 0.06 * (this.trainSpeed / 18) - THREE.MathUtils.clamp(impulseX * 0.08, -0.65, 0.65);
    for (const strap of this.handStraps) strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, angle, dt * 10);
    const pulse = 0.44 + Math.sin(this.swayTime * 6) * 0.25;
    for (const slot of this.seatSlots) {
      if (!slot.highlightMesh) continue;
      slot.highlightMesh.visible = slot.available;
      if (slot.available) slot.highlightMesh.material.opacity = pulse;
    }
  }
}
