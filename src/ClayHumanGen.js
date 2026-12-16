import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';
import { SKIN_TONES, getFaceTexture } from './FaceTextureGen.js';
import { getOutfitTexture } from './HumanParts.js';
import { makeClayMat } from './SubwayCar.js';
import { buildClayHair } from './ClayProps.js';

function pickClayProfile(trait) {
  const r = Math.random();
  if (trait.id === TRAIT_TYPES.ELDER) {
    const isGranny = r < 0.52;
    return {
      skinIdx: isGranny ? 1 : 4,
      face: isGranny ? 'elder_deep' : 'elder_glasses',
      hair: isGranny ? 'purple_perm_visor' : 'orange_beanie_hiker',
      outfit: 'hiking',
      topCol: isGranny ? 0x9333ea : 0x4d7c0f,
      subCol: isGranny ? 0xf43f5e : 0xf97316,
      pantsCol: 0x334155,
      prop: isGranny ? 'floral_vest' : 'hiking_poles_pack',
    };
  }
  if (trait.id === TRAIT_TYPES.GYMBRO) {
    return {
      skinIdx: 2,
      face: 'clenched_jaw',
      hair: r < 0.65 ? 'buzz_cut' : 'cap_sport',
      outfit: 'gym_tight',
      topCol: 0xdc2626,
      subCol: 0xfacc15,
      pantsCol: 0x1f2937,
      prop: 'shaker',
    };
  }
  if (trait.id === TRAIT_TYPES.DRUNK) {
    return {
      skinIdx: 3,
      face: r < 0.55 ? 'drool_doze' : 'drunk_daze',
      hair: 'messy_headtie',
      outfit: 'drunk_shirt',
      topCol: 0xf1f5f9,
      subCol: 0xef4444,
      pantsCol: 0x1e293b,
      prop: 'soju',
    };
  }
  if (trait.id === TRAIT_TYPES.IDOL) {
    return {
      skinIdx: 0,
      face: 'idol_sparkle',
      hair: r < 0.5 ? 'idol_pink' : 'headset_youth',
      outfit: 'tweed',
      topCol: r < 0.5 ? 0xf472b6 : 0x38bdf8,
      subCol: 0xfef08a,
      pantsCol: 0xf8fafc,
      prop: 'headset',
    };
  }
  const outfits = [
    { style: 'trench', top: 0xd4a373, sub: 0x7c2d12, pants: 0x1e293b },
    { style: 'suit', top: 0x1e293b, sub: 0x2563eb, pants: 0x0f172a },
    { style: 'puffer', top: 0x1e293b, sub: 0x64748b, pants: 0x1e3a8a },
    { style: 'hoodie', top: 0x0284c7, sub: 0xe0f2fe, pants: 0x334155 },
  ];
  const o = outfits[Math.floor(Math.random() * outfits.length)];
  const hairs = ['pomade_28', 'bowl_messy', 'bob_cut', 'balding_barcode', 'high_bun'];
  const faces = ['dead_office', 'pitiful_brows', 'smug_squint', 'chubby_chin', 'stubble_beard'];
  return {
    skinIdx: [0, 1, 4][Math.floor(Math.random() * 3)],
    face: faces[Math.floor(Math.random() * faces.length)],
    hair: hairs[Math.floor(Math.random() * hairs.length)],
    outfit: o.style,
    topCol: o.top,
    subCol: o.sub,
    pantsCol: o.pants,
    prop: 'briefcase',
  };
}

export function buildClayHuman(trait, extraLargePack = false) {
  const container = new THREE.Group();
  const root = new THREE.Group();
  container.add(root);

  const prof = pickClayProfile(trait);
  const skinMat = makeClayMat(SKIN_TONES[prof.skinIdx].num, { roughness: 0.56 });
  const topMat = makeClayMat(0xffffff, { map: getOutfitTexture(prof.outfit, prof.topCol, prof.subCol), roughness: 0.62 });
  const sleeveMat = makeClayMat(prof.outfit === 'drunk_shirt' ? 0xf1f5f9 : prof.topCol);
  const pantsMat = makeClayMat(prof.pantsCol);
  const shoeMat = makeClayMat(trait.id === TRAIT_TYPES.IDOL ? 0xf8fafc : 0x1e293b, { roughness: 0.48 });

  const bw = trait.width;
  const isGym = trait.id === TRAIT_TYPES.GYMBRO;

  // Chubby 4-Head Vinyl/Claymation Proportions: Zero sharp boxes, all smooth Capsules & Spheres!
  const torsoR = (isGym ? 0.235 : 0.185) * bw;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(torsoR, 0.22, 12, 20), topMat);
  torso.position.y = 0.58;
  torso.scale.set(1.06, 1.0, 0.84);
  torso.castShadow = torso.receiveShadow = true;
  root.add(torso);

  if (isGym) {
    [-0.11 * bw, 0.11 * bw].forEach((px) => {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.125 * bw, 12, 12), sleeveMat);
      pec.position.set(px, 0.66, 0.1); pec.scale.set(1.1, 0.85, 0.75);
      root.add(pec);
    });
  }

  // Big Expressive 4-Head Clay Head (radius 0.215) + Chubby Cheeks + Round Nose + Ears
  const head = new THREE.Group();
  head.position.set(0, 0.82, 0);
  root.add(head);

  const faceMat = makeClayMat(0xffffff, { map: getFaceTexture(prof.face, prof.skinIdx, false), roughness: 0.54 });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.215, 26, 22), faceMat);
  skull.position.y = 0.21;
  skull.scale.set(1.05, 0.98, 0.98);
  skull.rotation.y = -Math.PI / 2;
  skull.castShadow = true;
  head.add(skull);

  const cheekMat = makeClayMat(0xf472b6, { roughness: 0.5, transparent: true, opacity: 0.42 });
  [-0.135, 0.135].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), cheekMat);
    cheek.position.set(cx, 0.175, 0.165); cheek.scale.z = 0.55;
    head.add(cheek);
  });

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.038, 12, 10),
    trait.id === TRAIT_TYPES.DRUNK ? makeClayMat(0xef4444) : skinMat
  );
  nose.position.set(0, 0.195, 0.218);
  head.add(nose);

  [-0.215, 0.215].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), skinMat);
    ear.position.set(ex, 0.205, 0); ear.scale.set(0.65, 1.0, 0.8);
    head.add(ear);
  });

  if (prof.prop === 'headset' || prof.hair === 'headset_youth') {
    const hpMat = makeClayMat(0x38bdf8, { roughness: 0.35 });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.022, 8, 20, Math.PI), hpMat);
    arc.position.y = 0.23;
    [-0.225, 0.225].forEach((hx) => {
      const cup = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.04, 8, 10), hpMat);
      cup.position.set(hx, 0.21, 0);
      head.add(cup);
    });
    head.add(arc);
  }

  const hairGroup = new THREE.Group();
  buildClayHair(prof.hair, hairGroup, makeClayMat);
  head.add(hairGroup);

  // Chubby Capsule Legs & Rounded Clay Pill Shoes
  const makeLeg = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.36, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * bw, 0.16, 8, 12), pantsMat);
    leg.position.y = -0.14; leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.062 * bw, 0.09, 8, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.3, 0.035); shoe.castShadow = true;
    piv.add(leg, shoe);
    root.add(piv);
    return piv;
  };

  // Chubby Capsule Arms + Soft Round Hands + Props
  const makeArm = (sx, isLeft) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.72, 0);
    const armR = isGym ? 0.075 * bw : 0.056;
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(armR, 0.17, 8, 12), isGym ? skinMat : sleeveMat);
    arm.position.y = -0.13; arm.castShadow = true;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.054, 10, 10), skinMat);
    hand.position.set(0, -0.26, 0.02);
    piv.add(arm, hand);

    if (isLeft && prof.prop === 'soju') {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.1, 8, 10), makeClayMat(0x22c55e, { roughness: 0.2 }));
      b.position.set(0, -0.3, 0.07); b.rotation.x = 0.6;
      piv.add(b);
    } else if (isLeft && prof.prop === 'hiking_poles_pack') {
      const stick = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.46, 6, 8), makeClayMat(0xf97316));
      stick.position.set(0, -0.4, 0.08);
      piv.add(stick);
    } else if (isLeft && prof.prop === 'briefcase') {
      const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, 8, 12), makeClayMat(0x451a03));
      bag.rotation.x = Math.PI / 2; bag.position.set(-0.03, -0.34, 0.02);
      piv.add(bag);
    }
    root.add(piv);
    return piv;
  };

  const legL = makeLeg(-0.095 * bw);
  const legR = makeLeg(0.095 * bw);
  const armL = makeArm(-torsoR - 0.045, true);
  const armR = makeArm(torsoR + 0.045, false);

  // Bulky Clay Backpack (for Hiker Elder or Giant Backpacker Obstacle!)
  if (extraLargePack || prof.prop === 'hiking_poles_pack') {
    const pScale = extraLargePack ? 1.55 : 1.0;
    const packMat = makeClayMat(extraLargePack ? 0xea580c : 0x15803d);
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.15 * pScale, 0.18 * pScale, 10, 14), packMat);
    pack.position.set(0, 0.64, -0.22 * pScale);
    pack.scale.set(1.15, 1.0, 0.85);
    pack.castShadow = true;
    const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * pScale, 0.24 * pScale, 8, 10), makeClayMat(0xfacc15));
    roll.rotation.z = Math.PI / 2;
    roll.position.set(0, 0.84 * pScale * 0.85 + 0.15, -0.22 * pScale);
    root.add(pack, roll);
  }

  root.scale.y = trait.height || 1.0;
  let currentPanic = false;
  const setPanicFace = (isPanic) => {
    if (currentPanic === isPanic) return;
    currentPanic = isPanic;
    faceMat.map = getFaceTexture(prof.face, prof.skinIdx, isPanic);
    faceMat.needsUpdate = true;
  };

  return { container, rig: { root, head, armL, armR, legL, legR, setPanicFace } };
}
