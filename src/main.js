import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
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
scene.background = new THREE.Color(0x0c0f14);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// Nano-Banana Reference Cinematic Filmic ToneMapping + RoomEnvironment Metallic/Glass Reflection!
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const pmremGenerator = new THREE.PMREMGenerator(renderer);
scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.035).texture;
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

const ambientLight = new THREE.AmbientLight(0xd8c8b6, 0.24);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xfff5e8, 0x11161e, 0.20);
hemiLight.position.set(0, 10, 0);
scene.add(hemiLight);

// Golden-Hour Window Directional Sunlight casting rich diagonal window-pillar & passenger shadows across floor & opposite moquette seats!
const dirLight = new THREE.DirectionalLight(0xffbe7d, 1.85);
dirLight.position.set(-3.8, 3.6, -9.6);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 1.0;
dirLight.shadow.camera.far = 22.0;
dirLight.shadow.camera.left = -7.2;
dirLight.shadow.camera.right = 7.2;
dirLight.shadow.camera.top = 4.6;
dirLight.shadow.camera.bottom = -4.6;
dirLight.shadow.bias = -0.00035;
dirLight.shadow.normalBias = 0.018;
dirLight.shadow.radius = 2.0;
scene.add(dirLight);

const frontFill = new THREE.DirectionalLight(0xf3ede4, 0.14);
frontFill.position.set(-1.5, 3.8, 7.5);
scene.add(frontFill);

const interiorPts = [-3.4, 0, 3.4].map((lx) => {
  const pt = new THREE.PointLight(0xfff2dc, 0.30, 8.5, 1.8);
  pt.position.set(lx, 2.65, 0.05);
  scene.add(pt);
  return pt;
});

// True Selective Bloom Pipeline (Official Three.js Selective UnrealBloomPass Pattern):
// Only objects tagged with Layer 1 (BLOOM_LAYER = 1: window golden-hour horizon, ceiling LED tubes, backlit signs) bloom,
// while characters, faces, seats & dark suits stay 100% razor-sharp with rich ACES Filmic contrast (ZERO whitewash)!
const BLOOM_LAYER = 1;
const bloomLayer = new THREE.Layers();
bloomLayer.set(BLOOM_LAYER);
const darkMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
const transparentSkipMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const savedMaterials = new Map();

const bloomComposer = new EffectComposer(renderer);
bloomComposer.renderToScreen = false;
bloomComposer.setPixelRatio(1);
bloomComposer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.floor(window.innerWidth * 0.4), Math.floor(window.innerHeight * 0.4)),
  0.35, // strength
  0.65, // radius
  0.85  // threshold
);
bloomComposer.addPass(bloomPass);

const mixPass = new ShaderPass(
  new THREE.ShaderMaterial({
    uniforms: {
      baseTexture: { value: null },
      bloomTexture: { value: bloomComposer.renderTarget2.texture },
    },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D baseTexture; uniform sampler2D bloomTexture; varying vec2 vUv;
      void main() { gl_FragColor = texture2D(baseTexture, vUv) + vec4(texture2D(bloomTexture, vUv).rgb, 0.0); }`,
  }),
  'baseTexture'
);
mixPass.needsSwap = true;

const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(mixPass);
composer.addPass(new OutputPass());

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
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / h;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  bloomComposer.setSize(Math.floor(w * 0.5), Math.floor(h * 0.5));
  composer.setSize(w, h);
  bloomPass.resolution.set(Math.floor(w * 0.4), Math.floor(h * 0.4));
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

  // 1) Selective Bloom Pass (transparent windows let outdoor horizon bloom shine right through; opaque interior meshes act as silhouette occluders!)
  const prevBg = scene.background;
  scene.background = null;
  scene.traverseVisible((obj) => {
    if (obj.isMesh && bloomLayer.test(obj.layers) === false) {
      savedMaterials.set(obj, obj.material);
      obj.material = obj.material?.transparent ? transparentSkipMat : darkMat;
    }
  });
  bloomComposer.render();
  scene.traverseVisible((obj) => {
    if (savedMaterials.has(obj)) {
      obj.material = savedMaterials.get(obj);
    }
  });
  savedMaterials.clear();
  scene.background = prevBg;

  // 2) Full Scene + Selective Bloom Additive Composite + ACES Filmic OutputPass
  composer.render();
}

animate();
