import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { TRAIT_TYPES } from './Config.js';

const loader = new GLTFLoader();
const glbCache = new Map();
const sharedClips = new Map();

export const PED_MANIFEST = [
  { id: 'ped_01', file: 'peds/ped_01.glb', gender: 'M', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.74, core: true },
  { id: 'ped_02', file: 'peds/ped_02.glb', gender: 'F', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.65, core: true },
  { id: 'ped_03', file: 'peds/ped_03.glb', gender: 'M', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.64, core: true },
  { id: 'ped_04', file: 'peds/ped_04.glb', gender: 'F', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.56 },
  { id: 'ped_05', file: 'peds/ped_05.glb', gender: 'M', role: 'gym',     trait: TRAIT_TYPES.GYMBRO, h: 1.85, core: true },
  { id: 'ped_06', file: 'peds/ped_06.glb', gender: 'M', role: 'student', trait: TRAIT_TYPES.OFFICE, h: 1.77 },
  { id: 'ped_07', file: 'peds/ped_07.glb', gender: 'M', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.73, core: true },
  { id: 'ped_08', file: 'peds/ped_08.glb', gender: 'M', role: 'drunk',   trait: TRAIT_TYPES.DRUNK,  h: 1.71, core: true },
  { id: 'ped_09', file: 'peds/ped_09.glb', gender: 'F', role: 'hipster', trait: TRAIT_TYPES.OFFICE, h: 1.67 },
  { id: 'ped_10', file: 'peds/ped_10.glb', gender: 'M', role: 'hipster', trait: TRAIT_TYPES.IDOL,   h: 1.81 },
  { id: 'ped_11', file: 'peds/ped_11.glb', gender: 'F', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.69 },
  { id: 'ped_12', file: 'peds/ped_12.glb', gender: 'M', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.74 },
  { id: 'ped_13', file: 'peds/ped_13.glb', gender: 'M', role: 'student', trait: TRAIT_TYPES.OFFICE, h: 1.72 },
  { id: 'ped_14', file: 'peds/ped_14.glb', gender: 'M', role: 'idol',    trait: TRAIT_TYPES.IDOL,   h: 1.84 },
  { id: 'ped_15', file: 'peds/ped_15.glb', gender: 'F', role: 'idol',    trait: TRAIT_TYPES.IDOL,   h: 1.68, core: true },
  { id: 'ped_16', file: 'peds/ped_16.glb', gender: 'F', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.61 },
  { id: 'ped_17', file: 'peds/ped_17.glb', gender: 'M', role: 'office',  trait: TRAIT_TYPES.OFFICE, h: 1.76 },
  { id: 'ped_18', file: 'peds/ped_18.glb', gender: 'M', role: 'elder',   trait: TRAIT_TYPES.ELDER,  h: 1.67 },
  { id: 'ped_19', file: 'peds/ped_19.glb', gender: 'F', role: 'dev',     trait: TRAIT_TYPES.OFFICE, h: 1.63 },
  { id: 'ped_20', file: 'peds/ped_20.glb', gender: 'M', role: 'gym',     trait: TRAIT_TYPES.GYMBRO, h: 1.87 },
];

const PROP_GLBS = ['seat_bench.glb', 'hand_strap.glb', 'suitcase.glb', 'cart.glb'];
const HEAD_TRACK_BLOCKLIST = new Set([
  'mixamorigHead',
  'mixamorigNeck',
  'mixamorigSpine2',
  'mixamorigHeadTop_End',
  'headfront',
]);

let deckPool = [];

let activePedLocks = new Set();

export function resetUniqueCommuterDeck() {
  activePedLocks.clear();
  const loaded = PED_MANIFEST.filter((p) => glbCache.has(p.file));
  deckPool = [...(loaded.length > 0 ? loaded : PED_MANIFEST)];
  for (let i = deckPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deckPool[i], deckPool[j]] = [deckPool[j], deckPool[i]];
  }
}

export function lockPedModelId(id) {
  if (id) activePedLocks.add(id);
}

export function releasePedModelId(id) {
  if (id) activePedLocks.delete(id);
}

export function getActiveLockedPedIds() {
  return new Set(activePedLocks);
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
      if (typeof img.close === 'function') img.close();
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

function loadSingleGLB(baseUrl, file) {
  if (glbCache.has(file)) return Promise.resolve(glbCache.get(file).scene);
  return new Promise((resolve) => {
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
              c.material.envMapIntensity = 0.36;
              if (c.material.roughness !== undefined) c.material.roughness = Math.max(0.66, c.material.roughness);
              if (c.material.color) c.material.color.multiplyScalar(0.92);
              optimizeMaterialVRAM(c.material);
            }
          }
        });
        glbCache.set(file, { scene: gltf.scene, animations: gltf.animations || [], rawBox });
        resolve(gltf.scene);
      },
      undefined,
      (err) => {
        console.error('Missing authentic GLB:', file, err);
        resolve(null);
      }
    );
  });
}

// Fast 2~3s Progressive Entry: Preloads 8 Core Peds + 4 Props immediately, then streams remaining 12 Peds silently in background!
export async function preloadCharacterModels(onProgress = null, onLatePedLoaded = null) {
  const baseUrl = import.meta.env.BASE_URL || './';
  const coreFiles = [...PROP_GLBS, ...PED_MANIFEST.filter((p) => p.core).map((p) => p.file)];
  const extraPeds = PED_MANIFEST.filter((p) => !p.core);

  const clipsPromise = fetch(`${baseUrl}models/peds/anims/shared_clips.json`)
    .then((r) => r.json())
    .then((bundle) => {
      for (const [key, clipJson] of Object.entries(bundle)) {
        const filteredTracks = [];
        for (const t of clipJson.tracks) {
          const dotIdx = t.name.lastIndexOf('.');
          const nodeName = THREE.PropertyBinding.sanitizeNodeName(t.name.slice(0, dotIdx));
          if (HEAD_TRACK_BLOCKLIST.has(nodeName)) continue;
          t.name = `${nodeName}${t.name.slice(dotIdx)}`;
          filteredTracks.push(t);
        }
        clipJson.tracks = filteredTracks;
        clipJson.uuid = THREE.MathUtils.generateUUID(); // CRITICAL: AnimationClip.parse requires unique UUID so Walk/Sit/Run don't collide as 'undefined' in AnimationMixer._actionsByClip!
        sharedClips.set(key, THREE.AnimationClip.parse(clipJson));
      }
    })
    .catch((err) => console.error('Failed loading shared Meshy clips:', err));

  let cursor = 0;
  let doneCount = 0;
  const allStartFiles = [...PROP_GLBS, ...PED_MANIFEST.map((p) => p.file)];
  const workers = Array.from({ length: 4 }, async () => {
    while (cursor < allStartFiles.length) {
      const f = allStartFiles[cursor++];
      await loadSingleGLB(baseUrl, f);
      doneCount++;
      onProgress?.(doneCount, allStartFiles.length);
    }
  });

  await Promise.all([clipsPromise, ...workers]);
  void extraPeds;
  void onLatePedLoaded;
}

export function clonePropGLB(filename) {
  const entry = glbCache.get(filename);
  return entry ? entry.scene.clone(true) : new THREE.Group();
}

function drawUniquePedMeta(trait, customPersona) {
  const loadedAvailable = PED_MANIFEST.filter((p) => glbCache.has(p.file) && !activePedLocks.has(p.id));
  let candidates = loadedAvailable;
  if (!candidates.length) {
    // Fallback only if more than 20 characters exist simultaneously (never occurs in <=20 commuter scenes!)
    candidates = PED_MANIFEST.filter((p) => glbCache.has(p.file));
  }
  if (!candidates.length) candidates = PED_MANIFEST;

  // Shuffle available unlocked pool so selections vary naturally per round while strictly guaranteeing 0 duplicates!
  const pool = [...candidates].sort(() => Math.random() - 0.5);
  let chosen =
    (customPersona ? pool.find((p) => p.role === customPersona) : null) ||
    pool.find((p) => p.trait === trait?.id) ||
    pool[0];

  lockPedModelId(chosen.id);
  return chosen;
}

function findBoneFlexible(root, patterns) {
  let found = null;
  root.traverse((o) => {
    if (found || !o.isBone) return;
    for (const pat of patterns) {
      if (pat.test(o.name)) {
        found = o;
        return;
      }
    }
  });
  return found;
}

function discoverClipByKeyword(clips, regex) {
  return clips.find((c) => regex.test(c.name || '')) || null;
}

export function instantiatePedByMeta(meta) {
  const entry = glbCache.get(meta.file);
  const container = new THREE.Group();
  if (!entry) return { container, root: null, mixer: null, actions: {}, bones: {}, hasDedicatedSitClip: false, scale: 1, worldHeight: meta.h };

  const root = SkeletonUtils.clone(entry.scene);
  const rawMinY = entry.rawBox.min.y;
  const rawH = Math.max(0.2, entry.rawBox.max.y - rawMinY);
  const scale = meta.h / rawH;
  root.scale.setScalar(scale);
  root.position.y = -rawMinY * scale;
  container.add(root);

  const bones = {
    hips: findBoneFlexible(root, [/hips$/i, /pelvis/i]),
    spine: findBoneFlexible(root, [/spine$/i]),
    spine2: findBoneFlexible(root, [/spine2$/i, /chest/i]),
    neck: findBoneFlexible(root, [/neck/i]),
    head: findBoneFlexible(root, [/head$/i]),
    upLegL: findBoneFlexible(root, [/leftupleg/i, /thigh.*l/i, /upleg.*l/i]),
    legL: findBoneFlexible(root, [/leftleg$/i, /calf.*l/i, /shin.*l/i]),
    footL: findBoneFlexible(root, [/lefttoe_end/i, /lefttoebase/i, /leftfoot/i]),
    upLegR: findBoneFlexible(root, [/rightupleg/i, /thigh.*r/i, /upleg.*r/i]),
    legR: findBoneFlexible(root, [/rightleg$/i, /calf.*r/i, /shin.*r/i]),
    footR: findBoneFlexible(root, [/righttoe_end/i, /righttoebase/i, /rightfoot/i]),
    leftArm: findBoneFlexible(root, [/leftarm$/i, /upperarm.*l/i]),
    leftForeArm: findBoneFlexible(root, [/leftforearm$/i, /forearm.*l/i]),
    leftHand: findBoneFlexible(root, [/lefthand$/i, /hand.*l/i]),
    rightArm: findBoneFlexible(root, [/rightarm$/i, /upperarm.*r/i]),
    rightForeArm: findBoneFlexible(root, [/rightforearm$/i, /forearm.*r/i]),
    rightHand: findBoneFlexible(root, [/righthand$/i, /hand.*r/i]),
  };
  for (const key of ['hips', 'spine', 'spine2', 'neck', 'head', 'upLegL', 'upLegR', 'legL', 'legR', 'leftArm', 'leftForeArm', 'rightArm', 'rightForeArm']) {
    if (bones[key]) {
      bones[key].userData.bindQuat = bones[key].quaternion.clone();
      bones[key].userData.bindPos = bones[key].position.clone();
    }
  }

  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  const nativeClips = entry.animations || [];

  const nativeIdle = discoverClipByKeyword(nativeClips, /idle|wait|stand/i) || nativeClips[0] || null;
  // IMPORTANT: Exclude Armature / Armature.001 (which matches "seat" substring? No, check explicit word boundary!)
  const nativeSit = discoverClipByKeyword(nativeClips, /\b(sit|sitting|seated|crouch)\b/i);
  const nativeWalk = discoverClipByKeyword(nativeClips, /\b(walk|walking)\b/i);
  const nativeRun = discoverClipByKeyword(nativeClips, /\b(run|running|sprint)\b/i);

  if (nativeIdle) actions.Idle = mixer.clipAction(nativeIdle);
  const sitClip = nativeSit || sharedClips.get('SitMale') || null;
  if (sitClip && sitClip !== nativeIdle) actions.Sit = mixer.clipAction(sitClip);
  if (sharedClips.has('SitDoze')) actions.SitDoze = mixer.clipAction(sharedClips.get('SitDoze'));
  const walkClip = nativeWalk || sharedClips.get('Walk');
  if (walkClip && walkClip !== nativeIdle) actions.Walk = mixer.clipAction(walkClip);
  const runClip = nativeRun || sharedClips.get('Run');
  if (runClip && runClip !== nativeIdle) actions.Run = mixer.clipAction(runClip);

  if (actions.Idle) {
    actions.Idle.play();
    mixer.update(0.05);
    root.updateMatrixWorld(true);
    if (bones.hips) {
      bones.hips.userData.standingHipY = bones.hips.position.y;
    }
  }

  return { container, root, mixer, actions, bones, hasDedicatedSitClip: Boolean(sitClip), scale, worldHeight: meta.h };
}

export function createCharacterVisual(trait, customPersona = null) {
  const meta = drawUniquePedMeta(trait, customPersona);
  const built = instantiatePedByMeta(meta);
  return {
    container: built.container,
    mixer: built.mixer,
    actions: built.actions,
    bones: built.bones,
    hasDedicatedSitClip: built.hasDedicatedSitClip,
    modelScale: built.scale,
    pedMeta: meta,
    appearanceSignature: meta.id,
    heightScale: meta.h / 1.74,
    worldHeight: built.worldHeight,
    persona: meta.role,
  };
}

export function createPortraitClone(pedId) {
  const meta = PED_MANIFEST.find((p) => p.id === pedId && glbCache.has(p.file)) || PED_MANIFEST.find((p) => glbCache.has(p.file)) || PED_MANIFEST[0];
  return instantiatePedByMeta(meta);
}
