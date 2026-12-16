import * as THREE from 'three';

export function buildBallastTrack(scene, makeClayMat) {
  const trackGroup = new THREE.Group();
  const gravelC = document.createElement('canvas');
  gravelC.width = 256; gravelC.height = 256;
  const gctx = gravelC.getContext('2d');
  gctx.fillStyle = '#4b4540'; gctx.fillRect(0, 0, 256, 256);
  const cols = ['#6b635b', '#38332e', '#80766d', '#57504a'];
  for (let i = 0; i < 1600; i++) {
    gctx.fillStyle = cols[i % 4];
    gctx.beginPath(); gctx.arc((i * 73) % 256, (i * 41) % 256, 2 + (i % 3), 0, Math.PI * 2); gctx.fill();
  }
  const gravelTex = new THREE.CanvasTexture(gravelC);
  gravelTex.wrapS = gravelTex.wrapT = THREE.RepeatWrapping;
  gravelTex.repeat.set(10, 4);
  gravelTex.colorSpace = THREE.SRGBColorSpace;

  const bed = new THREE.Mesh(new THREE.BoxGeometry(36, 0.35, 11.5), makeClayMat(0xffffff, { map: gravelTex, roughness: 0.88 }));
  bed.position.set(0, -0.52, 0.8);
  bed.receiveShadow = true;
  trackGroup.add(bed);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
  [-1.4, 1.4, 3.8, 5.4].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(36, 0.1, 0.09), railMat);
    rail.position.set(0, -0.3, rz);
    trackGroup.add(rail);
  });

  const sleepers = [];
  const tieMat = makeClayMat(0x5c4033, { roughness: 0.78 });
  const tieGeo = new THREE.BoxGeometry(0.32, 0.08, 2.2);
  for (let i = 0; i < 20; i++) {
    const tie = new THREE.Mesh(tieGeo, tieMat);
    tie.position.set(-17 + i * 1.8, -0.34, 4.6);
    trackGroup.add(tie);
    sleepers.push(tie);
  }
  scene.add(trackGroup);
  return { gravelTex, sleepers };
}

export function buildClayHair(type, group, makeClayMat) {
  const darkClay = makeClayMat(0x1e1b18, { roughness: 0.66 });
  if (type === 'purple_perm_visor') {
    const permMat = makeClayMat(0x6b21a8, { roughness: 0.68 });
    const puffGeo = new THREE.SphereGeometry(0.072, 10, 10);
    for (let lat = 0.15; lat < 1.8; lat += 0.42) {
      const r = Math.sin(lat) * 0.21;
      const y = Math.cos(lat) * 0.21 + 0.21;
      const steps = Math.max(5, Math.round(r * 42));
      for (let k = 0; k < steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        if (Math.sin(a) * r > 0.09 && y < 0.26) continue;
        const p = new THREE.Mesh(puffGeo, permMat);
        p.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        group.add(p);
      }
    }
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.024, 18, 1, false, -1.3, 2.6), makeClayMat(0xf43f5e, { roughness: 0.4 }));
    brim.position.set(0, 0.26, 0.1); brim.rotation.x = 0.18;
    group.add(brim);
  } else if (type === 'orange_beanie_hiker') {
    const beanieMat = makeClayMat(0xf97316, { roughness: 0.68 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), beanieMat);
    dome.position.y = 0.22;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.045, 10, 20), beanieMat);
    cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.24;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), makeClayMat(0xfef08a));
    pom.position.y = 0.45;
    group.add(dome, cuff, pom);
  } else if (type === 'balding_barcode') {
    const side = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.048, 10, 18, Math.PI * 1.25), darkClay);
    side.rotation.set(Math.PI / 2, 0, Math.PI * 0.88); side.position.set(0, 0.23, -0.01);
    group.add(side);
  } else if (type === 'messy_headtie') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), darkClay);
    cap.position.y = 0.22;
    const tieMat = makeClayMat(0xef4444);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.032, 8, 20), tieMat);
    band.rotation.x = Math.PI / 2; band.position.y = 0.27;
    const knot = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.1, 6, 8), tieMat);
    knot.position.set(0.21, 0.24, -0.05); knot.rotation.z = -0.6;
    group.add(cap, band, knot);
  } else if (type === 'idol_pink' || type === 'bob_cut') {
    const mat = type === 'idol_pink' ? makeClayMat(0xf472b6) : darkClay;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
    cap.position.y = 0.22;
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.18, 8, 12), mat);
    back.rotation.z = Math.PI / 2; back.position.set(0, 0.14, -0.11);
    group.add(cap, back);
  } else if (type === 'high_bun') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), darkClay);
    cap.position.y = 0.22;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 12, 12), darkClay);
    bun.position.set(0, 0.44, -0.04);
    group.add(cap, bun);
  } else if (type === 'cap_sport') {
    const cMat = makeClayMat(0xfacc15);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), cMat);
    crown.position.y = 0.23;
    const brim = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.18, 6, 10), cMat);
    brim.rotation.z = Math.PI / 2; brim.scale.z = 4.5; brim.position.set(0, 0.25, 0.17);
    group.add(crown, brim);
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.224, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), darkClay);
    cap.position.y = 0.22;
    const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.16, 8, 10), darkClay);
    tuft.rotation.z = Math.PI / 2.2; tuft.position.set(0.02, 0.36, 0.11);
    group.add(cap, tuft);
  }
}
