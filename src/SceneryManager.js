import * as THREE from 'three';
import { SCENERY_ZONES, ZONE_LIGHTING } from './Config.js';
import { makeSkyCanvas } from './ProceduralTextures.js';

export class SceneryManager {
  constructor(scene, lights) {
    this.scene = scene;
    this.lights = lights;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.currentZone = SCENERY_ZONES.TUNNEL;
    this.scrollTime = 0;

    this.textures = {
      TUNNEL: makeSkyCanvas(SCENERY_ZONES.TUNNEL),
      HAN_RIVER: makeSkyCanvas(SCENERY_ZONES.HAN_RIVER),
      CITY_NIGHT: makeSkyCanvas(SCENERY_ZONES.CITY_NIGHT),
    };

    // High-res Multi-Layer Parallax Panorama strictly framed behind the back windows (Z = -5.6 to -3.1)!
    // No giant protruding 3D block buildings leaking above the car ceiling!
    this.farMat = new THREE.MeshBasicMaterial({ map: this.textures.TUNNEL });
    this.farPlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 4.6), this.farMat);
    this.farPlane.position.set(0, 1.82, -5.8);
    this.group.add(this.farPlane);

    this._buildWindowParallaxProps();

    this.targetAmb = new THREE.Color();
    this.targetDir = new THREE.Color();
    this.targetPt = new THREE.Color();
    this.targetBg = new THREE.Color();
    this.targetDirPos = new THREE.Vector3(-4, 6.2, -9.5);
    this.setZone(SCENERY_ZONES.HAN_RIVER, true);
  }

  _buildWindowParallaxProps() {
    this.midItems = [];
    this.nearItems = [];

    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const trussMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, metalness: 0.55, roughness: 0.38 });
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });

    // Mid Layer (Z = -4.5): Cruise boats on Han River / Tunnel conduits & emergency lamps
    for (let i = 0; i < 6; i++) {
      const holder = new THREE.Group();
      holder.position.set(-10 + i * 4.2, 1.35, -4.5);

      const tunnelMid = new THREE.Group();
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 4.2, 8), pipeMat);
      pipe.rotation.z = Math.PI / 2; pipe.position.y = 0.55;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0x34d399 }));
      bulb.position.y = 0.25;
      tunnelMid.add(pipe, bulb);

      const boat = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 1.1, 6, 10), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
      hull.rotation.z = Math.PI / 2;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.25), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      deck.position.y = 0.14;
      boat.add(hull, deck);
      boat.position.y = -0.18;

      holder.add(tunnelMid, boat);
      this.group.add(holder);
      this.midItems.push({ holder, tunnelMid, boat, idx: i });
    }

    // Near Layer (Z = -3.15): Crisp Han River Steel Bridge Trusses & Tunnel Pillars right outside the window glass!
    for (let i = 0; i < 10; i++) {
      const slot = new THREE.Group();
      slot.position.set(-11 + i * 2.5, 0, -3.15);

      const tunnelPillar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 0.28), concreteMat);
      tunnelPillar.position.y = 1.65;

      const bridgeTruss = new THREE.Group();
      const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), trussMat);
      vBeam.position.y = 1.7;
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.1, 0.12), trussMat);
      diag.position.set(1.2, 1.7, 0);
      diag.rotation.z = i % 2 === 0 ? 0.62 : -0.62;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.14, 0.16), guardMat);
      rail.position.set(1.2, 1.16, 0.05);
      bridgeTruss.add(vBeam, diag, rail);

      slot.add(tunnelPillar, bridgeTruss);
      this.group.add(slot);
      this.nearItems.push({ slot, tunnelPillar, bridgeTruss, idx: i });
    }
  }

  setZone(zone, instant = false) {
    this.currentZone = zone;
    this.farMat.map = this.textures[zone];
    this.farMat.needsUpdate = true;

    for (const m of this.midItems) {
      m.tunnelMid.visible = zone === SCENERY_ZONES.TUNNEL;
      m.boat.visible = zone === SCENERY_ZONES.HAN_RIVER && m.idx % 2 === 0;
    }
    for (const n of this.nearItems) {
      n.tunnelPillar.visible = zone === SCENERY_ZONES.TUNNEL;
      n.bridgeTruss.visible = zone === SCENERY_ZONES.HAN_RIVER;
    }

    const cfg = ZONE_LIGHTING[zone];
    this.targetAmb.setHex(cfg.ambient);
    this.targetDir.setHex(cfg.dirColor);
    this.targetPt.setHex(cfg.interiorPt);
    this.targetBg.setHex(cfg.bg);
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
    if (this.scene.fog) this.scene.fog.color.copy(this.scene.background);
    for (const pt of interiorPts) {
      pt.color.lerp(this.targetPt, alpha);
      pt.intensity = THREE.MathUtils.lerp(pt.intensity, this.targetPtInt, alpha);
    }
  }

  update(dt, trainSpeed) {
    this.scrollTime += dt;
    this._applyLightingLerp(Math.min(1, dt * 2.5));
    this.textures[this.currentZone].offset.x = (this.textures[this.currentZone].offset.x + trainSpeed * 0.0028 * dt) % 1;

    for (const m of this.midItems) {
      m.holder.position.x -= trainSpeed * 0.35 * dt;
      if (m.holder.position.x < -12.6) m.holder.position.x += 25.2;
      if (m.boat.visible) m.boat.position.y = -0.18 + Math.sin(this.scrollTime * 3 + m.idx) * 0.04;
    }
    for (const n of this.nearItems) {
      n.slot.position.x -= trainSpeed * 0.95 * dt;
      if (n.slot.position.x < -12.5) n.slot.position.x += 25.0;
    }
  }
}
