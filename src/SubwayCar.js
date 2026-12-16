import * as THREE from 'three';
import { makeHeaderBannerTexture } from './ProceduralTextures.js';
import {
  makeWeatheredFloorPBR,
  makeMoquetteFabricPBR,
  makeBrushedMetalPBR,
  makeTreadPlatePBR,
  makePerforatedGrillePBR,
} from './CabinTextures.js';
import { clonePropGLB } from './AssetLoader.js';

export function makeClayMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.15,
    ...opts,
  });
}

export class SeatSlot {
  constructor(index, x, z, facingYaw, isPriority, isPlatformBench = false) {
    this.index = index;
    this.seatTopY = 0.355;
    this.position = new THREE.Vector3(x, this.seatTopY, z);
    const dirZ = Math.cos(facingYaw);
    this.standFrontPos = new THREE.Vector3(x, 0, z + dirZ * 0.88);
    this.facingYaw = facingYaw;
    this.isPriority = isPriority;
    this.isPlatformBench = isPlatformBench;
    this.occupant = null;
    this.occupiedBy = null;
    this.isBlocked = false;
    this.isActiveSlot = true;
    this.leftSlot = null;
    this.rightSlot = null;
  }
  get available() {
    return this.isActiveSlot && !this.isBlocked && this.occupant === null && this.occupiedBy === null;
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

    this.hairlineMetal = new THREE.MeshStandardMaterial({
      ...makeBrushedMetalPBR('#9aa2aa', false),
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.35,
    });
    this.wallPanelMat = new THREE.MeshStandardMaterial({
      ...makeBrushedMetalPBR('#D5D7D4', true),
      metalness: 0.12,
      roughness: 0.65,
      envMapIntensity: 0.55,
      fog: false,
    });
    this.hairlineMetal.fog = false;
    this.rubberGasketMat = new THREE.MeshStandardMaterial({ color: 0x1C1E21, roughness: 0.88, metalness: 0.04, fog: false });

    this._buildUrbanInterior();
    this._buildDoorsAndSafetyBoxes();
  }

  _buildUrbanInterior() {
    // 1. Weathered Urban Granite Floor with normalMap tactile blisters, shoe-traffic roughnessMap & corner aoMap!
    const floorGeo = new THREE.BoxGeometry(this.carWidth, 0.24, this.carDepth);
    floorGeo.setAttribute('uv2', floorGeo.attributes.uv);
    const floorPBR = makeWeatheredFloorPBR();
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorPBR.map,
      roughnessMap: floorPBR.roughnessMap,
      aoMap: floorPBR.aoMap,
      aoMapIntensity: 0.95,
      normalMap: floorPBR.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughness: 0.48,
      metalness: 0.14,
      envMapIntensity: 0.85,
      fog: false,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.12, 0);
    floor.receiveShadow = true;

    const backZ = -this.carDepth / 2;
    const frontZ = this.carDepth / 2;

    // Exterior window framing masks so scenery ONLY shows through window & door glass
    const maskMat = new THREE.MeshBasicMaterial({ color: 0x0c0f14 });
    const topMask = new THREE.Mesh(new THREE.PlaneGeometry(46, 16), maskMat); topMask.position.set(0, this.wallHeight + 7.9, backZ - 0.18);
    const botMask = new THREE.Mesh(new THREE.PlaneGeometry(46, 8), maskMat); botMask.position.set(0, -4.0, backZ - 0.18);
    const leftMask = new THREE.Mesh(new THREE.PlaneGeometry(18, 28), maskMat); leftMask.position.set(-this.carWidth / 2 - 8.9, 4, backZ - 0.18);
    const rightMask = new THREE.Mesh(new THREE.PlaneGeometry(18, 28), maskMat); rightMask.position.set(this.carWidth / 2 + 8.9, 4, backZ - 0.18);
    this.group.add(floor, topMask, botMask, leftMask, rightMask);

    // 2. Seamed Greyish-Silver Interior Panels + Stainless Baseboard + Ceiling HVAC Louvers & Fluorescent Diffusers + Wire Luggage Rack!
    const lowerBack = new THREE.Mesh(new THREE.BoxGeometry(8.36, 1.06, 0.22), this.wallPanelMat);
    lowerBack.position.set(0, 0.53, backZ);
    lowerBack.castShadow = lowerBack.receiveShadow = true;

    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.18, 0.26), this.hairlineMetal);
    baseboard.position.set(0, 0.09, backZ + 0.02);

    const upperBack = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.2, 0.86, 0.24), this.wallPanelMat);
    upperBack.position.set(0, this.wallHeight - 0.43, backZ);

    // Ceiling HVAC Air-Conditioning Louver Grilles & Glowing 3D Fluorescent Tube Covers
    const hvacCove = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth, 0.22, 0.95), this.wallPanelMat);
    hvacCove.position.set(0, this.wallHeight - 0.08, backZ + 0.52);
    const louverMat = new THREE.MeshStandardMaterial({ color: 0x22272e, metalness: 0.5, roughness: 0.4 });
    for (let lx = -5.5; lx <= 5.5; lx += 2.2) {
      const louver = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.04, 0.34), louverMat);
      louver.position.set(lx, this.wallHeight - 0.19, backZ + 0.62);
      const lampCover = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.06, 0.18),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5e4, emissiveIntensity: 1.55, roughness: 0.18 })
      );
      lampCover.layers.enable(1); // Selective Bloom Layer 1!
      lampCover.position.set(lx, this.wallHeight - 0.19, backZ + 0.32);
      this.group.add(louver, lampCover);
    }

    // Overhead Stainless Wire Luggage Rack above back windows
    const rackGroup = new THREE.Group();
    rackGroup.position.set(0, 2.38, backZ + 0.38);
    for (let rz = -0.18; rz <= 0.18; rz += 0.09) {
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 8.2, 8), this.hairlineMetal);
      wire.rotation.z = Math.PI / 2; wire.position.z = rz;
      rackGroup.add(wire);
    }
    for (let rx = -3.8; rx <= 3.8; rx += 1.26) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.44), this.hairlineMetal);
      bracket.position.set(rx, 0.06, -0.05); bracket.rotation.x = 0.28;
      rackGroup.add(bracket);
    }

    const adFrame = new THREE.Mesh(new THREE.BoxGeometry(8.35, 0.54, 0.09), this.hairlineMetal);
    adFrame.position.set(0, this.wallHeight - 0.45, backZ + 0.15);
    const bannerTex = makeHeaderBannerTexture();
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(8.18, 0.44),
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55, metalness: 0.02, fog: false })
    );
    banner.position.set(0, this.wallHeight - 0.45, backZ + 0.205);
    this.group.add(lowerBack, baseboard, upperBack, hvacCove, rackGroup, adFrame, banner);

    // Window Pillars & Thick Black Rubber Seal Gaskets around panoramic glass!
    [-7.05, -5.92, -4.16, -1.38, 1.38, 4.16, 5.92, 7.05].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.32, this.wallHeight, 0.26), this.wallPanelMat);
      p.position.set(px, this.wallHeight / 2, backZ);
      p.castShadow = p.receiveShadow = true;
      this.group.add(p);
    });

    const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xcbe4f5, transparent: true, opacity: 0.13, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide });
    [-2.77, 0, 2.77].forEach((wx) => {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(2.48, 1.3), glassMat);
      gl.position.set(wx, 1.73, backZ + 0.05);
      // Thick black rubber gasket molding (top, bottom, left, right)
      const gTop = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.09, 0.28), this.rubberGasketMat); gTop.position.set(wx, 2.39, backZ); gTop.castShadow = true;
      const gBot = gTop.clone(); gBot.position.y = 1.07;
      const gL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.36, 0.28), this.rubberGasketMat); gL.position.set(wx - 1.23, 1.73, backZ);
      const gR = gL.clone(); gR.position.x = wx + 1.23;
      this.group.add(gl, gTop, gBot, gL, gR);
    });

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, this.wallHeight, this.carDepth), this.wallPanelMat);
    leftWall.position.set(-this.carWidth / 2, this.wallHeight / 2, 0);
    const rightWall = leftWall.clone(); rightWall.position.x = this.carWidth / 2;
    const frontSill = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.28, 0.72, 0.22), this.wallPanelMat);
    frontSill.position.set(0, 0.36, frontZ);
    const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(this.carWidth + 0.3, 0.09, 0.26), this.rubberGasketMat);
    frontTrim.position.set(0, 0.73, frontZ);
    this.group.add(leftWall, rightWall, frontSill, frontTrim);
  }

  _buildDoorsAndSafetyBoxes() {
    const winMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.16, side: THREE.DoubleSide });
    const treadPBR = makeTreadPlatePBR();
    const plateMat = new THREE.MeshStandardMaterial({ map: treadPBR.map, normalMap: treadPBR.normalMap, metalness: 0.82, roughness: 0.32 });
    const redSafetyMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4, metalness: 0.2 });

    this.doorPositions.forEach((pos) => {
      const pair = new THREE.Group();
      pair.position.set(pos.x, 0, -this.carDepth / 2 + 0.05);
      const makeLeaf = (dir) => {
        const leaf = new THREE.Group();
        const cx = dir * 0.4;
        const bot = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.04, 0.09), this.hairlineMetal); bot.position.set(cx, 0.52, 0);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.36, 0.09), this.hairlineMetal); top.position.set(cx, 2.24, 0);
        const sL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.09), this.hairlineMetal); sL.position.set(cx - 0.32, 1.55, 0);
        const sR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.09), this.hairlineMetal); sR.position.set(cx + 0.32, 1.55, 0);
        // Rubber window seal on door glass + center rubber door bumper strip
        const seal = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.04, 0.095), this.rubberGasketMat);
        seal.position.set(cx, 1.55, 0);
        const innerCut = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.96), winMat); innerCut.position.set(cx, 1.55, 0.052);
        const edgeRubber = new THREE.Mesh(new THREE.BoxGeometry(0.035, 2.4, 0.1), this.rubberGasketMat);
        edgeRubber.position.set(dir * 0.02, 1.2, 0);
        leaf.add(bot, top, sL, sR, innerCut, edgeRubber);
        return leaf;
      };
      const [leftLeaf, rightLeaf] = [makeLeaf(-1), makeLeaf(1)];
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.028, 0.5), plateMat);
      plate.position.set(0, 0.014, 0.34);
      pair.add(leftLeaf, rightLeaf, plate);
      this.group.add(pair);
      this.doors.push({ leftLeaf, rightLeaf });

      // Emergency Door Release Cock Box, Fire Extinguisher Cabinet & Backlit Overhead Line-2 Route Map / LED Display above doors!
      const sideX = pos.x + (pos.x < 0 ? 0.92 : -0.92);
      const cockBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.06), redSafetyMat);
      cockBox.position.set(sideX, 1.58, -this.carDepth / 2 + 0.14);
      const extBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.16), this.hairlineMetal);
      extBox.position.set(pos.x + (pos.x < 0 ? -0.96 : 0.96), 0.42, -this.carDepth / 2 + 0.18);
      const extWin = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.3), redSafetyMat);
      extWin.position.set(extBox.position.x, 0.44, extBox.position.z + 0.085);

      const overMapBezel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 0.07), this.hairlineMetal);
      overMapBezel.position.set(pos.x, 2.66, -this.carDepth / 2 + 0.15);
      const overMapPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(1.44, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xf4f7f5, emissive: 0xdff7ea, emissiveIntensity: 0.95, roughness: 0.35 })
      );
      overMapPanel.layers.enable(1); // Subtle backlit route-map glow!
      overMapPanel.position.set(pos.x, 2.66, -this.carDepth / 2 + 0.19);
      this.group.add(cockBox, extBox, extWin, overMapBezel, overMapPanel);
    });
  }

  initGLBProps() {
    if (this.propsBuilt) return;
    this.propsBuilt = true;

    // Fabric Moquette PBR Materials (Metro Deep Navy #223B54 & Deep Burgundy/Plum #692536, roughness 0.88!)
    const navyPBR = makeMoquetteFabricPBR('#223B54');
    const burgPBR = makeMoquetteFabricPBR('#692536');
    this.navyMoquette = new THREE.MeshStandardMaterial({ ...navyPBR, roughness: 0.88, metalness: 0.02, normalScale: new THREE.Vector2(0.85, 0.85) });
    this.burgMoquette = new THREE.MeshStandardMaterial({ ...burgPBR, roughness: 0.88, metalness: 0.02, normalScale: new THREE.Vector2(0.85, 0.85) });
    this.blockedSeatMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.88 });

    const grillePBR = makePerforatedGrillePBR();
    const heaterMeshMat = new THREE.MeshStandardMaterial({
      map: grillePBR.map,
      normalMap: grillePBR.normalMap,
      color: 0x383d42,
      metalness: 0.65,
      roughness: 0.45,
    });
    // Translucent Emerald-Tinted Tempered Glass Windscreen Partition (matching reference, zero extra transmission RTT pass for 60fps!)
    const glassPartMat = new THREE.MeshPhysicalMaterial({
      color: 0x8fd4c1,
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      reflectivity: 0.9,
      envMapIntensity: 1.45,
    });
    const benchContactAOMat = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.46, depthWrite: false });
    const ringGeo = new THREE.RingGeometry(0.24, 0.32, 26);
    const tY = new THREE.MeshStandardMaterial({ color: 0xd99b26, roughness: 0.5 });
    const tR = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 });

    let idxCounter = 0;
    const createRow = (count, spacing, rowZ, yaw) => {
      const startX = -((count - 1) * spacing) / 2;
      const rowSlots = [];

      // Continuous under-seat perforated metallic heater grille + deep floor contact AO shadow strip!
      const heaterGrille = new THREE.Mesh(new THREE.BoxGeometry(count * spacing - 0.08, 0.21, 0.42), heaterMeshMat);
      heaterGrille.position.set(0, 0.11, rowZ);
      heaterGrille.castShadow = heaterGrille.receiveShadow = true;
      const benchAO = new THREE.Mesh(new THREE.PlaneGeometry(count * spacing + 0.25, 0.72), benchContactAOMat);
      benchAO.rotation.x = -Math.PI / 2;
      benchAO.position.set(0, 0.004, rowZ + Math.cos(yaw) * 0.12);
      this.group.add(heaterGrille, benchAO);

      // Emerald Tempered Glass + Brushed Stainless Frame Windscreen Partitions at both ends of bench!
      [-1, 1].forEach((endDir) => {
        const px = endDir * ((count * spacing) / 2 + 0.04);
        const partGroup = new THREE.Group();
        partGroup.position.set(px, 0, rowZ);
        partGroup.rotation.y = yaw;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 2.32, 14), this.hairlineMetal);
        post.position.set(0, 1.16, 0.26);
        post.castShadow = true;
        const glassPane = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.94, 0.54), glassPartMat);
        glassPane.position.set(0, 0.96, 0.0);
        const clampTop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 0.1), this.hairlineMetal);
        clampTop.position.set(0, 1.32, 0.21);
        const clampBot = clampTop.clone();
        clampBot.position.set(0, 0.58, 0.21);
        partGroup.add(post, glassPane, clampTop, clampBot);
        this.group.add(partGroup);
      });

      for (let i = 0; i < count; i++) {
        const [x, isPriority] = [startX + i * spacing, i === 0 || i === count - 1];
        const slot = new SeatSlot(idxCounter++, x, rowZ, yaw, isPriority);
        const sg = new THREE.Group();
        sg.position.set(x, 0, rowZ);
        sg.rotation.y = yaw;

        const targetMat = isPriority ? this.burgMoquette : this.navyMoquette;
        const benchGLB = clonePropGLB('seat_bench.glb');
        benchGLB.scale.set(1.0, 0.78, 0.9); // Ergonomic 35.5cm seatTopY matching human 41cm lower-leg anatomy!
        const seatMeshes = [];
        benchGLB.traverse((c) => {
          if (c.isMesh && c.name !== 'Pedestal') {
            c.material = targetMat;
            c.castShadow = c.receiveShadow = true;
            seatMeshes.push(c);
          } else if (c.isMesh) {
            c.material = this.hairlineMetal;
            c.castShadow = c.receiveShadow = true;
          }
        });

        const highlight = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: isPriority ? 0xd99b26 : 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.28 }));
        highlight.rotation.x = -Math.PI / 2; highlight.position.set(0, 0.016, 0.64);

        const [barricade, c1, c2] = [new THREE.Group(), new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.04), tY), new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.04), tR)];
        c1.position.set(0, 0.62, 0.12); c1.rotation.z = 0.62;
        c2.position.set(0, 0.62, 0.15); c2.rotation.z = -0.62;
        barricade.add(c1, c2); barricade.visible = false;

        sg.add(benchGLB, highlight, barricade);
        Object.assign(slot, { seatRoot: sg, seatMeshes, defaultMat: targetMat, highlightMesh: highlight, barricadeGroup: barricade });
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

    const barY = 2.28;
    [-0.58, 0.58].forEach((bz) => {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 11.4, 14), this.hairlineMetal);
      bar.rotation.z = Math.PI / 2; bar.position.set(0, barY, bz);
      bar.castShadow = true;
      this.group.add(bar);
    });
    [-3.5, -0.55, 3.5].forEach((px, idx) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, barY + 0.65, 18), this.hairlineMetal);
      pole.position.set(px, (barY + 0.65) / 2, idx === 1 ? 0.12 : 0);
      pole.castShadow = true;
      this.group.add(pole);
    });
    // Desaturated Orange-Amber Triangular Hand Straps (#D97828) on BOTH front & back overhead bars (authentic rounded-triangle transit grip!)
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x262629, roughness: 0.72 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xD97828, roughness: 0.42, metalness: 0.06 });
    const triShape = new THREE.Shape();
    triShape.moveTo(0, 0.065);
    triShape.quadraticCurveTo(0.068, -0.045, 0.048, -0.065);
    triShape.lineTo(-0.048, -0.065);
    triShape.quadraticCurveTo(-0.068, -0.045, 0, 0.065);
    const holePath = new THREE.Path();
    holePath.moveTo(0, 0.036);
    holePath.quadraticCurveTo(0.042, -0.032, 0.028, -0.045);
    holePath.lineTo(-0.028, -0.045);
    holePath.quadraticCurveTo(-0.042, -0.032, 0, 0.036);
    triShape.holes.push(holePath);
    const triGripGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3 });
    triGripGeo.center();
    const beltGeo = new THREE.BoxGeometry(0.022, 0.14, 0.012);
    const clampGeo = new THREE.CylinderGeometry(0.031, 0.031, 0.034, 12);

    [-0.58, 0.58].forEach((bz, rowIdx) => {
      for (let i = -4; i <= 4; i++) {
        const strap = new THREE.Group();
        const clamp = new THREE.Mesh(clampGeo, leatherMat);
        clamp.rotation.z = Math.PI / 2;
        const belt = new THREE.Mesh(beltGeo, leatherMat);
        belt.position.y = -0.075;
        const triGrip = new THREE.Mesh(triGripGeo, gripMat);
        triGrip.position.y = -0.185;
        belt.castShadow = triGrip.castShadow = true;
        strap.add(clamp, belt, triGrip);
        strap.position.set(i * 1.05 + (rowIdx === 1 ? 0.22 : 0), barY, bz);
        this.group.add(strap);
        this.handStraps.push(strap);
      }
    });
  }

  configureSeatDensity(activeCount = 16) {
    this.resetSeats();
    if (activeCount >= 16) return;
    const keep = new Set([2, 3, 4, 5, 6, 11, 12]);
    this.seatSlots.forEach((s, idx) => { s.isActiveSlot = keep.has(idx); s.seatRoot.visible = keep.has(idx); });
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
      chosen.seatMeshes?.forEach((m) => { m.material = this.blockedSeatMat; });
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
      s.occupiedBy = null;
      s.seatMeshes?.forEach((m) => { m.material = s.defaultMat; });
    }
  }

  update(dt, impulseX = 0) {
    this.swayTime += dt;
    this.doorOpenRatio = THREE.MathUtils.lerp(this.doorOpenRatio, this.targetDoorOpen, dt * 6.5);
    const slide = this.doorOpenRatio * 0.74;
    for (const d of this.doors) { d.leftLeaf.position.x = -slide; d.rightLeaf.position.x = slide; }
    const angle = Math.sin(this.swayTime * 4.5) * 0.06 * (this.trainSpeed / 18) - THREE.MathUtils.clamp(impulseX * 0.08, -0.65, 0.65);
    for (const strap of this.handStraps) strap.rotation.z = THREE.MathUtils.lerp(strap.rotation.z, angle, dt * 10);
    const pulse = 0.15 + Math.sin(this.swayTime * 5) * 0.1;
    for (const slot of this.seatSlots) {
      if (!slot.highlightMesh) continue;
      slot.highlightMesh.visible = slot.available;
      if (slot.available) slot.highlightMesh.material.opacity = pulse;
    }
  }
}
