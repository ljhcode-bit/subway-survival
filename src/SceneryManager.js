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

    this.farMat = new THREE.MeshBasicMaterial({ map: this.textures.TUNNEL });
    this.farPlane = new THREE.Mesh(new THREE.PlaneGeometry(42, 9.8), this.farMat);
    this.farPlane.position.set(0, 1.35, -9.2);
    this.group.add(this.farPlane);

    this._buildMidLayer();
    this._buildNearLayer();

    this.targetAmb = new THREE.Color();
    this.targetDir = new THREE.Color();
    this.targetPt = new THREE.Color();
    this.targetBg = new THREE.Color();
    this.targetDirPos = new THREE.Vector3(2, 10, 6);
    this.setZone(SCENERY_ZONES.TUNNEL, true);
  }

  _buildMidLayer() {
    this.midItems = [];
    this.midGroup = new THREE.Group();
    this.group.add(this.midGroup);

    for (let i = 0; i < 8; i++) {
      const holder = new THREE.Group();
      holder.position.set(-18 + i * 5.2, 0.7, -6.2);

      const tunnelBox = new THREE.Group();
      const pipeTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 5.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 })
      );
      pipeTop.rotation.z = Math.PI / 2;
      pipeTop.position.y = 1.65;
      const exitFixture = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.16, 0.12),
        new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0x10b981 : 0xfef3c7 })
      );
      exitFixture.position.y = 1.25;
      tunnelBox.add(pipeTop, exitFixture);

      const boatGroup = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 0.7), new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.55), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
      cabin.position.y = 0.32;
      boatGroup.add(hull, cabin);
      boatGroup.position.y = -0.15;

      const bH = 2.8 + (i % 3) * 1.1;
      const cityBldg = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, bH, 1.2),
        new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          emissive: i % 2 === 0 ? 0x38bdf8 : 0xf472b6,
          emissiveIntensity: 0.35,
        })
      );
      cityBldg.position.y = bH * 0.45 - 0.5;

      holder.add(tunnelBox, boatGroup, cityBldg);
      this.midGroup.add(holder);
      this.midItems.push({ holder, tunnelBox, boatGroup, cityBldg, idx: i });
    }
  }

  _buildNearLayer() {
    this.nearItems = [];
    this.nearGroup = new THREE.Group();
    this.group.add(this.nearGroup);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const trussMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.6, roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 });

    for (let i = 0; i < 12; i++) {
      const slot = new THREE.Group();
      slot.position.set(-18 + i * 3.2, 0, -3.55);

      const tunnelPillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.5, 0.4), concreteMat);
      tunnelPillar.position.y = 2.0;

      const bridgeTruss = new THREE.Group();
      const vBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.6, 0.24), trussMat);
      vBeam.position.y = 2.0;
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.9, 0.16), trussMat);
      diag.position.set(1.5, 2.0, 0);
      diag.rotation.z = i % 2 === 0 ? 0.58 : -0.58;
      const railGuard = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.22, 0.25), steelMat);
      railGuard.position.set(1.5, 0.65, 0.1);
      bridgeTruss.add(vBeam, diag, railGuard);

      const cityPole = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 8), steelMat);
      pole.position.y = 1.8;
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      lamp.position.set(0, 3.6, 0.2);
      cityPole.add(pole, lamp);

      slot.add(tunnelPillar, bridgeTruss, cityPole);
      this.nearGroup.add(slot);
      this.nearItems.push({ slot, tunnelPillar, bridgeTruss, cityPole, idx: i });
    }
  }

  setZone(zone, instant = false) {
    this.currentZone = zone;
    this.farMat.map = this.textures[zone];
    this.farMat.needsUpdate = true;

    for (const m of this.midItems) {
      m.tunnelBox.visible = zone === SCENERY_ZONES.TUNNEL;
      m.boatGroup.visible = zone === SCENERY_ZONES.HAN_RIVER && m.idx % 2 === 0;
      m.cityBldg.visible = zone === SCENERY_ZONES.CITY_NIGHT;
    }
    for (const n of this.nearItems) {
      n.tunnelPillar.visible = zone === SCENERY_ZONES.TUNNEL;
      n.bridgeTruss.visible = zone === SCENERY_ZONES.HAN_RIVER;
      n.cityPole.visible = zone === SCENERY_ZONES.CITY_NIGHT && n.idx % 2 === 0;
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
    const order = [SCENERY_ZONES.TUNNEL, SCENERY_ZONES.HAN_RIVER, SCENERY_ZONES.CITY_NIGHT];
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
    this._applyLightingLerp(Math.min(1, dt * 2.2));
    this.textures[this.currentZone].offset.x =
      (this.textures[this.currentZone].offset.x + trainSpeed * 0.0024 * dt) % 1;

    for (const m of this.midItems) {
      m.holder.position.x -= trainSpeed * 0.42 * dt;
      if (m.holder.position.x < -20.8) m.holder.position.x += 41.6;
      if (m.boatGroup.visible) m.boatGroup.position.y = -0.15 + Math.sin(this.scrollTime * 3 + m.idx) * 0.06;
    }
    for (const n of this.nearItems) {
      n.slot.position.x -= trainSpeed * 1.15 * dt;
      if (n.slot.position.x < -19.2) n.slot.position.x += 38.4;
    }
  }
}
