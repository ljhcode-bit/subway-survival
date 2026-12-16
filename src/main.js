import * as THREE from 'three';
import { SubwayCar } from './SubwayCar.js';
import { SceneryManager } from './SceneryManager.js';
import { UIManager } from './UIManager.js';
import { SoundManager } from './SoundManager.js';
import { GameManager } from './GameManager.js';
import { preloadCharacterModels } from './AssetLoader.js';

const canvas = document.getElementById('subway-canvas');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x070a0f);
scene.fog = new THREE.Fog(0x070a0f, 18, 38);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

// Sprint 1: Tighter camera FOV (36) & closer framing to minimize top/bottom black letterbox bars!
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
const baseCamPos = new THREE.Vector3(0, 6.2, 9.85);
camera.position.copy(baseCamPos);
camera.lookAt(0, 0.95, -0.85);

const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.55);
hemiLight.position.set(0, 10, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.25);
dirLight.position.set(5, 10, 7);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.left = -8;
dirLight.shadow.camera.right = 8;
dirLight.shadow.camera.top = 5;
dirLight.shadow.camera.bottom = -5;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const interiorPts = [-3.4, 3.4].map((lx) => {
  const pt = new THREE.PointLight(0xfef9c3, 0.65, 13);
  pt.position.set(lx, 2.55, 0.2);
  scene.add(pt);
  return pt;
});

const subwayCar = new SubwayCar(scene);
const sceneryManager = new SceneryManager(scene, { ambient: ambientLight, dir: dirLight, interiorPts });
const uiManager = new UIManager(camera);
const soundManager = new SoundManager();
const gameManager = new GameManager(scene, subwayCar, sceneryManager, uiManager, soundManager);

preloadCharacterModels().then(() => {
  gameManager.startNewGame();
});

function updateCameraFraming() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);

  const zoomScale = aspect < 1.6 ? 1.6 / Math.max(0.8, aspect) : 1.0;
  baseCamPos.set(0, 6.05 * zoomScale, 9.75 * zoomScale);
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

  // Dynamic zoom-in during active Player Crush Battle + Camera Shake on brake/impact!
  const inBattle = gameManager.player && gameManager.crushManager.hasActivePlayerBattle(gameManager.player);
  const targetFov = inBattle ? 31.5 : 36.0;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
    camera.updateProjectionMatrix();
  }

  const speedRatio = subwayCar.trainSpeed / 19;
  const rumbleY = Math.sin(elapsed * 24) * 0.012 * speedRatio;
  const shake = gameManager.shakeIntensity;
  const jitterX = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.36 : 0;
  const jitterY = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.28 : 0;
  const brakeTiltX = -gameManager.currentImpulseX * 0.04;
  const pX = gameManager.player ? gameManager.player.position.x * 0.16 : 0;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, baseCamPos.x + pX + brakeTiltX, dt * 7) + jitterX;
  camera.position.y = baseCamPos.y + rumbleY + jitterY;
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, baseCamPos.z * (inBattle ? 0.91 : 1.0), dt * 5);
  camera.lookAt(pX * 0.45, 0.96, -0.9);

  renderer.render(scene, camera);
}

animate();
