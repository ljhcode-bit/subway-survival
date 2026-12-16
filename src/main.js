import * as THREE from 'three';
import { SubwayCar } from './SubwayCar.js';
import { UIManager } from './UIManager.js';
import { GameManager } from './GameManager.js';

const canvas = document.getElementById('subway-canvas');

// Scene & Renderer
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0e14);
scene.fog = new THREE.Fog(0x0b0e14, 16, 32);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// 절개형(Cutaway) 쿼터뷰 카메라 (FOV 42, 객차 내부 10석 좌석과 통로가 한눈에 보이도록 배치)
const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
const baseCamPos = new THREE.Vector3(0, 8.6, 11.4);
camera.position.copy(baseCamPos);
camera.lookAt(0, 0.55, -0.45);

// 조명 설정 (형광등 톤 지하철 내부 조명 + 따뜻한 입체 그림자 조명)
const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.65);
hemiLight.position.set(0, 10, 0);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
dirLight.position.set(5, 12, 8);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
dirLight.shadow.camera.left = -8;
dirLight.shadow.camera.right = 8;
dirLight.shadow.camera.top = 5;
dirLight.shadow.camera.bottom = -5;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

// 객차 내부 천장 형광등 느낌 포인트 라이트 2개
[-3.5, 3.5].forEach((lx) => {
  const pt = new THREE.PointLight(0xfef9c3, 0.55, 12);
  pt.position.set(lx, 2.6, 0.2);
  scene.add(pt);
});

// 게임 시스템 초기화
const subwayCar = new SubwayCar(scene);
const uiManager = new UIManager(camera);
const gameManager = new GameManager(scene, subwayCar, uiManager);

gameManager.startNewGame();

// 반응형 리사이즈 (모바일/좁은 창에서도 10개 좌석 전체가 잘 보이도록 카메라 거리 자동 보정)
function updateCameraFraming() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);

  const zoomScale = aspect < 1.55 ? 1.55 / Math.max(0.75, aspect) : 1.0;
  baseCamPos.set(0, 8.6 * zoomScale, 11.4 * zoomScale);
}

window.addEventListener('resize', updateCameraFraming);
updateCameraFraming();

// 메인 루프 (카메라 미세 진동 & 급브레이크 쉐이크 포함)
const clock = new THREE.Clock();
let elapsedTotal = 0;

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  elapsedTotal += dt;

  gameManager.update(dt);

  // 열차 주행 진동 + 급브레이크 시 카메라 흔들림 연출
  const speedRatio = subwayCar.trainSpeed / 19;
  const rumbleY = Math.sin(elapsedTotal * 24) * 0.014 * speedRatio;
  const shakeX = -gameManager.currentImpulseX * 0.045;

  // 플레이어 X위치를 아주 살짝 따라가는 부드러운 패닝
  const playerOffsetX = gameManager.player ? gameManager.player.position.x * 0.12 : 0;

  camera.position.x = THREE.MathUtils.lerp(camera.position.x, baseCamPos.x + playerOffsetX + shakeX, dt * 6);
  camera.position.y = baseCamPos.y + rumbleY;
  camera.position.z = baseCamPos.z;
  camera.lookAt(playerOffsetX * 0.4, 0.55, -0.45);

  renderer.render(scene, camera);
}

animate();
