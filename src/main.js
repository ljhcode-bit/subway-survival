import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PHASES } from './Config.js';
import { SubwayCar } from './SubwayCar.js';
import { PlatformStation } from './PlatformStation.js';
import { SceneryManager } from './SceneryManager.js';
import { UIManager } from './UIManager.js';
import { SoundManager } from './SoundManager.js';
import { GameManager } from './GameManager.js';
import { preloadCharacterModels } from './AssetLoader.js';

const canvas = document.getElementById('subway-canvas');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161922);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// GTA Cinematic High-Contrast Mood Lighting (ACESFilmicToneMapping + Directional Window KeyLight + Ceiling Falloff)
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;

// Studio Softbox PBR Environment Reflection (RoomEnvironment + PMREMGenerator) for metallic poles & glossy vinyl clay!
const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
pmremGenerator.dispose();

// Surgery 1: Ultra Close-Up 2.8x Interior Follow Camera (FOV 31)!
// Characters occupy 22~28% of screen height so 512px clay expressions, bags & outfits are crystal-clear, with ZERO exterior track void!
const camera = new THREE.PerspectiveCamera(31, window.innerWidth / window.innerHeight, 0.1, 80);
const closeOffset = new THREE.Vector3(-1.85, 2.72, 4.95);
const wideOffset = new THREE.Vector3(-2.65, 4.45, 7.65);
const curCamPos = new THREE.Vector3(0, 3.2, 5.2);
const curLookAt = new THREE.Vector3(0, 0.85, -0.65);
camera.position.copy(curCamPos);
camera.lookAt(curLookAt);

const ambientLight = new THREE.AmbientLight(0xffd8b5, 0.48);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xfffaf0, 0x1e293b, 0.35);
hemiLight.position.set(0, 10, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xff8c42, 1.55);
dirLight.position.set(-4, 6.2, -9.5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.left = -7.5;
dirLight.shadow.camera.right = 7.5;
dirLight.shadow.camera.top = 5.5;
dirLight.shadow.camera.bottom = -5.5;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const frontFill = new THREE.DirectionalLight(0xfff5eb, 0.45);
frontFill.position.set(-2, 4.5, 7.5);
scene.add(frontFill);

const interiorPts = [-3.2, 0, 3.2].map((lx) => {
  const pt = new THREE.PointLight(0xfff1dc, 0.85, 11);
  pt.position.set(lx, 2.55, 0.1);
  scene.add(pt);
  return pt;
});

const subwayCar = new SubwayCar(scene);
const platformStation = new PlatformStation(scene);
const sceneryManager = new SceneryManager(scene, { ambient: ambientLight, dir: dirLight, interiorPts });
const uiManager = new UIManager(camera, renderer);
const soundManager = new SoundManager();
const gameManager = new GameManager(scene, subwayCar, platformStation, sceneryManager, uiManager, soundManager);
window.__subwayGM = gameManager;

const loadingOverlay = document.getElementById('loading-overlay');
const loadingBarFill = document.getElementById('loading-bar-fill');
const loadingPct = document.getElementById('loading-pct');

preloadCharacterModels(
  (done, total) => {
    const pct = Math.min(100, Math.round((done / Math.max(1, total)) * 100));
    if (loadingBarFill) loadingBarFill.style.width = `${pct}%`;
    if (loadingPct) loadingPct.textContent = `실사 승객 탑승 중... ${pct}%`;
  },
  (lateMeta) => gameManager.upgradeDuplicateNPC(lateMeta)
).then(() => {
  gameManager.startNewGame();
  if (loadingOverlay) {
    loadingOverlay.classList.add('fade-out');
    setTimeout(() => loadingOverlay.classList.add('hidden'), 380);
  }
});

let aspectScale = 1.0;
function updateCameraFraming() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  aspectScale = aspect < 1.35 ? 1.12 : 1.0;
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

  const p = gameManager.player;
  const isTransfer = gameManager.phase === PHASES.TRANSFER;
  const isPlayerOutOnPlatform = p && (p.onPlatformBench || p.position.z < -2.15);
  const useWide = isTransfer || isPlayerOutOnPlatform;
  const inBattle = p && gameManager.crushManager.hasActivePlayerBattle(p);

  const targetFov = inBattle ? 27.5 : useWide ? 35.0 : 30.5;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, dt * 6);
    camera.updateProjectionMatrix();
  }

  // Clamp follow X so side walls always seal the screen edges (no outside void!)
  const followX = p ? THREE.MathUtils.clamp(p.position.x, -3.15, 3.65) : 0;
  const followZ = useWide ? -2.2 : p ? THREE.MathUtils.clamp(p.position.z * 0.35, -0.45, 0.4) : 0;
  const off = useWide ? wideOffset : closeOffset;

  const speedRatio = subwayCar.trainSpeed / 19;
  const rumbleY = Math.sin(elapsed * 24) * 0.008 * speedRatio;
  const shake = gameManager.shakeIntensity;
  const jX = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.25 : 0;
  const jY = shake > 0.01 ? (Math.random() - 0.5) * shake * 0.2 : 0;

  const desiredPos = new THREE.Vector3(
    followX + off.x * aspectScale,
    off.y * aspectScale + rumbleY,
    followZ + off.z * aspectScale
  );
  const desiredLook = new THREE.Vector3(
    followX + 0.32,
    useWide ? 0.85 : 0.96,
    useWide ? -2.45 : -0.78 + followZ * 0.35
  );

  curCamPos.lerp(desiredPos, dt * 6.5);
  curLookAt.lerp(desiredLook, dt * 7.5);
  camera.position.set(curCamPos.x + jX, curCamPos.y + jY, curCamPos.z);
  camera.lookAt(curLookAt);

  renderer.render(scene, camera);
}

animate();
