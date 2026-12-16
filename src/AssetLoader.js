import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TRAIT_TYPES } from './Config.js';
import { getFaceTexture } from './FaceTextureGen.js';

const loader = new GLTFLoader();
const glbCache = new Map();

const ALL_GLBS = [
  'char_worker.glb',
  'char_giant.glb',
  'char_elder.glb',
  'char_drunk.glb',
  'char_idol.glb',
  'acc_hipster.glb',
  'seat_bench.glb',
  'hand_strap.glb',
  'suitcase.glb',
  'cart.glb',
];

export function preloadCharacterModels() {
  const baseUrl = import.meta.env.BASE_URL || './';
  return Promise.all(
    ALL_GLBS.map(
      (file) =>
        new Promise((resolve) => {
          loader.load(
            `${baseUrl}models/${file}`,
            (gltf) => {
              gltf.scene.traverse((c) => {
                if (c.isMesh) {
                  c.castShadow = true;
                  c.receiveShadow = true;
                  if (c.material) {
                    c.material.roughness = Math.max(0.55, c.material.roughness ?? 0.58);
                    c.material.envMapIntensity = 0.35;
                  }
                }
              });
              glbCache.set(file, gltf.scene);
              resolve(gltf.scene);
            },
            undefined,
            (err) => {
              console.error('Failed loading GLB:', file, err);
              resolve(null);
            }
          );
        })
    )
  );
}

export function clonePropGLB(filename) {
  const src = glbCache.get(filename);
  return src ? src.clone(true) : new THREE.Group();
}

const PERSONA_VARIANTS = {
  dev: { top: 0x1d4ed8, sub: 0x93c5fd, face: 'dead_office', skinIdx: 0, addHipsterAcc: false },
  student: { top: 0x0284c7, sub: 0xfacc15, face: 'pitiful_brows', skinIdx: 1, addHipsterAcc: true },
  office: { top: 0x1e293b, sub: 0x2563eb, face: 'stubble_beard', skinIdx: 1, addHipsterAcc: false },
  hipster: { top: 0x7c3aed, sub: 0x34d399, face: 'smug_squint', skinIdx: 0, addHipsterAcc: true },
  gym: { top: 0xdc2626, sub: 0xfacc15, face: 'clenched_jaw', skinIdx: 2, addHipsterAcc: false },
  elder: { top: 0x4d7c0f, sub: 0xf97316, face: 'elder_deep', skinIdx: 4, addHipsterAcc: false },
  drunk: { top: 0xe2e8f0, sub: 0xef4444, face: 'drunk_daze', skinIdx: 3, addHipsterAcc: false },
  idol: { top: 0xec4899, sub: 0xfef08a, face: 'idol_sparkle', skinIdx: 0, addHipsterAcc: false },
};

const PALETTE_TOPS = [0x1e293b, 0xb45309, 0x0f766e, 0x6d28d9, 0xbe123c, 0x374151, 0x15803d];

export function createCharacterVisual(trait, customPersona = null, extraLargePack = false) {
  const container = new THREE.Group();
  const src = glbCache.get(trait.glb);
  if (!src) return { container, rig: {} };

  const root = src.clone(true);
  container.add(root);

  // Determine commercial district persona variant (IT Dev, Hongdae Student, Euljiro Suit, Seongsu Hipster, etc.)
  let personaKey = customPersona || trait.persona || 'office';
  if (!customPersona && trait.id === TRAIT_TYPES.OFFICE) {
    const r = Math.random();
    personaKey = r < 0.3 ? 'dev' : r < 0.55 ? 'student' : r < 0.75 ? 'hipster' : 'office';
  }
  const pv = PERSONA_VARIANTS[personaKey] || PERSONA_VARIANTS.office;
  const facePreset = trait.id === TRAIT_TYPES.ELDER && Math.random() < 0.45 ? 'elder_glasses' : pv.face;
  const topTint = customPersona ? pv.top : trait.id === TRAIT_TYPES.OFFICE ? PALETTE_TOPS[Math.floor(Math.random() * PALETTE_TOPS.length)] : pv.top;

  let faceMat = null;
  root.traverse((c) => {
    if (!c.isMesh) return;
    c.material = c.material.clone();
    if (c.name === 'FaceMesh') {
      c.material.color.setHex(0xffffff);
      c.material.map = getFaceTexture(facePreset, pv.skinIdx, 'normal');
      c.material.roughness = 0.48;
      c.material.clearcoat = 0.16;
      c.material.needsUpdate = true;
      faceMat = c.material;
    } else if (c.name === 'Torso' || c.name.startsWith('Arm_')) {
      if (trait.id !== TRAIT_TYPES.GYMBRO && trait.id !== TRAIT_TYPES.DRUNK) {
        c.material.color.setHex(topTint);
      }
      c.material.clearcoat = 0.18;
      c.material.clearcoatRoughness = 0.45;
    } else {
      c.material.clearcoat = 0.16;
      c.material.clearcoatRoughness = 0.45;
    }
  });

  const head = root.getObjectByName('HeadPivot') || null;
  const armL = root.getObjectByName('ArmPivot_L') || null;
  const armR = root.getObjectByName('ArmPivot_R') || null;
  const legL = root.getObjectByName('LegPivot_L') || null;
  const legR = root.getObjectByName('LegPivot_R') || null;
  const bagPivot = root.getObjectByName('BagPivot') || null;

  // Attach Seongsu Hipster / Hongdae Student Beanie + Headset GLB accessory!
  if (pv.addHipsterAcc && head && glbCache.has('acc_hipster.glb')) {
    const acc = clonePropGLB('acc_hipster.glb');
    head.add(acc);
  }

  if (extraLargePack && bagPivot) {
    bagPivot.scale.setScalar(1.65);
  }

  let curState = 'normal';
  const setFaceState = (nextState) => {
    if (!faceMat || curState === nextState) return;
    curState = nextState;
    faceMat.map = getFaceTexture(facePreset, pv.skinIdx, nextState);
    faceMat.needsUpdate = true;
  };

  return {
    container,
    persona: personaKey,
    rig: { root, head, armL, armR, legL, legR, bagPivot, setFaceState },
  };
}
