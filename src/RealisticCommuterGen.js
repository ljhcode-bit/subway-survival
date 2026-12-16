import * as THREE from 'three';
import { TRAIT_TYPES } from './Config.js';
import { SKIN_TONES, FACE_FEATURES, getFaceDecalTexture } from './FaceDecalGen.js';
import { HAIR_COLORS, HAIR_STYLES, getLayeredClothTexture, buildSmoothHair, buildFaceGlassesOrMask } from './CommuterOutfits.js';

// Authentic Seoul Subway Muted & Sophisticated Commuter Palette (24 distinct outer colors -> 0% duplicate clones!)
const SEOUL_OUTER_PALETTE = [
  0x18181b, // 매트 블랙
  0x27272a, // 딥 차콜
  0x1e293b, // 다크 네이비
  0x334155, // 슬레이트 네이비
  0x3f3f46, // 스모크 그레이
  0x57534e, // 웜 스톤 그레이
  0xc6b399, // 트렌치 베이지
  0xd6cbbd, // 오트밀 크림
  0x8c7a6b, // 모카 토프
  0x4a3b32, // 에스프레소 브라운
  0x3f4e3c, // 딥 카키 올리브
  0x4d5d53, // 세이지 카키
  0x2b4257, // 데님 인디고
  0x642b35, // 톤다운 버건디
  0x4c3d4f, // 뮤트 플럼 차콜
  0x78716c, // 애쉬 그레이
  0x263238, // 미드나잇 차콜
  0x9a8c7d, // 샌드 베이지
  0x374151, // 어반 그레이
  0x1f2421, // 카본 블랙
  0x52525b, // 징크 그레이
  0xb5a898, // 라이트 그레이시 베이지
  0x2c3e50, // 옥스포드 네이비
  0x5c4033, // 다크 월넛
];

const PANTS_PALETTE = [0x18181b, 0x1e293b, 0x27272a, 0x334155, 0x283c52, 0x44403c, 0xd6cbbd];
const HEIGHT_STEPS = [0.88, 0.91, 0.94, 0.97, 1.0, 1.03, 1.06, 1.09, 1.11];

let deckCursor = 0;
let uniqueDeck = [];

export function resetUniqueCommuterDeck() {
  deckCursor = 0;
  uniqueDeck = [];
  // Build 32 guaranteed-unique appearance cards and Fisher-Yates shuffle!
  for (let i = 0; i < 32; i++) {
    uniqueDeck.push({
      uid: i,
      skinIdx: i % SKIN_TONES.length,
      featIdx: (i * 3 + 1) % FACE_FEATURES.length,
      hairStyleIdx: (i * 5 + 2) % HAIR_STYLES.length,
      hairColIdx: (i * 7 + 1) % HAIR_COLORS.length,
      outerCol: SEOUL_OUTER_PALETTE[i % SEOUL_OUTER_PALETTE.length] + (i >= 24 ? 0x030303 : 0),
      pantsCol: PANTS_PALETTE[(i * 3) % PANTS_PALETTE.length],
      heightScale: HEIGHT_STEPS[i % HEIGHT_STEPS.length],
      buildOffset: ((i % 5) - 2) * 0.045, // Lean student (-0.09) to Stocky middle-age (+0.09)
    });
  }
  for (let i = uniqueDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [uniqueDeck[i], uniqueDeck[j]] = [uniqueDeck[j], uniqueDeck[i]];
  }
}

function drawNextAppearance(trait, customPersona) {
  if (!uniqueDeck.length || deckCursor >= uniqueDeck.length) resetUniqueCommuterDeck();
  const card = { ...uniqueDeck[deckCursor++] };

  let persona = customPersona || trait.persona || 'office';
  if (trait.id === TRAIT_TYPES.ELDER) {
    card.skinIdx = [1, 4, 7][card.uid % 3];
    card.featIdx = [9, 10, 11][card.uid % 3];
    card.hairStyle = ['elder_soft_wave', 'mid_thinning_28', 'ballcap_low'][card.uid % 3];
    card.hairHex = [0xa8a6a2, 0x5e5d5c, 0x3b2b22][card.uid % 3];
    card.outfit = 'elder_vest';
    card.outerCol = [0x3f4e3c, 0x2b4257, 0x642b35, 0x4a3b32][card.uid % 4] + card.uid * 0x010101;
    card.innerCol = 0xd6cbbd;
    card.heightScale = 0.88 + (card.uid % 4) * 0.022;
    card.acc = card.uid % 2 === 0 ? 'reading_half' : 'none';
  } else if (trait.id === TRAIT_TYPES.GYMBRO) {
    card.skinIdx = [2, 3, 6][card.uid % 3];
    card.featIdx = 15;
    card.hairStyle = ['ivy_crew', 'ballcap_low', 'two_block_dandy'][card.uid % 3];
    card.hairHex = HAIR_COLORS[card.uid % 3];
    card.outfit = 'gym_comp';
    card.outerCol = [0x1f2421, 0x1e293b, 0x27272a][card.uid % 3] + card.uid * 0x010101;
    card.innerCol = 0x52525b;
    card.pantsCol = 0x52525b;
    card.heightScale = 1.05 + (card.uid % 3) * 0.025;
    card.acc = 'none';
  } else if (trait.id === TRAIT_TYPES.DRUNK) {
    card.skinIdx = 5;
    card.featIdx = 16;
    card.hairStyle = ['mid_thinning_28', 'garma_perm', 'two_block_dandy'][card.uid % 3];
    card.hairHex = HAIR_COLORS[card.uid % 4];
    card.outfit = 'drunk_shirt';
    card.outerCol = 0xe2e8f0 - card.uid * 0x010101;
    card.innerCol = 0x991b1b;
    card.acc = card.uid % 2 === 0 ? 'silver_glasses' : 'chin_mask';
  } else if (trait.id === TRAIT_TYPES.IDOL) {
    card.skinIdx = [0, 4][card.uid % 2];
    card.featIdx = 12;
    card.hairStyle = ['long_straight', 'medium_bob', 'garma_perm', 'claw_low_bun'][card.uid % 4];
    card.hairHex = HAIR_COLORS[[2, 3, 8, 9, 10][card.uid % 5]];
    card.outfit = 'coat';
    card.outerCol = [0xd6cbbd, 0xc6b399, 0x27272a, 0x642b35][card.uid % 4] + card.uid * 0x010101;
    card.innerCol = 0xf8fafc;
    card.heightScale = 0.98 + (card.uid % 4) * 0.025;
    card.acc = 'none';
  } else {
    const outfitsByPersona = {
      dev: ['hoodie', 'plaid', 'puffer'],
      student: ['hoodie', 'cardigan', 'puffer'],
      hipster: ['coat', 'cardigan', 'plaid'],
      office: ['suit', 'coat', 'puffer'],
    };
    const pool = outfitsByPersona[persona] || outfitsByPersona.office;
    card.outfit = pool[card.uid % pool.length];
    card.hairStyle = HAIR_STYLES[card.hairStyleIdx];
    if (card.hairStyle === 'elder_soft_wave') card.hairStyle = 'medium_bob';
    card.hairHex = HAIR_COLORS[persona === 'hipster' ? 8 + (card.uid % 3) : card.hairColIdx % 6];
    card.innerCol = [0xf1f5f9, 0xd6cbbd, 0x334155, 0x642b35][card.uid % 4];
    card.acc = ['none', 'horn_glasses', 'silver_glasses', 'chin_mask', 'none'][card.uid % 5];
  }
  return card;
}

// Smooth Egg-Shaped Cranium + Tapered Torso Geometry Helpers (ZERO extra balls!)
function makeEggHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.146, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Slightly narrower chin (-Y) & gentle anatomical jawline without adding separate cheek spheres!
    const chinFactor = y < 0 ? 1.0 + y * 1.15 : 1.0 - y * 0.18;
    x *= THREE.MathUtils.clamp(chinFactor, 0.74, 1.02) * 0.95;
    z *= y < 0 ? THREE.MathUtils.clamp(1.0 + y * 0.6, 0.84, 1.04) : 1.0;
    if (y < -0.04 && z > 0.04) z += 0.012; // Subtle chin projection
    pos.setXYZ(i, x, y * 1.1, z);
  }
  geo.computeVertexNormals();
  return geo;
}
const EGG_HEAD_GEO = makeEggHeadGeometry();
// Curved 80-degree front facial decal patch (sits flush 1.5mm over front face -> ZERO 360° eye stretching!)
const FACE_DECAL_GEO = (() => {
  const geo = new THREE.PlaneGeometry(0.22, 0.22, 16, 16);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Project smoothly onto the front contour of the egg head (radius ~0.146) so U=0..1 maps 1:1 left-to-right!
    const rY = Math.min(0.95, Math.abs(y) / 0.16);
    const chinFactor = y < 0 ? THREE.MathUtils.clamp(1.0 + y * 1.15, 0.74, 1.02) : 1.0 - y * 0.18;
    const rx = 0.141 * chinFactor;
    const rz = 0.15 * Math.sqrt(Math.max(0.08, 1 - rY * rY * 0.75));
    const zCurve = Math.sqrt(Math.max(0.01, 1 - Math.min(0.92, (x / rx) ** 2))) * rz;
    pos.setXYZ(i, x, y, zCurve + (y < -0.04 ? 0.012 : 0.004));
  }
  geo.computeVertexNormals();
  return geo;
})();

export function buildRealisticCommuter(trait, customPersona = null, extraLargePack = false) {
  const container = new THREE.Group();
  const root = new THREE.Group();
  container.add(root);

  const card = drawNextAppearance(trait, customPersona);
  const skin = SKIN_TONES[card.skinIdx];
  const isGym = trait.id === TRAIT_TYPES.GYMBRO;

  const skinMat = new THREE.MeshStandardMaterial({ color: skin.num, roughness: 0.58, metalness: 0.02 });
  const clothTex = getLayeredClothTexture(card.outfit, card.outerCol, card.innerCol);
  const topMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.72, metalness: 0.03 });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: card.outfit === 'elder_vest' ? card.innerCol : card.outfit === 'drunk_shirt' ? 0xe5e7eb : card.outerCol,
    roughness: 0.74,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: card.pantsCol, roughness: 0.78 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: card.uid % 3 === 0 ? 0xf1f5f9 : 0x1c1917, roughness: 0.52 });

  // 1. Natural 5.5-Head Tapered Torso & Pelvis (V-taper athletic torso for Gymbro, subtle belly for middle-age, ZERO chest balls!)
  const shoulderW = isGym ? 0.215 : 0.158 + card.buildOffset * 0.35;
  const waistW = isGym ? 0.148 : 0.138 + Math.max(0, card.buildOffset) * 0.65;

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(waistW, waistW * 0.92, 0.15, 18), pantsMat);
  pelvis.position.y = 0.48; pelvis.scale.z = 0.74; pelvis.castShadow = true;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(shoulderW, waistW, 0.42, 22), topMat);
  torso.position.y = 0.74; torso.scale.z = isGym ? 0.78 : 0.72;
  torso.castShadow = torso.receiveShadow = true;

  // Rounded natural shoulder deltoid cap (single continuous upper-chest lathe bridge, NOT protruding spheres!)
  const collarBridge = new THREE.Mesh(new THREE.CylinderGeometry(0.068, shoulderW * 0.98, 0.075, 20), sleeveMat);
  collarBridge.position.y = 0.975; collarBridge.scale.z = 0.72;

  if (card.outfit === 'coat' || card.outfit === 'puffer') {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(waistW * 1.03, waistW * 1.14, 0.26, 18), topMat);
    skirt.position.y = 0.46; skirt.scale.z = 0.76;
    root.add(skirt);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.09, 14), skinMat);
  neck.position.y = 1.03;
  root.add(pelvis, torso, collarBridge, neck);

  // 2. Smooth Egg-Shaped Head + Distortion-Free Front Face Decal + Subtle Nose Bridge + Ears + 12 Realistic Hairs
  const head = new THREE.Group();
  head.position.set(0, 1.05, 0);
  root.add(head);

  const cranium = new THREE.Mesh(EGG_HEAD_GEO, skinMat);
  cranium.position.y = 0.165;
  cranium.castShadow = true;

  const decalMat = new THREE.MeshStandardMaterial({
    map: getFaceDecalTexture(card.featIdx, card.skinIdx, 'normal'),
    transparent: true,
    roughness: 0.56,
    depthWrite: false,
  });
  const faceDecal = new THREE.Mesh(FACE_DECAL_GEO, decalMat);
  faceDecal.position.y = 0.165;

  // Subtle anatomical nose bridge (tapered prism/cone blended smoothly, NOT a clown ball!)
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.048, 8), skinMat);
  nose.position.set(0, 0.156, 0.146);
  nose.rotation.x = Math.PI * 0.36;

  [-0.138, 0.138].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), skinMat);
    ear.position.set(ex, 0.162, -0.005); ear.scale.set(0.48, 1.18, 0.75);
    head.add(ear);
  });

  const hairMesh = buildSmoothHair(card.hairStyle, card.hairHex, card.outerCol);
  buildFaceGlassesOrMask(card.acc, head);
  head.add(cranium, faceDecal, nose, hairMesh);

  // 3. Natural Multi-Segment Limbs & Everyday Commuter Bags
  const makeLeg = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.45, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.31, 8, 12), pantsMat);
    leg.position.y = -0.2; leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.085, 8, 12), shoeMat);
    shoe.rotation.x = Math.PI / 2; shoe.position.set(0, -0.4, 0.03); shoe.castShadow = true;
    piv.add(leg, shoe);
    root.add(piv);
    return piv;
  };

  const makeArm = (sx) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 0.92, 0);
    const armR = isGym ? 0.058 : 0.043;
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(armR, isGym ? 0.11 : 0.25, 8, 12), sleeveMat);
    sleeve.position.y = isGym ? -0.08 : -0.15; sleeve.castShadow = true;
    piv.add(sleeve);
    if (isGym) {
      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.15, 8, 12), skinMat);
      forearm.position.y = -0.21;
      piv.add(forearm);
    }
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), skinMat);
    hand.position.set(0, -0.31, 0.015);
    piv.add(hand);
    root.add(piv);
    return piv;
  };

  const legL = makeLeg(-0.078);
  const legR = makeLeg(0.078);
  const armL = makeArm(-shoulderW - 0.032);
  const armR = makeArm(shoulderW + 0.032);

  // BagPivot for realistic commuting bag (hugged to chest during Real Alighter tell!)
  const bagPivot = new THREE.Group();
  bagPivot.position.set(0, 0.62, 0);
  root.add(bagPivot);

  const bagMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.6 });
  if (extraLargePack || trait.id === TRAIT_TYPES.ELDER || card.outfit === 'hoodie') {
    const ps = extraLargePack ? 1.55 : 1.0;
    const pack = new THREE.Mesh(new THREE.CapsuleGeometry(0.11 * ps, 0.16 * ps, 8, 14), bagMat);
    pack.position.set(0, 0.1, -0.16 * ps); pack.scale.set(1.15, 1, 0.72); pack.castShadow = true;
    bagPivot.add(pack);
  } else if (card.outfit === 'suit' || card.outfit === 'coat') {
    const briefcase = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.28), new THREE.MeshStandardMaterial({ color: 0x3b2b22, roughness: 0.48 }));
    briefcase.position.set(-shoulderW - 0.05, -0.22, 0.02);
    bagPivot.add(briefcase);
  }

  // Apply individualized height & subtle build scale!
  const wScale = isGym ? 1.18 : 1.0 + card.buildOffset * 0.4;
  root.scale.set(wScale, card.heightScale, wScale);

  let curState = 'normal';
  const setFaceState = (nextState) => {
    if (curState === nextState) return;
    curState = nextState;
    decalMat.map = getFaceDecalTexture(card.featIdx, card.skinIdx, nextState);
    decalMat.needsUpdate = true;
  };

  return {
    container,
    appearanceSignature: `${card.skinIdx}_${card.hairStyle}_${card.hairHex}_${card.outerCol}`,
    heightScale: card.heightScale,
    appearanceCard: card,
    rig: { root, head, armL, armR, legL, legR, bagPivot, setFaceState },
  };
}
