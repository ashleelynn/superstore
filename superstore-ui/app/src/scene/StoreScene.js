import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { CATEGORIES, ARCHETYPES } from '../sim/categories.js';
import { BLOCKED, ENTRANCE, CHECKOUT, EXIT } from '../sim/blueprints.js';

const HEIGHT = { cold: 2.2, gondola: 1.55, table: 0.8, flex: 1.1, queue: 0.9 };
const TICKS_PER_SECOND = 40;
const TWEEN_MS = 700;
const NEUTRAL = '#DEDAEA';
const FLOOR = '#FFFFFF';
const WALL = '#E4E0EF';
const FIXTURE = '#EDEAF5';
const DECAL = { [ENTRANCE]: '#FFE38A', [EXIT]: '#CDEFDF', [CHECKOUT]: '#E1DCF6' };
const ACCENTS = ['#FF7FB0', '#3FD39B', '#FFD45E', '#56C8F5', '#E8436A'];
const reduceMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const clay = (color) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.5, metalness: 0,
  sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'),
  clearcoat: 0.15, clearcoatRoughness: 0.5,
});

function mergeRects(rows, cols, test) {
  const used = new Uint8Array(rows * cols);
  const rects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (used[i] || !test(i)) continue;
      let w = 1;
      while (c + w < cols && !used[i + w] && test(i + w)) w++;
      let h = 1;
      grow: while (r + h < rows) {
        for (let k = 0; k < w; k++) {
          const j = (r + h) * cols + c + k;
          if (used[j] || !test(j)) break grow;
        }
        h++;
      }
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) used[y * cols + x] = 1;
      rects.push([r, c, r + h, c + w]);
    }
  }
  return rects;
}

function roundedBox(w, h, d, radius = 0.25) {
  const r = Math.max(0.01, Math.min(radius, Math.min(w, h, d) / 2 - 0.01));
  return new RoundedBoxGeometry(w, h, d, 3, r);
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class StoreScene {
  constructor(container, handlers) {
    this.container = container;
    this.handlers = handlers;
    this.insets = { left: 0, bottom: 0 };
    this.zones = [];
    this.zoneMeshes = [];
    this.hovered = -1;
    this.selected = new Set();
    this.changed = new Set();
    this.crowd = null;
    this.speed = 1;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.domElement.className = 'scene-canvas';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const labels = new CSS2DRenderer();
    labels.domElement.className = 'scene-labels';
    container.appendChild(labels.domElement);
    this.labels = labels;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;
    pmrem.dispose();
    this.scene = scene;

    scene.add(new THREE.HemisphereLight('#ffffff', '#d4cbee', 0.9));
    const sun = new THREE.DirectionalLight('#fffaf4', 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.sun = sun;

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 2000);
    const controls = new OrbitControls(this.camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = 1.2;
    controls.screenSpacePanning = false;
    this.controls = controls;

    this.world = new THREE.Group();
    scene.add(this.world);
    this.crowdGroup = new THREE.Group();
    scene.add(this.crowdGroup);

    this.coins = [];
    const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 24);
    for (let i = 0; i < 28; i++) {
      const mat = clay('#FFD45E');
      mat.transparent = true;
      const coin = new THREE.Mesh(coinGeo, mat);
      coin.rotation.x = Math.PI / 2;
      coin.visible = false;
      coin.userData.born = 0;
      scene.add(coin);
      this.coins.push(coin);
    }

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.down = null;
    // The page scrolls past the scene, so a plain wheel scrolls the page;
    // pinch (ctrl+wheel) or ⌘/ctrl+wheel zooms the store.
    container.addEventListener('wheel', this.onWheelCapture, { capture: true });
    const el = renderer.domElement;
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerleave', this.onPointerLeave);
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();

    this.lastStats = 0;
    this.frame = requestAnimationFrame(this.loop);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.container.removeEventListener('wheel', this.onWheelCapture, { capture: true });
    const el = this.renderer.domElement;
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerleave', this.onPointerLeave);
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointerup', this.onPointerUp);
    this.clearWorld();
    this.clearCrowd();
    this.controls.dispose();
    this.renderer.dispose();
    el.remove();
    this.labels.domElement.remove();
  }

  // ─── Store geometry ───────────────────────────────────────────
  clearWorld() {
    this.world.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      if (o.isCSS2DObject) o.element.remove();
    });
    this.world.clear();
    this.zones = [];
    this.zoneMeshes = [];
    this.heatMesh = null;
  }

  toWorld(r, c) {
    return [c - this.cols / 2, r - this.rows / 2];
  }

  setStore(store) {
    this.clearWorld();
    this.store = store;
    this.userMoved = false;
    const { rows, cols, grid } = store;
    this.rows = rows;
    this.cols = cols;

    const slab = new THREE.Mesh(roundedBox(cols + 1.6, 1.6, rows + 1.6, 0.7), clay(FLOOR));
    slab.position.y = -0.8;
    slab.receiveShadow = true;
    this.world.add(slab);

    const catcher = new THREE.Mesh(new THREE.PlaneGeometry(cols * 4, rows * 4), new THREE.ShadowMaterial({ color: '#3f3477', opacity: 0.16 }));
    catcher.rotation.x = -Math.PI / 2;
    catcher.position.y = -1.61;
    catcher.receiveShadow = true;
    this.world.add(catcher);
    slab.castShadow = true;

    const onRing = ([r0, c0, r1, c1]) => r0 === 0 || c0 === 0 || r1 === rows || c1 === cols;
    const wallMat = clay(WALL);
    const fixtureMat = clay(FIXTURE);
    for (const rect of mergeRects(rows, cols, (i) => grid[i] === BLOCKED)) {
      const [r0, c0, r1, c1] = rect;
      const ring = onRing(rect);
      const h = ring ? 0.9 : 1.1;
      const [x, z] = this.toWorld((r0 + r1) / 2, (c0 + c1) / 2);
      const m = new THREE.Mesh(roundedBox(c1 - c0, h, r1 - r0, 0.3), ring ? wallMat : fixtureMat);
      m.position.set(x, h / 2, z);
      m.castShadow = m.receiveShadow = true;
      this.world.add(m);
    }

    for (const type of [ENTRANCE, EXIT, CHECKOUT]) {
      const mat = clay(DECAL[type]);
      let biggest = null;
      for (const rect of mergeRects(rows, cols, (i) => grid[i] === type)) {
        const [r0, c0, r1, c1] = rect;
        const [x, z] = this.toWorld((r0 + r1) / 2, (c0 + c1) / 2);
        const m = new THREE.Mesh(roundedBox(c1 - c0 - 0.08, 0.06, r1 - r0 - 0.08, 0.03), mat);
        m.position.set(x, 0.03, z);
        m.receiveShadow = true;
        this.world.add(m);
        const area = (r1 - r0) * (c1 - c0);
        if (!biggest || area > biggest.area) biggest = { area, x, z };
      }
      if (biggest) {
        const name = type === ENTRANCE ? 'Entrance' : type === EXIT ? 'Exit' : 'Checkout';
        this.world.add(this.makeLabel(name, 'scene-label scene-label--place', biggest.x, 0.3, biggest.z));
      }
    }

    store.zones.forEach((z) => {
      const h = HEIGHT[z.kind];
      const mat = clay(NEUTRAL);
      const capMat = clay(NEUTRAL);
      const group = new THREE.Group();
      let top = null;
      for (const [r0, c0, r1, c1] of z.boxes) {
        const w = c1 - c0 - 0.24, d = r1 - r0 - 0.24;
        const [x, zz] = this.toWorld((r0 + r1) / 2, (c0 + c1) / 2);
        const body = new THREE.Mesh(roundedBox(w, h, d, 0.28), mat);
        body.position.set(x, h / 2, zz);
        body.castShadow = body.receiveShadow = true;
        body.userData.zone = z.idx;
        group.add(body);
        this.zoneMeshes.push(body);
        if (z.kind !== 'table' && z.kind !== 'queue') {
          const cap = new THREE.Mesh(roundedBox(w + 0.12, 0.16, d + 0.12, 0.08), capMat);
          cap.position.set(x, h + 0.02, zz);
          cap.castShadow = true;
          cap.userData.zone = z.idx;
          group.add(cap);
          this.zoneMeshes.push(cap);
        }
        if (!top || w * d > top.area) top = { area: w * d, x, z: zz };
      }

      let blobs = null;
      if (z.kind === 'table' || z.kind === 'flex' || z.kind === 'queue') {
        const rand = seeded(z.idx * 7919 + rows * 31 + cols);
        const spots = [];
        for (const [r0, c0, r1, c1] of z.boxes) {
          const w = c1 - c0 - 0.7, d = r1 - r0 - 0.7;
          const n = Math.max(3, Math.min(36, Math.round((w * d) / 1.6)));
          for (let k = 0; k < n; k++) {
            const [x, zz] = this.toWorld(r0 + 0.35 + rand() * d + 0.0, c0 + 0.35 + rand() * w);
            spots.push([x, zz, 0.2 + rand() * 0.14, rand()]);
          }
        }
        blobs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 14), clay('#ffffff'), spots.length);
        const dummy = new THREE.Object3D();
        spots.forEach(([x, zz, s], k) => {
          dummy.position.set(x, h + s * 0.8, zz);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          blobs.setMatrixAt(k, dummy.matrix);
        });
        blobs.castShadow = true;
        blobs.userData.spots = spots;
        group.add(blobs);
      }

      const label = this.makeLabel('', 'scene-label', top.x, h + 0.5, top.z);
      label.visible = false;
      group.add(label);
      this.world.add(group);
      this.zones.push({
        zone: z, group, mat, capMat, blobs, label, lift: 0,
        from: new THREE.Color(NEUTRAL), to: new THREE.Color(NEUTRAL), color: new THREE.Color(NEUTRAL), t0: 0,
        theme: null,
      });
    });

    const heatTex = new THREE.DataTexture(new Uint8Array(rows * cols * 4), cols, rows, THREE.RGBAFormat);
    heatTex.magFilter = THREE.LinearFilter;
    heatTex.minFilter = THREE.LinearFilter;
    heatTex.colorSpace = THREE.SRGBColorSpace;
    const heat = new THREE.Mesh(
      new THREE.PlaneGeometry(cols, rows),
      new THREE.MeshBasicMaterial({ map: heatTex, transparent: true, depthWrite: false, toneMapped: false }),
    );
    heat.rotation.x = -Math.PI / 2;
    heat.position.y = 0.09;
    heat.visible = false;
    heat.renderOrder = 2;
    this.world.add(heat);
    this.heatMesh = heat;

    const span = Math.max(rows, cols) / 2 + 6;
    Object.assign(this.sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: span * 6 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.position.set(-span * 0.7, span * 1.9, span * 1.1);

    this.fit();
    this.updateLabels();
  }

  makeLabel(text, className, x, y, z) {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    const obj = new CSS2DObject(el);
    obj.position.set(x, y, z);
    return obj;
  }

  // ─── Layout colours ───────────────────────────────────────────
  setTheme(theme, animate = true) {
    const now = performance.now();
    this.zones.forEach((zs, i) => {
      const next = theme?.[i] ?? null;
      if (next === zs.theme && zs.painted) return;
      zs.painted = true;
      zs.theme = next;
      zs.from.copy(zs.color);
      zs.to.set(next ? CATEGORIES[next].color : NEUTRAL);
      zs.t0 = animate && !reduceMotion ? now : now - TWEEN_MS;
    });
    this.updateLabels();
  }

  paintZone(zs, color) {
    zs.color.copy(color);
    zs.mat.color.copy(color);
    zs.capMat.color.copy(color).lerp(new THREE.Color('#ffffff'), 0.35);
    if (zs.blobs) {
      const c = new THREE.Color();
      zs.blobs.userData.spots.forEach(([, , , pick], k) => {
        if (pick > 0.78) c.set(ACCENTS[Math.floor(pick * 97) % ACCENTS.length]);
        else c.copy(color).offsetHSL(0, 0, (pick - 0.4) * 0.22);
        zs.blobs.setColorAt(k, c);
      });
      zs.blobs.instanceColor.needsUpdate = true;
    }
  }

  updateLabels() {
    const small = this.rows * this.cols < 1500;
    const compact = (this.size?.width || 1000) < 700;
    this.zones.forEach((zs, i) => {
      const z = zs.zone;
      const cat = zs.theme && CATEGORIES[zs.theme];
      const shelf = z.kind === 'cold' || z.kind === 'gondola' || z.kind === 'table';
      const focus = i === this.hovered || this.selected.has(i);
      const solo = i === this.hovered || (this.selected.size === 1 && this.selected.has(i));
      zs.label.element.textContent = solo && cat ? `${z.label} · ${cat.short}` : cat ? cat.short : z.label;
      const everyday = !compact && ((shelf && (small || z.size >= 14)) || z.kind === 'queue');
      zs.label.visible = everyday || focus || this.changed.has(i);
      zs.label.element.classList.toggle('is-active', focus);
    });
  }

  setSelected(list) {
    this.selected = new Set(list || []);
    this.updateLabels();
  }

  setChanged(list) {
    this.changed = new Set(list || []);
    this.updateLabels();
  }

  // ─── Heatmap ──────────────────────────────────────────────────
  setHeat(heat) {
    if (!this.heatMesh) return;
    if (!heat) { this.heatMesh.visible = false; return; }
    const { rows, cols } = this;
    const blur = (src, horizontal) => {
      const out = new Float32Array(src.length);
      const R = 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          let s = 0, n = 0;
          for (let k = -R; k <= R; k++) {
            const rr = horizontal ? r : r + k, cc = horizontal ? c + k : c;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            s += src[rr * cols + cc]; n++;
          }
          out[r * cols + c] = s / n;
        }
      }
      return out;
    };
    const smooth = blur(blur(heat, true), false);
    let max = 0;
    for (const v of smooth) max = Math.max(max, v);
    const data = this.heatMesh.material.map.image.data;
    const lo = new THREE.Color('#FFCF33'), hi = new THREE.Color('#FF4F7B'), c = new THREE.Color(), rgb = { r: 0, g: 0, b: 0 };
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const v = max ? smooth[r * cols + col] / max : 0;
        const a = Math.pow(Math.min(1, Math.max(0, (v - 0.04) / 0.8)), 0.75);
        c.copy(lo).lerp(hi, Math.min(1, v * 1.2)).getRGB(rgb, THREE.SRGBColorSpace);
        // DataTexture rows start at the bottom; flip so row 0 is the back wall.
        const k = ((rows - 1 - r) * cols + col) * 4;
        data[k] = Math.round(rgb.r * 255); data[k + 1] = Math.round(rgb.g * 255); data[k + 2] = Math.round(rgb.b * 255);
        data[k + 3] = Math.round(a * 200);
      }
    }
    this.heatMesh.material.map.needsUpdate = true;
    this.heatMesh.visible = true;
  }

  // ─── Shoppers ─────────────────────────────────────────────────
  clearCrowd() {
    this.crowdGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.crowdGroup.clear();
    this.crowd = null;
  }

  setCrowd(agents, { loop = true, speed = 1 } = {}) {
    this.clearCrowd();
    for (const coin of this.coins) coin.visible = false;
    if (!agents || !agents.length || !this.store) return;
    const n = agents.length;
    const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.4, 0.62, 6, 14), clay('#ffffff'), n);
    const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 18, 14), clay('#FFF1E4'), n);
    const c = new THREE.Color();
    agents.forEach((a, i) => body.setColorAt(i, c.set(ARCHETYPES[a.archetype].color)));
    body.castShadow = head.castShadow = true;
    body.frustumCulled = head.frustumCulled = false;
    this.crowdGroup.add(body, head);
    const end = Math.max(...agents.map((a) => a.start + a.path.length));
    this.crowd = { agents, body, head, end, loop, t0: performance.now(), paidUpTo: new Int32Array(n) };
    this.speed = speed;
  }

  restartCrowd() {
    if (!this.crowd) return;
    this.crowd.t0 = performance.now();
    this.crowd.paidUpTo.fill(0);
  }

  spawnCoin(x, z, now) {
    const coin = this.coins.find((k) => !k.visible) || this.coins.reduce((a, b) => (a.userData.born < b.userData.born ? a : b));
    coin.visible = true;
    coin.userData.born = now;
    coin.userData.x = x;
    coin.userData.z = z;
  }

  stepCrowd(now) {
    const cr = this.crowd;
    if (!cr) return;
    let t = ((now - cr.t0) / 1000) * TICKS_PER_SECOND * this.speed;
    if (t > cr.end + TICKS_PER_SECOND * 1.5) {
      if (cr.loop) { this.restartCrowd(); t = 0; } else t = cr.end + TICKS_PER_SECOND * 1.5;
    }
    const dummy = this.dummy || (this.dummy = new THREE.Object3D());
    const cols = this.cols;
    let inStore = 0, items = 0, spent = 0;
    cr.agents.forEach((a, i) => {
      const k = t - a.start;
      const last = a.path.length - 1;
      const visible = k >= 0 && k < last;
      if (visible) {
        inStore++;
        const s = Math.floor(k), f = k - s;
        const p0 = a.path[s], p1 = a.path[Math.min(s + 1, last)];
        const r = Math.floor(p0 / cols) * (1 - f) + Math.floor(p1 / cols) * f;
        const col = (p0 % cols) * (1 - f) + (p1 % cols) * f;
        const [x, z] = this.toWorld(r + 0.5, col + 0.5);
        const bob = reduceMotion ? 0 : Math.abs(Math.sin(k * Math.PI)) * 0.08;
        dummy.position.set(x, 0.75 + bob, z);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        cr.body.setMatrixAt(i, dummy.matrix);
        dummy.position.y = 1.6 + bob;
        dummy.updateMatrix();
        cr.head.setMatrixAt(i, dummy.matrix);
        while (cr.paidUpTo[i] < a.buys.length && a.buys[cr.paidUpTo[i]][0] <= k) {
          this.spawnCoin(x, z, now);
          cr.paidUpTo[i]++;
        }
      } else {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        cr.body.setMatrixAt(i, dummy.matrix);
        cr.head.setMatrixAt(i, dummy.matrix);
      }
      for (const [step, , price] of a.buys) {
        if (k >= step) { items++; spent += price; }
      }
    });
    cr.body.instanceMatrix.needsUpdate = true;
    cr.head.instanceMatrix.needsUpdate = true;

    if (this.handlers.onCrowdStats && now - this.lastStats > 200) {
      this.lastStats = now;
      this.handlers.onCrowdStats({
        inStore, items, spent,
        done: Math.min(1, t / cr.end),
        finished: cr.agents.filter((a) => t - a.start >= a.path.length - 1).length,
        total: cr.agents.length,
      });
    }
  }

  stepCoins(now) {
    for (const coin of this.coins) {
      if (!coin.visible) continue;
      const age = (now - coin.userData.born) / 800;
      if (age >= 1) { coin.visible = false; continue; }
      coin.position.set(coin.userData.x, 2.3 + age * 1.3, coin.userData.z);
      coin.rotation.z = age * Math.PI * 3;
      coin.material.opacity = 1 - age * age;
      coin.scale.setScalar(0.6 + Math.min(age * 4, 1) * 0.5);
    }
  }

  // ─── Camera ───────────────────────────────────────────────────
  setInsets(insets) {
    this.insets = insets;
    this.resize();
  }

  // Place the camera so the whole store, projected, fills the part of the
  // canvas the panel does not cover.
  fit() {
    if (!this.store || !this.size) return;
    const { width, height } = this.size;
    const { left, bottom } = this.insets;
    const margin = Math.min(56, width * 0.05);
    const controls = width < 700 ? 104 : margin * 1.6;
    const box = { x0: left + margin, x1: width - margin, y0: margin, y1: height - bottom - controls };
    const polar = 0.82, azimuth = -0.52;
    const dir = new THREE.Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth));
    const hx = this.cols / 2 + 1, hz = this.rows / 2 + 1;
    const corners = [];
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [-1.6, 2.4]) corners.push(new THREE.Vector3(x, y, z));
    const target = new THREE.Vector3();
    const p = new THREE.Vector3();
    const bounds = (dist) => {
      this.camera.position.copy(target).addScaledVector(dir, dist);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const c of corners) {
        p.copy(c).project(this.camera);
        const sx = ((p.x + 1) / 2) * width, sy = ((1 - p.y) / 2) * height;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      return { x0, x1, y0, y1 };
    };
    const solve = () => {
      let lo = 5, hi = 3000;
      for (let i = 0; i < 28; i++) {
        const mid = (lo + hi) / 2;
        const b = bounds(mid);
        const fits = b.x1 - b.x0 <= box.x1 - box.x0 && b.y1 - b.y0 <= box.y1 - box.y0;
        if (fits) hi = mid; else lo = mid;
      }
      return hi;
    };
    let dist = solve();
    for (let pass = 0; pass < 2; pass++) {
      const b = bounds(dist);
      const dx = (box.x0 + box.x1) / 2 - (b.x0 + b.x1) / 2;
      const dy = (box.y0 + box.y1) / 2 - (b.y0 + b.y1) / 2;
      const perPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / height;
      const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      const forward = new THREE.Vector3(dir.x, 0, dir.z).normalize();
      // Moving the target the opposite way slides the picture toward the box centre.
      target.addScaledVector(right, -dx * perPx);
      target.addScaledVector(forward, -(dy * perPx) / Math.cos(polar));
      dist = solve();
    }
    bounds(dist);
    this.controls.target.copy(target);
    this.controls.minDistance = dist * 0.3;
    this.controls.maxDistance = dist * 1.8;
    this.controls.update();
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    const first = !this.size;
    this.size = { width, height };
    this.renderer.setSize(width, height);
    this.labels.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (first || !this.userMoved) this.fit();
    this.updateLabels();
  }

  // ─── Picking ──────────────────────────────────────────────────
  pick(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.zoneMeshes, false)[0];
    return hit ? hit.object.userData.zone : -1;
  }

  onPointerMove = (event) => {
    if (this.down) {
      if (Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y) > 4) this.userMoved = true;
      return;
    }
    const zone = this.pick(event);
    if (zone !== this.hovered) {
      this.hovered = zone;
      this.renderer.domElement.style.cursor = zone >= 0 ? 'pointer' : '';
      this.updateLabels();
    }
    this.handlers.onHover?.(zone >= 0 ? { zone, x: event.clientX, y: event.clientY } : null);
  };

  onWheelCapture = (event) => {
    if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
  };

  onPointerLeave = () => {
    this.hovered = -1;
    this.updateLabels();
    this.handlers.onHover?.(null);
  };

  onPointerDown = (event) => {
    this.down = { x: event.clientX, y: event.clientY };
  };

  onPointerUp = (event) => {
    const d = this.down;
    this.down = null;
    if (d && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 5) this.handlers.onSelect?.(this.pick(event));
  };

  // ─── Frame loop ───────────────────────────────────────────────
  loop = (now) => {
    this.frame = requestAnimationFrame(this.loop);
    const pulse = 0.5 + 0.5 * Math.sin(now / 260);
    const tmp = this.tmpColor || (this.tmpColor = new THREE.Color());
    this.zones.forEach((zs, i) => {
      if (zs.t0) {
        const p = Math.min(1, (now - zs.t0) / TWEEN_MS);
        tmp.copy(zs.from).lerp(zs.to, ease(p));
        this.paintZone(zs, tmp);
        if (p >= 1) zs.t0 = 0;
      }
      const active = this.selected.has(i);
      const changed = this.changed.has(i);
      const target = active ? 0.45 : changed ? 0.2 : 0;
      zs.lift += (target - zs.lift) * 0.15;
      zs.group.position.y = zs.lift;
      const glow = active ? 0.12 + pulse * 0.18 : i === this.hovered ? 0.14 : changed ? 0.06 + pulse * 0.05 : 0;
      zs.mat.emissive.copy(zs.color).multiplyScalar(glow);
      zs.capMat.emissive.copy(zs.color).multiplyScalar(glow);
    });
    this.stepCrowd(now);
    this.stepCoins(now);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  };
}
