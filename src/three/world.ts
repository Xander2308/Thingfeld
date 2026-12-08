import * as THREE from 'three';
import type { MatchState, Place } from '../core/types';
import { fbm, ridged, rng, sdRoundRect, segDistT, smooth } from './noise';

/** Fjordlandschaft: Landzunge mit Graben, Klippen, Fjordwasser, Berge, Himmel, Wälder. */

export const S = 40; // Kartenpixel pro Welteinheit
export const LEVEL_Y: Record<Place['level'], number> = { tal: -0.5, ebene: 0, hoehe: 1.2 };
export const RIVER_Y = -1.0;
export const SEA_Y = -3.4;
export type Anim = ((t: number) => void)[];

export function toWorld(x: number, y: number): THREE.Vector2 {
  return new THREE.Vector2(-(x - 340) / S, (360 - y) / S);
}

export const valleyX = (z: number) => Math.sin(z * 0.55) * 0.45;

export interface World {
  height(x: number, z: number): number;
}

export function buildWorld(scene: THREE.Scene, state: MatchState, anim: Anim): World {
  const height = makeHeight(state);
  buildTerrain(scene, height, state);
  buildWater(scene, anim);
  buildSky(scene, anim);
  buildVegetation(scene, height, state);
  buildLongship(scene, anim);
  return { height };
}

/* ---------- Höhenfeld ---------- */

function makeHeight(state: MatchState) {
  const pw = (id: string) => {
    const p = state.map.places.find((q) => q.id === id)!;
    return { w: toWorld(p.x, p.y), y: LEVEL_Y[p.level], hq: p.kind === 'hq' };
  };
  const places = state.map.places.map((p) => pw(p.id));
  const trails = state.map.edges.map((e) => [pw(e.a), pw(e.b)] as const);
  const lvl = new Map(state.map.places.map((p) => [p.id, p.level]));
  const plateaus = state.map.edges
    .filter((e) => lvl.get(e.a) === 'hoehe' && lvl.get(e.b) === 'hoehe')
    .map((e) => [pw(e.a).w, pw(e.b).w] as const);

  return (x: number, z: number): number => {
    // Landzunge mit zerklüfteter Küste
    const coast = sdRoundRect(x, z, 10.2, 11.6, 3.5) + fbm(x * 0.22 + 3, z * 0.22) * 1.2;
    const land = smooth(0.9, -0.9, coast);
    // Hügel und Wald am Rand des Spielfelds, damit die Klippen hoch wirken
    const rim = smooth(7.6, 10, Math.max(Math.abs(x), Math.abs(z) * 0.82));
    let h = fbm(x * 0.45, z * 0.45) * 0.1 + rim * (0.35 + fbm(x * 0.3, z * 0.3) * 0.6);
    // Klippe: kurz vor der Küste steil hinab
    const sea = SEA_Y - 2.5 + fbm(x * 0.1, z * 0.1) * 1.2;
    h = sea + (h - sea) * land;
    // Berge, die aus dem Fjord ragen
    const dist = Math.hypot(x * 0.95, z);
    const mt = smooth(24, 34, dist) * (ridged(x * 0.05 + 11, z * 0.05 - 4) * 15 + fbm(x * 0.2, z * 0.2) * 1.5) * (z < 4 ? 1 : 0.5);
    h += mt * (1 - land);

    // Graben: tiefe Schlucht mit steilen Wänden
    const dv = Math.abs(x - valleyX(z));
    const along = smooth(7.6, 6.7, Math.abs(z));
    const wall = smooth(1.55, 1.0, dv + fbm(x * 2.5, z * 2.5) * 0.12) * along;
    h = h * (1 - wall) + (-1.3 + fbm(x * 1.5, z * 1.5) * 0.08) * wall;

    // Plateaus mit rauen Felskanten
    for (const [a, b] of plateaus) {
      const [d] = segDistT(x, z, a.x, a.y, b.x, b.y);
      const up = smooth(1.95, 1.3, d + fbm(x * 2.2, z * 2.2) * 0.22);
      h = h * (1 - up) + (LEVEL_Y.hoehe + fbm(x * 3, z * 3) * 0.05) * up;
    }
    // Pfade werden zu befestigten Wegen und Rampen
    for (const [a, b] of trails) {
      const [d, t] = segDistT(x, z, a.w.x, a.w.y, b.w.x, b.w.y);
      const f = smooth(0.62, 0.3, d);
      if (f > 0) {
        const target = a.y + (b.y - a.y) * smooth(0.12, 0.88, t);
        h = h * (1 - f) + target * f;
      }
    }
    // Orte eben
    for (const p of places) {
      const d = Math.hypot(x - p.w.x, z - p.w.y);
      const r = p.hq ? 1.6 : 0.72;
      const f = smooth(r + 0.4, r, d);
      h = h * (1 - f) + p.y * f;
    }
    return h;
  };
}

/* ---------- Gelände-Meshes ---------- */

function terrainMesh(height: (x: number, z: number) => number, w: number, d: number, segW: number, segD: number, hide?: (x: number, z: number) => boolean) {
  const geo = new THREE.PlaneGeometry(w, d, segW, segD);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, hide?.(x, z) ? SEA_Y - 8 : height(x, z));
  }
  const flat = geo.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

function colorize(geo: THREE.BufferGeometry, seed: number) {
  const rand = rng(seed);
  const fp = geo.attributes.position as THREE.BufferAttribute;
  const fn = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(fp.count * 3);
  const c = new THREE.Color();
  const grass = [new THREE.Color(0x3a4a31), new THREE.Color(0x415036), new THREE.Color(0x35432c), new THREE.Color(0x46523a)];
  const moss = new THREE.Color(0x4f5a34);
  const road = new THREE.Color(0x5b4c39);
  const rock = new THREE.Color(0x5b6166);
  const darkRock = new THREE.Color(0x30353a);
  const wetRock = new THREE.Color(0x23282b);
  const snow = new THREE.Color(0xa7b3bb);
  for (let i = 0; i < fp.count; i += 3) {
    const x = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3;
    const y = (fp.getY(i) + fp.getY(i + 1) + fp.getY(i + 2)) / 3;
    const z = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
    const ny = fn.getY(i);
    c.copy(grass[Math.floor(rand() * grass.length)]);
    if (fbm(x * 0.7, z * 0.7) > 0.25) c.lerp(moss, 0.5);
    if (ny < 0.82) {
      // Felswand mit Gesteinsschichten
      const strata = 0.82 + Math.sin(y * 7 + fbm(x, z) * 2) * 0.12;
      c.copy(rock).lerp(darkRock, 0.35 + rand() * 0.3).multiplyScalar(strata);
    }
    if (y < RIVER_Y + 0.25 && y > RIVER_Y - 1) c.copy(wetRock);
    if (y < SEA_Y + 0.6) c.copy(wetRock);
    if (y > 0.95 && y < 1.6 && ny > 0.8) c.copy(snow).lerp(rock, smooth(-0.1, 0.5, fbm(x * 1.6, z * 1.6)) * 0.6);
    if (y > 4) c.copy(ny > 0.62 ? snow : darkRock);
    else if (y > 2.6 && ny > 0.7 && rand() > 0.4) c.copy(snow).lerp(rock, 0.35);
    c.offsetHSL(0, 0, (rand() - 0.5) * 0.02);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { road };
}

function buildTerrain(scene: THREE.Scene, height: (x: number, z: number) => number, state: MatchState) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
  // feines Gelände fürs Spielfeld
  const inner = terrainMesh(height, 28, 30, 190, 200);
  const { road } = colorize(inner, 7);
  paintRoads(inner, state, road);
  const innerMesh = new THREE.Mesh(inner, mat);
  innerMesh.receiveShadow = innerMesh.castShadow = true;
  scene.add(innerMesh);
  // grobes Gelände für Fjord und Berge (innen versteckt)
  const outer = terrainMesh(height, 160, 160, 160, 160, (x, z) => Math.abs(x) < 13.6 && Math.abs(z) < 14.6);
  colorize(outer, 8);
  const outerMesh = new THREE.Mesh(outer, mat);
  outerMesh.receiveShadow = true;
  scene.add(outerMesh);
}

function paintRoads(geo: THREE.BufferGeometry, state: MatchState, road: THREE.Color) {
  const byId = new Map(state.map.places.map((p) => [p.id, toWorld(p.x, p.y)]));
  const segs = state.map.edges.map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);
  const fp = geo.attributes.position as THREE.BufferAttribute;
  const col = geo.attributes.color as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < fp.count; i += 3) {
    const x = (fp.getX(i) + fp.getX(i + 1) + fp.getX(i + 2)) / 3;
    const z = (fp.getZ(i) + fp.getZ(i + 1) + fp.getZ(i + 2)) / 3;
    let d = Infinity;
    for (const [a, b] of segs) d = Math.min(d, segDistT(x, z, a.x, a.y, b.x, b.y)[0]);
    if (d > 0.24) continue;
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(road, 0.7 * smooth(0.24, 0.12, d) + 0.1);
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b);
  }
}

/* ---------- Wasser ---------- */

function waterNormals(): THREE.CanvasTexture {
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(n, n);
  const hgt = (x: number, y: number) => fbm((x / n) * 8, (y / n) * 8, 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // kachelbar über Wrap
      const hx = hgt((x + 1) % n, y) - hgt((x - 1 + n) % n, y);
      const hy = hgt(x, (y + 1) % n) - hgt(x, (y - 1 + n) % n);
      const v = new THREE.Vector3(-hx * 6, -hy * 6, 1).normalize();
      const o = (y * n + x) * 4;
      img.data[o] = (v.x * 0.5 + 0.5) * 255;
      img.data[o + 1] = (v.y * 0.5 + 0.5) * 255;
      img.data[o + 2] = (v.z * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function buildWater(scene: THREE.Scene, anim: Anim) {
  const normals = waterNormals();
  const seaN = normals.clone();
  seaN.repeat.set(36, 36);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.MeshStandardMaterial({ color: 0x0d1f29, roughness: 0.32, metalness: 0.55, normalMap: seaN, normalScale: new THREE.Vector2(0.3, 0.3) }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_Y;
  sea.receiveShadow = true;
  scene.add(sea);

  const riverN = normals.clone();
  riverN.repeat.set(1.5, 8);
  const geo = new THREE.PlaneGeometry(2.4, 14.4, 1, 40);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + valleyX(-pos.getY(i)));
  const river = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x10303d, emissive: 0x0d4a63, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.5, normalMap: riverN, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.92 }),
  );
  river.rotation.x = -Math.PI / 2;
  river.position.y = RIVER_Y;
  scene.add(river);

  // Nebel im Graben
  const mist = canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(200,215,228,0.6)');
    g.addColorStop(1, 'rgba(200,215,228,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const rand = rng(3);
  const puffs: { m: THREE.Sprite; z0: number; sp: number; ph: number; y: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: 0x8ea2b1, transparent: true, depthWrite: false, opacity: 0.22 }));
    m.scale.set(2.6 + rand() * 1.6, 1.1, 1);
    scene.add(m);
    puffs.push({ m, z0: -7 + rand() * 14, sp: 0.12 + rand() * 0.18, ph: rand() * 6, y: RIVER_Y + 0.35 + rand() * 0.3 });
  }
  // Nebelbänke über dem Fjord
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: 0x6f8393, transparent: true, depthWrite: false, opacity: 0.35 }));
    const a = rand() * Math.PI * 2;
    const r = 14 + rand() * 6;
    m.position.set(Math.cos(a) * r, SEA_Y + 0.8, Math.sin(a) * r - 4);
    m.scale.set(10 + rand() * 6, 2.2, 1);
    scene.add(m);
  }
  anim.push((t) => {
    seaN.offset.set(t * 0.004, t * 0.006);
    riverN.offset.set(0, -t * 0.08);
    for (const p of puffs) {
      const z = ((p.z0 + 7 + t * p.sp) % 14) - 7;
      p.m.position.set(valleyX(z) + Math.sin(t * 0.3 + p.ph) * 0.35, p.y, z);
    }
  });
}

/* ---------- Himmel: Sterne, Mond, Polarlicht ---------- */

function buildSky(scene: THREE.Scene, anim: Anim) {
  scene.background = canvasTex(4, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#02040a');
    g.addColorStop(0.5, '#0b1622');
    g.addColorStop(0.8, '#1a2a36');
    g.addColorStop(1, '#22323d');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 512);
  });
  const rand = rng(21);
  const n = 900;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const e = 0.15 + rand() * 1.2;
    const r = 280;
    pos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.1, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 })));

  const moon = new THREE.Sprite(
    new THREE.SpriteMaterial({
      fog: false,
      depthWrite: false,
      map: canvasTex(256, 256, (c) => {
        const glow = c.createRadialGradient(128, 128, 30, 128, 128, 128);
        glow.addColorStop(0, 'rgba(230,238,255,1)');
        glow.addColorStop(0.28, 'rgba(210,225,255,0.9)');
        glow.addColorStop(0.32, 'rgba(160,190,240,0.25)');
        glow.addColorStop(1, 'rgba(120,150,220,0)');
        c.fillStyle = glow;
        c.fillRect(0, 0, 256, 256);
      }),
    }),
  );
  moon.position.set(-26, 26, -60);
  moon.scale.set(14, 14, 1);
  scene.add(moon);

  // Polarlicht als wehende Bänder
  const auroraTex = canvasTex(8, 128, (c) => {
    const gr = c.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(120,80,255,0)');
    gr.addColorStop(0.35, 'rgba(90,200,255,0.35)');
    gr.addColorStop(0.7, 'rgba(60,255,170,0.55)');
    gr.addColorStop(1, 'rgba(60,255,170,0)');
    c.fillStyle = gr;
    c.fillRect(0, 0, 8, 128);
  });
  const bands: THREE.Mesh[] = [];
  for (let b = 0; b < 3; b++) {
    const geo = new THREE.PlaneGeometry(90, 14 - b * 3, 80, 1);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: auroraTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0.55 - b * 0.12 }),
    );
    m.position.set(b * 6 - 6, 22 + b * 3, -55 - b * 6);
    m.userData.base = Float32Array.from((geo.attributes.position as THREE.BufferAttribute).array);
    scene.add(m);
    bands.push(m);
  }
  anim.push((t) => {
    bands.forEach((m, b) => {
      const p = m.geometry.attributes.position as THREE.BufferAttribute;
      const base = m.userData.base as Float32Array;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3];
        p.setZ(i, Math.sin(x * 0.08 + t * 0.15 + b) * 6 + Math.sin(x * 0.21 - t * 0.1) * 2);
        p.setY(i, base[i * 3 + 1] + Math.sin(x * 0.05 + t * 0.2 + b * 2) * 2);
      }
      p.needsUpdate = true;
    });
  });
}

/* ---------- Vegetation (instanziert, mobilfreundlich) ---------- */

function buildVegetation(scene: THREE.Scene, height: (x: number, z: number) => number, state: MatchState) {
  const rand = rng(5);
  const byId = new Map(state.map.places.map((p) => [p.id, toWorld(p.x, p.y)]));
  const segs = state.map.edges.map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);
  const placeW = [...byId.values()];
  const slope = (x: number, z: number) => Math.abs(height(x + 0.15, z) - height(x - 0.15, z)) + Math.abs(height(x, z + 0.15) - height(x, z - 0.15));
  const free = (x: number, z: number, near: number) => {
    if (placeW.some((o) => Math.hypot(o.x - x, o.y - z) < near)) return false;
    for (const [a, b] of segs) if (segDistT(x, z, a.x, a.y, b.x, b.y)[0] < 0.45) return false;
    return true;
  };

  const pines: THREE.Matrix4[] = [];
  const dead: THREE.Matrix4[] = [];
  const rocks: THREE.Matrix4[] = [];
  const tufts: THREE.Matrix4[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < 2600; i++) {
    const x = (rand() * 2 - 1) * 13.5;
    const z = (rand() * 2 - 1) * 14.5;
    const y = height(x, z);
    if (y < -0.2 || y > 3.2) continue;
    const sl = slope(x, z);
    const s = 0.65 + rand() * 0.75;
    const r = rand();
    if (sl > 0.5) {
      if (r < 0.15 && free(x, z, 0.9)) {
        e.set(rand() * 3, rand() * 3, rand() * 3);
        rocks.push(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * 0.7, s)).clone());
      }
      continue;
    }
    if (!free(x, z, 1.0)) continue;
    const onPlateau = y > 0.9;
    const inPlay = Math.abs(x) < 7.4 && Math.abs(z) < 9.2;
    if (r < (onPlateau ? 0.06 : inPlay ? 0.12 : 0.45)) {
      e.set(0, rand() * 6, 0);
      pines.push(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.9 + rand() * 0.5), s)).clone());
    } else if (r < 0.37) {
      e.set((rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3);
      dead.push(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s, s)).clone());
    } else if (r < 0.45) {
      e.set(rand() * 3, rand() * 3, rand() * 3);
      rocks.push(m.compose(new THREE.Vector3(x, y + 0.05, z), q.setFromEuler(e), new THREE.Vector3(s * 0.8, s * 0.55, s * 0.8)).clone());
    } else if (r < 0.75 && !onPlateau) {
      e.set(0, rand() * 6, 0);
      tufts.push(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(s, s * (0.6 + rand()), s)).clone());
    }
  }

  // Tanne aus drei Kegeln zu einer Geometrie zusammengeführt
  const pineGeo = mergeGeos([
    new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5).translate(0, 0.25, 0),
    new THREE.ConeGeometry(0.38, 0.9, 7).translate(0, 0.75, 0),
    new THREE.ConeGeometry(0.3, 0.8, 7).translate(0, 1.15, 0),
    new THREE.ConeGeometry(0.2, 0.6, 7).translate(0, 1.55, 0),
  ], [0x2b2018, 0x1c2d23, 0x1f3226, 0x22362a]);
  const deadGeo = mergeGeos([
    new THREE.CylinderGeometry(0.03, 0.08, 1.3, 5).translate(0, 0.65, 0),
    new THREE.CylinderGeometry(0.015, 0.035, 0.6, 4).rotateZ(-0.9).translate(0.2, 0.9, 0),
    new THREE.CylinderGeometry(0.015, 0.035, 0.5, 4).rotateZ(0.8).translate(-0.16, 1.05, 0),
  ], [0x3d362f, 0x3d362f, 0x3d362f]);
  const rockGeo = new THREE.DodecahedronGeometry(0.26, 0);
  const tuftGeo = mergeGeos([
    new THREE.ConeGeometry(0.05, 0.28, 3).translate(0.04, 0.14, 0),
    new THREE.ConeGeometry(0.05, 0.22, 3).translate(-0.05, 0.11, 0.03),
    new THREE.ConeGeometry(0.04, 0.25, 3).translate(0, 0.12, -0.05),
  ], [0x5a6a3c, 0x66733f, 0x52623a]);
  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  const add = (geo: THREE.BufferGeometry, mats: THREE.Matrix4[], material: THREE.Material, shadow = true) => {
    const inst = new THREE.InstancedMesh(geo, material, mats.length);
    mats.forEach((mm, i) => inst.setMatrixAt(i, mm));
    inst.castShadow = shadow;
    inst.receiveShadow = true;
    scene.add(inst);
  };
  add(pineGeo, pines, vc);
  add(deadGeo, dead, vc);
  add(rockGeo, rocks, new THREE.MeshStandardMaterial({ color: 0x50565b, flatShading: true, roughness: 0.95 }));
  add(tuftGeo, tufts, vc, false);
}

function mergeGeos(geos: THREE.BufferGeometry[], colors: number[]): THREE.BufferGeometry {
  const parts = geos.map((g, i) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const col = new THREE.Color(colors[i]);
    const arr = new Float32Array(ng.attributes.position.count * 3);
    for (let k = 0; k < ng.attributes.position.count; k++) arr.set([col.r, col.g, col.b], k * 3);
    ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return ng;
  });
  const total = parts.reduce((s, p) => s + p.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, o * 3);
    col.set(p.attributes.color.array as Float32Array, o * 3);
    o += p.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeVertexNormals();
  return out;
}

/* ---------- Drachenboot im Fjord ---------- */

function buildLongship(scene: THREE.Scene, anim: Anim) {
  const ship = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2818, flatShading: true, roughness: 0.9 });
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2, 0.6);
  hullShape.quadraticCurveTo(-1.6, 0, 0, 0);
  hullShape.quadraticCurveTo(1.6, 0, 2, 0.6);
  hullShape.lineTo(2.3, 1.3);
  hullShape.lineTo(1.7, 0.7);
  hullShape.lineTo(-1.7, 0.7);
  hullShape.lineTo(-2.3, 1.3);
  hullShape.closePath();
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 0.8, bevelEnabled: false }), wood);
  hull.position.z = -0.4;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), wood);
  mast.position.y = 1.8;
  const sail = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.3),
    new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      map: canvasTex(64, 64, (c) => {
        for (let i = 0; i < 8; i++) {
          c.fillStyle = i % 2 ? '#6e1f18' : '#c9b48c';
          c.fillRect(i * 8, 0, 8, 64);
        }
      }),
      roughness: 0.9,
    }),
  );
  sail.position.set(0, 2.1, 0.02);
  ship.add(hull, mast, sail);
  ship.scale.setScalar(0.9);
  scene.add(ship);
  // Totenfeuer an Bord
  const fire = new THREE.PointLight(0xff7a30, 6, 8, 1.4);
  fire.position.set(0.8, 1.2, 0);
  ship.add(fire);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff8a40, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, map: canvasTex(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }) }));
  glow.scale.set(1.2, 1.6, 1);
  glow.position.set(0.8, 1.3, 0);
  ship.add(glow);
  anim.push((t) => {
    const x = Math.sin(t * 0.02) * 7;
    ship.position.set(x, SEA_Y - 0.15 + Math.sin(t * 1.1) * 0.05, -15.5 + Math.cos(t * 0.02) * 1.2);
    ship.rotation.y = Math.cos(t * 0.02) > 0 ? 0 : Math.PI;
    ship.rotation.z = Math.sin(t * 0.9) * 0.03;
    fire.intensity = 5.5 + Math.sin(t * 11) * 1.2;
  });
}

/* ---------- Hilfen ---------- */

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
