import * as THREE from 'three';
import { effectiveAtk } from '../core/abilities';
import { CARDS } from '../core/cards';
import type { MatchState, Place, Side, Unit } from '../core/types';

/**
 * 2,5D-Spielfeld, düster-mythisch: modelliertes Gelände (Low-Poly-Facetten), Mondlicht, Nebel,
 * Feuerschalen in Seitenfarbe, glühende Runensteine. Zeichnet einen Spielzustand mit three.js.
 */

const S = 40; // Kartenpixel pro Welteinheit
const LEVEL_Y: Record<Place['level'], number> = { tal: -0.5, ebene: 0, hoehe: 1.15 };
const WATER_Y = -0.62;
const FIRE: Record<Side, number> = { A: 0x4aa8ff, B: 0xff5a2e };
const HALF_W = 11;
const HALF_D = 11.5;
type Anim = ((t: number) => void)[];

/** Kartenkoordinate → Welt (um 180° gedreht, damit Blau unten/vorne steht). */
export function toWorld(x: number, y: number): THREE.Vector2 {
  return new THREE.Vector2(-(x - 340) / S, (360 - y) / S);
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const noise = (x: number, z: number) =>
  Math.sin(x * 1.31 + Math.sin(z * 0.73) * 1.7) * 0.5 + Math.sin(z * 1.67 + x * 0.41) * 0.35 + Math.sin((x + z) * 3.1) * 0.15;
const valleyX = (z: number) => Math.sin(z * 0.55) * 0.45;

function segDist(px: number, pz: number, a: THREE.Vector2, b: THREE.Vector2): number {
  const abx = b.x - a.x;
  const abz = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((px - a.x) * abx + (pz - a.y) * abz) / (abx * abx + abz * abz || 1)));
  return Math.hypot(px - (a.x + abx * t), pz - (a.y + abz * t));
}

export interface Board3D {
  renderer: THREE.WebGLRenderer;
  update(state: MatchState, opts?: { selected?: string; highlight?: string[] }): void;
  /** Ort unter einem Bildschirmpunkt (für Klicks). */
  pick(clientX: number, clientY: number): string | null;
  resize(): void;
  dispose(): void;
}

export function createBoard3D(container: HTMLElement, state: MatchState): Board3D {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#05080c');
    g.addColorStop(0.6, '#142029');
    g.addColorStop(1, '#2a3a44');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  const fog = new THREE.Fog(0x16222b, 24, 50);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  scene.add(new THREE.HemisphereLight(0x7f97b8, 0x2a2018, 1.15));
  const moon = new THREE.DirectionalLight(0xb4c8ff, 2.6);
  moon.position.set(-7, 13, 7);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 45 });
  moon.shadow.bias = -0.0008;
  scene.add(moon);
  const rim = new THREE.DirectionalLight(0x6f8fc9, 0.9);
  rim.position.set(6, 8, -10);
  scene.add(rim);

  const places = new Map(state.map.places.map((p) => [p.id, p]));
  const P = (id: string) => {
    const p = places.get(id)!;
    const w = toWorld(p.x, p.y);
    return new THREE.Vector3(w.x, LEVEL_Y[p.level], w.y);
  };

  const anim: Anim = [];
  buildTerrain(scene, state);
  buildWater(scene, anim);
  buildMountains(scene);
  buildDecor(scene, state);
  const { pickables, markers } = buildPlaces(scene, state, P, anim);
  buildParticles(scene, anim);

  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const textures: THREE.Texture[] = [];

  function update(s: MatchState, opts: { selected?: string; highlight?: string[] } = {}) {
    for (const t of textures.splice(0)) t.dispose();
    dynamic.clear();
    const hl = new Set(opts.highlight ?? []);
    for (const [id, m] of markers) {
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.opacity = hl.has(id) ? 0.9 : 0.3;
      mat.color.set(hl.has(id) ? 0xffd27a : 0xbfd4e6);
    }
    for (const side of ['A', 'B'] as const) {
      const hq = s.map.places.find((p) => p.kind === 'hq' && p.side === side)!;
      const tex = hpTexture(Math.max(0, s.players[side].hqHp), side);
      textures.push(tex);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      spr.scale.set(1.5, 0.75, 1);
      spr.position.copy(P(hq.id)).add(new THREE.Vector3(0, 2.4, 0));
      spr.renderOrder = 10;
      dynamic.add(spr);
    }
    for (const u of s.units) {
      const g = new THREE.Group();
      g.position.copy(P(u.place)).add(new THREE.Vector3(0, 0.03, 0));
      // Runenkreis in Seitenfarbe statt Spielfigur-Sockel
      const circle = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.5),
        new THREE.MeshBasicMaterial({ map: circleTexture(), color: FIRE[u.side], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      circle.rotation.x = -Math.PI / 2;
      circle.position.y = 0.02;
      g.add(circle);
      if (opts.selected === u.uid) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.72, 0.82, 48),
          new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        g.add(ring);
      }
      const tex = unitTexture(s, u);
      textures.push(tex);
      const token = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
      token.scale.set(1.5, 1.75, 1);
      token.center.set(0.5, 0.2);
      token.position.y = 0.15;
      g.add(token);
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.1, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      caster.position.y = 0.8;
      caster.castShadow = true;
      g.add(caster);
      dynamic.add(g);
    }
  }

  // Leichte Parallaxe
  const tilt = new THREE.Vector2();
  const target = new THREE.Vector2();
  const onMove = (e: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    target.set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
  };
  window.addEventListener('pointermove', onMove);

  let camDist = 20;
  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    camDist = Math.max(9.2 / Math.tan(vfov / 2), 7.6 / Math.tan(hfov / 2));
    fog.near = camDist * 0.95;
    fog.far = camDist * 1.8;
    camera.updateProjectionMatrix();
  }
  resize();

  let raf = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    const t = clock.getElapsedTime();
    tilt.lerp(target, 0.05);
    const pitch = THREE.MathUtils.degToRad(61);
    camera.position.set(tilt.x * 0.8, Math.sin(pitch) * camDist, Math.cos(pitch) * camDist + 0.6 + tilt.y * 0.4);
    camera.lookAt(0, 0, 0.6);
    for (const f of anim) f(t);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  loop();

  const ray = new THREE.Raycaster();
  function pick(cx: number, cy: number): string | null {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return (hit?.object.userData.place as string) ?? null;
  }

  update(state);
  return {
    renderer,
    update,
    pick,
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

/* ---------- Gelände: modellierte Höhen, facettiert ---------- */

function buildTerrain(scene: THREE.Scene, state: MatchState) {
  const rand = rng(7);
  const placeW = state.map.places.map((p) => ({ w: toWorld(p.x, p.y), lvl: p.level, hq: p.kind === 'hq' }));
  const byId = new Map(state.map.places.map((p) => [p.id, toWorld(p.x, p.y)]));
  const trails = state.map.edges.map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);
  const lvlOf = new Map(state.map.places.map((p) => [p.id, p.level]));
  // Plateaus: Kapseln zwischen Ausguck und Runenstein derselben Höhe
  const plateaus = state.map.edges
    .filter((e) => lvlOf.get(e.a) === 'hoehe' && lvlOf.get(e.b) === 'hoehe')
    .map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);

  const height = (x: number, z: number): number => {
    let h = noise(x, z) * 0.07;
    const dv = Math.abs(x - valleyX(z));
    if (Math.abs(z) < 7.6) {
      const carve = smooth(1.7, 0.95, dv) * smooth(7.6, 6.6, Math.abs(z));
      h = h * (1 - carve) + (-0.95 + noise(z, x) * 0.05) * carve;
    }
    for (const [a, b] of plateaus) {
      const d = segDist(x, z, a, b) + noise(x * 2, z * 2) * 0.18;
      const up = smooth(1.85, 1.2, d);
      h = h * (1 - up) + (LEVEL_Y.hoehe + noise(x * 3, z) * 0.06) * up;
    }
    const e = Math.max(Math.abs(x) - (HALF_W - 2.3), Math.abs(z) - (HALF_D - 1.9));
    if (e > 0) h += e * 1.5 + (noise(x * 0.8, z * 0.8) + 1) * e * 0.5;
    for (const p of placeW) {
      const d = Math.hypot(x - p.w.x, z - p.w.y);
      const r = p.hq ? 1.5 : 0.7;
      const f = smooth(r + 0.45, r, d);
      h = h * (1 - f) + LEVEL_Y[p.lvl] * f;
    }
    return h;
  };

  const geo = new THREE.PlaneGeometry(HALF_W * 2 + 6, HALF_D * 2 + 6, 150, 160);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  const fp = flat.attributes.position as THREE.BufferAttribute;
  const fn = flat.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(fp.count * 3);
  const c = new THREE.Color();
  const grass = [new THREE.Color(0x3c4a33), new THREE.Color(0x435138), new THREE.Color(0x384530)];
  const mud = new THREE.Color(0x5a4a37);
  const rock = new THREE.Color(0x585e63);
  const darkRock = new THREE.Color(0x33373b);
  const snow = new THREE.Color(0x7d8992);
  const bed = new THREE.Color(0x2b3133);
  for (let i = 0; i < fp.count; i += 3) {
    // Farbe pro Dreieck (Facetten-Look)
    const x = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3;
    const y = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3;
    const z = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
    const ny = fn.getY(i);
    c.copy(grass[Math.floor(rand() * grass.length)]);
    if (y < -0.35) c.copy(bed);
    if (ny < 0.8) c.copy(rock).lerp(darkRock, rand() * 0.6);
    if (y > 0.9 && ny > 0.75) c.copy(snow).lerp(rock, smooth(-0.2, 0.6, noise(x * 1.7, z * 1.7)) * 0.7);
    if (y > 1.8) c.copy(ny > 0.7 ? snow : darkRock);
    let trail = Infinity;
    for (const [a, b] of trails) trail = Math.min(trail, segDist(x, z, a, b));
    if (trail < 0.2 && y > -0.4 && ny > 0.7) c.lerp(mud, 0.75);
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.02);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  scene.add(mesh);
}

function buildWater(scene: THREE.Scene, anim: Anim) {
  const geo = new THREE.PlaneGeometry(3.2, 15, 1, 40);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + valleyX(-pos.getY(i)));
  const water = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x14303d, emissive: 0x0a2a3a, emissiveIntensity: 0.35, transparent: true, opacity: 0.9, roughness: 0.12, metalness: 0.4 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  scene.add(water);
  // Nebelschwaden über dem Bach
  const mistTex = canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(190,210,225,0.55)');
    g.addColorStop(1, 'rgba(190,210,225,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const rand = rng(3);
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTex, color: 0x8fa3b3, transparent: true, depthWrite: false, opacity: 0.2 }));
    const z0 = -7 + rand() * 14;
    m.position.set(valleyX(z0) + (rand() - 0.5) * 1.5, WATER_Y + 0.35, z0);
    m.scale.set(3 + rand() * 2, 1.6, 1);
    scene.add(m);
    const speed = 0.15 + rand() * 0.2;
    anim.push((t) => {
      const z = ((z0 + 7 + t * speed) % 14) - 7;
      m.position.z = z;
      m.position.x = valleyX(z) + Math.sin(t * 0.3 + i) * 0.4;
    });
  }
}

function buildMountains(scene: THREE.Scene) {
  const rand = rng(11);
  const rock = new THREE.MeshStandardMaterial({ color: 0x252c33, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0x8794a0, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const h = 7 + rand() * 8;
    const r = 3.5 + rand() * 3;
    const seg = 5 + Math.floor(rand() * 3);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), rock);
    m.position.set(-28 + i * 3.8 + rand() * 2, h / 2 - 1.5, -17 - rand() * 7);
    m.rotation.y = rand() * 3;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.3, h * 0.3, seg), snow);
    cap.position.y = h * 0.35;
    m.add(cap);
    scene.add(m);
  }
}

/* ---------- Bäume, Steine, Ruinen ---------- */

function buildDecor(scene: THREE.Scene, state: MatchState) {
  const rand = rng(5);
  const placeW = state.map.places.map((p) => toWorld(p.x, p.y));
  const byId = new Map(state.map.places.map((p) => [p.id, toWorld(p.x, p.y)]));
  const trails = state.map.edges.map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);
  const highs = state.map.places.filter((p) => p.level === 'hoehe').map((p) => toWorld(p.x, p.y));
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2b2018, flatShading: true });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1b2a22, flatShading: true });
  const deadMat = new THREE.MeshStandardMaterial({ color: 0x3a342e, flatShading: true });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4c5156, flatShading: true });
  const crown = new THREE.ConeGeometry(0.34, 1.2, 6);
  const crown2 = new THREE.ConeGeometry(0.26, 0.8, 6);
  const trunk = new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5);
  for (let i = 0; i < 340; i++) {
    const x = (rand() * 2 - 1) * (HALF_W - 2.2);
    const z = (rand() * 2 - 1) * (HALF_D - 1.8);
    if (Math.abs(x - valleyX(z)) < 1.9 && Math.abs(z) < 7.6) continue;
    if (placeW.some((o) => Math.hypot(o.x - x, o.y - z) < 1.05)) continue;
    if (highs.some((o) => Math.hypot(o.x - x, o.y - z) < 1.9)) continue;
    if (trails.some(([a, b]) => segDist(x, z, a, b) < 0.4)) continue;
    const r = rand();
    const s = 0.7 + rand() * 0.7;
    if (r < 0.62) {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunk, trunkMat);
      t.position.y = 0.25;
      const c1 = new THREE.Mesh(crown, pineMat);
      c1.position.y = 0.95;
      const c2 = new THREE.Mesh(crown2, pineMat);
      c2.position.y = 1.4;
      for (const o of [t, c1, c2]) o.castShadow = true;
      g.add(t, c1, c2);
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      g.rotation.y = rand() * 3;
      scene.add(g);
    } else if (r < 0.75) {
      // toter Baum
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 1.2, 5), deadMat);
      t.position.y = 0.6;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.04, 0.6, 4), deadMat);
      br.position.set(0.15, 0.85, 0);
      br.rotation.z = -0.9;
      const br2 = br.clone();
      br2.position.set(-0.12, 1.0, 0);
      br2.rotation.z = 0.8;
      for (const o of [t, br, br2]) o.castShadow = true;
      g.add(t, br, br2);
      g.position.set(x, 0, z);
      g.rotation.y = rand() * 3;
      g.scale.setScalar(s);
      scene.add(g);
    } else if (r < 0.88) {
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stoneMat);
      st.position.set(x, 0.1, z);
      st.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      st.scale.set(s, s * 0.7, s);
      st.castShadow = st.receiveShadow = true;
      scene.add(st);
    } else {
      // Ruinen: zerbrochene Säule oder Menhir
      const h = 0.4 + rand() * 0.9;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), stoneMat);
      st.position.set(x, h / 2 - 0.05, z);
      st.rotation.set((rand() - 0.5) * 0.3, rand() * 3, (rand() - 0.5) * 0.3);
      st.castShadow = true;
      scene.add(st);
    }
  }
}

/* ---------- Orte: Runenkreise, Feuerschalen, Runensteine, Langhäuser ---------- */

function buildPlaces(scene: THREE.Scene, state: MatchState, P: (id: string) => THREE.Vector3, anim: Anim) {
  const pickables: THREE.Object3D[] = [];
  const markers = new Map<string, THREE.Mesh>();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2826, metalness: 0.6, roughness: 0.5, flatShading: true });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.9, flatShading: true });
  const runeStoneMat = new THREE.MeshStandardMaterial({ color: 0x3e4449, roughness: 0.9, flatShading: true });
  for (const p of state.map.places) {
    const pos = P(p.id);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(p.kind === 'hq' ? 1.3 : 0.75, 0.75, 0.6, 12), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.copy(pos).add(new THREE.Vector3(0, 0.2, 0));
    hit.userData.place = p.id;
    scene.add(hit);
    pickables.push(hit);
    if (p.kind === 'hq') {
      const house = longhouse(p.side!, anim);
      house.position.copy(pos);
      scene.add(house);
      continue;
    }
    // Feiner, eingeritzter Runenkreis als Ortsmarke
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshBasicMaterial({ map: markerTexture(), color: 0xbfd4e6, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).add(new THREE.Vector3(0, 0.025, 0));
    scene.add(ring);
    markers.set(p.id, ring);

    if (p.kind === 'entry' && p.side) {
      // Feuerschale mit Seitenfeuer
      const brazier = new THREE.Group();
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.5, 5), ironMat);
      legs.position.y = 0.25;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.14, 8), ironMat);
      bowl.position.y = 0.55;
      legs.castShadow = bowl.castShadow = true;
      brazier.add(legs, bowl);
      brazier.position.copy(pos).add(new THREE.Vector3(0.75, 0, -0.35));
      scene.add(brazier);
      addFire(scene, brazier.position.clone().add(new THREE.Vector3(0, 0.8, 0)), FIRE[p.side], 0.85, anim);
    }
    if (p.rune) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.5, 0.24), runeStoneMat);
      st.position.copy(pos).add(new THREE.Vector3(-0.72, 0.7, -0.3));
      st.rotation.set(0, 0.35, 0.06);
      st.castShadow = true;
      const glyph = new THREE.Mesh(
        new THREE.PlaneGeometry(0.3, 0.75),
        new THREE.MeshBasicMaterial({ map: runeTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      glyph.position.set(0, 0.1, 0.121);
      st.add(glyph);
      scene.add(st);
      const light = new THREE.PointLight(0x7fe0ff, 1.4, 3, 1.8);
      light.position.copy(st.position).add(new THREE.Vector3(0.2, 0.3, 0.5));
      scene.add(light);
      anim.push((t) => {
        light.intensity = 1.2 + Math.sin(t * 1.4 + pos.x) * 0.3;
      });
    }
    if (p.terrain === 'bruecke') {
      // Bohlensteg
      for (let i = -2; i <= 2; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.2), woodMat);
        plank.position.copy(pos).add(new THREE.Vector3(0, 0.03, i * 0.24));
        plank.rotation.y = (i % 2) * 0.05;
        plank.receiveShadow = plank.castShadow = true;
        scene.add(plank);
      }
    }
    if (p.terrain === 'moor') {
      const bog = new THREE.Mesh(new THREE.CircleGeometry(0.8, 14), new THREE.MeshStandardMaterial({ color: 0x15201a, roughness: 0.2, metalness: 0.3 }));
      bog.rotation.x = -Math.PI / 2;
      bog.position.copy(pos).add(new THREE.Vector3(0, 0.015, 0));
      scene.add(bog);
      const wisp = new THREE.PointLight(0x7dffb0, 0.8, 2.2);
      wisp.position.copy(pos).add(new THREE.Vector3(0.3, 0.5, 0.2));
      scene.add(wisp);
      anim.push((t) => {
        wisp.position.y = pos.y + 0.45 + Math.sin(t * 1.7 + pos.z) * 0.15;
        wisp.intensity = 0.6 + Math.sin(t * 2.3) * 0.3;
      });
    }
  }
  return { pickables, markers };
}

let fireTex: THREE.Texture | null = null;
function addFire(parent: THREE.Object3D, at: THREE.Vector3, color: number, size: number, anim: Anim) {
  fireTex ??= canvasTex(64, 128, (c) => {
    const g = c.createRadialGradient(32, 92, 2, 32, 80, 50);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(32, 4);
    c.quadraticCurveTo(62, 70, 52, 108);
    c.quadraticCurveTo(32, 126, 12, 108);
    c.quadraticCurveTo(2, 70, 32, 4);
    c.fill();
  });
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  flame.scale.set(size * 0.6, size, 1);
  flame.position.copy(at);
  const core = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: fireTex, color: 0xfff2d0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }),
  );
  core.scale.set(size * 0.3, size * 0.5, 1);
  core.position.copy(at).add(new THREE.Vector3(0, -size * 0.12, 0.01));
  const light = new THREE.PointLight(color, 5, 6, 1.4);
  light.position.copy(at).add(new THREE.Vector3(0, 0.1, 0));
  parent.add(flame, core, light);
  const seed = at.x * 3.1 + at.z;
  anim.push((t) => {
    const f = Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 13.7 + seed * 2) * 0.5;
    flame.scale.set(size * (0.58 + f * 0.04), size * (1 + f * 0.12), 1);
    light.intensity = 4.6 + f * 1.1;
  });
}

function longhouse(side: Side, anim: Anim): THREE.Group {
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0x5a412b, roughness: 0.95, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 1, flatShading: true });
  const gold = new THREE.MeshStandardMaterial({ color: 0xb98a3a, metalness: 0.8, roughness: 0.35, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 1.3), wall);
  body.position.y = 0.38;
  const shape = new THREE.Shape([new THREE.Vector2(-0.82, 0), new THREE.Vector2(0.82, 0), new THREE.Vector2(0, 0.95)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.9, bevelEnabled: false }), roofMat);
  roof.rotation.y = Math.PI / 2;
  roof.position.set(-1.45, 0.72, 0);
  const front = side === 'A' ? -1 : 1;
  // gekreuzte Giebelbalken mit Gold
  for (const sx of [-1.45, 1.45]) {
    const horn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.6, 0.06), gold);
    horn.position.set(sx, 1.75, 0);
    horn.rotation.z = sx < 0 ? 0.5 : -0.5;
    g.add(horn);
  }
  // Schilde in Seitenfarbe
  for (const sx of [-0.8, 0, 0.8]) {
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12),
      new THREE.MeshStandardMaterial({ color: side === 'A' ? 0x2a4f7d : 0x7a2a22, roughness: 0.6 }),
    );
    shield.rotation.x = Math.PI / 2;
    shield.position.set(sx + 0.4, 0.45, front * 0.67);
    g.add(shield);
  }
  // glühende Tür
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.5), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
  door.position.set(-0.6, 0.26, front * 0.66);
  door.rotation.y = front > 0 ? 0 : Math.PI;
  for (const o of [body, roof]) {
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  }
  g.add(door);
  addFire(g, new THREE.Vector3(1.6, 0.4, front * 0.9), FIRE[side], 0.7, anim);
  return g;
}

/* ---------- Teilchen: Glut und Asche ---------- */

function buildParticles(scene: THREE.Scene, anim: Anim) {
  const n = 260;
  const rand = rng(9);
  const pos = new Float32Array(n * 3);
  const base: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = (rand() * 2 - 1) * HALF_W;
    const z = (rand() * 2 - 1) * HALF_D;
    base.push(x, rand() * 6, z, rand());
    pos.set([x, 0, z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dot = canvasTex(32, 32, (c) => {
    const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 32);
  });
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ size: 0.09, map: dot, color: 0xffb070, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  scene.add(pts);
  anim.push((t) => {
    const a = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const x = base[i * 4];
      const y0 = base[i * 4 + 1];
      const z = base[i * 4 + 2];
      const ph = base[i * 4 + 3];
      const y = (y0 + t * (0.25 + ph * 0.3)) % 6;
      a.setXYZ(i, x + Math.sin(t * 0.7 + ph * 9) * 0.4, y, z + Math.cos(t * 0.5 + ph * 7) * 0.3);
    }
    a.needsUpdate = true;
  });
}

/* ---------- Texturen (Canvas) ---------- */

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

let markerTex: THREE.Texture | null = null;
function markerTexture() {
  markerTex ??= canvasTex(256, 256, (c) => {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(128, 128, 112, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(128, 128, 92, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = '18px serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.save();
      c.translate(128 + Math.cos(a) * 102, 128 + Math.sin(a) * 102);
      c.rotate(a + Math.PI / 2);
      c.fillText(RUNES[i % RUNES.length], 0, 0);
      c.restore();
    }
  });
  return markerTex;
}

let circleTex: THREE.Texture | null = null;
function circleTexture() {
  circleTex ??= canvasTex(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 40, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.35)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.15)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  return circleTex;
}

let runeTex: THREE.Texture | null = null;
function runeTexture() {
  runeTex ??= canvasTex(64, 160, (c) => {
    c.shadowColor = '#7fe0ff';
    c.shadowBlur = 18;
    c.fillStyle = '#d8f6ff';
    c.font = 'bold 110px serif';
    c.textAlign = 'center';
    c.fillText('ᛟ', 32, 120);
  });
  return runeTex;
}

function hpTexture(hp: number, side: Side) {
  return canvasTex(256, 128, (c) => {
    c.fillStyle = 'rgba(10,10,12,0.85)';
    c.strokeStyle = side === 'A' ? '#4aa8ff' : '#ff5a2e';
    c.lineWidth = 6;
    c.beginPath();
    c.roundRect(24, 18, 208, 92, 14);
    c.fill();
    c.stroke();
    c.fillStyle = '#efe6d2';
    c.font = 'bold 64px Georgia, serif';
    c.textAlign = 'center';
    c.fillText(String(hp), 128, 86);
  });
}

const TRIBE_GLYPH: Record<string, string> = { krieger: 'ᛏ', bestie: 'ᚢ', riese: 'ᚦ', gott: 'ᚨ', untoter: 'ᛉ' };

/** Medaillon im Hearthstone-Schnitt, dunkles Eisen: Porträt-Oval, Angriff unten links, Leben unten rechts. */
function unitTexture(s: MatchState, u: Unit) {
  const card = CARDS[u.cardId];
  const atk = effectiveAtk(s, u);
  const gold = u.level >= 3 || card?.rarity === 'legendaer';
  return canvasTex(256, 300, (c) => {
    const cx = 128;
    const cy = 124;
    c.fillStyle = '#0d0c0b';
    c.beginPath();
    c.ellipse(cx, cy, 104, 122, 0, 0, Math.PI * 2);
    c.fill();
    const rim = c.createLinearGradient(0, 0, 0, 250);
    rim.addColorStop(0, gold ? '#f2cf7a' : '#8d9399');
    rim.addColorStop(1, gold ? '#7a5418' : '#3b3f44');
    c.fillStyle = rim;
    c.beginPath();
    c.ellipse(cx, cy, 98, 116, 0, 0, Math.PI * 2);
    c.fill();
    const g = c.createRadialGradient(cx, cy - 20, 10, cx, cy, 110);
    g.addColorStop(0, u.side === 'A' ? '#3d6a99' : '#99453a');
    g.addColorStop(1, u.side === 'A' ? '#0c1a2b' : '#2b0d0a');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy, 86, 104, 0, 0, Math.PI * 2);
    c.fill();
    c.textAlign = 'center';
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.font = '120px serif';
    c.fillText(TRIBE_GLYPH[card?.tribe ?? ''] ?? 'ᛜ', cx, cy + 42);
    c.fillStyle = '#efe6d2';
    c.font = 'bold 30px Georgia, serif';
    c.fillText(card?.name ?? '?', cx, cy + 8, 160);
    if (u.keywords.includes('waechter')) {
      c.strokeStyle = '#c9ced2';
      c.lineWidth = 9;
      c.beginPath();
      c.ellipse(cx, cy, 112, 130, 0, 0, Math.PI * 2);
      c.stroke();
    }
    const badge = (x: number, fill: string, text: string, gem: boolean) => {
      c.fillStyle = '#0d0c0b';
      c.beginPath();
      if (gem) c.arc(x, 236, 40, 0, Math.PI * 2);
      else {
        c.moveTo(x, 194);
        c.lineTo(x + 40, 236);
        c.lineTo(x, 278);
        c.lineTo(x - 40, 236);
      }
      c.fill();
      c.fillStyle = fill;
      c.beginPath();
      if (gem) c.arc(x, 236, 33, 0, Math.PI * 2);
      else {
        c.moveTo(x, 203);
        c.lineTo(x + 32, 236);
        c.lineTo(x, 269);
        c.lineTo(x - 32, 236);
      }
      c.fill();
      c.fillStyle = '#fff';
      c.strokeStyle = '#0d0c0b';
      c.lineWidth = 6;
      c.font = 'bold 36px system-ui, sans-serif';
      c.strokeText(text, x, 249);
      c.fillText(text, x, 249);
    };
    badge(46, '#d99a1e', String(atk), false);
    badge(210, u.hp < u.maxHp ? '#e0402f' : '#a8261c', String(u.hp), true);
  });
}
