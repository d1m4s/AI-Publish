import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = 1080;
const H = 1920;

const webglCanvas = document.getElementById('webglCanvas');
const outputCanvas = document.getElementById('outputCanvas');
const outCtx = outputCanvas.getContext('2d', { willReadFrequently: true });

// Deterministic PRNG
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

// Procedural Canvas Textures
function makeCheckerTexture(c1, c2, cells = 8, size = 512) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const step = size / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? c1 : c2;
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMicrowaveScreenTexture(text, pressed = false) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 640;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#181c26';
  ctx.fillRect(0, 0, 512, 640);

  // LED display box
  ctx.fillStyle = '#07140b';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.fillRect(46, 56, 420, 140);
  ctx.strokeRect(46, 56, 420, 140);

  ctx.fillStyle = text === 'ERR!' ? '#ff4444' : '#39ff14';
  ctx.font = 'bold 84px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text || '00:45', 256, 128);

  // Keypad dots
  ctx.fillStyle = '#2a3244';
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 3; col++) {
      ctx.beginPath();
      ctx.roundRect(68 + col * 134, 240 + r * 74, 108, 52, 12);
      ctx.fill();
    }
  }

  // START button
  ctx.fillStyle = pressed ? '#6eff4e' : '#22c55e';
  ctx.beginPath();
  ctx.roundRect(68, 490, 376, 94, 20);
  ctx.fill();
  ctx.fillStyle = '#072210';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText('START', 256, 538);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCtaBoardTexture() {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 512;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 768, 512);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 512);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 14;
  ctx.strokeRect(18, 18, 732, 476);

  // STOP badge
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.roundRect(234, 48, 300, 86, 20);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STOP!', 384, 93);

  // 3 Action pills inside 3D monitor
  const items = [
    { label: 'SUBSCRIBE', color: '#ef4444', y: 190 },
    { label: 'LIKE 👍', color: '#3b82f6', y: 290 },
    { label: 'SHARE ↗', color: '#10b981', y: 390 }
  ];
  for (const it of items) {
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.roundRect(114, it.y, 540, 76, 22);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(it.label, 384, it.y + 40);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSkyGradientTexture(topHex, bottomHex) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, topHex);
  g.addColorStop(1, bottomHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Renderer & Composer
const renderer = new THREE.WebGLRenderer({
  canvas: webglCanvas,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance'
});
renderer.setSize(W, H, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 100);

const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloomPass = new UnrealBloomPass(new THREE.Vector2(W, H), 0.35, 0.35, 0.88);
composer.addPass(bloomPass);
const outputPass = new OutputPass();
composer.addPass(outputPass);

// Lighting Rig
const hemiLight = new THREE.HemisphereLight(0xdff6ff, 0x3b2f2f, 0.95);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
dirLight.position.set(4.5, 7.5, 5.5);
dirLight.castShadow = true;
dirLight.shadow.mapSize.set(2048, 2048);
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 25;
const d = 6;
dirLight.shadow.camera.left = -d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = -d;
dirLight.shadow.bias = -0.0005;
scene.add(dirLight);

const accentLight = new THREE.PointLight(0x38bdf8, 1.5, 14);
accentLight.position.set(2.5, 2.5, 1.5);
scene.add(accentLight);

// Sprite texture cache & loading
const texLoader = new THREE.TextureLoader();
const spriteTextures = new Map();
const captionImages = new Map();

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function loadThreeTexture(url) {
  return new Promise((resolve, reject) => {
    texLoader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

// Scientist 2D Billboard Plane
const scientistGeo = new THREE.PlaneGeometry(2.1, 2.1);
const scientistMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  alphaTest: 0.45,
  roughness: 0.8,
  metalness: 0.0,
  side: THREE.DoubleSide
});
const scientistMesh = new THREE.Mesh(scientistGeo, scientistMat);
scientistMesh.castShadow = true;
scientistMesh.receiveShadow = false;
scene.add(scientistMesh);

// ============================================================
// LOCATION 1: DAPUR LAB ILMUWAN
// ============================================================
const labGroup = new THREE.Group();
scene.add(labGroup);

const labFloorTex = makeCheckerTexture('#f1f5f9', '#cbd5e1', 10);
labFloorTex.repeat.set(4, 4);
const labFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(24, 24),
  new THREE.MeshStandardMaterial({ map: labFloorTex, roughness: 0.65 })
);
labFloor.rotation.x = -Math.PI / 2;
labFloor.position.y = -1.1;
labFloor.receiveShadow = true;
labGroup.add(labFloor);

// Countertop at y = 0
const counterTop = new THREE.Mesh(
  new THREE.BoxGeometry(9.5, 1.1, 3.6),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.1 })
);
counterTop.position.set(0, -0.55, -0.2);
counterTop.receiveShadow = true;
labGroup.add(counterTop);

const counterTrim = new THREE.Mesh(
  new THREE.BoxGeometry(9.6, 0.14, 3.7),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 })
);
counterTrim.position.set(0, -0.05, -0.2);
counterTrim.receiveShadow = true;
labGroup.add(counterTrim);

// Back wall tiles
const wallTex = makeCheckerTexture('#d8f3dc', '#b7e4c7', 8);
wallTex.repeat.set(5, 3);
const labBackWall = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 12),
  new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8 })
);
labBackWall.position.set(0, 4.2, -3.0);
labBackWall.receiveShadow = true;
labGroup.add(labBackWall);

// Lab Shelf & Glowing Beakers
const shelf = new THREE.Mesh(
  new THREE.BoxGeometry(3.8, 0.12, 0.7),
  new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.6 })
);
shelf.position.set(-2.2, 3.2, -2.5);
shelf.castShadow = true;
labGroup.add(shelf);

const flaskColors = [0x39ff14, 0x00e5ff, 0xffbe0b];
flaskColors.forEach((col, idx) => {
  const flask = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.24, 0.48, 16),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.5, roughness: 0.2 })
  );
  flask.position.set(-3.1 + idx * 0.85, 3.5, -2.5);
  labGroup.add(flask);
});

// Hero Microwave on the Counter (right of scientist)
const mwGroup = new THREE.Group();
mwGroup.position.set(0.65, 0, -0.25);
labGroup.add(mwGroup);

// Microwave outer shell (hollow-ish box built from 5 slabs so door opens!)
const shellMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.25 });
const innerMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 });

const mwBottom = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.8), shellMat);
mwBottom.position.set(0, 0.07, 0);
mwBottom.castShadow = mwBottom.receiveShadow = true;
mwGroup.add(mwBottom);

const mwTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 1.8), shellMat);
mwTop.position.set(0, 1.85, 0);
mwTop.castShadow = true;
mwGroup.add(mwTop);

const mwBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.92, 0.14), innerMat);
mwBack.position.set(0, 0.96, -0.83);
mwGroup.add(mwBack);

const mwLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.92, 1.8), shellMat);
mwLeft.position.set(-1.33, 0.96, 0);
mwLeft.castShadow = true;
mwGroup.add(mwLeft);

// Right control panel column
const mwPanelBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.92, 1.8), shellMat);
mwPanelBody.position.set(1.02, 0.96, 0);
mwPanelBody.castShadow = true;
mwGroup.add(mwPanelBody);

const mwScreenTextures = {
  'ERR!': makeMicrowaveScreenTexture('ERR!', false),
  '00:00': makeMicrowaveScreenTexture('00:00', false),
  READY: makeMicrowaveScreenTexture('READY', false),
  'GO!': makeMicrowaveScreenTexture('GO!', true),
  '00:45': makeMicrowaveScreenTexture('00:45', true)
};
const mwScreenMat = new THREE.MeshBasicMaterial({ map: mwScreenTextures['ERR!'] });
const mwScreenPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 1.45), mwScreenMat);
mwScreenPlane.position.set(1.02, 1.0, 0.91);
mwGroup.add(mwScreenPlane);

// Microwave inner warm light
const mwLabInnerLight = new THREE.PointLight(0xffb703, 0, 3.5);
mwLabInnerLight.position.set(-0.2, 1.5, 0);
mwGroup.add(mwLabInnerLight);

// Microwave turntable + bowl inside lab microwave
const labPlate = new THREE.Mesh(
  new THREE.CylinderGeometry(0.62, 0.62, 0.06, 32),
  new THREE.MeshStandardMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.72, roughness: 0.1 })
);
labPlate.position.set(-0.28, 0.18, 0);
mwGroup.add(labPlate);

const labBowl = new THREE.Mesh(
  new THREE.CylinderGeometry(0.38, 0.24, 0.34, 24),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
);
labBowl.position.set(-0.28, 0.38, 0);
mwGroup.add(labBowl);

const labSoupDisc = new THREE.Mesh(
  new THREE.CircleGeometry(0.35, 24),
  new THREE.MeshStandardMaterial({ color: 0xff6b1a, emissive: 0xff4500, emissiveIntensity: 0.25 })
);
labSoupDisc.rotation.x = -Math.PI / 2;
labSoupDisc.position.set(-0.28, 0.555, 0);
mwGroup.add(labSoupDisc);

// Hinged Microwave Door
const mwDoorPivot = new THREE.Group();
mwDoorPivot.position.set(-1.26, 0.96, 0.88);
mwGroup.add(mwDoorPivot);

const doorFrame = new THREE.Mesh(
  new THREE.BoxGeometry(1.9, 1.72, 0.08),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3 })
);
doorFrame.position.set(0.95, 0, 0);
mwDoorPivot.add(doorFrame);

const doorGlass = new THREE.Mesh(
  new THREE.BoxGeometry(1.56, 1.38, 0.1),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, transparent: true, opacity: 0.42, roughness: 0.1 })
);
doorGlass.position.set(0.95, 0, 0.01);
mwDoorPivot.add(doorGlass);

// Giant Finger prop for Shot 6
const fingerGroup = new THREE.Group();
const fingerCyl = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.14, 0.55, 8, 16),
  new THREE.MeshStandardMaterial({ color: 0xffd1b3, roughness: 0.6 })
);
fingerCyl.rotation.x = Math.PI / 2;
fingerGroup.add(fingerCyl);
mwGroup.add(fingerGroup);

// Sauce Splatter droplets on glass door
const splatterGroup = new THREE.Group();
const splatMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.3 });
const rngLab = mulberry32(42);
for (let i = 0; i < 14; i++) {
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.05 + rngLab() * 0.06, 10, 10), splatMat);
  s.scale.z = 0.25;
  s.position.set(0.95 + (rngLab() - 0.5) * 1.2, (rngLab() - 0.5) * 1.1, 0.06);
  splatterGroup.add(s);
}
mwDoorPivot.add(splatterGroup);

// Cold plate sparkles + Shrink beam + Smoke particles (shared helpers)
const coldSparkles = new THREE.Group();
const sparkGeo = new THREE.OctahedronGeometry(0.06, 0);
const sparkMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 1.5 });
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Mesh(sparkGeo, sparkMat);
  coldSparkles.add(sp);
}
scene.add(coldSparkles);

const shrinkRings = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.55 + i * 0.08, 0.02, 10, 32),
    new THREE.MeshStandardMaterial({
      color: 0x39ff14,
      emissive: 0x39ff14,
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.55
    })
  );
  ring.rotation.x = Math.PI / 2;
  shrinkRings.add(ring);
}
labGroup.add(shrinkRings);

const smokeGroup = new THREE.Group();
const smokePuffs = [];
for (let i = 0; i < 14; i++) {
  const puff = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.55, roughness: 1 })
  );
  smokeGroup.add(puff);
  smokePuffs.push(puff);
}
scene.add(smokeGroup);

// ============================================================
// LOCATION 2: BAGIAN DALAM RUANG MICROWAVE 3D
// ============================================================
const mwInsideGroup = new THREE.Group();
scene.add(mwInsideGroup);

const chamberMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.65 });
const chamberFloor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), chamberMat);
chamberFloor.rotation.x = -Math.PI / 2;
chamberFloor.receiveShadow = true;
mwInsideGroup.add(chamberFloor);

const chamberBack = new THREE.Mesh(
  new THREE.BoxGeometry(9, 6, 0.3),
  new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.6 })
);
chamberBack.position.set(0, 3, -2.8);
chamberBack.receiveShadow = true;
mwInsideGroup.add(chamberBack);

// Vent holes pattern on back wall
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < 6; c++) {
    const hole = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    hole.position.set(-1.8 + c * 0.7, 2.8 + r * 0.32, -2.63);
    mwInsideGroup.add(hole);
  }
}

const chamberRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 8), chamberMat);
chamberRightWall.position.set(3.4, 3, 0);
mwInsideGroup.add(chamberRightWall);

const chamberLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6, 8), chamberMat);
chamberLeftWall.position.set(-3.4, 3, 0);
mwInsideGroup.add(chamberLeftWall);

const chamberCeiling = new THREE.Mesh(new THREE.BoxGeometry(9, 0.3, 8), chamberMat);
chamberCeiling.position.set(0, 5.2, 0);
mwInsideGroup.add(chamberCeiling);

// Overhead warm oven bulb
const ovenBulb = new THREE.Mesh(
  new THREE.SphereGeometry(0.32, 16, 16),
  new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffaa00, emissiveIntensity: 1.8 })
);
ovenBulb.position.set(0, 4.95, -0.4);
mwInsideGroup.add(ovenBulb);

// Hero Magnetron Assembly on right wall
const magnetronGroup = new THREE.Group();
magnetronGroup.position.set(3.05, 1.85, -0.3);
mwInsideGroup.add(magnetronGroup);

const magHousing = new THREE.Mesh(
  new THREE.BoxGeometry(0.6, 1.3, 1.2),
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 })
);
magnetronGroup.add(magHousing);

for (let i = 0; i < 4; i++) {
  const fin = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.08, 1.3),
    new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.75, roughness: 0.3 })
  );
  fin.position.y = -0.4 + i * 0.26;
  magnetronGroup.add(fin);
}

const magEmitter = new THREE.Mesh(
  new THREE.CylinderGeometry(0.32, 0.42, 0.4, 24),
  new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x22d3ee, emissiveIntensity: 2.2 })
);
magEmitter.rotation.z = Math.PI / 2;
magEmitter.position.x = -0.45;
magnetronGroup.add(magEmitter);

// Electromagnetic Wave Rings (traveling from Magnetron -> Glass Plate & Bowl)
const waveRings = [];
const waveGroup = new THREE.Group();
mwInsideGroup.add(waveGroup);
for (let i = 0; i < 7; i++) {
  const wr = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.045, 12, 32),
    new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0x22d3ee : 0xe879f9,
      emissive: i % 2 === 0 ? 0x06b6d4 : 0xd946ef,
      emissiveIntensity: 2.0,
      transparent: true,
      opacity: 0.85
    })
  );
  wr.rotation.y = Math.PI / 2;
  waveGroup.add(wr);
  waveRings.push(wr);
}

// Glass Turntable inside chamber
const turntableGroup = new THREE.Group();
turntableGroup.position.set(0.15, 0.14, -0.2);
mwInsideGroup.add(turntableGroup);

const glassTurntable = new THREE.Mesh(
  new THREE.CylinderGeometry(1.75, 1.75, 0.14, 48),
  new THREE.MeshStandardMaterial({
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.55,
    roughness: 0.1,
    metalness: 0.1
  })
);
glassTurntable.receiveShadow = true;
turntableGroup.add(glassTurntable);

// Hero Soup Bowl on turntable
const insideBowl = new THREE.Mesh(
  new THREE.CylinderGeometry(1.1, 0.72, 0.95, 36),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 })
);
insideBowl.position.y = 0.54;
insideBowl.castShadow = insideBowl.receiveShadow = true;
turntableGroup.add(insideBowl);

const insideBroth = new THREE.Mesh(
  new THREE.CylinderGeometry(1.02, 1.02, 0.08, 32),
  new THREE.MeshStandardMaterial({ color: 0xff7b00, emissive: 0xff5400, emissiveIntensity: 0.35 })
);
insideBroth.position.y = 0.98;
turntableGroup.add(insideBroth);

// Carrots floating in insideBroth
for (let i = 0; i < 5; i++) {
  const carrot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 })
  );
  const a = (i / 5) * Math.PI * 2;
  carrot.position.set(Math.cos(a) * 0.55, 1.03, Math.sin(a) * 0.55);
  turntableGroup.add(carrot);
}

// Frozen Ice Cube in center of bowl (Shot 14 punchline!)
const iceCubeMesh = new THREE.Mesh(
  new THREE.BoxGeometry(0.55, 0.5, 0.55),
  new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.88,
    roughness: 0.08
  })
);
iceCubeMesh.position.y = 1.15;
turntableGroup.add(iceCubeMesh);

// Translucent Plastic Lid
const plasticLid = new THREE.Mesh(
  new THREE.CylinderGeometry(1.14, 1.16, 0.22, 36),
  new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.48,
    roughness: 0.15
  })
);
plasticLid.position.y = 1.1;
turntableGroup.add(plasticLid);

// In-world 3D CTA Screen Stand (Shot 11)
const ctaStandGroup = new THREE.Group();
ctaStandGroup.position.set(0.45, 0.6, -0.75);
ctaStandGroup.rotation.y = -0.18;
ctaStandGroup.scale.setScalar(0.84);
mwInsideGroup.add(ctaStandGroup);

const ctaPole = new THREE.Mesh(
  new THREE.CylinderGeometry(0.07, 0.11, 2.1, 16),
  new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
);
ctaPole.position.set(0, 1.0, -0.1);
ctaStandGroup.add(ctaPole);

const ctaFrame = new THREE.Mesh(
  new THREE.BoxGeometry(2.35, 1.6, 0.12),
  new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 })
);
ctaFrame.position.y = 2.05;
ctaFrame.castShadow = true;
ctaStandGroup.add(ctaFrame);

const ctaScreen = new THREE.Mesh(
  new THREE.PlaneGeometry(2.15, 1.42),
  new THREE.MeshBasicMaterial({ map: makeCtaBoardTexture() })
);
ctaScreen.position.set(0, 2.05, 0.07);
ctaStandGroup.add(ctaScreen);

// Explosion Fireball & Sauce Shards (Shot 13)
const explosionGroup = new THREE.Group();
explosionGroup.position.set(0.15, 1.35, -0.2);
mwInsideGroup.add(explosionGroup);

const fireCore = new THREE.Mesh(
  new THREE.SphereGeometry(0.95, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0xffbe0b, emissive: 0xff5400, emissiveIntensity: 3.0 })
);
explosionGroup.add(fireCore);

const fireOuter = new THREE.Mesh(
  new THREE.IcosahedronGeometry(1.35, 1),
  new THREE.MeshStandardMaterial({ color: 0xfb5607, emissive: 0xff006e, emissiveIntensity: 1.5, transparent: true, opacity: 0.72 })
);
explosionGroup.add(fireOuter);

const expShards = [];
const rngExp = mulberry32(99);
for (let i = 0; i < 18; i++) {
  const shard = new THREE.Mesh(
    new THREE.SphereGeometry(0.12 + rngExp() * 0.1, 10, 10),
    new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? 0xff6b1a : 0xfbbf24, emissive: 0xff4500, emissiveIntensity: 0.6 })
  );
  shard.userData.dir = new THREE.Vector3(
    (rngExp() - 0.5) * 2.2,
    0.3 + rngExp() * 1.4,
    (rngExp() - 0.3) * 2.2
  ).normalize();
  explosionGroup.add(shard);
  expShards.push(shard);
}

// ============================================================
// LOCATION 3: DUNIA MIKROSKOPIS KUAH SUP (H2O MOLECULES)
// ============================================================
const soupGroup = new THREE.Group();
scene.add(soupGroup);

const soupFloor = new THREE.Mesh(
  new THREE.CircleGeometry(14, 48),
  new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x9a3412, emissiveIntensity: 0.4, roughness: 0.25 })
);
soupFloor.rotation.x = -Math.PI / 2;
soupFloor.position.y = -0.2;
soupFloor.receiveShadow = true;
soupGroup.add(soupFloor);

// Giant stylized carrots & noodles inside broth
for (let i = 0; i < 7; i++) {
  const angle = (i / 7) * Math.PI * 2;
  const dist = 2.4 + (i % 2) * 1.2;
  const carrotChunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 0.28, 16),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.35 })
  );
  carrotChunk.position.set(Math.cos(angle) * dist, 0.05, Math.sin(angle) * dist);
  carrotChunk.rotation.z = (i % 3) * 0.25;
  soupGroup.add(carrotChunk);
}

// Rising steam bubbles & heat sparks
const soupBubbles = [];
const rngSoup = mulberry32(777);
for (let i = 0; i < 28; i++) {
  const b = new THREE.Mesh(
    new THREE.SphereGeometry(0.1 + rngSoup() * 0.16, 12, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.65
    })
  );
  b.userData = {
    x: (rngSoup() - 0.5) * 6.5,
    z: (rngSoup() - 0.5) * 6.5,
    speed: 1.2 + rngSoup() * 2.0,
    phase: rngSoup() * 10
  };
  soupGroup.add(b);
  soupBubbles.push(b);
}

// H2O Molecule 2D Cartoon Crowd (16 meshes!)
const moleculeMeshes = [];
const molGeo = new THREE.PlaneGeometry(0.95, 0.95);
for (let i = 0; i < 16; i++) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    alphaTest: 0.45,
    roughness: 0.75,
    side: THREE.DoubleSide
  });
  const m = new THREE.Mesh(molGeo, mat);
  m.castShadow = true;
  m.userData = {
    variant: i % 4,
    angle: (i / 16) * Math.PI * 2,
    radius: 0.65 + (i % 3) * 0.72,
    phase: i * 1.37
  };
  soupGroup.add(m);
  moleculeMeshes.push(m);
}

// ============================================================
// LOCATION 4: PENAMPANG POTONGAN MANGKUK SUP (CROSS-SECTION)
// ============================================================
const crossGroup = new THREE.Group();
scene.add(crossGroup);

const crossFloor = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 18),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
);
crossFloor.rotation.x = -Math.PI / 2;
crossFloor.receiveShadow = true;
crossGroup.add(crossFloor);

// Outer half-bowl shell (curved side at -Z, flat cutaway facing +Z camera)
const halfBowl = new THREE.Mesh(
  new THREE.CylinderGeometry(1.9, 1.35, 1.6, 32, 1, false, Math.PI * 0.5, Math.PI),
  new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, side: THREE.DoubleSide })
);
halfBowl.position.set(0.35, 0.82, 0);
halfBowl.castShadow = true;
crossGroup.add(halfBowl);

// Hot red-orange outer soup layer (flat cutaway facing +Z)
const outerHotLayer = new THREE.Mesh(
  new THREE.CylinderGeometry(1.78, 1.26, 1.4, 32, 1, false, Math.PI * 0.5, Math.PI),
  new THREE.MeshStandardMaterial({ color: 0xff5400, emissive: 0xff2a00, emissiveIntensity: 0.55, side: THREE.DoubleSide })
);
outerHotLayer.position.set(0.35, 0.85, 0.02);
crossGroup.add(outerHotLayer);

// Frozen cyan core right in the middle!
const frozenCore = new THREE.Mesh(
  new THREE.CylinderGeometry(0.68, 0.62, 1.25, 24),
  new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.1
  })
);
frozenCore.position.set(0.35, 0.88, 0.08);
crossGroup.add(frozenCore);

const crossIceCube = new THREE.Mesh(
  new THREE.BoxGeometry(0.62, 0.62, 0.62),
  new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.8, roughness: 0.05 })
);
crossIceCube.position.set(0.35, 1.25, 0.14);
crossIceCube.rotation.set(0.3, 0.5, 0.2);
crossGroup.add(crossIceCube);

// Fading wave rings entering from the right & dying out before core
const crossWaveRings = [];
for (let i = 0; i < 5; i++) {
  const cw = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.04, 10, 28),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 2.0,
      transparent: true,
      opacity: 0.8
    })
  );
  cw.rotation.y = Math.PI / 2;
  crossGroup.add(cw);
  crossWaveRings.push(cw);
}

// ============================================================
// DATA & PRELOADING
// ============================================================
let shotsData = null;
let timelineData = null;
let captions = [];

const skyLabTex = makeSkyGradientTexture('#60a5fa', '#dbeafe');
const skyDarkTex = makeSkyGradientTexture('#0f172a', '#1e293b');
const skySoupTex = makeSkyGradientTexture('#7c2d12', '#d97706');

function makeSpriteKey(spec) {
  if (spec.role === 'molecule') {
    return JSON.stringify({
      role: 'molecule',
      expr: spec.expr || 'cemas',
      mouth: spec.mouth || 'round_o',
      variant: spec.variant ?? 0
    });
  }
  return JSON.stringify({
    role: 'scientist',
    expr: spec.expr || 'netral',
    mouth: spec.mouth || 'closed',
    gesture: spec.gesture || 'idle',
    blink: Boolean(spec.blink),
    dirtySauce: Boolean(spec.dirtySauce)
  });
}

function getScientistSpriteKey(shot, frameIndex) {
  const s = shot.scientist;
  if (!s || !s.visible) return null;
  const blink = frameIndex % 95 < 4;
  let mouth = 'closed';
  if (s.lipSync && timelineData?.rms30fps) {
    const rms = timelineData.rms30fps[frameIndex] ?? 0;
    if (rms < 0.06) mouth = 'closed';
    else if (rms < 0.16) mouth = 'small_open';
    else if (rms < 0.32) mouth = 'mid_open';
    else if (rms < 0.55) mouth = 'wide_open';
    else mouth = frameIndex % 4 < 2 ? 'round_o' : 'smile_e';
  }
  return makeSpriteKey({
    role: 'scientist',
    expr: s.expr || 'netral',
    mouth,
    gesture: s.gesture || 'idle',
    blink,
    dirtySauce: Boolean(s.dirtySauce)
  });
}

async function preloadAll() {
  const [shotsRes, tlRes, capRes] = await Promise.all([
    fetch('/shots.json').then((r) => r.json()),
    fetch('/timeline.json').then((r) => r.json()),
    fetch('/captions.json').then((r) => r.json())
  ]);
  shotsData = shotsRes;
  timelineData = tlRes;
  captions = capRes;

  const spriteSpecs = new Set();
  const mouths = ['closed', 'small_open', 'mid_open', 'wide_open', 'round_o', 'smile_e'];

  for (const shot of shotsData.shots) {
    if (shot.scientist?.visible) {
      const base = {
        role: 'scientist',
        expr: shot.scientist.expr || 'netral',
        gesture: shot.scientist.gesture || 'idle',
        dirtySauce: Boolean(shot.scientist.dirtySauce)
      };
      const usedMouths = shot.scientist.lipSync ? mouths : ['closed'];
      for (const m of usedMouths) {
        spriteSpecs.add(makeSpriteKey({ ...base, mouth: m, blink: false }));
        spriteSpecs.add(makeSpriteKey({ ...base, mouth: m, blink: true }));
      }
    }
  }

  // Molecule variants & expressions
  for (let v = 0; v < 4; v++) {
    for (const expr of ['kaget', 'cemas', 'ngakak']) {
      spriteSpecs.add(makeSpriteKey({ role: 'molecule', expr, mouth: expr === 'ngakak' ? 'wide_open' : 'round_o', variant: v }));
    }
  }

  await Promise.all(
    Array.from(spriteSpecs).map(async (key) => {
      const url = `/sprite?spec=${encodeURIComponent(key)}`;
      const tex = await loadThreeTexture(url);
      spriteTextures.set(key, tex);
    })
  );

  const uniqueCaptions = [...new Set(captions.map((c) => c.text))];
  await Promise.all(
    uniqueCaptions.map(async (text) => {
      const url = `/caption?text=${encodeURIComponent(text)}`;
      const img = await loadImage(url);
      captionImages.set(text, img);
    })
  );

  window.__sceneReady = true;
}

function findShot(t) {
  for (const s of shotsData.shots) {
    if (t >= s.start && t < s.end) return s;
  }
  return shotsData.shots[shotsData.shots.length - 1];
}

function findCaption(t) {
  for (const c of captions) {
    if (t >= c.start && t < c.end) return c;
  }
  return null;
}

// ============================================================
// DETERMINISTIC FRAME RENDERER
// ============================================================
window.renderFrame = function renderFrame(frameIndex) {
  const fps = shotsData.fps || 30;
  const t = frameIndex / fps;
  const shot = findShot(t);
  const shotDur = Math.max(0.01, shot.end - shot.start);
  const u = clamp((t - shot.start) / shotDur, 0, 1);
  const eu = easeInOutCubic(u);

  // Toggle visibility per location
  labGroup.visible = shot.location === 'lab';
  mwInsideGroup.visible = shot.location === 'microwave';
  soupGroup.visible = shot.location === 'soup';
  crossGroup.visible = shot.location === 'cross_section';

  // Atmospheric lighting & background per location
  if (shot.location === 'lab') {
    scene.background = skyLabTex;
    scene.fog = new THREE.FogExp2(0xdbeafe, 0.025);
    hemiLight.intensity = 1.0;
    dirLight.intensity = 2.2;
    accentLight.color.setHex(0x38bdf8);
    accentLight.intensity = 0.8;
    bloomPass.strength = 0.32;
  } else if (shot.location === 'microwave') {
    scene.background = skyDarkTex;
    scene.fog = new THREE.FogExp2(0x111827, 0.045);
    hemiLight.intensity = 0.7;
    dirLight.intensity = 1.65;
    accentLight.color.setHex(shot.props?.magnetronActive ? 0x22d3ee : 0xffb703);
    accentLight.intensity = shot.props?.magnetronActive ? 2.4 : 1.4;
    bloomPass.strength = shot.props?.explosion ? 0.85 : 0.42;
  } else if (shot.location === 'soup') {
    scene.background = skySoupTex;
    scene.fog = new THREE.FogExp2(0x7c2d12, 0.065);
    hemiLight.intensity = 0.9;
    dirLight.intensity = 1.9;
    accentLight.color.setHex(0xff8800);
    accentLight.intensity = 2.2;
    bloomPass.strength = 0.5;
  } else {
    scene.background = skyDarkTex;
    scene.fog = new THREE.FogExp2(0x0f172a, 0.04);
    hemiLight.intensity = 0.85;
    dirLight.intensity = 2.0;
    accentLight.color.setHex(0x38bdf8);
    accentLight.intensity = 1.8;
    bloomPass.strength = 0.45;
  }

  // Camera movement (continuous + handheld micro-shake)
  const camCfg = shot.camera;
  const cx = lerp(camCfg.fromPos[0], camCfg.toPos[0], eu);
  const cy = lerp(camCfg.fromPos[1], camCfg.toPos[1], eu);
  const cz = lerp(camCfg.fromPos[2], camCfg.toPos[2], eu);
  const tx = lerp(camCfg.fromTarget[0], camCfg.toTarget[0], eu);
  const ty = lerp(camCfg.fromTarget[1], camCfg.toTarget[1], eu);
  const tz = lerp(camCfg.fromTarget[2], camCfg.toTarget[2], eu);

  const shakeAmp = camCfg.shake || 0.005;
  const sx = Math.sin(t * 23.1) * shakeAmp;
  const sy = Math.cos(t * 29.7) * shakeAmp;

  // Whip-pan onset swing during first 0.14s of whip_pan transitions
  let whipOffsetX = 0;
  if (shot.transition === 'whip_pan' && t - shot.start < 0.14) {
    const wt = 1 - (t - shot.start) / 0.14;
    whipOffsetX = wt * wt * 1.4;
  }

  camera.position.set(cx + sx + whipOffsetX, cy + sy, cz);
  camera.fov = lerp(camCfg.fromFov, camCfg.toFov, eu);
  camera.updateProjectionMatrix();
  camera.lookAt(tx + whipOffsetX * 0.4, ty, tz);

  // Scientist billboard placement, scale, bounce, lip-sync & shadow
  if (shot.scientist?.visible) {
    scientistMesh.visible = true;
    const sc = shot.scientist;
    const px = lerp(sc.fromPos[0], sc.toPos[0], eu);
    const py = lerp(sc.fromPos[1], sc.toPos[1], eu);
    const pz = lerp(sc.fromPos[2], sc.toPos[2], eu);
    const scale = sc.scaleFrom !== undefined ? lerp(sc.scaleFrom, sc.scaleTo, eu) : (sc.scale || 1.0);

    // Subtle breathing bob + panic bounce
    const bob = Math.sin(t * 5.2) * 0.025 * scale;
    const squash = sc.expr === 'kaget' && u < 0.3 ? 1 + Math.sin((u / 0.3) * Math.PI) * 0.12 : 1;

    scientistMesh.scale.set(scale / squash, scale * squash, 1);
    scientistMesh.position.set(px, py + 1.05 * scale * squash + bob, pz);

    // Billboard Y-axis facing camera
    const angleToCam = Math.atan2(camera.position.x - px, camera.position.z - pz);
    scientistMesh.rotation.set(0, angleToCam, 0);

    const spriteKey = getScientistSpriteKey(shot, frameIndex);
    if (spriteKey && spriteTextures.has(spriteKey)) {
      const tex = spriteTextures.get(spriteKey);
      if (scientistMat.map !== tex) {
        scientistMat.map = tex;
        scientistMat.needsUpdate = true;
      }
    }
  } else {
    scientistMesh.visible = false;
  }

  // Location-specific animated props
  const p = shot.props || {};

  if (shot.location === 'lab') {
    mwDoorPivot.rotation.y = -(p.microwaveDoorOpen || 0) * 1.65;
    const scrKey = p.timerText || 'ERR!';
    if (mwScreenTextures[scrKey]) mwScreenMat.map = mwScreenTextures[scrKey];
    splatterGroup.visible = Boolean(p.sauceSplatter);
    mwLabInnerLight.intensity = p.buttonPressed ? 2.5 : 0;

    if (p.giantFingerPress) {
      fingerGroup.visible = true;
      const pressDepth = Math.sin(Math.min(1, u * 1.5) * Math.PI) * 0.25;
      fingerGroup.position.set(1.02, 0.56, 1.32 - pressDepth);
    } else {
      fingerGroup.visible = false;
    }

    shrinkRings.visible = Boolean(p.shrinkBeam);
    if (shrinkRings.visible) {
      shrinkRings.position.set(scientistMesh.position.x - 0.1, 0.25, 0.5);
      shrinkRings.children.forEach((r, idx) => {
        const cyc = ((t * 2.5 + idx * 0.2) % 1);
        r.position.y = cyc * 1.8;
        r.scale.setScalar(0.5 + Math.sin(cyc * Math.PI) * 0.6);
      });
    }
  }

  if (shot.location === 'microwave') {
    turntableGroup.rotation.y = p.magnetronActive || shot.id >= 7 ? t * 0.45 : 0.2;
    magnetronGroup.visible = true;
    magEmitter.material.emissiveIntensity = p.magnetronActive ? 2.2 + Math.sin(t * 20) * 0.8 : 0.35;

    // Electromagnetic waves
    waveGroup.visible = Boolean(p.magnetronActive);
    if (waveGroup.visible) {
      const reach = p.waveProgress ?? 1.0;
      waveRings.forEach((wr, idx) => {
        const prog = ((t * 1.4 + idx / waveRings.length) % 1) * reach;
        wr.position.set(lerp(2.45, -1.3, prog), 1.35 + Math.sin(prog * 12) * 0.12, -0.2);
        wr.scale.setScalar(0.5 + prog * 1.3);
        wr.material.opacity = clamp(1 - prog * 0.7, 0.1, 0.9);
      });
    }

    // Lid states
    if (p.lidState === 'closed') {
      plasticLid.visible = true;
      plasticLid.position.set(0, 1.1, 0);
      plasticLid.rotation.set(0, 0, 0);
      plasticLid.scale.set(1, 1, 1);
    } else if (p.lidState === 'bulging') {
      plasticLid.visible = true;
      const pulse = 1 + Math.sin(t * 24) * 0.08;
      plasticLid.position.set(Math.sin(t * 35) * 0.03, 1.14, 0);
      plasticLid.scale.set(pulse, 1.35, pulse);
    } else if (p.lidState === 'exploded') {
      plasticLid.visible = true;
      plasticLid.position.set(-1.3 * u, 1.2 + u * 2.2, 1.1 * u);
      plasticLid.rotation.set(u * 4, u * 2, u * 5);
    } else {
      plasticLid.visible = false;
    }

    iceCubeMesh.visible = Boolean(p.iceCubeCenter);
    if (iceCubeMesh.visible) {
      iceCubeMesh.rotation.y = t * 0.8;
    }

    ctaStandGroup.visible = Boolean(p.ctaBoardVisible);

    // Explosion fireball & flying sauce
    explosionGroup.visible = Boolean(p.explosion);
    if (explosionGroup.visible) {
      const boom = Math.min(1, u * 1.6);
      fireCore.scale.setScalar(0.35 + boom * 0.9);
      fireOuter.scale.setScalar(0.4 + boom * 1.15);
      fireOuter.rotation.set(t * 4, t * 3, 0);
      fireOuter.material.opacity = clamp(1 - u * 0.85, 0.1, 0.78);
      expShards.forEach((sh) => {
        sh.position.copy(sh.userData.dir).multiplyScalar(boom * 2.5);
      });
    }
  }

  if (shot.location === 'soup') {
    const speedMult = p.moleculeSpeed || 1.0;
    soupBubbles.forEach((b) => {
      const h = ((t * b.userData.speed + b.userData.phase) % 3.8);
      b.position.set(b.userData.x, h - 0.1, b.userData.z);
    });

    moleculeMeshes.forEach((m, idx) => {
      const ud = m.userData;
      const ang = ud.angle + t * speedMult * (idx % 2 === 0 ? 1.8 : -1.5);
      const jitterX = Math.sin(t * 14 * speedMult + ud.phase) * 0.32;
      const jitterZ = Math.cos(t * 12 * speedMult + ud.phase) * 0.32;
      const bounceY = Math.abs(Math.sin(t * 8 * speedMult + ud.phase)) * 0.55;
      const px = Math.cos(ang) * ud.radius + jitterX;
      const pz = Math.sin(ang) * ud.radius + jitterZ;

      m.position.set(px, 0.45 + bounceY, pz);
      m.rotation.set(0, Math.atan2(camera.position.x - px, camera.position.z - pz), 0);

      const expr = speedMult > 1.8 ? (idx % 3 === 0 ? 'ngakak' : 'cemas') : 'kaget';
      const key = makeSpriteKey({
        role: 'molecule',
        expr,
        mouth: expr === 'ngakak' ? 'wide_open' : 'round_o',
        variant: ud.variant
      });
      if (spriteTextures.has(key)) {
        const tex = spriteTextures.get(key);
        if (m.material.map !== tex) {
          m.material.map = tex;
          m.material.needsUpdate = true;
        }
      }
    });
  }

  if (shot.location === 'cross_section') {
    crossIceCube.rotation.y = t * 0.7;
    crossWaveRings.forEach((cw, idx) => {
      const prog = ((t * 1.1 + idx / crossWaveRings.length) % 1);
      // Enters from x=3.2 and fizzles out around x=1.15 (before reaching frozenCore at x=0.35!)
      const x = lerp(3.1, 1.15, prog);
      cw.position.set(x, 0.95 + Math.sin(prog * 10) * 0.08, 0.15);
      const shrink = 1 - prog * 0.82;
      cw.scale.setScalar(shrink);
      cw.material.opacity = clamp((1 - prog) * 0.95, 0, 0.95);
    });
  }

  // Cold sparkles (shared)
  coldSparkles.visible = Boolean(p.coldSparklesOnPlate || p.iceCubeCenter || p.iceCore);
  if (coldSparkles.visible) {
    const center =
      shot.location === 'lab'
        ? new THREE.Vector3(0.37, 0.25, -0.25)
        : new THREE.Vector3(0.15, 1.35, -0.1);
    coldSparkles.children.forEach((sp, idx) => {
      const a = (idx / 16) * Math.PI * 2 + t * 1.2;
      const r = 0.45 + (idx % 3) * 0.2;
      sp.position.set(
        center.x + Math.cos(a) * r,
        center.y + ((t * 0.6 + idx * 0.15) % 0.8),
        center.z + Math.sin(a) * r
      );
      sp.rotation.y = t * 3 + idx;
    });
  }

  // Smoke puffs (shared)
  const smokeAmt = p.smoke || 0;
  smokeGroup.visible = smokeAmt > 0;
  if (smokeGroup.visible) {
    const base =
      shot.location === 'lab'
        ? new THREE.Vector3(0.35, 0.7, -0.2)
        : new THREE.Vector3(0.15, 1.25, -0.2);
    smokePuffs.forEach((pf, idx) => {
      const prog = ((t * 0.65 + idx / smokePuffs.length) % 1);
      pf.position.set(
        base.x + Math.sin(idx * 2.1 + t) * 0.45 * prog,
        base.y + prog * 1.8,
        base.z + Math.cos(idx * 1.7 + t) * 0.35 * prog
      );
      pf.scale.setScalar((0.5 + prog * 1.4) * smokeAmt);
      pf.material.opacity = (1 - prog) * 0.45 * smokeAmt;
    });
  }

  // Render 3D scene with Bloom
  composer.render();

  // Composite to 2D outputCanvas
  outCtx.clearRect(0, 0, W, H);
  outCtx.drawImage(webglCanvas, 0, 0, W, H);

  // Subtle horizontal smear during first 110ms of whip-pan
  if (shot.transition === 'whip_pan' && t - shot.start < 0.11) {
    const alpha = 0.28 * (1 - (t - shot.start) / 0.11);
    outCtx.save();
    outCtx.globalAlpha = alpha;
    outCtx.drawImage(webglCanvas, -28, 0, W, H);
    outCtx.drawImage(webglCanvas, 28, 0, W, H);
    outCtx.restore();
  }

  // Draw Auto-Caption (1-2 words, centered horizontally around y:1340, pop-in scale)
  const cap = findCaption(t);
  if (cap && captionImages.has(cap.text)) {
    const img = captionImages.get(cap.text);
    const age = t - cap.start;
    const pop = age < 0.1 ? lerp(0.85, 1.0, easeOutBack(age / 0.1)) : 1.0;
    const drawW = 1080 * pop;
    const drawH = 240 * pop;
    const drawX = (W - drawW) / 2;
    const drawY = 1230 + (240 - drawH) / 2;
    outCtx.drawImage(img, drawX, drawY, drawW, drawH);
  }
};

preloadAll().catch((err) => {
  console.error('Preload error:', err);
  window.__sceneError = String(err);
});
