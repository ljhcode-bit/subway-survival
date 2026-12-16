import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';
import { SKIN_TONES, getFaceTexture } from './FaceTextureGen.js';
import { getOutfitTexture, buildHairMesh, attachHandProp } from './HumanParts.js';

function pickProfile(trait) {
  const r = Math.random();
  if (trait.id === TRAIT_TYPES.ELDER) {
    return {
      skinIdx: r < 0.5 ? 1 : 4,
      face: r < 0.5 ? 'elder_deep' : r < 0.82 ? 'elder_glasses' : 'angry_auntie',
      hair: r < 0.45 ? 'granny_perm' : r < 0.78 ? 'visor_cap' : 'balding_barcode',
      outfit: 'hiking',
      topCol: [0xea580c, 0x7e22ce, 0x16a34a, 0xdb2777][Math.floor(Math.random() * 4)],
      subCol: 0xfacc15,
      pantsCol: 0x1e293b,
      noseType: r < 0.5 ? 'bulb' : 'hook',
    };
  }
  if (trait.id === TRAIT_TYPES.GYMBRO) {
    return {
      skinIdx: 2,
      face: r < 0.6 ? 'clenched_jaw' : 'smug_squint',
      hair: r < 0.65 ? 'buzz_cut' : 'cap_sport',
      outfit: 'gym_tight',
      topCol: r < 0.5 ? 0xb91c1c : 0x111827,
      subCol: 0xfacc15,
      pantsCol: 0x374151,
      noseType: 'sharp',
    };
  }
  if (trait.id === TRAIT_TYPES.DRUNK) {
    return {
      skinIdx: 3,
      face: r < 0.65 ? 'drunk_daze' : 'drool_doze',
      hair: 'messy_headtie',
      outfit: 'drunk_shirt',
      topCol: 0xe2e8f0,
      subCol: 0xdc2626,
      pantsCol: 0x1e293b,
      noseType: 'bulb_red',
    };
  }
  if (trait.id === TRAIT_TYPES.IDOL) {
    return {
      skinIdx: 0,
      face: 'idol_sparkle',
      hair: r < 0.4 ? 'idol_dyed' : r < 0.75 ? 'long_wave' : 'high_bun',
      outfit: 'tweed',
      topCol: r < 0.5 ? 0xf472b6 : 0xc084fc,
      subCol: 0xfef08a,
      pantsCol: 0xf8fafc,
      noseType: 'sharp',
    };
  }
  const outfits = [
    { style: 'suit', top: 0x1e293b, sub: 0x2563eb, pants: 0x0f172a },
    { style: 'trench', top: 0xc2a378, sub: 0x7c2d12, pants: 0x1e293b },
    { style: 'puffer', top: 0x18181b, sub: 0x52525b, pants: 0x1e3a8a },
    { style: 'hoodie', top: 0x3b82f6, sub: 0x93c5fd, pants: 0x334155 },
    { style: 'plaid', top: 0x991b1b, sub: 0xfca5a5, pants: 0x1e3a8a },
  ];
  const o = outfits[Math.floor(Math.random() * outfits.length)];
  const hairs = ['pomade_28', 'bowl_messy', 'bob_cut', 'long_wave', 'balding_barcode', 'high_bun', 'cap_sport'];
  const faces = ['dead_office', 'pitiful_brows', 'smug_squint', 'chubby_chin', 'stubble_beard', 'drool_doze', 'nerd_thick'];
  return {
    skinIdx: [0, 1, 4][Math.floor(Math.random() * 3)],
    face: faces[Math.floor(Math.random() * faces.length)],
    hair: hairs[Math.floor(Math.random() * hairs.length)],
    outfit: o.style,
    topCol: o.top,
    subCol: o.sub,
    pantsCol: o.pants,
    noseType: ['sharp', 'bulb', 'hook'][Math.floor(Math.random() * 3)],
  };
}

export function buildSemiRealisticHuman(trait) {
  const container = new THREE.Group();
  const root = new THREE.Group();
  container.add(root);

  const prof = pickProfile(trait);
  const skinMat = new THREE.MeshStandardMaterial({ color: SKIN_TONES[prof.skinIdx].num, roughness: 0.46 });
  const topMat = new THREE.MeshStandardMaterial({ map: getOutfitTexture(prof.outfit, prof.topCol, prof.subCol), roughness: 0.58 });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: prof.outfit === 'hiking' ? prof.subCol : prof.outfit === 'drunk_shirt' ? 0xe2e8f0 : prof.topCol,
    roughness: 0.58,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: prof.pantsCol, roughness: 0.68 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: trait.id === TRAIT_TYPES.IDOL ? 0xf8fafc : 0x1f2937, roughness: 0.42 });

  const bw = trait.width;
  const bh = trait.height || 1.0;

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.155 * bw, 0.14 * bw, 0.16, 16), pantsMat);
  pelvis.position.y = 0.46; pelvis.scale.z = 0.76; pelvis.castShadow = true;

  const chestWTop = trait.id === TRAIT_TYPES.GYMBRO ? 0.235 * bw : 0.185 * bw;
  // CylinderGeometry UV: front (+Z) is at U=0.5 (x=128) with default rotation.y=0!
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(chestWTop, 0.155 * bw, 0.4, 18), topMat);
  torso.position.y = 0.72; torso.scale.z = 0.74; torso.castShadow = true;

  if (prof.outfit === 'puffer' || prof.outfit === 'trench') {
    const coatLower = new THREE.Mesh(new THREE.CylinderGeometry(0.165 * bw, 0.19 * bw, 0.28, 16), topMat);
    coatLower.position.y = 0.43; coatLower.scale.z = 0.78;
    root.add(coatLower);
  }
  if (trait.id === TRAIT_TYPES.GYMBRO) {
    const traps = new THREE.Mesh(new THREE.SphereGeometry(0.14 * bw, 12, 10), sleeveMat);
    traps.position.set(0, 0.91, -0.02); traps.scale.set(1.3, 0.55, 0.75);
    root.add(traps);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.1, 12), skinMat);
  neck.position.y = 0.95;
  root.add(pelvis, torso, neck);

  const head = new THREE.Group();
  head.position.set(0, 0.98, 0);
  root.add(head);

  const faceMat = new THREE.MeshStandardMaterial({ map: getFaceTexture(prof.face, prof.skinIdx, false), roughness: 0.44 });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.162, 24, 20), faceMat);
  headMesh.position.y = 0.165; headMesh.scale.set(0.96, 1.08, 0.95); headMesh.rotation.y = -Math.PI / 2; headMesh.castShadow = true;
  head.add(headMesh);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), skinMat);
  jaw.position.set(0, 0.075, 0.032);
  jaw.scale.set(prof.face === 'clenched_jaw' || prof.face === 'chubby_chin' ? 1.18 : 0.95, 0.75, 0.95);
  head.add(jaw);

  const noseMat = prof.noseType === 'bulb_red' ? new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.4 }) : skinMat;
  const nose = new THREE.Mesh(prof.noseType === 'sharp' ? new THREE.ConeGeometry(0.024, 0.062, 8) : new THREE.SphereGeometry(0.028, 10, 8), noseMat);
  nose.position.set(0, 0.152, 0.158);
  if (prof.noseType === 'sharp') nose.rotation.x = Math.PI * 0.45;
  if (prof.noseType === 'hook') nose.scale.set(0.85, 1.35, 1.25);
  head.add(nose);

  [-0.155, 0.155].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), skinMat);
    ear.position.set(ex, 0.165, 0); ear.scale.set(0.55, 1.15, 0.8);
    head.add(ear);
  });

  if (trait.id === TRAIT_TYPES.IDOL) {
    const headphone = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.018, 8, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.5, roughness: 0.25 }));
    headphone.rotation.x = Math.PI / 2; headphone.position.y = 0.93;
    root.add(headphone);
    const shades = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.048, 0.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.8 }));
    shades.position.set(0, 0.27, 0.13); shades.rotation.x = -0.25;
    head.add(shades);
  }

  const hairGroup = new THREE.Group();
  buildHairMesh(prof.hair, hairGroup);
  head.add(hairGroup);

  const makeLeg = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.44, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.058 * bw, 0.15, 6, 10), pantsMat);
    thigh.position.y = -0.11; thigh.castShadow = true;
    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.048 * bw, 0.15, 6, 10), pantsMat);
    calf.position.y = -0.28; calf.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095 * bw, 0.068, 0.175), shoeMat);
    shoe.position.set(0, -0.4, 0.032); shoe.castShadow = true;
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1 * bw, 0.02, 0.182), new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
    sole.position.set(0, -0.428, 0.032);
    piv.add(thigh, calf, shoe, sole);
    root.add(piv);
    return piv;
  };

  const makeArm = (sx, isLeft) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.88, 0);
    const isShort = trait.id === TRAIT_TYPES.GYMBRO;
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(isShort ? 0.064 * bw : 0.048, 0.14, 6, 10), sleeveMat);
    upper.position.y = -0.09; upper.castShadow = true;
    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(isShort ? 0.054 * bw : 0.042, 0.14, 6, 10), isShort ? skinMat : sleeveMat);
    fore.position.set(0, -0.24, 0.02);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    hand.position.set(0, -0.34, 0.03);
    piv.add(upper, fore, hand);
    if (isLeft) attachHandProp(piv, trait.id);
    root.add(piv);
    return piv;
  };

  const legL = makeLeg(-0.088 * bw);
  const legR = makeLeg(0.088 * bw);
  const armL = makeArm(-chestWTop - 0.045, true);
  const armR = makeArm(chestWTop + 0.045, false);

  if (trait.id === TRAIT_TYPES.ELDER || (trait.id === TRAIT_TYPES.OFFICE && Math.random() < 0.45)) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.14), new THREE.MeshStandardMaterial({ color: trait.id === TRAIT_TYPES.ELDER ? prof.topCol : 0x1e293b, roughness: 0.6 }));
    pack.position.set(0, 0.72, -0.17); pack.castShadow = true;
    root.add(pack);
  }

  root.scale.y = bh;
  let currentPanic = false;
  const setPanicFace = (isPanic) => {
    if (currentPanic === isPanic) return;
    currentPanic = isPanic;
    faceMat.map = getFaceTexture(prof.face, prof.skinIdx, isPanic);
    faceMat.needsUpdate = true;
  };

  return { container, rig: { root, head, armL, armR, legL, legR, setPanicFace } };
}
