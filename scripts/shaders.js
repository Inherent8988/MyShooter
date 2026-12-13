import * as THREE from 'three';
import { isTouch, TIER, SUN_DIR, basePR } from './config.js?v=6';
import { settings } from './settings.js?v=6';
import { S } from './state.js?v=6';

/* ---------------------------------------------------------------------
   INHERENT SHADERS — небо, мягкие тени, отражения, bloom, цветокоррекция
   + свет сцены (солнце) и итоговый рендер кадра
--------------------------------------------------------------------- */
let sun, hemi, sky, skyMat, envTex, composer;
let shadersOn = false, fxLoading = false;

// Свет сцены: солнце с тенями + мягкий свет неба
export function createLights() {
  hemi = new THREE.HemisphereLight(0xcfe3ff, 0x6b6b55, 1.0);
  S.scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(35, 55, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  S.scene.add(sun);
  S.scene.add(sun.target);
}

// Небо (шейдер) — создаётся скрытым, включается настройкой «Inherent Shaders»
export function initSky() {
  sky = makeSky();
  skyMat = sky.material;
  sky.visible = false;
  S.scene.add(sky);
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 uSun;
uniform float uTime;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; }
  return s;
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 horizon = lin(vec3(0.80, 0.89, 0.98));
  vec3 zenith  = lin(vec3(0.10, 0.34, 0.82));
  vec3 col = mix(horizon, zenith, pow(h, 0.45));
  float sd = max(dot(d, normalize(uSun)), 0.0);
  col += lin(vec3(1.0, 0.78, 0.45)) * pow(sd, 10.0) * 0.45;
  col += lin(vec3(1.0, 0.9, 0.7)) * pow(sd, 90.0) * 0.8;
  col += vec3(1.0, 0.95, 0.8) * smoothstep(0.9993, 0.9997, sd) * 8.0;
  if (d.y > 0.02) {
    vec2 uv = d.xz / (d.y + 0.28) * 1.7 + vec2(uTime * 0.012, uTime * 0.004);
    float c = smoothstep(0.50, 0.80, fbm(uv));
    vec3 cloudCol = mix(lin(vec3(0.70, 0.76, 0.88)), lin(vec3(1.0, 0.97, 0.92)), 0.45 + 0.55 * pow(sd, 2.0));
    col = mix(col, cloudCol, c * smoothstep(0.02, 0.22, d.y) * 0.92);
  }
  if (d.y < 0.0) col = mix(horizon, lin(vec3(0.36, 0.42, 0.30)), clamp(-d.y * 5.0, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } },
    vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), mat);
  m.renderOrder = -10;
  m.frustumCulled = false;
  return m;
}

const GRADE = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.3 }, uVig: { value: 0.5 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uSat; uniform float uVig; varying vec2 vUv;
    void main() {
      vec2 c = vUv - 0.5;
      float d = dot(c, c);
      vec2 off = c * d * 0.010;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      col *= mix(vec3(0.93, 0.98, 1.07), vec3(1.07, 1.0, 0.92), smoothstep(0.0, 1.0, l));
      col *= 1.0 - uVig * d * 1.7;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

let skyCube = null, bgColor = null, sunH = 60, shadowToggle = false;

// Небо один раз «запекается» в кубическую текстуру: на телефоне это почти бесплатно
function bakeSky() {
  if (skyCube) return;
  const envScene = new THREE.Scene();
  envScene.add(makeSky());
  const ext = S.renderer.extensions;
  const halfOk = ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float');
  const rt = new THREE.WebGLCubeRenderTarget(TIER === 'low' ? 256 : 512, { type: halfOk ? THREE.HalfFloatType : THREE.UnsignedByteType });
  new THREE.CubeCamera(0.1, 500, rt).update(S.renderer, envScene);
  skyCube = rt.texture;
  const pm = new THREE.PMREMGenerator(S.renderer);
  envTex = pm.fromCubemap(skyCube).texture;
  pm.dispose();
}

function quality(on) {
  if (TIER === 'high') return on ? { shadow: 4096, H: 60 } : { shadow: 2048, H: 60 };
  if (TIER === 'mid')  return on ? { shadow: 2048, H: 36 } : { shadow: 1024, H: 36 };
  return on ? { shadow: 1024, H: 28 } : { shadow: 1024, H: 36 };
}

// Тень «едет» вместе с игроком: высокая чёткость при небольшой карте теней
export function updateSun() {
  const texel = (2 * sunH) / sun.shadow.mapSize.x;
  const tx = Math.round(S.camera.position.x / texel) * texel;
  const tz = Math.round(S.camera.position.z / texel) * texel;
  sun.target.position.set(tx, 0, tz);
  sun.position.set(tx + SUN_DIR.x * 90, SUN_DIR.y * 90, tz + SUN_DIR.z * 90);
  sun.target.updateMatrixWorld();
}

export function applyRes() {
  const pr = basePR() * S.resScale;
  S.renderer.setPixelRatio(pr);
  if (composer) composer.setPixelRatio(pr);
}

let adaptStart = 0, lowCnt = 0, highCnt = 0;
export function adaptRes(fps) {
  if (!settings.autoRes || !S.inited || !S.playing || S.paused || document.hidden) { lowCnt = highCnt = 0; return; }
  if (performance.now() - adaptStart < 4000) return;
  const minS = 0.6;
  if (fps < 40) { lowCnt++; highCnt = 0; }
  else if (fps >= 57) { highCnt++; lowCnt = 0; }
  else { lowCnt = highCnt = 0; }
  if (lowCnt >= 2 && S.resScale > minS) { S.resScale = Math.max(minS, S.resScale - 0.1); applyRes(); lowCnt = 0; }
  else if (highCnt >= 8 && S.resScale < 1) { S.resScale = Math.min(1, S.resScale + 0.05); applyRes(); highCnt = 0; }
}

async function loadComposer() {
  if (composer || fxLoading) return;
  fxLoading = true;
  try {
    const [ec, rp, ub, sp, op] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
    ]);
    const w = window.innerWidth, h = window.innerHeight, pr = S.renderer.getPixelRatio();
    const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: isTouch ? 0 : 4 });
    const c = new ec.EffectComposer(S.renderer, rt);
    c.setSize(w, h);
    c.addPass(new rp.RenderPass(S.scene, S.camera));
    c.addPass(new ub.UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.7, 0.85));
    c.addPass(new sp.ShaderPass(GRADE));
    c.addPass(new op.OutputPass());
    composer = c;
  } catch (e) {
    console.warn('Inherent Shaders: пост-обработка недоступна', e);
  }
  fxLoading = false;
}

export function applyShaders(on) {
  if (!sky) return;   // сцена ещё не создана — применится при старте игры
  on = !!on;
  shadersOn = on;
  const live = on && TIER === 'high';          // анимированное небо только на ПК
  if (on && !skyCube) bakeSky();
  if (!bgColor) bgColor = S.scene.background.clone();
  sky.visible = live;
  S.scene.background = (on && !live && skyCube) ? skyCube : bgColor;
  S.scene.environment = (on && TIER === 'high') ? envTex : null;

  S.scene.fog.color.set(on ? 0xc4dcf3 : 0x9ec5e6);
  S.scene.fog.near = on ? 55 : 45;
  S.scene.fog.far = on ? 150 : 135;

  sun.color.set(on ? 0xffe2b4 : 0xfff1d6);
  sun.intensity = on ? 3.6 : 2.2;
  hemi.color.set(on ? 0xbfd8ff : 0xcfe3ff);
  hemi.groundColor.set(on ? 0x7a6a48 : 0x6b6b55);
  hemi.intensity = on ? (TIER === 'high' ? 0.45 : 1.7) : 1.0;

  const q = quality(on);
  sunH = q.H;
  const sc = sun.shadow.camera;
  sc.left = -q.H; sc.right = q.H; sc.top = q.H; sc.bottom = -q.H; sc.near = 1; sc.far = 220;
  sc.updateProjectionMatrix();
  if (sun.shadow.mapSize.x !== q.shadow) {
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(q.shadow, q.shadow);
  }
  if (TIER !== 'high') S.renderer.shadowMap.needsUpdate = true;

  S.renderer.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  S.renderer.toneMappingExposure = 1.05;

  S.scene.traverse((o) => {
    const m = o.material;
    if (m && m.isMeshStandardMaterial) {
      m.envMapIntensity = 0.8;
      // телефон среднего уровня: отражения только у металла, слабый — без отражений
      m.envMap = (on && TIER === 'mid' && m.metalness > 0.05) ? envTex : null;
      // бамп-карты (рельеф) — только на ПК
      if (m.map && !m.userData.noFx) { m.bumpMap = (on && TIER === 'high') ? m.map : null; m.bumpScale = 1.2; }
      m.needsUpdate = true;
    }
  });

  if (on && TIER === 'high') loadComposer();   // bloom и т.п. — только на ПК
}


// Рисует один кадр
export function renderFrame(dt, now) {
  if (sky && sky.visible) {
    sky.position.copy(S.camera.position);
    skyMat.uniforms.uTime.value = now / 1000;
  }
  updateSun();
  if (TIER !== 'high') { shadowToggle = !shadowToggle; S.renderer.shadowMap.needsUpdate = shadowToggle; }
  if (shadersOn && composer) composer.render(dt);
  else S.renderer.render(S.scene, S.camera);
}

export function resizeFx(w, h) {
  if (composer) composer.setSize(w, h);
}

export function resetAdapt() { adaptStart = performance.now(); }
