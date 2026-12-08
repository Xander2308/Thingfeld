import * as THREE from 'three';
import { effectiveAtk } from '../core/abilities';
import { CARDS } from '../core/cards';
import type { MatchState, Place, Side, Unit } from '../core/types';

/** 2,5D-Spielfeld (Low-Poly, gekippte Kamera) – zeichnet einen Spielzustand mit three.js. */

const S = 40; // Kartenpixel pro Welteinheit
const LEVEL_Y: Record<Place['level'], number> = { tal: -0.55, ebene: 0, hoehe: 1.1 };
const SIDE_COLOR: Record<Side, number> = { A: 0x2f7de1, B: 0xd8433a };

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

export interface Board3D {
  renderer: THREE.WebGLRenderer;
  update(state: MatchState, opts?: { selected?: string }): void;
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
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMappingExposure = 1.2;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = canvasTex(4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#3d5468');
    g.addColorStop(0.55, '#8ea6b4');
    g.addColorStop(1, '#c8d3d8');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });
  const fog = new THREE.Fog(0x9fb2bd, 30, 60);
  scene.fog = fog;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight(0xd6e6ff, 0x3b4a2c, 0.9));
  const sun = new THREE.DirectionalLight(0xffefd2, 2.2);
  sun.position.set(-7, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);

  const places = new Map(state.map.places.map((p) => [p.id, p]));
  const P = (id: string) => {
    const p = places.get(id)!;
    const w = toWorld(p.x, p.y);
    return new THREE.Vector3(w.x, LEVEL_Y[p.level], w.y);
  };

  buildTerrain(scene, state);
  buildMountains(scene);
  buildPaths(scene, state, P);
  const pickables = buildPlaces(scene, state, P);

  const dynamic = new THREE.Group();
  scene.add(dynamic);
  const textures: THREE.Texture[] = [];

  function update(s: MatchState, opts: { selected?: string } = {}) {
    for (const t of textures.splice(0)) t.dispose();
    dynamic.clear();
    for (const side of ['A', 'B'] as const) {
      const hq = s.map.places.find((p) => p.kind === 'hq' && p.side === side)!;
      const tex = hpTexture(Math.max(0, s.players[side].hqHp), side);
      textures.push(tex);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
      spr.scale.set(1.5, 0.75, 1);
      spr.position.copy(P(hq.id)).add(new THREE.Vector3(0, 2.2, 0));
      spr.renderOrder = 10;
      dynamic.add(spr);
    }
    for (const u of s.units) {
      const pos = P(u.place);
      const g = new THREE.Group();
      g.position.copy(pos).add(new THREE.Vector3(0, 0.13, 0));
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.56, 0.16, 24),
        new THREE.MeshStandardMaterial({ color: SIDE_COLOR[u.side], roughness: 0.5 }),
      );
      base.position.y = 0.08;
      base.castShadow = true;
      g.add(base);
      if (opts.selected === u.uid) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.1;
        g.add(ring);
      }
      const tex = unitTexture(s, u);
      textures.push(tex);
      const token = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
      token.scale.set(1.5, 1.75, 1);
      token.position.y = 1.05;
      token.center.set(0.5, 0.35);
      g.add(token);
      // Schattenwerfer für das Medaillon
      const shadow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 12), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      shadow.position.y = 0.7;
      shadow.castShadow = true;
      g.add(shadow);
      dynamic.add(g);
    }
  }

  // Leichte Parallaxe wie bei ResisTD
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
    // Brett (~18 breit, ~19 tief) passend einrahmen
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    // Spielbare Breite (±7,6) muss passen, die Felsränder dürfen angeschnitten sein
    camDist = Math.max(9.2 / Math.tan(vfov / 2), 7.6 / Math.tan(hfov / 2));
    fog.near = camDist * 1.05;
    fog.far = camDist * 1.9;
    camera.updateProjectionMatrix();
  }
  resize();

  let raf = 0;
  const loop = () => {
    tilt.lerp(target, 0.05);
    const pitch = THREE.MathUtils.degToRad(63);
    camera.position.set(tilt.x * 0.8, Math.sin(pitch) * camDist, Math.cos(pitch) * camDist + 0.6 + tilt.y * 0.4);
    camera.lookAt(0, 0, 0.6);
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

/* ---------- Gelände: blockige Low-Poly-Kacheln ---------- */

function valleyX(z: number): number {
  // sanft geschwungener Bach entlang der Mittelachse
  return Math.sin(z * 0.55) * 0.45;
}

function buildTerrain(scene: THREE.Scene, state: MatchState) {
  const rand = rng(7);
  const cell = 0.5;
  const halfW = 10.5;
  const halfD = 11;
  const plateaus = state.map.places
    .filter((p) => p.level === 'hoehe')
    .map((p) => toWorld(p.x, p.y));
  const placeW = state.map.places.map((p) => ({ w: toWorld(p.x, p.y), lvl: p.level }));
  const geo = new THREE.BoxGeometry(cell, 1, cell);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true });
  const cols: THREE.Color[] = [];
  const mats: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  const grass = [0x5f8a3e, 0x6a9444, 0x577f39, 0x739c4b];
  const rock = [0x7d7f80, 0x8a8c8b, 0x6f7273];
  const sand = [0x9c8e72, 0xa89a7c];
  for (let x = -halfW; x <= halfW; x += cell) {
    for (let z = -halfD; z <= halfD; z += cell) {
      let top = (rand() - 0.5) * 0.08;
      let col = grass[Math.floor(rand() * grass.length)];
      const dv = Math.abs(x - valleyX(z));
      // Rand: Felswände wie eine Schlucht
      const edge = Math.max(Math.abs(x) - (halfW - 1.2), Math.abs(z) - (halfD - 1.0));
      if (edge > 0) {
        // natürlich wirkende Felskante: weiches Rauschen statt Zaun
        const noise = Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(x * 0.35 - z * 1.1) * 0.5;
        top = 0.5 + edge * 0.8 + (noise + 1) * 0.45 + rand() * 0.25;
        col = rand() < 0.18 ? 0x4f6b3a : rock[Math.floor(rand() * rock.length)];
      } else if (dv < 1.35 && Math.abs(z) < 6.9) {
        top = LEVEL_Y.tal - 0.25 + (dv > 1.0 ? (dv - 1.0) * 1.5 : 0);
        col = sand[Math.floor(rand() * sand.length)];
      }
      // Plateaus: erhöhte Felsblöcke mit Schneekappen
      for (const pw of plateaus) {
        const d = Math.hypot(x - pw.x, z - pw.y);
        if (d < 1.6) {
          top = Math.max(top, LEVEL_Y.hoehe - 0.05 + (d > 1.2 ? -(d - 1.2) * 1.8 : rand() * 0.1));
          col = d < 1.0 && rand() > 0.35 ? 0xe9edf0 : rock[Math.floor(rand() * rock.length)];
        }
      }
      // Ebenen-Orte bleiben flach (auch in Talnähe)
      for (const p of placeW) {
        if (p.lvl === 'ebene' && Math.hypot(x - p.w.x, z - p.w.y) < 0.75) top = Math.max(top, 0);
      }
      const h = 2 + top;
      m.compose(new THREE.Vector3(x, top - h / 2, z), new THREE.Quaternion(), new THREE.Vector3(1, h, 1));
      mats.push(m.clone());
      cols.push(new THREE.Color(col).offsetHSL(0, 0, (rand() - 0.5) * 0.04));
    }
  }
  const inst = new THREE.InstancedMesh(geo, mat, mats.length);
  mats.forEach((mm, i) => {
    inst.setMatrixAt(i, mm);
    inst.setColorAt(i, cols[i]);
  });
  inst.receiveShadow = true;
  inst.castShadow = true;
  scene.add(inst);

  // Wasser im Tal
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 13.6, 1, 30),
    new THREE.MeshStandardMaterial({ color: 0x3f7fa6, transparent: true, opacity: 0.78, roughness: 0.2, metalness: 0.1 }),
  );
  const pos = water.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + valleyX(-pos.getY(i)));
  water.rotation.x = -Math.PI / 2;
  water.position.y = LEVEL_Y.tal - 0.08;
  water.receiveShadow = true;
  scene.add(water);

  // Bäume und Steine abseits der Orte
  const occupied = placeW.map((p) => p.w);
  const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5);
  const crown = new THREE.ConeGeometry(0.32, 0.9, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3e28, flatShading: true });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f5a35, flatShading: true });
  const stone = new THREE.DodecahedronGeometry(0.22, 0);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8d8e, flatShading: true });
  for (let i = 0; i < 260; i++) {
    const x = (rand() * 2 - 1) * (halfW - 1.3);
    const z = (rand() * 2 - 1) * (halfD - 1.2);
    if (Math.abs(x - valleyX(z)) < 1.6) continue;
    if (occupied.some((o) => Math.hypot(o.x - x, o.y - z) < 1.15)) continue;
    if (plateaus.some((o) => Math.hypot(o.x - x, o.y - z) < 1.7)) continue;
    if (rand() < 0.75) {
      const s = 0.7 + rand() * 0.6;
      const t = new THREE.Mesh(trunk, trunkMat);
      t.position.set(x, 0.15 * s, z);
      t.scale.setScalar(s);
      const c = new THREE.Mesh(crown, crownMat);
      c.position.set(x, 0.65 * s, z);
      c.scale.setScalar(s);
      c.castShadow = t.castShadow = true;
      scene.add(t, c);
    } else {
      const st = new THREE.Mesh(stone, stoneMat);
      st.position.set(x, 0.08, z);
      st.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      st.scale.setScalar(0.6 + rand() * 0.8);
      st.castShadow = true;
      scene.add(st);
    }
  }
}

function buildMountains(scene: THREE.Scene) {
  const rand = rng(11);
  const rock = new THREE.MeshStandardMaterial({ color: 0x6d7a84, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xeef3f5, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const h = 5 + rand() * 6;
    const r = 3 + rand() * 3;
    const x = -24 + i * 3.7 + rand() * 2;
    const z = -15 - rand() * 6;
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5 + Math.floor(rand() * 3)), rock);
    m.position.set(x, h / 2 - 1, z);
    m.rotation.y = rand() * 3;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, h * 0.32, m.geometry.parameters.radialSegments), snow);
    cap.position.set(0, h * 0.34, 0);
    m.add(cap);
    scene.add(m);
  }
}

/* ---------- Wege ---------- */

function buildPaths(scene: THREE.Scene, state: MatchState, P: (id: string) => THREE.Vector3) {
  const dirt = new THREE.MeshStandardMaterial({ color: 0xb59b6e, roughness: 1, flatShading: true });
  const step = new THREE.MeshStandardMaterial({ color: 0x9a9d9e, roughness: 0.9, flatShading: true });
  for (const e of state.map.edges) {
    const a = P(e.a).add(new THREE.Vector3(0, 0.04, 0));
    const b = P(e.b).add(new THREE.Vector3(0, 0.04, 0));
    if (e.serpentine) {
      // Serpentine: Steinstufen (kostet 2 Bewegung)
      const n = 7;
      for (let i = 1; i < n; i++) {
        const p = a.clone().lerp(b, i / n);
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), step);
        st.position.copy(p);
        st.rotation.y = i * 0.6;
        st.castShadow = st.receiveShadow = true;
        scene.add(st);
      }
      continue;
    }
    const len = a.distanceTo(b);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, len), dirt);
    strip.position.copy(a.clone().lerp(b, 0.5));
    strip.lookAt(b);
    strip.receiveShadow = true;
    scene.add(strip);
  }
}

/* ---------- Orte, Langhäuser, Runensteine ---------- */

function buildPlaces(scene: THREE.Scene, state: MatchState, P: (id: string) => THREE.Vector3): THREE.Object3D[] {
  const pick: THREE.Object3D[] = [];
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a4, roughness: 0.85, flatShading: true });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.9, flatShading: true });
  const moorMat = new THREE.MeshStandardMaterial({ color: 0x3f3a28, roughness: 1 });
  for (const p of state.map.places) {
    const pos = P(p.id);
    if (p.kind === 'hq') {
      const house = longhouse(p.side!);
      house.position.copy(pos);
      scene.add(house);
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 1.5, 12), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.copy(pos).add(new THREE.Vector3(0, 0.6, 0));
      hit.userData.place = p.id;
      scene.add(hit);
      pick.push(hit);
      continue;
    }
    const mat = p.terrain === 'bruecke' ? woodMat : p.terrain === 'moor' ? moorMat : stoneMat;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.22, p.terrain === 'bruecke' ? 6 : 16), mat);
    disc.position.copy(pos).add(new THREE.Vector3(0, 0.05, 0));
    disc.receiveShadow = disc.castShadow = true;
    disc.userData.place = p.id;
    scene.add(disc);
    pick.push(disc);
    if (p.kind === 'entry' && p.side) {
      // Einstieg: Fahnenmast in Seitenfarbe
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 6), woodMat);
      pole.position.copy(pos).add(new THREE.Vector3(0.62, 0.6, -0.1));
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.02), new THREE.MeshStandardMaterial({ color: SIDE_COLOR[p.side] }));
      flag.position.copy(pole.position).add(new THREE.Vector3(0.18, 0.38, 0));
      pole.castShadow = flag.castShadow = true;
      scene.add(pole, flag);
    }
    if (p.rune) {
      // Runenstein mit leuchtender Rune
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.0, 0.2), new THREE.MeshStandardMaterial({ color: 0x6f7477, flatShading: true }));
      st.position.copy(pos).add(new THREE.Vector3(-0.6, 0.55, -0.25));
      st.rotation.y = 0.3;
      st.castShadow = true;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.5), new THREE.MeshBasicMaterial({ map: runeTexture(), transparent: true }));
      glow.position.set(0, 0.05, 0.101);
      st.add(glow);
      const light = new THREE.PointLight(0xb98cff, 2, 3);
      light.position.copy(st.position).add(new THREE.Vector3(0, 0.4, 0.4));
      scene.add(st, light);
    }
  }
  return pick;
}

function longhouse(side: Side): THREE.Group {
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9, flatShading: true });
  const roof = new THREE.MeshStandardMaterial({ color: side === 'A' ? 0x2c5f9e : 0x9e3a32, roughness: 0.8, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.8, 1.2), wall);
  body.position.y = 0.4;
  const shape = new THREE.Shape([new THREE.Vector2(-0.75, 0), new THREE.Vector2(0.75, 0), new THREE.Vector2(0, 0.75)]);
  const roofMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false }), roof);
  roofMesh.rotation.y = Math.PI / 2;
  roofMesh.position.set(-1.3, 0.8, 0);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x2b1d12 }));
  door.position.set(0, 0.25, side === 'A' ? -0.61 : 0.61);
  for (const o of [body, roofMesh, door]) {
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  }
  return g;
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

let runeTex: THREE.Texture | null = null;
function runeTexture() {
  runeTex ??= canvasTex(64, 128, (c) => {
    c.shadowColor = '#c9a2ff';
    c.shadowBlur = 16;
    c.fillStyle = '#e6d4ff';
    c.font = 'bold 90px serif';
    c.textAlign = 'center';
    c.fillText('ᚱ', 32, 100);
  });
  return runeTex;
}

function hpTexture(hp: number, side: Side) {
  return canvasTex(256, 128, (c) => {
    c.fillStyle = side === 'A' ? '#2f7de1' : '#d8433a';
    c.strokeStyle = '#1d1a17';
    c.lineWidth = 8;
    c.beginPath();
    c.roundRect(20, 14, 216, 100, 50);
    c.fill();
    c.stroke();
    c.fillStyle = '#fff';
    c.font = 'bold 70px system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(`♥ ${hp}`, 128, 88);
  });
}

const TRIBE_GLYPH: Record<string, string> = { krieger: '⚔', bestie: '🐺', riese: '⛰', gott: '✦', untoter: '☠' };

/** Hearthstone-artiges Medaillon: Oval mit Porträt-Fläche, Angriff unten links, Leben unten rechts. */
function unitTexture(s: MatchState, u: Unit) {
  const card = CARDS[u.cardId];
  const atk = effectiveAtk(s, u);
  return canvasTex(256, 300, (c) => {
    const cx = 128;
    const cy = 128;
    // Rahmen
    c.fillStyle = '#2a2420';
    c.beginPath();
    c.ellipse(cx, cy, 104, 124, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = u.level >= 3 ? '#ffc93d' : '#b9a27a';
    c.beginPath();
    c.ellipse(cx, cy, 96, 116, 0, 0, Math.PI * 2);
    c.fill();
    // Porträt-Fläche (Platzhalter bis echte Bilder kommen)
    const g = c.createLinearGradient(0, 20, 0, 240);
    g.addColorStop(0, u.side === 'A' ? '#5f9ae8' : '#e0776c');
    g.addColorStop(1, u.side === 'A' ? '#1d3f73' : '#6e2019');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy, 86, 106, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.textAlign = 'center';
    c.font = 'bold 34px Georgia, serif';
    c.fillText(card?.name ?? '?', cx, 112, 160);
    c.font = '46px serif';
    c.fillText(TRIBE_GLYPH[card?.tribe ?? ''] ?? '◆', cx, 168);
    if (u.keywords.includes('waechter')) {
      c.strokeStyle = '#d9d2c0';
      c.lineWidth = 10;
      c.beginPath();
      c.ellipse(cx, cy, 112, 132, 0, 0, Math.PI * 2);
      c.stroke();
    }
    // Angriff (gelb) und Leben (rot)
    const badge = (x: number, color: string, text: string, gem: boolean) => {
      c.fillStyle = '#1d1a17';
      c.beginPath();
      if (gem) c.arc(x, 236, 40, 0, Math.PI * 2);
      else {
        c.moveTo(x, 192);
        c.lineTo(x + 40, 236);
        c.lineTo(x, 280);
        c.lineTo(x - 40, 236);
      }
      c.fill();
      c.fillStyle = color;
      c.beginPath();
      if (gem) c.arc(x, 236, 33, 0, Math.PI * 2);
      else {
        c.moveTo(x, 201);
        c.lineTo(x + 32, 236);
        c.lineTo(x, 271);
        c.lineTo(x - 32, 236);
      }
      c.fill();
      c.fillStyle = '#fff';
      c.strokeStyle = '#1d1a17';
      c.lineWidth = 6;
      c.font = 'bold 36px system-ui, sans-serif';
      c.strokeText(text, x, 249);
      c.fillText(text, x, 249);
    };
    badge(46, '#f0b429', String(atk), false);
    badge(210, u.hp < u.maxHp ? '#e5483b' : '#c8372c', String(u.hp), true);
  });
}
