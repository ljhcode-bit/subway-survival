import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TRAIT_TYPES } from './Config.js';

const loader = new GLTFLoader();
const modelCache = new Map();
const loadPromises = new Map();

export function preloadCharacterModels() {
  const keys = ['worker', 'giant', 'elder', 'drunk', 'idol'];
  const baseUrl = import.meta.env.BASE_URL || './';
  for (const key of keys) {
    if (loadPromises.has(key)) continue;
    const p = new Promise((resolve) => {
      loader.load(
        `${baseUrl}models/${key}.glb`,
        (gltf) => {
          gltf.scene.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          modelCache.set(key, gltf.scene);
          resolve(gltf.scene);
        },
        undefined,
        () => resolve(null)
      );
    });
    loadPromises.set(key, p);
  }
  return Promise.all(loadPromises.values());
}

export function createCharacterVisual(trait) {
  const container = new THREE.Group();
  const cached = modelCache.get(trait.modelKey);

  if (cached) {
    const clone = cached.clone(true);
    container.add(clone);
    const rig = {
      root: clone,
      head: clone.getObjectByName('HeadPivot') || null,
      armL: clone.getObjectByName('ArmPivot_L') || null,
      armR: clone.getObjectByName('ArmPivot_R') || null,
      legL: clone.getObjectByName('LegPivot_L') || null,
      legR: clone.getObjectByName('LegPivot_R') || null,
      isGLB: true,
    };
    return { container, rig };
  }

  // Articulated High-Detail Fallback Character (if GLB not yet loaded or Blender absent)
  const rig = buildArticulatedFallback(container, trait);
  if (loadPromises.has(trait.modelKey)) {
    loadPromises.get(trait.modelKey).then((glbScene) => {
      if (!glbScene || !container.parent) return;
      while (container.children.length > 0) container.remove(container.children[0]);
      const clone = glbScene.clone(true);
      container.add(clone);
      rig.root = clone;
      rig.head = clone.getObjectByName('HeadPivot') || null;
      rig.armL = clone.getObjectByName('ArmPivot_L') || null;
      rig.armR = clone.getObjectByName('ArmPivot_R') || null;
      rig.legL = clone.getObjectByName('LegPivot_L') || null;
      rig.legR = clone.getObjectByName('LegPivot_R') || null;
      rig.isGLB = true;
    });
  }
  return { container, rig };
}

function buildArticulatedFallback(container, trait) {
  const bw = trait.width;
  const bodyMat = new THREE.MeshStandardMaterial({ color: trait.bodyColor, roughness: 0.48 });
  const skinMat = new THREE.MeshStandardMaterial({ color: trait.headColor, roughness: 0.38 });
  const subMat = new THREE.MeshStandardMaterial({ color: trait.subColor, roughness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.3 });

  const root = new THREE.Group();
  container.add(root);

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21 * bw, 0.34, 8, 16), bodyMat);
  torso.position.y = 0.56;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.86, 0);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.21, 18, 16), skinMat);
  skull.position.y = 0.2;
  skull.castShadow = true;
  head.add(skull);

  [-0.075, 0.075].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    eye.position.set(ex, 0.22, 0.19);
    head.add(eye);
  });
  root.add(head);

  const makeLimb = (x, y, r, len, mat) => {
    const piv = new THREE.Group();
    piv.position.set(x, y, 0);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 10), mat);
    m.position.y = -len * 0.65;
    m.castShadow = true;
    piv.add(m);
    root.add(piv);
    return piv;
  };

  const legL = makeLimb(-0.11 * bw, 0.34, 0.068, 0.2, darkMat);
  const legR = makeLimb(0.11 * bw, 0.34, 0.068, 0.2, darkMat);
  const armL = makeLimb(-0.26 * bw, 0.74, 0.06, 0.22, trait.id === TRAIT_TYPES.GYMBRO ? skinMat : bodyMat);
  const armR = makeLimb(0.26 * bw, 0.74, 0.06, 0.22, trait.id === TRAIT_TYPES.GYMBRO ? skinMat : bodyMat);

  if (trait.id === TRAIT_TYPES.OFFICE) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.04), subMat);
    tie.position.set(0, 0.62, 0.21 * bw);
    root.add(tie);
  } else if (trait.id === TRAIT_TYPES.ELDER) {
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 16), subMat);
    visor.position.set(0, 0.29, 0.08);
    head.add(visor);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.16), subMat);
    pack.position.set(0, 0.58, -0.22);
    root.add(pack);
  } else if (trait.id === TRAIT_TYPES.GYMBRO) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.06, 16), subMat);
    band.position.y = 0.28;
    head.add(band);
  } else if (trait.id === TRAIT_TYPES.DRUNK) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.05, 16), subMat);
    band.position.y = 0.28;
    head.add(band);
  } else if (trait.id === TRAIT_TYPES.IDOL) {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.025, 8, 16), subMat);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.42;
    head.add(crown);
  }

  return { root, head, armL, armR, legL, legR, isGLB: false };
}
