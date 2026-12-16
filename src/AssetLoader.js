import { buildSemiRealisticHuman } from './HumanGenerator.js';

export function preloadCharacterModels() {
  return Promise.resolve();
}

export function createCharacterVisual(trait) {
  return buildSemiRealisticHuman(trait);
}
