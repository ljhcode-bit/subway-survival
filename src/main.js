import * as THREE from 'three';
import { SubwayCar } from './SubwayCar.js';
import { PlatformStation } from './PlatformStation.js';
import { SceneryManager } from './SceneryManager.js';
import { UIManager } from './UIManager.js';
import { SoundManager } from './SoundManager.js';
import { GameManager } from './GameManager.js';
import { preloadCharacterModels } from './AssetLoader.js';

const canvas = document.getElementById('subway-canvas');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x261829);
scene.fog = new THREE.Fog(0x261829, 26, 52);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

// Diagonal 35~40° Quasi-Isometric 3/4 Telephoto View (FOV 33) at (-10.8, 11.4, 12.6)
// Captures Dual Facing Benches + Open Doors & Outside Platform Bench + Han River Bridge + Bottom-Right Gravel Track!
const camera = new THREE.PerspectiveCamera(33, window.innerWidth / window.innerHeight, 0.1, 120);
const baseCamPos = new THREE.Vector3(-10.8, 11.4, 12.6);
const lookTarget = new THREE.Vector3(0.45, 0.65, -0.55);
camera.position.copy(baseCamPos);
camera.lookAt(lookTarget);

// Warm Toy/Claymation Miniature Lighting
const ambientLight = new THREE.AmbientLight(0xffe4c4, 1.15);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xfff7ed, 0x334155, 0.72);
hemiLight.position.set(0, 14, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffa066, 2.25);
dirLight.position.set(-8, 13, 9);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.left = -10;
dirLight.shadow.camera.right = 10;
dirLight.shadow.camera.top = 7;
dirLight.shadow.camera.bottom = -7;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const interiorPts = [-3.4, 0, 3.4].map((lx) => {
  const pt = new THREE.PointLight(0xfff3e0, 0.75, 13);
  pt.position.set(lx, 2.55, 0);
  scene.add(pt);
  return pt;
});

const subwayCar = new SubwayCar(scene);
const platformStation = new PlatformStation(scene);
const sceneryManager = new SceneryManager(scene, { ambient: ambientLight, dir: dirLight, interiorPts });
const uiManager = new UIManager(camera);
const soundManager = new SoundManager();
const gameManager = new GameManager(scene, subwayCar, platformStation, sceneryManager, uiManager, soundManager);

// Rotate scenery backdrop slightly so it frames the diagonal isometric camera cleanly without sky gaps!
sceneryManager.group.rotation.y = -0.36;
sceneryManager.group.position.set(2.2, -0.3, -1.5);

preloadCharacterModels().then(() => {
  gameManager.startNewGame();
});

function updateCameraFraming() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);

  const zoomScale = aspect < 1.58 ? 1.58 / Math.max(0.82, aspect) : 1.0;
  baseCamPos.set(-9.6 * zoomScale, 10.6 * zoomScale, 11.8 * zoomScale);
}
window.addEventListener('resize', updateCameraFraming);
updateCameraFraming();

const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  gameManager.update(dt);

  const inBattle = gameManager.player && gameManager.crushManager.hasActivePlayerBattle(gameManager.player);
  const targetFov = inBattle ? 29.0 : 33.0;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
    camera.updateProjectionMatrix();
  }

  const speedRatio = subwayCar.trainSpeed / 19;
  const rumbleY = Math.sin(elapsed * 24) * 0.011 * speedRatio;
  const shake = gameManager.shakeIntensity;
  const jX = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.35 : 0;
  const jY = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.28 : 0;
  const pX = gameManager.player ? gameManager.player.position.x * 0.14 : 0;
  const pZ = gameManager.player ? gameManager.player.position.z * 0.12 : 0;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, baseCamPos.x + pX, dt * 6) + jX;
  camera.position.y = baseCamPos.y + rumbleY + jY;
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, baseCamPos.z + pZ, dt * 6);
  camera.lookAt(0.35 + pX * 0.45, 0.58, -0.55 + pZ * 0.4);

  renderer.render(scene, camera);
}

animate();
