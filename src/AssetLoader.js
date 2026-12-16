import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { TRAIT_TYPES } from './Config.js';

const loader = new GLTFLoader();
const glbCache = new Map();
const sharedClips = new Map();

// 20 Authentic Meshy PBR Rigged Korean Commuters (1.56m ~ 1.87m, 0% primitive shapes!)
export const PED_MANIFEST = [
  { id: 'ped_01', file: 'peds/ped_01.glb', gender: 'M', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.74 },
  { id: 'ped_02', file: 'peds/ped_02.glb', gender: 'F', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.65 },
  { id: 'ped_03', file: 'peds/ped_03.glb', gender: 'M', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.64 },
  { id: 'ped_04', file: 'peds/ped_04.glb', gender: 'F', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.56 },
  { id: 'ped_05', file: 'peds/ped_05.glb', gender: 'M', role: 'gym',     trait: TRAIT_TYPES.GYMBRO, h: 1.85 },
  { id: 'ped_06', file: 'peds/ped_06.glb', gender: 'M', role: 'student', trait: TRAIT_TYPES.OFFICE, h: 1.77 },
  { id: 'ped_07', file: 'peds/ped_07.glb', gender: 'M', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.73 },
  { id: 'ped_08', file: 'peds/ped_08.glb', gender: 'M', role: 'drunk',   trait: TRAIT_TYPES.DRUNK,  h: 1.71 },
  { id: 'ped_09', file: 'peds/ped_09.glb', gender: 'F', role: 'hipster', trait: TRAIT_TYPES.OFFICE, h: 1.67 },
  { id: 'ped_10', file: 'peds/ped_10.glb', gender: 'M', role: 'hipster', trait: TRAIT_TYPES.IDOL,   h: 1.81 },
  { id: 'ped_11', file: 'peds/ped_11.glb', gender: 'F', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.69 },
  { id: 'ped_12', file: 'peds/ped_12.glb', gender: 'M', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.74 },
  { id: 'ped_13', file: 'peds/ped_13.glb', gender: 'M', role: 'student', trait: TRAIT_TYPES.OFFICE, h: 1.72 },
  { id: 'ped_14', file: 'peds/ped_14.glb', gender: 'M', role: 'idol',    trait: TRAIT_TYPES.IDOL,   h: 1.84 },
  { id: 'ped_15', file: 'peds/ped_15.glb', gender: 'F', role: 'idol',    trait: TRAIT_TYPES.IDOL,   h: 1.68 },
  { id: 'ped_16', file: 'peds/ped_16.glb', gender: 'F', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.61 },
  { id: 'ped_17', file: 'peds/ped_17.glb', gender: 'M', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.76 },
  { id: 'ped_18', file: 'peds/ped_18.glb', gender: 'M', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.67 },
  { id: 'ped_19', file: 'peds/ped_19.glb', gender: 'F', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.63 },
  { id: 'ped_20', file: 'peds/ped_20.glb', gender: 'M', role: 'gym',     trait: TRAIT_TYPES.GYMBRO, h: 1.87 },
];

const PROP_GLBS = ['seat_bench.glb', 'hand_strap.glb', 'suitcase.glb', 'cart.glb'];
let deckPool = [];

export function resetUniqueCommuterDeck() {
  deckPool = [...PED_MANIFEST];
  for (let i = deckPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deckPool[i], deckPool[j]] = [deckPool[j], deckPool[i]];
  }
}

export function getLoadedPedCount() {
  return PED_MANIFEST.filter((p) => glbCache.has(p.file)).length;
}

function optimizeMaterialVRAM(mat) {
  if (!mat) return;
  const downsample = (tex, maxDim) => {
    if (!tex || !tex.image || tex.userData?.vramOptimized) return;
    const img = tex.image;
    const w = img.width || img.videoWidth || 0;
    const h = img.height || img.videoHeight || 0;
    if (w > maxDim || h > maxDim) {
      const c = document.createElement('canvas');
      c.width = maxDim;
      c.height = maxDim;
      c.getContext('2d').drawImage(img, 0, 0, maxDim, maxDim);
      if (typeof img.close === 'function') img.close(); // Release 2K ImageBitmap GPU memory immediately!
      tex.image = c;
      tex.needsUpdate = true;
    }
    tex.userData = { ...(tex.userData || {}), vramOptimized: true };
  };
  downsample(mat.map, 512);
  downsample(mat.normalMap, 256);
  downsample(mat.roughnessMap, 256);
  downsample(mat.metalnessMap, 256);
}

export async function preloadCharacterModels() {
  const baseUrl = import.meta.env.BASE_URL || './';
  const allFiles = [...PED_MANIFEST.map((p) => p.file), ...PROP_GLBS];

  const clipsPromise = fetch(`${baseUrl}models/peds/anims/shared_clips.json`)
    .then((r) => r.json())
    .then((bundle) => {
      for (const [key, clipJson] of Object.entries(bundle)) {
        for (const t of clipJson.tracks) {
          const dotIdx = t.name.lastIndexOf('.');
          const nodeName = THREE.PropertyBinding.sanitizeNodeName(t.name.slice(0, dotIdx));
          t.name = `${nodeName}${t.name.slice(dotIdx)}`;
        }
        sharedClips.set(key, THREE.AnimationClip.parse(clipJson));
      }
    })
    .catch((err) => console.error('Failed loading shared Meshy clips:', err));

  // Controlled 6-worker concurrency pool with live HUD progress indicator
  let cursor = 0;
  let doneCount = 0;
  const phaseEl = typeof document !== 'undefined' ? document.getElementById('phase-pill') : null;
  const loadOne = (file) =>
    new Promise((resolve) => {
      loader.load(
        `${baseUrl}models/${file}`,
        (gltf) => {
          gltf.scene.updateMatrixWorld(true);
          const rawBox = new THREE.Box3().setFromObject(gltf.scene);
          gltf.scene.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
              c.frustumCulled = false;
              if (c.material) {
                c.material.envMapIntensity = 0.65;
                optimizeMaterialVRAM(c.material);
              }
            }
          });
          glbCache.set(file, { scene: gltf.scene, animations: gltf.animations || [], rawBox });
          doneCount++;
          if (phaseEl) phaseEl.textContent = `3D 승객 로딩 ${doneCount}/${allFiles.length}`;
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          console.error('Missing authentic GLB:', file, err);
          doneCount++;
          resolve(null);
        }
      );
    });

  const workers = Array.from({ length: 6 }, async () => {
    while (cursor < allFiles.length) {
      const f = allFiles[cursor++];
      await loadOne(f);
    }
  });

  await Promise.all([clipsPromise, ...workers]);
}

export function clonePropGLB(filename) {
  const entry = glbCache.get(filename);
  return entry ? entry.scene.clone(true) : new THREE.Group();
}

function drawUniquePedMeta(trait, customPersona) {
  if (!deckPool.length) resetUniqueCommuterDeck();
  let idx = customPersona ? deckPool.findIndex((p) => p.role === customPersona) : -1;
  if (idx === -1) idx = deckPool.findIndex((p) => p.trait === trait.id);
  if (idx === -1) idx = 0;
  return deckPool.splice(idx, 1)[0];
}

function instantiateNormalizedPed(meta) {
  const entry = glbCache.get(meta.file);
  const container = new THREE.Group();
  if (!entry) return { container, root: null, mixer: null, actions: {}, worldHeight: meta.h };

  const root = SkeletonUtils.clone(entry.scene);
  const rawMinY = entry.rawBox.min.y;
  const rawH = Math.max(0.2, entry.rawBox.max.y - rawMinY);
  const scale = meta.h / rawH;
  root.scale.setScalar(scale);
  root.position.y = -rawMinY * scale; // Align shoe soles strictly to cabin floor y = 0!
  container.add(root);

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};

  const idleClip = entry.animations[0];
  if (idleClip) actions.Idle = mixer.clipAction(idleClip);
  if (sharedClips.has('Walk')) actions.Walk = mixer.clipAction(sharedClips.get('Walk'));
  if (sharedClips.has('Run')) actions.Run = mixer.clipAction(sharedClips.get('Run'));
  const sitKey = meta.gender === 'F' ? 'SitFemale' : 'SitMale';
  if (sharedClips.has(sitKey)) actions.Sit = mixer.clipAction(sharedClips.get(sitKey));
  if (sharedClips.has('SitDoze')) actions.SitDoze = mixer.clipAction(sharedClips.get('SitDoze'));

  if (actions.Idle) {
    actions.Idle.play();
    mixer.update(0.05);
    root.updateMatrixWorld(true);
  }

  return { container, root, mixer, actions, worldHeight: meta.h };
}

export function createCharacterVisual(trait, customPersona = null) {
  const meta = drawUniquePedMeta(trait, customPersona);
  const built = instantiateNormalizedPed(meta);
  return {
    container: built.container,
    mixer: built.mixer,
    actions: built.actions,
    pedMeta: meta,
    appearanceSignature: meta.id,
    heightScale: meta.h / 1.74,
    worldHeight: built.worldHeight,
    persona: meta.role,
  };
}

export function createPortraitClone(pedId) {
  const meta = PED_MANIFEST.find((p) => p.id === pedId) || PED_MANIFEST[0];
  return instantiateNormalizedPed(meta);
}
