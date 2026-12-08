import * as THREE from 'three';
import type { MatchState, Place } from '../core/types';
import { fbm, ridged, rng, segDistT, smooth } from './noise';

/**
 * Fjordlandschaft: Spielfeld auf einem bewaldeten Höhenzug, Graben mit Fluss, Bäche mit Brücken,
 * Biome (Hof, Weide, Moor, Wald, Lichtung), Runenkuppen auf den Plateaus, Wald bis zum Horizont.
 */

export const S = 40; // Kartenpixel pro Welteinheit
export const LEVEL_Y: Record<Place['level'], number> = { tal: -0.5, ebene: 0, hoehe: 1.2 };
export const RUNE_RISE = 0.45;
export const RIVER_Y = -1.0;
export const CREEK_Y = -0.38;
export const SEA_Y = -3.4;
export type Anim = ((t: number) => void)[];

export function toWorld(x: number, y: number): THREE.Vector2 {
  return new THREE.Vector2(-(x - 340) / S, (360 - y) / S);
}
/** Sichtbare Höhe eines Orts (Runen stehen auf einer eigenen Kuppe). */
export const placeY = (p: Place) => LEVEL_Y[p.level] + (p.rune ? RUNE_RISE : 0);
export const valleyX = (z: number) => Math.sin(z * 0.55) * 0.45;

export type Biome = 'hof' | 'weide' | 'moor' | 'wald' | 'bruecke' | 'hain' | 'none';
export function biomeOf(p: Place): Biome {
  if (p.terrain === 'bruecke') return 'bruecke';
  if (p.terrain === 'moor') return 'moor';
  const base = p.id.replace(/_[AB]$/, '');
  if (base === 'hof' || base === 'weide' || base === 'wald' || base === 'hain') return base;
  return 'none';
}

export interface Field {
  cx: number;
  cz: number;
  w: number;
  d: number;
  rot: number;
}

export interface Layout {
  height(x: number, z: number): number;
  /** Biom an einer Stelle (nächster Biom-Ort im Umkreis). */
  biomeAt(x: number, z: number): Biome;
  roadDist(x: number, z: number): number;
  fields: Field[];
  /** Bereiche, in denen keine Vegetation wachsen soll (Gebäude, Zäune …). */
  keepOut: { x: number; z: number; r: number }[];
  places: { p: Place; w: THREE.Vector2; y: number }[];
}

export function makeLayout(state: MatchState): Layout {
  const places = state.map.places.map((p) => ({ p, w: toWorld(p.x, p.y), y: placeY(p) }));
  const byId = new Map(places.map((q) => [q.p.id, q]));
  const trails = state.map.edges.map((e) => [byId.get(e.a)!, byId.get(e.b)!] as const);
  const plateaus = trails.filter(([a, b]) => a.p.level === 'hoehe' && b.p.level === 'hoehe');
  const runes = places.filter((q) => q.p.rune);
  const bridges = places.filter((q) => q.p.terrain === 'bruecke');
  const biomePlaces = places.filter((q) => biomeOf(q.p) !== 'none');

  // Felder: zwei Äcker je Hof, nach außen gelegt
  const fields: Field[] = [];
  for (const q of places.filter((x) => biomeOf(x.p) === 'hof')) {
    const sx = Math.sign(q.w.x);
    const sz = Math.sign(q.w.y);
    fields.push({ cx: q.w.x + sx * 1.55, cz: q.w.y + sz * 0.15, w: 1.1, d: 1.5, rot: 0.15 * sx });
    fields.push({ cx: q.w.x + sx * 0.55, cz: q.w.y + sz * 1.45, w: 1.4, d: 0.9, rot: -0.1 * sx });
  }

  const roadDist = (x: number, z: number) => {
    let d = Infinity;
    for (const [a, b] of trails) d = Math.min(d, segDistT(x, z, a.w.x, a.w.y, b.w.x, b.w.y)[0]);
    return d;
  };

  const biomeAt = (x: number, z: number): Biome => {
    let best: Biome = 'none';
    let bd = 1.9;
    for (const q of biomePlaces) {
      const d = Math.hypot(x - q.w.x, z - q.w.y) + fbm(x * 1.3, z * 1.3) * 0.25;
      if (d < bd) {
        bd = d;
        best = biomeOf(q.p);
      }
    }
    return best;
  };

  const height = (x: number, z: number): number => {
    // Küste nur an den Seiten: oben und unten setzt sich das Land fort
    const coast = Math.abs(x) - (34 + fbm(z * 0.16, 7.3) * 3);
    const land = smooth(0.8, -0.8, coast);
    // sanfte Anstiege auf der Ebene
    let h = fbm(x * 0.21 + 2, z * 0.21) * 0.34 + fbm(x * 0.8, z * 0.8) * 0.06;
    // bewaldete Höhenzüge außerhalb des Spielfelds, hinten bis zu Bergen ansteigend
    const outZ = smooth(8.6, 12.5, Math.abs(z));
    h += outZ * (0.5 + (fbm(x * 0.14 + 4, z * 0.14) + 0.5) * 1.6);
    h += smooth(12, 42, -z) * (3 + fbm(x * 0.07, z * 0.07) * 3);
    h += smooth(7.8, 10, Math.abs(x)) * (0.35 + fbm(x * 0.3, z * 0.3) * 0.5) + smooth(11, 24, Math.abs(x)) * (0.8 + (fbm(x * 0.12 + 9, z * 0.12) + 0.5) * 2.2);
    const sea = SEA_Y - 2.4 + fbm(x * 0.1, z * 0.1);
    h = sea + (h - sea) * land;
    const mt = Math.max(smooth(38, 60, -z), smooth(22, 34, Math.abs(x)));
    h += mt * (ridged(x * 0.045 + 11, z * 0.045 - 4) * 22);

    // Graben
    const dv = Math.abs(x - valleyX(z));
    const along = smooth(7.6, 6.7, Math.abs(z));
    const wall = smooth(1.55, 1.0, dv + fbm(x * 2.5, z * 2.5) * 0.12) * along;
    h = h * (1 - wall) + (-1.3 + fbm(x * 1.5, z * 1.5) * 0.08) * wall;

    // Plateaus
    for (const [a, b] of plateaus) {
      const [d] = segDistT(x, z, a.w.x, a.w.y, b.w.x, b.w.y);
      const up = smooth(1.95, 1.3, d + fbm(x * 2.2, z * 2.2) * 0.22);
      h = h * (1 - up) + (LEVEL_Y.hoehe + fbm(x * 3, z * 3) * 0.05) * up;
    }
    // Runenkuppe: zweite, kleinere Stufe auf dem Plateau
    for (const r of runes) {
      const d = Math.hypot(x - r.w.x, z - r.w.y) + fbm(x * 4, z * 4) * 0.06;
      const up = smooth(1.02, 0.8, d);
      h = h * (1 - up) + r.y * up;
    }
    // Wege und Rampen
    for (const [a, b] of trails) {
      const [d, t] = segDistT(x, z, a.w.x, a.w.y, b.w.x, b.w.y);
      const f = smooth(0.6, 0.3, d);
      if (f > 0) {
        const target = a.y + (b.y - a.y) * smooth(0.14, 0.86, t);
        h = h * (1 - f) + target * f;
      }
    }
    // Moor: leichte Senke
    for (const q of biomePlaces) {
      if (q.p.terrain !== 'moor') continue;
      const d = Math.hypot(x - q.w.x, z - q.w.y);
      h -= smooth(1.9, 1.0, d) * 0.14;
    }
    // Orte eben
    for (const q of places) {
      if (q.p.terrain === 'bruecke') continue;
      const d = Math.hypot(x - q.w.x, z - q.w.y);
      const r = q.p.kind === 'hq' ? 1.7 : 0.72;
      const f = smooth(r + 0.4, r, d);
      h = h * (1 - f) + q.y * f;
    }
    // Bäche unter den Brücken, nach außen zum Fjord
    for (const b of bridges) {
      const sx = Math.sign(b.w.x);
      const al = (x - b.w.x) * sx;
      const dz = Math.abs(z - b.w.y - Math.sin(x * 1.4) * 0.12 * smooth(0.6, 1.5, al));
      const c = smooth(0.5, 0.24, dz) * smooth(-1.0, -0.6, al);
      h = h * (1 - c) + (CREEK_Y - 0.25) * c;
    }
    return h;
  };

  return { height, biomeAt, roadDist, fields, keepOut: [], places };
}

export function inField(f: Field, x: number, z: number): [boolean, number] {
  const dx = x - f.cx;
  const dz = z - f.cz;
  const c = Math.cos(-f.rot);
  const s = Math.sin(-f.rot);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return [Math.abs(lx) < f.w / 2 && Math.abs(lz) < f.d / 2, lz];
}

/* ---------- Gelände: weich schattiert, mit Detail-Rauschen im Shader ---------- */

export function terrainMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNorm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNorm = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWPos;
varying vec3 vWNorm;
float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(th(i), th(i+vec2(1,0)), u.x), mix(th(i+vec2(0,1)), th(i+vec2(1,1)), u.x), u.y); }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // Detail-Textur: flach = Gras/Boden-Körnung, steil = Gesteinsbänder
  float steep = 1.0 - clamp(vWNorm.y, 0.0, 1.0);
  vec2 pf = vWPos.xz;
  vec2 ps = abs(vWNorm.x) > abs(vWNorm.z) ? vWPos.zy : vWPos.xy;
  float nf = tn(pf * 7.0) * 0.45 + tn(pf * 23.0) * 0.35 + tn(pf * 61.0) * 0.2;
  float ns = tn(ps * vec2(3.0, 14.0)) * 0.5 + tn(ps * 9.0) * 0.3 + tn(ps * 31.0) * 0.2;
  float n = mix(nf, ns, smoothstep(0.25, 0.6, steep));
  diffuseColor.rgb *= 0.74 + 0.5 * n;
}`,
      );
  };
  return mat;
}

function terrainGeo(L: Layout, w: number, d: number, segW: number, segD: number, hide?: (x: number, z: number) => boolean) {
  const geo = new THREE.PlaneGeometry(w, d, segW, segD);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, hide?.(x, z) ? SEA_Y - 8 : L.height(x, z));
  }
  geo.computeVertexNormals();
  return geo;
}

const C = (hex: number) => new THREE.Color(hex);
const PAL = {
  grass: [C(0x3d4c31), C(0x455437), C(0x384630), C(0x4a573a)],
  moss: C(0x56603a),
  forestFloor: C(0x2f3324),
  needles: C(0x3b3324),
  road: C(0x5e4e3b),
  roadEdge: C(0x4c4232),
  rock: C(0x5f656a),
  darkRock: C(0x353a3f),
  wet: C(0x24292c),
  snow: C(0xaab6be),
  weide: C(0x63703c),
  weideDry: C(0x7a7a45),
  soil: C(0x4a3828),
  crop: C(0x6b6a3a),
  bog: C(0x2a2f22),
  bogWet: C(0x1b1f1a),
  hain: C(0x4e6634),
  knollStone: C(0x6b6e6c),
};

function colorize(geo: THREE.BufferGeometry, L: Layout, seed: number, detailed: boolean) {
  const rand = rng(seed);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  const tmp = new THREE.Color();
  const runes = L.places.filter((q) => q.p.rune);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = nor.getY(i);
    const outside = Math.abs(x) > 8 || Math.abs(z) > 9.6;
    c.copy(PAL.grass[Math.floor(rand() * PAL.grass.length)]);
    if (fbm(x * 0.6, z * 0.6) > 0.2) c.lerp(PAL.moss, 0.45);
    if (outside) c.lerp(PAL.forestFloor, 0.6).lerp(PAL.needles, Math.max(0, fbm(x * 1.1, z * 1.1)) * 0.6);
    if (detailed) {
      const b = L.biomeAt(x, z);
      if (b === 'weide') c.copy(PAL.weide).lerp(PAL.weideDry, Math.max(0, fbm(x * 1.7, z * 1.7)) * 0.9);
      if (b === 'wald') c.copy(PAL.forestFloor).lerp(PAL.needles, 0.5 + fbm(x * 2, z * 2) * 0.4);
      if (b === 'moor') c.copy(PAL.bog).lerp(PAL.bogWet, smooth(0.0, 0.35, fbm(x * 2.2, z * 2.2)));
      if (b === 'hain') c.copy(PAL.hain).lerp(PAL.moss, Math.max(0, fbm(x * 2.5, z * 2.5)));
      for (const f of L.fields) {
        const [inside, lz] = inField(f, x, z);
        if (inside) c.copy(Math.sin(lz * 34) > 0 ? PAL.soil : PAL.crop).lerp(PAL.soil, rand() * 0.2);
      }
      const rd = L.roadDist(x, z);
      if (rd < 0.26 && ny > 0.7) {
        tmp.copy(rd < 0.17 ? PAL.road : PAL.roadEdge);
        c.lerp(tmp, smooth(0.26, 0.12, rd) * (0.75 + fbm(x * 6, z * 6) * 0.3));
      }
    }
    if (ny < 0.8) {
      const strata = 0.8 + Math.sin(y * 7 + fbm(x, z) * 2) * 0.13;
      c.copy(PAL.rock).lerp(PAL.darkRock, 0.3 + rand() * 0.3).multiplyScalar(strata);
    }
    if (y < RIVER_Y + 0.3 && y > RIVER_Y - 1 && Math.abs(z) < 8) c.copy(PAL.wet);
    if (y < CREEK_Y + 0.05 && y > CREEK_Y - 0.5 && y < -0.2) c.copy(PAL.wet);
    if (y < SEA_Y + 0.7) c.copy(PAL.wet);
    if (y > 0.95 && y < 1.4 && ny > 0.8 && !outside) {
      const patch = smooth(0.05, 0.35, fbm(x * 1.4 + 9, z * 1.4));
      c.copy(PAL.rock).lerp(PAL.moss, 0.25).lerp(PAL.snow, patch * 0.85);
    }
    for (const r of runes) {
      const d = Math.hypot(x - r.w.x, z - r.w.y);
      if (d < 0.8 && y > 1.5) c.copy(PAL.knollStone).lerp(PAL.snow, 0.25 + rand() * 0.15);
    }
    if (y > 6) c.copy(ny > 0.62 ? PAL.snow : PAL.darkRock);
    else if (y > 4.2 && ny > 0.72) c.lerp(PAL.snow, 0.6);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

export function buildTerrain(scene: THREE.Scene, L: Layout) {
  const mat = terrainMaterial();
  const inner = terrainGeo(L, 30, 32, 260, 280);
  colorize(inner, L, 7, true);
  const innerMesh = new THREE.Mesh(inner, mat);
  innerMesh.receiveShadow = innerMesh.castShadow = true;
  scene.add(innerMesh);
  const outer = terrainGeo(L, 180, 180, 200, 200, (x, z) => Math.abs(x) < 14.6 && Math.abs(z) < 15.6);
  colorize(outer, L, 8, false);
  const outerMesh = new THREE.Mesh(outer, mat);
  outerMesh.receiveShadow = true;
  scene.add(outerMesh);
}

/* ---------- Wasser ---------- */

let waterN: THREE.CanvasTexture | null = null;
export function waterNormals(): THREE.CanvasTexture {
  if (waterN) return waterN;
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(n, n);
  const hgt = (x: number, y: number) => fbm((x / n) * 8, (y / n) * 8, 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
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
  waterN = new THREE.CanvasTexture(cv);
  waterN.wrapS = waterN.wrapT = THREE.RepeatWrapping;
  return waterN;
}

export function buildWater(scene: THREE.Scene, L: Layout, anim: Anim): { river: THREE.Mesh; waters: THREE.MeshStandardMaterial[] } {
  const normals = waterNormals();
  const seaN = normals.clone();
  seaN.repeat.set(36, 36);
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x0d1f29, roughness: 0.3, metalness: 0.55, normalMap: seaN, normalScale: new THREE.Vector2(0.3, 0.3) });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = SEA_Y;
  sea.receiveShadow = true;
  scene.add(sea);

  const riverN = normals.clone();
  riverN.repeat.set(1.5, 8);
  const geo = new THREE.PlaneGeometry(2.4, 14.4, 1, 40);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + valleyX(-pos.getY(i)));
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x10303d, emissive: 0x0d4a63, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.5,
    normalMap: riverN, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.92,
  });
  const river = new THREE.Mesh(geo, riverMat);
  river.rotation.x = -Math.PI / 2;
  river.position.y = RIVER_Y;
  scene.add(river);

  // Bäche unter den Brücken
  const creekN = normals.clone();
  creekN.repeat.set(6, 0.6);
  const creekMat = riverMat.clone();
  creekMat.normalMap = creekN;
  for (const b of L.places.filter((q) => q.p.terrain === 'bruecke')) {
    const sx = Math.sign(b.w.x);
    const len = 6;
    const g = new THREE.PlaneGeometry(len, 0.55, 30, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i);
      const wx = b.w.x + sx * (lx + len / 2 - 0.9);
      p.setX(i, wx);
      p.setY(i, -(p.getY(i) + b.w.y + Math.sin(wx * 1.4) * 0.12 * smooth(0.6, 1.5, (wx - b.w.x) * sx)));
    }
    const creek = new THREE.Mesh(g, creekMat);
    creek.rotation.x = -Math.PI / 2;
    creek.position.y = CREEK_Y;
    scene.add(creek);
  }

  const mist = mistTexture();
  const rand = rng(3);
  const puffs: { m: THREE.Sprite; z0: number; sp: number; ph: number; y: number }[] = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: 0x8ea2b1, transparent: true, depthWrite: false, opacity: 0.22 }));
    m.scale.set(2.6 + rand() * 1.6, 1.1, 1);
    scene.add(m);
    puffs.push({ m, z0: -7 + rand() * 14, sp: 0.12 + rand() * 0.18, ph: rand() * 6, y: RIVER_Y + 0.35 + rand() * 0.3 });
  }
  // Bodennebel im Wald draußen
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: 0x6c7f8c, transparent: true, depthWrite: false, opacity: 0.3 }));
    const x = (rand() * 2 - 1) * 14;
    const z = rand() < 0.5 ? -11 - rand() * 22 : 11 + rand() * 8;
    m.position.set(x, L.height(x, z) + 0.6, z);
    m.scale.set(7 + rand() * 6, 1.8, 1);
    scene.add(m);
  }
  anim.push((t) => {
    seaN.offset.set(t * 0.004, t * 0.006);
    riverN.offset.set(0, -t * 0.08);
    creekN.offset.set(-t * 0.25, 0);
    for (const p of puffs) {
      const z = ((p.z0 + 7 + t * p.sp) % 14) - 7;
      p.m.position.set(valleyX(z) + Math.sin(t * 0.3 + p.ph) * 0.35, p.y, z);
    }
  });  return { river, waters: [riverMat, creekMat, seaMat] };
}

let mistTex: THREE.CanvasTexture | null = null;
export function mistTexture() {
  mistTex ??= canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(200,215,228,0.6)');
    g.addColorStop(1, 'rgba(200,215,228,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  return mistTex;
}

/* ---------- Himmel ---------- */

export function buildSky(scene: THREE.Scene, anim: Anim) {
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
  const n = 1200;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    const e = 0.12 + rand() * 1.2;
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
  moon.position.set(-40, 45, -120);
  moon.scale.set(22, 22, 1);
  scene.add(moon);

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
    const geo = new THREE.PlaneGeometry(160, 24 - b * 5, 90, 1);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ map: auroraTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide, opacity: 0.6 - b * 0.12 }),
    );
    m.position.set(b * 10 - 10, 40 + b * 5, -110 - b * 10);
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
        p.setZ(i, Math.sin(x * 0.05 + t * 0.15 + b) * 10 + Math.sin(x * 0.13 - t * 0.1) * 3);
        p.setY(i, base[i * 3 + 1] + Math.sin(x * 0.03 + t * 0.2 + b * 2) * 3);
      }
      p.needsUpdate = true;
    });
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
  t.anisotropy = 8;
  return t;
}
