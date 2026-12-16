import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { buildRealisticCommuter, resetUniqueCommuterDeck } from './RealisticCommuterGen.js';

const loader = new GLTFLoader();
const glbCache = new Map();
const PROP_GLBS = ['seat_bench.glb', 'hand_strap.glb', 'suitcase.glb', 'cart.glb'];

export { resetUniqueCommuterDeck };

export function preloadCharacterModels() {
  const baseUrl = import.meta.env.BASE_URL || './';
  return Promise.all(
    PROP_GLBS.map(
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
                    c.material.roughness = Math.max(0.52, c.material.roughness ?? 0.55);
                    c.material.envMapIntensity = 0.42;
                  }
                }
              });
              glbCache.set(file, gltf.scene);
              resolve(gltf.scene);
            },
            undefined,
            () => resolve(null)
          );
        })
    )
  );
}

export function clonePropGLB(filename) {
  const src = glbCache.get(filename);
  return src ? src.clone(true) : new THREE.Group();
}

export function createCharacterVisual(trait, customPersona = null, extraLargePack = false) {
  return buildRealisticCommuter(trait, customPersona, extraLargePack);
}
