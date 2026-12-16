import * as THREE from 'three';
import { makeFloorTexture, makeHeaderBannerTexture } from './ProceduralTextures.js';
import { buildBallastTrack } from './ClayProps.js';

export function makeClayMat(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: opts.roughness ?? 0.6,
    metalness: opts.metalness ?? 0.04,
    clearcoat: opts.clearcoat ?? 0.14,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.48,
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

    this.carWidth = 13.8;
    this.carDepth = 4.9;
    this.wallHeight = 2.95;
    this.bounds = { minX: -6.2, maxX: 6.2, minZ: -1.18, maxZ: 1.18 };
    this.doorPositions = [new THREE.Vector3(-4.95, 0, -2.42), new THREE.Vector3(4.95, 0, -2.42)];

    this.doors = [];
    this.seatSlots = [];
    this.handStraps = [];
    this.doorOpenRatio = 0;
    this.targetDoorOpen = 0;
    this.trainSpeed = 18;
    this.swayTime = 0;

    const { gravelTex, sleepers } = buildBallastTrack(this.scene, makeClayMat);
    this.gravelTex = gravelTex;
    this.sleepers = sleepers;
    this._buildCarShell();
    this._buildDoors();
    this._buildDualFacingBenches();
    this._buildPolesAndStraps();
  }

  _buildCarShell() {
    // Car under-chassis skirt + bright terrazzo floor
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.16, 0.26, this.carDepth + 0.12), makeClayMat(0x27303f));
    chassis.position.set(0, -0.24, 0);
    const greenStripe = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.2, 0.08, this.carDepth + 0.16), makeClayMat(0x22c55e));
    greenStripe.position.set(0, -0.14, 0);

    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(this.carWidth, 0.18, this.carDepth),
      new THREE.MeshStandardMaterial({ map: makeFloorTexture(), roughness: 0.38, metalness: 0.14 })
    );
    floor.position.set(0, -0.09, 0);
    floor.receiveShadow = true;
    this.group.add(chassis, greenStripe, floor);

    const wallMat = makeClayMat(0xf1f5f9, { roughness: 0.52 });
    const darkTrim = makeClayMat(0x1e293b, { roughness: 0.4 });
    const backZ = -this.carDepth / 2;
    const frontZ = this.carDepth / 2;

    // Back Wall (with 2 doorway openings at x = -4.95 and +4.95, and 3 big panoramic windows in center)
    const centerLower = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.08, 0.2), wallMat);
    centerLower.position.set(0, 0.54, backZ);
    centerLower.receiveShadow = true;
    const upperHeader = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.2, 0.58, 0.24), wallMat);
    upperHeader.position.set(0, this.wallHeight - 0.29, backZ);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 0.45), new THREE.MeshBasicMaterial({ map: makeHeaderBannerTexture() }));
    banner.position.set(0, this.wallHeight - 0.3, backZ + 0.13);
    this.group.add(centerLower, upperHeader, banner);

    const pillarGeo = new THREE.CapsuleGeometry(0.13, this.wallHeight - 0.25, 6, 12);
    [-6.78, -5.82, -4.08, -1.36, 1.36, 4.08, 5.82, 6.78].forEach((px) => { const p = new THREE.Mesh(pillarGeo, wallMat); p.position.set(px, this.wallHeight / 2, backZ); p.castShadow = true; this.group.add(p); });
    const [glassMat, frameGeo] = [new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.14, roughness: 0.08, side: THREE.DoubleSide }), new THREE.BoxGeometry(2.58, 0.07, 0.24)];
    [-2.72, 0, 2.72].forEach((wx) => {
      const [gl, tf, bf] = [new THREE.Mesh(new THREE.PlaneGeometry(2.52, 1.28), glassMat), new THREE.Mesh(frameGeo, darkTrim), new THREE.Mesh(frameGeo, darkTrim)];
      gl.position.set(wx, 1.73, backZ + 0.04); tf.position.set(wx, 2.38, backZ); bf.position.set(wx, 1.08, backZ);
      this.group.add(gl, tf, bf);
    });

    // Cutaway Front Wall (cleanly sliced at seat-backrest height y=0.78m so front-row seats have zero camera occlusion!)
    const frontCutWall = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth, 0.82, 0.18), wallMat);
    frontCutWall.position.set(0, 0.41, frontZ);
    const frontCutCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, this.carWidth - 0.1, 6, 12), darkTrim);
    frontCutCap.rotation.z = Math.PI / 2;
    frontCutCap.position.set(0, 0.83, frontZ);
    this.group.add(frontCutWall, frontCutCap);

    // Cutaway Right & Left End Walls (angled cutaway profile matching isometric diorama!)
    // Left wall (-X) is slightly lower cutaway so diagonal camera from (-X, +Y, +Z) sees straight inside!
    const leftBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.15, this.carDepth), wallMat);
    leftBack.position.set(-this.carWidth / 2, 0.575, 0);
    const leftCap = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, this.carDepth - 0.1, 6, 12), darkTrim);
    leftCap.rotation.x = Math.PI / 2;
    leftCap.position.set(-this.carWidth / 2, 1.16, 0);

    const rightFull = new THREE.Mesh(new THREE.BoxGeometry(0.22, this.wallHeight, this.carDepth * 0.55), wallMat);
    rightFull.position.set(this.carWidth / 2, this.wallHeight / 2, -this.carDepth * 0.225);
    const rightLow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.88, this.carDepth * 0.45), wallMat);
    rightLow.position.set(this.carWidth / 2, 0.44, this.carDepth * 0.275);
    this.group.add(leftBack, leftCap, rightFull, rightLow);
  }

  _buildDoors() {
    const doorMat = makeClayMat(0xdbeafe, { metalness: 0.35, roughness: 0.32 });
    const winMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.3 });

    this.doorPositions.forEach((pos) => {
      const pair = new THREE.Group();
      pair.position.set(pos.x, 0, -this.carDepth / 2 + 0.05);
      const makeLeaf = (dir) => {
        const leaf = new THREE.Group();
        const cx = dir * 0.38;
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.74, 2.34, 0.09), doorMat);
        body.position.set(cx, 1.17, 0);
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.96), winMat);
        win.position.set(cx, 1.56, 0.052);
        leaf.add(body, win);
        return leaf;
      };
      const leftLeaf = makeLeaf(-1);
      const rightLeaf = makeLeaf(1);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.44), plateMat);
      plate.rotation.x = -Math.PI / 2;
      plate.position.set(0, 0.012, 0.35);
      pair.add(leftLeaf, rightLeaf, plate);
      this.group.add(pair);
      this.doors.push({ leftLeaf, rightLeaf });
    });
  }

  _buildDualFacingBenches() {
    // Row A (Back wall between doors: 9 soft clay seats facing +Z, yaw = 0)
    // Row B (Front cutaway wall: 7 soft clay seats facing -Z, yaw = Math.PI) -> Total 16 facing seats!
    const stainless = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.78, roughness: 0.24 });
    const cushionGeo = new THREE.CapsuleGeometry(0.24, 0.32, 8, 14);
    cushionGeo.rotateZ(Math.PI / 2);
    cushionGeo.scale(1, 0.42, 1.15);
    const backGeo = new THREE.CapsuleGeometry(0.23, 0.32, 8, 14);
    backGeo.rotateZ(Math.PI / 2);
    backGeo.scale(1, 1.05, 0.35);
    const ringGeo = new THREE.RingGeometry(0.23, 0.33, 24);
    const tY = makeClayMat(0xfacc15);
    const tR = makeClayMat(0xef4444);

    let idxCounter = 0;
    const createRow = (count, spacing, rowZ, yaw) => {
      const startX = -((count - 1) * spacing) / 2;
      const dirZ = Math.cos(yaw);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(count * spacing + 0.25, 0.32, 0.58), stainless);
      bench.position.set(0, 0.16, rowZ);
      bench.receiveShadow = true;
      this.group.add(bench);

      const rowSlots = [];
      for (let i = 0; i < count; i++) {
        const [x, isPriority] = [startX + i * spacing, i === 0 || i === count - 1];
        const [slot, sg] = [new SeatSlot(idxCounter++, x, rowZ, yaw, isPriority), new THREE.Group()];
        sg.position.set(x, 0, rowZ); sg.rotation.y = yaw;
        slot.defaultColor = isPriority ? (i === 0 ? 0xf59e0b : 0xf472b6) : 0x2563eb;
        const mat = makeClayMat(slot.defaultColor, { roughness: 0.48 });
        const [cushion, backrest] = [new THREE.Mesh(cushionGeo, mat), new THREE.Mesh(backGeo, mat)];
        cushion.position.set(0, 0.39, 0.04); cushion.castShadow = cushion.receiveShadow = true;
        backrest.position.set(0, 0.66, -0.22); backrest.castShadow = true;
        const highlight = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: isPriority ? 0xfde047 : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
        highlight.rotation.x = -Math.PI / 2; highlight.position.set(0, 0.015, 0.62);
        const [barricade, c1, c2] = [new THREE.Group(), new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.7, 6, 8), tY), new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.7, 6, 8), tR)];
        c1.position.set(0, 0.6, 0.1); c1.rotation.z = 0.95; c2.position.set(0, 0.6, 0.14); c2.rotation.z = -0.95;
        barricade.add(c1, c2); barricade.visible = false;
        sg.add(cushion, backrest, highlight, barricade);
        Object.assign(slot, { seatMesh: cushion, highlightMesh: highlight, barricadeGroup: barricade, rowDirZ: dirZ });
        this.group.add(sg); this.seatSlots.push(slot); rowSlots.push(slot);
      }
      for (let i = 0; i < rowSlots.length; i++) {
        if (i > 0) rowSlots[i].leftSlot = rowSlots[i - 1];
        if (i < rowSlots.length - 1) rowSlots[i].rightSlot = rowSlots[i + 1];
      }
    };
    createRow(9, 0.86, -1.92, 0);
    createRow(7, 0.92, 1.92, Math.PI);
  }
  _buildPolesAndStraps() {
    const [metalMat, strapMat, barY] = [new THREE.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.85, roughness: 0.18 }), makeClayMat(0xf97316, { roughness: 0.45 }), 2.32];
    [-0.55, 0.55].forEach((bz) => { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 10.6, 10), metalMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, barY, bz); this.group.add(bar); });
    [-3.6, 0, 3.6].forEach((px) => { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, barY, 12), metalMat); pole.position.set(px, barY / 2, 0); this.group.add(pole); });
    const [cordGeo, ringGeo] = [new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), new THREE.TorusGeometry(0.078, 0.024, 10, 18)];
    for (let i = -4; i <= 4; i++) {
      const [sg, cord, ring] = [new THREE.Group(), new THREE.Mesh(cordGeo, metalMat), new THREE.Mesh(ringGeo, strapMat)];
      sg.position.set(i * 0.98, barY, -0.55); cord.position.y = -0.11; ring.position.y = -0.25;
      sg.add(cord, ring); this.group.add(sg); this.handStraps.push(sg);
    }
  }
  setDoorsOpen(isOpen) { this.targetDoorOpen = isOpen ? 1 : 0; }
  getAvailableSeatCount() { return this.seatSlots.filter((s) => !s.isBlocked && s.occupant === null).length; }
  getUnblockedSeatCount() { return this.seatSlots.filter((s) => !s.isBlocked).length; }
  blockRandomSeats(count = 1) {
    const blocked = [];
    for (let k = 0; k < count; k++) {
      const pool = this.seatSlots.filter((s) => !s.isBlocked);
      if (pool.length <= 2) break;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      chosen.isBlocked = chosen.barricadeGroup.visible = true; chosen.seatMesh.material.color.setHex(0x475569); blocked.push(chosen);
    }
    return blocked;
  }
  resetSeats() { for (const s of this.seatSlots) { s.isBlocked = s.barricadeGroup.visible = false; s.occupant = null; s.seatMesh.material.color.setHex(s.defaultColor); } }

  update(dt, impulseX = 0) {
    this.swayTime += dt;
    this.doorOpenRatio = THREE.MathUtils.lerp(this.doorOpenRatio, this.targetDoorOpen, dt * 6.5);
    const slide = this.doorOpenRatio * 0.72;
    for (const d of this.doors) { d.leftLeaf.position.x = -slide; d.rightLeaf.position.x = slide; }

    if (this.gravelTex && this.trainSpeed > 0.1) {
      this.gravelTex.offset.x = (this.gravelTex.offset.x + this.trainSpeed * 0.025 * dt) % 1;
      for (const tie of this.sleepers) { tie.position.x -= this.trainSpeed * dt; if (tie.position.x < -18) tie.position.x += 36; }
    }

    const angle = Math.sin(this.swayTime * 4.5) * 0.06 * (this.trainSpeed / 18) - THREE.MathUtils.clamp(impulseX * 0.08, -0.65, 0.65);
    for (const strap of this.handStraps) strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, angle, dt * 10);
    const pulse = 0.42 + Math.sin(this.swayTime * 6) * 0.25;
    for (const slot of this.seatSlots) {
      slot.highlightMesh.visible = slot.available;
      if (slot.available) slot.highlightMesh.material.opacity = pulse;
    }
  }
}
