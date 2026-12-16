import { buildClayHuman } from './ClayHumanGen.js';

export function preloadCharacterModels() {
  return Promise.resolve();
}

export function createCharacterVisual(trait, extraLargePack = false) {
  return buildClayHuman(trait, extraLargePack);
}
