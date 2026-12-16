import * as THREE from 'three';
import { SCENERY_ZONES, ZONE_LIGHTING } from './Config.js';
import { makePanoramaBackdrop } from './ProceduralTextures.js';

// 8 Distinct Underground Tunnel Chunk Types (Non-repeating seeded bag shuffle!)
// Note: 'EMERGENCY_EXIT' (`비상구->`) is strictly throttled to appear at most ONCE every >= 85m (12+ chunks)!
const TUNNEL_TYPES = [
  'CONCRETE_RIB',
  'HIGH_VOLT_CABLES',
  'INSPECTION_LADDER',
  'BRANCH_JUNCTION',
  'STEEL_H_BEAM',
  'VENT_FAN_SHAFT',
  'DRAIN_PIPES',
  'SIGNAL_BOX',
];

const HAN_STORY_SEQUENCE = [
  'TUNNEL_PORTAL_WALL',
  'OLYMPIC_HIGHWAY_TREES',
  'TRUSS_ARCH_ENTRY',
  'TRUSS_MAIN_SPAN',
  'TRUSS_CRUISE_VIEW',
  'TRUSS_MAIN_SPAN_B',
  'OVERPASS_SOUNDWALL',
];

export class SceneryManager {
  constructor(scene, lights) {
    this.scene = scene;
    this.lights = lights;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.currentZone = SCENERY_ZONES.TUNNEL;
    this.distanceTraveled = 0;
    this.lastExitSignDist = -40;
    this.lastChunkType = '';
    this.chunkHistory = [];
    this.shuffleBag = [];
    this.hanSeqCursor = 0;

    this.textures = {
      TUNNEL: makePanoramaBackdrop(SCENERY_ZONES.TUNNEL),
      HAN_RIVER: makePanoramaBackdrop(SCENERY_ZONES.HAN_RIVER),
      CITY_NIGHT: makePanoramaBackdrop(SCENERY_ZONES.CITY_NIGHT),
    };

    this.farMat = new THREE.MeshBasicMaterial({
      map: this.textures.TUNNEL,
      color: 0xffffff,
    });
    this.farPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.6), this.farMat);
    this.farPlane.position.set(0, 1.82, -5.8);
    this.farPlane.layers.enable(1); // Window golden-hour sunlight & neon lights selectively bloom through glass frames!

    // Exterior Atmospheric Fog Veil Plane at Z = -4.25
    this.atmoVeilMat = new THREE.MeshBasicMaterial({
      color: 0xd4c2ae,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    this.atmoVeilPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.4), this.atmoVeilMat);
    this.atmoVeilPlane.position.set(0, 1.82, -4.25);
    this.group.add(this.farPlane, this.atmoVeilPlane);

    this._initMaterials();
    this._initStreamingChunks();

    this.targetAmb = new THREE.Color();
    this.targetDir = new THREE.Color();
    this.targetPt = new THREE.Color();
    this.targetBg = new THREE.Color();
    this.targetFog = new THREE.Color(0xcab9a7);
    this.targetFogDensity = 0.014;
    this.targetDirPos = new THREE.Vector3(-4.2, 4.4, -9.8);
    this.setZone(SCENERY_ZONES.HAN_RIVER, true);
  }

  _initMaterials() {
    this.mConcrete = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.94 });
    this.mDarkVoid = new THREE.MeshBasicMaterial({ color: 0x020305 });
    this.mSteelH = new THREE.MeshStandardMaterial({ color: 0x3b4452, metalness: 0.72, roughness: 0.36 });
    this.mRustTruss = new THREE.MeshStandardMaterial({ color: 0x8f5b4a, metalness: 0.52, roughness: 0.46 });
    this.mCable = new THREE.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.6 });
    this.mTree = new THREE.MeshStandardMaterial({ color: 0x4b6346, roughness: 0.85 });
    this.mRedSig = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xfb923c, emissiveIntensity: 2.2 });
    this.mGrnSig = new THREE.MeshStandardMaterial({ color: 0x14b8a6, emissive: 0x2dd4bf, emissiveIntensity: 2.1 });
    this.mWarmLamp = new THREE.MeshStandardMaterial({ color: 0xffedd5, emissive: 0xfdba74, emissiveIntensity: 2.0 });

    const ec = document.createElement('canvas'); ec.width = 128; ec.height = 48;
    const ectx = ec.getContext('2d');
    ectx.fillStyle = '#064e3b'; ectx.fillRect(0, 0, 128, 48);
    ectx.strokeStyle = '#34d399'; ectx.lineWidth = 3; ectx.strokeRect(2, 2, 124, 44);
    ectx.fillStyle = '#a7f3d0'; ectx.font = 'bold 20px sans-serif'; ectx.fillText('비상구 →', 16, 31);
    const eTex = new THREE.CanvasTexture(ec); eTex.colorSpace = THREE.SRGBColorSpace;
    this.mExitSign = new THREE.MeshBasicMaterial({ map: eTex });
  }

  _initStreamingChunks() {
    // 7 Active Streaming Slots across X = -18 .. +24 with variable spacing (6.2m ~ 8.8m) -> ZERO periodic stamping!
    this.chunks = [];
    let cursorX = -16;
    for (let i = 0; i < 7; i++) {
      const root = new THREE.Group();
      const span = 6.4 + ((i * 1.3) % 2.4);
      root.position.set(cursorX, 0, -3.35);
      this.group.add(root);
      const chunk = { root, type: '', span };
      this.chunks.push(chunk);
      this._populateChunk(chunk);
      cursorX += span;
    }
  }

  _pickNextChunkType() {
    if (this.currentZone === SCENERY_ZONES.TUNNEL) {
      // Allow emergency exit sign ONLY if >= 115m has passed since the last one!
      if (this.distanceTraveled - this.lastExitSignDist >= 115) {
        this.lastExitSignDist = this.distanceTraveled;
        this.lastChunkType = 'EMERGENCY_EXIT';
        return 'EMERGENCY_EXIT';
      }
      if (this.shuffleBag.length === 0) {
        this.shuffleBag = [...TUNNEL_TYPES].sort(() => Math.random() - 0.5);
        if (this.shuffleBag[0] === this.lastChunkType) {
          this.shuffleBag.push(this.shuffleBag.shift());
        }
      }
      const next = this.shuffleBag.shift();
      this.lastChunkType = next;
      return next;
    }

    if (this.currentZone === SCENERY_ZONES.HAN_RIVER) {
      const next = HAN_STORY_SEQUENCE[this.hanSeqCursor % HAN_STORY_SEQUENCE.length];
      this.hanSeqCursor++;
      if (next === this.lastChunkType) return this._pickNextChunkType();
      this.lastChunkType = next;
      return next;
    }

    // CITY_NIGHT: Asymmetric procedural urban overpass & mid-ground building chunks (guaranteed non-repeating IDs)
    const cityVariants = ['CITY_TOWER_A', 'CITY_SOUNDWALL', 'CITY_NEON_BLDG', 'CITY_OVERPASS_LAMP', 'CITY_APARTMENT'];
    const pool = cityVariants.filter((t) => t !== this.lastChunkType);
    const next = pool[Math.floor(Math.random() * pool.length)];
    this.lastChunkType = next;
    return next;
  }

  _populateChunk(chunk) {
    while (chunk.root.children.length > 0) chunk.root.remove(chunk.root.children[0]);
    const type = this._pickNextChunkType();
    chunk.type = type;
    chunk.span = 6.2 + Math.random() * 2.5;
    this.chunkHistory.push(type);
    if (this.chunkHistory.length > 24) this.chunkHistory.shift();

    const g = chunk.root;

    if (this.currentZone === SCENERY_ZONES.TUNNEL) {
      if (type === 'CONCRETE_RIB') {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.2, 0.36), this.mConcrete);
        rib.position.set(0, 1.7, 0.15);
        g.add(rib);
      } else if (type === 'HIGH_VOLT_CABLES') {
        for (let k = 0; k < 4; k++) {
          const cb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, chunk.span, 8), this.mCable);
          cb.rotation.z = Math.PI / 2;
          cb.position.set(0, 1.35 + k * 0.22, -0.45);
          g.add(cb);
        }
      } else if (type === 'INSPECTION_LADDER') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.24), this.mSteelH);
        box.position.set(-0.8, 1.65, -0.4);
        const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.6, 0.06), this.mSteelH); l1.position.set(0.6, 1.6, -0.4);
        const l2 = l1.clone(); l2.position.x = 0.98;
        g.add(box, l1, l2);
        for (let ry = 0.7; ry <= 2.5; ry += 0.3) {
          const rung = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.035, 0.04), this.mSteelH);
          rung.position.set(0.79, ry, -0.38); g.add(rung);
        }
      } else if (type === 'BRANCH_JUNCTION') {
        // Dark underground branch tunnel void + red/green railway signal post!
        const portal = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.7, 0.4), this.mDarkVoid);
        portal.position.set(0, 1.65, -0.85);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), this.mSteelH);
        post.position.set(2.1, 1.4, -0.2);
        const sigR = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), this.mRedSig); sigR.position.set(2.1, 2.05, -0.1);
        const sigG = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), this.mGrnSig); sigG.position.set(2.1, 1.82, -0.1);
        g.add(portal, post, sigR, sigG);
      } else if (type === 'STEEL_H_BEAM') {
        [-1.3, 1.3].forEach((hx) => {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.2, 0.32), this.mSteelH);
          beam.position.set(hx, 1.7, 0.18); g.add(beam);
        });
      } else if (type === 'VENT_FAN_SHAFT') {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.09, 10, 20), this.mSteelH);
        ring.position.set(0, 1.78, -0.55);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10), this.mConcrete);
        hub.rotation.x = Math.PI / 2; hub.position.set(0, 1.78, -0.55);
        g.add(ring, hub);
        for (let b = 0; b < 4; b++) {
          const blade = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.04), this.mSteelH);
          blade.position.set(0, 1.78, -0.55); blade.rotation.z = (b * Math.PI) / 4;
          g.add(blade);
        }
      } else if (type === 'DRAIN_PIPES') {
        const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, chunk.span, 10), this.mSteelH);
        p1.rotation.z = Math.PI / 2; p1.position.set(0, 2.15, -0.4);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), this.mWarmLamp);
        lamp.position.set(0, 1.65, -0.42);
        g.add(p1, lamp);
      } else if (type === 'SIGNAL_BOX') {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.25), this.mSteelH);
        cab.position.set(0, 1.55, -0.35);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this.mGrnSig);
        led.position.set(0, 1.98, -0.25);
        g.add(cab, led);
      } else if (type === 'EMERGENCY_EXIT') {
        // Rare 85m+ single green `비상구 ->` evacuation sign!
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.28), this.mExitSign);
        sign.position.set(0, 1.58, -0.35);
        g.add(sign);
      }
      return;
    }

    if (this.currentZone === SCENERY_ZONES.HAN_RIVER) {
      if (type === 'TUNNEL_PORTAL_WALL') {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 0.4), this.mConcrete);
        wall.position.set(-1.2, 1.6, 0.1);
        g.add(wall);
      } else if (type === 'OLYMPIC_HIGHWAY_TREES') {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(chunk.span, 0.18, 0.18), this.mSteelH);
        rail.position.set(0, 1.12, 0.1); g.add(rail);
        [-1.6, 0.2, 1.9].forEach((tx, idx) => {
          const tree = new THREE.Mesh(new THREE.SphereGeometry(0.48 + idx * 0.08, 10, 8), this.mTree);
          tree.position.set(tx, 1.38, -0.95); g.add(tree);
        });
      } else if (type.startsWith('TRUSS_')) {
        const v1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.9, 0.22), this.mRustTruss); v1.position.set(-1.8, 1.7, 0.18);
        const v2 = v1.clone(); v2.position.x = 1.8;
        const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.6, 0.15), this.mRustTruss);
        d1.position.set(0, 1.7, 0.18); d1.rotation.z = type === 'TRUSS_ARCH_ENTRY' ? 0.72 : -0.72;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(chunk.span, 0.16, 0.2), this.mSteelH);
        guard.position.set(0, 1.14, 0.2);
        g.add(v1, v2, d1, guard);
        if (type === 'TRUSS_CRUISE_VIEW') {
          const boat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.28, 0.5), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
          boat.position.set(0.4, 1.18, -1.55);
          const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 0.4), this.mWarmLamp);
          cabin.position.set(0.4, 1.4, -1.55);
          g.add(boat, cabin);
        }
      } else {
        // OVERPASS_SOUNDWALL
        const sw = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.85, 0.15), this.mSteelH);
        sw.position.set(0, 1.35, 0.12);
        g.add(sw);
      }
      return;
    }

    // CITY_NIGHT asymmetric chunks
    if (type === 'CITY_SOUNDWALL' || type === 'CITY_OVERPASS_LAMP') {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.8, 8), this.mSteelH);
      pole.position.set(0, 1.6, -0.15);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), this.mWarmLamp);
      lamp.position.set(0, 2.45, 0.05);
      g.add(pole, lamp);
    } else {
      const bW = 1.6 + Math.random() * 1.4;
      const bH = 1.8 + Math.random() * 1.4;
      const bldg = new THREE.Mesh(
        new THREE.BoxGeometry(bW, bH, 0.8),
        new THREE.MeshStandardMaterial({
          color: 0x111827,
          emissive: type === 'CITY_NEON_BLDG' ? 0x38bdf8 : 0xfbbf24,
          emissiveIntensity: 0.22,
        })
      );
      bldg.position.set((Math.random() - 0.5) * 1.4, 1.1 + bH * 0.35, -1.35);
      g.add(bldg);
    }
  }

  setZone(zone, instant = false) {
    const changed = this.currentZone !== zone;
    this.currentZone = zone;
    this.farMat.map = this.textures[zone];
    this.farMat.color.setScalar(zone === SCENERY_ZONES.HAN_RIVER ? 1.18 : zone === SCENERY_ZONES.CITY_NIGHT ? 1.05 : 0.92);
    this.farMat.needsUpdate = true;
    if (this.atmoVeilMat) {
      this.atmoVeilMat.color.setHex(zone === SCENERY_ZONES.HAN_RIVER ? 0xd8c4ae : zone === SCENERY_ZONES.CITY_NIGHT ? 0x182234 : 0x05070b);
      this.atmoVeilMat.opacity = zone === SCENERY_ZONES.HAN_RIVER ? 0.14 : zone === SCENERY_ZONES.CITY_NIGHT ? 0.14 : 0.24;
    }

    if (changed || instant) {
      this.shuffleBag = [];
      this.hanSeqCursor = 0;
      this.lastChunkType = '';
      this.chunkHistory = [];
      let cx = -16;
      for (const ch of this.chunks) {
        this._populateChunk(ch);
        ch.root.position.x = cx;
        cx += ch.span;
      }
    }

    const cfg = ZONE_LIGHTING[zone];
    this.targetAmb.setHex(cfg.ambient);
    this.targetDir.setHex(cfg.dirColor);
    this.targetPt.setHex(cfg.interiorPt);
    this.targetBg.setHex(cfg.bg);
    this.targetFog.setHex(cfg.fogColor ?? cfg.bg);
    this.targetFogDensity = cfg.fogDensity ?? 0.015;
    this.targetAmbInt = cfg.ambientInt;
    this.targetDirInt = cfg.dirInt;
    this.targetPtInt = cfg.interiorInt;
    this.targetDirPos.set(...cfg.dirPos);
    if (instant) this._applyLightingLerp(1.0);
  }

  cycleZone() {
    const order = [SCENERY_ZONES.HAN_RIVER, SCENERY_ZONES.CITY_NIGHT, SCENERY_ZONES.TUNNEL];
    const next = order[(order.indexOf(this.currentZone) + 1) % order.length];
    this.setZone(next);
    return next;
  }

  _applyLightingLerp(alpha) {
    if (!this.lights) return;
    const { ambient, dir, interiorPts } = this.lights;
    ambient.color.lerp(this.targetAmb, alpha);
    ambient.intensity = THREE.MathUtils.lerp(ambient.intensity, this.targetAmbInt, alpha);
    dir.color.lerp(this.targetDir, alpha);
    dir.intensity = THREE.MathUtils.lerp(dir.intensity, this.targetDirInt, alpha);
    dir.position.lerp(this.targetDirPos, alpha);
    this.scene.background.lerp(this.targetBg, alpha);
    for (const pt of interiorPts) {
      pt.color.lerp(this.targetPt, alpha);
      pt.intensity = THREE.MathUtils.lerp(pt.intensity, this.targetPtInt, alpha);
    }
  }

  update(dt, trainSpeed) {
    this._applyLightingLerp(Math.min(1, dt * 2.5));
    const moveDist = trainSpeed * dt;
    this.distanceTraveled += moveDist;

    // Ultra-slow deep parallax panorama scroll (2048px wide, >25s per full pass)
    this.textures[this.currentZone].offset.x = (this.textures[this.currentZone].offset.x + moveDist * 0.0014) % 1;

    // Non-repeating foreground/midground chunk streamer!
    let maxRightX = -999;
    for (const ch of this.chunks) {
      ch.root.position.x -= moveDist * 0.92;
      if (ch.root.position.x + ch.span > maxRightX) {
        maxRightX = ch.root.position.x + ch.span;
      }
    }
    for (const ch of this.chunks) {
      if (ch.root.position.x < -19.5) {
        this._populateChunk(ch);
        ch.root.position.x = maxRightX;
        maxRightX += ch.span;
      }
    }
  }
}
