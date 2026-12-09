import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Side } from '../core/types';
import { rng } from './noise';
import { type Anim, biomeOf, canvasTex, type Field, type Layout, mistTexture, RIVER_Y, valleyX } from './world';

/** Kulisse: Langhäuser, Wachtürme, Runensteine, Brücken, Höfe, Weiden, Moor, Wald, Lichtung, Feuer. */

export const FIRE: Record<Side, number> = { A: 0x4aa8ff, B: 0xff5a2e };

/** Sammelt Teile mit Farbe und fügt sie zu einem einzigen Mesh zusammen (ein Draw-Call). */
class Kit {
  private parts: THREE.BufferGeometry[] = [];
  add(
    geo: THREE.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    o: { rx?: number; ry?: number; rz?: number; s?: number | [number, number, number]; k?: number } = {},
  ) {
    const s = o.s ?? 1;
    const scale = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, 'YXZ')), scale);
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    const c = new THREE.Color(color);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) arr.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    const kind = new Float32Array(g.attributes.position.count).fill(o.k ?? kindOf(color));
    g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    this.parts.push(g);
  }
  /** Lokales Koordinatensystem (gedreht um y) für Gebäude. */
  at(cx: number, cy: number, cz: number, rot: number) {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    return (geo: THREE.BufferGeometry, color: number, lx: number, ly: number, lz: number, o: { rx?: number; ry?: number; rz?: number; s?: number | [number, number, number]; k?: number } = {}) =>
      this.add(geo, color, cx + lx * cos + lz * sin, cy + ly, cz - lx * sin + lz * cos, { ...o, ry: (o.ry ?? 0) + rot });
  }
  mesh(): THREE.Mesh {
    const geo = mergeGeometries(this.parts)!;
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, propMaterial());
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** Materialart: 0 schlicht, 1 Holz, 2 Stein, 3 Schindeln, 4 Metall, 5 Stoff/Fell. */
export const K = { plain: 0, wood: 1, stone: 2, roof: 3, metal: 4, cloth: 5 } as const;
const WOOD_SET = new Set([0x6e5036, 0x7d5c3e, 0x664a32, 0x3a2a1c, 0x4a3726, 0x5a4128, 0x5f452b, 0x6b4f33, 0x3a332c, 0x3d362f]);
const STONE_SET = new Set([0x60666a, 0x5a5f63, 0x4b5156, 0x464c51, 0x5d6266, 0x6a6f72, 0x4c5257, 0x55595c]);
const ROOF_SET = new Set([0x4b3b2c, 0x564433, 0x433426]);
const METAL_SET = new Set([0xb98a3a, 0x2a2826, 0x1d1c1b]);
function kindOf(c: number): number {
  if (WOOD_SET.has(c)) return K.wood;
  if (STONE_SET.has(c)) return K.stone;
  if (ROOF_SET.has(c)) return K.roof;
  if (METAL_SET.has(c)) return K.metal;
  return K.plain;
}

/** Ein Material für die ganze Kulisse; Maserung, Gestein, Schindeln und Glanz entstehen im Shader. */
function propMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float vKind;\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind;\nvPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vKind;
varying vec3 vPW;
float ph(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(ph(i), ph(i+vec2(1,0)), u.x), mix(ph(i+vec2(0,1)), ph(i+vec2(1,1)), u.x), u.y); }
float pf(vec2 p){ return pn(p)*0.5 + pn(p*2.1)*0.3 + pn(p*4.3)*0.2; }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  vec3 n = normalize(cross(dFdx(vPW), dFdy(vPW)));
  float up = abs(n.y);
  vec2 side = abs(n.x) > abs(n.z) ? vPW.zy : vPW.xy;
  vec3 col = diffuseColor.rgb;
  if (vKind > 0.5 && vKind < 1.5) {
    // Holz: Maserung entlang der Bohlen, Astlöcher, Fugen
    vec2 q = up > 0.6 ? vPW.xz : side;
    float grain = pf(vec2(q.x * 2.0, q.y * 55.0 + pf(q * 3.0) * 4.0));
    float knots = smoothstep(0.82, 0.95, pn(q * 9.0));
    float seam = smoothstep(0.92, 1.0, fract(q.y * 9.5));
    col *= 0.72 + grain * 0.5;
    col = mix(col, col * 0.45, knots * 0.7 + seam * 0.5);
    roughnessFactor = 0.9;
  } else if (vKind > 1.5 && vKind < 2.5) {
    // Stein: Sprenkel, Risse, Moos auf Oberseiten
    vec2 q = up > 0.6 ? vPW.xz : side;
    float m = pf(q * 7.0);
    float crack = smoothstep(0.035, 0.0, abs(pn(q * 4.0) - 0.5)) * 0.6;
    col *= 0.78 + m * 0.42;
    col *= 1.0 - crack;
    float moss = smoothstep(0.55, 0.85, up) * smoothstep(0.45, 0.7, pf(vPW.xz * 3.0 + 7.0));
    col = mix(col, vec3(0.20, 0.27, 0.13), moss * 0.75);
    roughnessFactor = 0.95;
  } else if (vKind > 2.5 && vKind < 3.5) {
    // Schindeln: versetzte Reihen mit dunklen Kanten
    float row = vPW.y * 16.0;
    float off = mod(floor(row), 2.0) * 0.5;
    float shx = fract((vPW.x + vPW.z) * 7.0 + off);
    float edge = smoothstep(0.75, 1.0, fract(row)) + smoothstep(0.88, 1.0, shx) * 0.7;
    col *= (0.8 + pf(vec2(floor((vPW.x + vPW.z) * 7.0 + off), floor(row))) * 0.45) * (1.0 - edge * 0.45);
    roughnessFactor = 0.95;
  } else if (vKind > 3.5 && vKind < 4.5) {
    // Metall: Hämmerschlag-Glanz
    col *= 0.85 + pf(vPW.xz * 30.0) * 0.3;
    roughnessFactor = 0.35;
  } else if (vKind > 4.5) {
    col *= 0.85 + pf(vPW.xy * 40.0) * 0.25;
  }
  diffuseColor.rgb = col;
}`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (vKind > 3.5 && vKind < 4.5) metalnessFactor = 0.75;');
  };
  return mat;
}

const BOX = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const CYL = (rt: number, rb: number, h: number, seg = 7) => new THREE.CylinderGeometry(rt, rb, h, seg);
const CONE = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);
const ROCK = (r: number) => new THREE.DodecahedronGeometry(r, 0);

const WOOD = [0x6e5036, 0x7d5c3e, 0x664a32];
const DARK_WOOD = 0x3a2a1c;
const STONE = 0x60666a;
const GOLD = 0xb98a3a;

/** Intro-Pegel (0 = aus, 1 = normal): Schreine, Fackeln, Runensteine. */
export const INTRO = { shrine: 1, torch: 1, stones: 1 };

/* ---------- Feuer ---------- */

let fireTex: THREE.Texture | null = null;
export function addFire(parent: THREE.Object3D, at: THREE.Vector3, color: number, size: number, anim: Anim, light = true) {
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
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireTex, color: 0xfff2d0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
  core.scale.set(size * 0.3, size * 0.5, 1);
  core.position.copy(at).add(new THREE.Vector3(0, -size * 0.12, 0.01));
  parent.add(flame, core);
  let pl: THREE.PointLight | null = null;
  if (light) {
    pl = new THREE.PointLight(color, 5, 6, 1.4);
    pl.position.copy(at).add(new THREE.Vector3(0, 0.1, 0));
    parent.add(pl);
  }
  const seed = at.x * 3.1 + at.z;
  const delay = (Math.sin(seed * 12.9898) * 43758.5453) % 1; // je Feuer leicht versetzt entzünden
  anim.push((t) => {
    const f = Math.sin(t * 9 + seed) * 0.5 + Math.sin(t * 13.7 + seed * 2) * 0.5;
    const raw = Math.min(1, Math.max(0, INTRO.torch * 1.6 - Math.abs(delay) * 0.6));
    // Entzünden mit kurzem Aufflackern
    const lv = raw >= 1 ? 1 : raw <= 0 ? 0 : raw + Math.sin(raw * Math.PI) * 0.45;
    flame.visible = core.visible = lv > 0.01;
    flame.scale.set(size * (0.58 + f * 0.04) * lv, size * (1 + f * 0.12) * lv, 1);
    core.scale.set(size * 0.3 * lv, size * 0.5 * lv, 1);
    if (pl) pl.intensity = (4.6 + f * 1.1) * lv;
  });
}

function smoke(scene: THREE.Scene, at: THREE.Vector3, anim: Anim, n = 6) {
  const tex = mistTexture();
  const puffs = Array.from({ length: n }, (_, i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x4a4f55, transparent: true, depthWrite: false, opacity: 0.4 }));
    scene.add(s);
    return { s, ph: i / n };
  });
  anim.push((t) => {
    for (const p of puffs) {
      const k = (t * 0.12 + p.ph) % 1;
      p.s.position.set(at.x + Math.sin(t * 0.5 + p.ph * 6) * 0.2 + k * 0.6, at.y + k * 2.4, at.z + k * 0.2);
      p.s.scale.setScalar(0.3 + k * 1.2);
      p.s.material.opacity = 0.45 * (1 - k);
    }
  });
}

/* ---------- Gebäude & Objekte ---------- */

function longhouse(kit: Kit, scene: THREE.Scene, anim: Anim, side: Side, x: number, y: number, z: number) {
  const front = side === 'A' ? -1 : 1; // Tür zeigt zum Spielfeld
  const g = kit.at(x, y, z, 0);
  g(BOX(3.1, 0.16, 1.66), STONE, 0, 0.08, 0);
  for (let r = 0; r < 6; r++) {
    for (const sz of [-1, 1]) g(BOX(2.72, 0.1, 0.07), WOOD[(r + (sz > 0 ? 1 : 0)) % 3], 0, 0.21 + r * 0.105, sz * 0.64);
  }
  for (let i = -5; i <= 5; i++) for (const sx of [-1, 1]) g(BOX(0.07, 0.68, 0.1), WOOD[(i + 7) % 3], sx * 1.36, 0.5, i * 0.115);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g(CYL(0.07, 0.085, 1.0), DARK_WOOD, sx * 1.38, 0.5, sz * 0.66);
  // Dach aus Schindelreihen
  const ang = Math.atan2(0.94, 0.86);
  for (const sz of [-1, 1]) {
    for (let r = 0; r < 7; r++) {
      const t = r / 6.4;
      g(BOX(3.2, 0.06, 0.24), [0x4b3b2c, 0x564433, 0x433426][r % 3], 0, 0.74 + t * 0.92, sz * (0.9 - t * 0.86), { rx: sz * ang });
    }
    // Schnee auf der oberen Dachhälfte
    g(BOX(3.1, 0.05, 0.42), 0xc9d3da, 0, 1.43, sz * 0.2, { rx: sz * ang });
  }
  g(BOX(3.3, 0.1, 0.12), DARK_WOOD, 0, 1.68, 0);
  // gekreuzte Giebelbretter mit Drachenköpfen
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      g(BOX(0.06, 0.08, 1.45), 0x5a4128, sx * 1.62, 1.28, sz * 0.24, { rx: -sz * ang });
      g(CONE(0.05, 0.28, 4), GOLD, sx * 1.62, 1.95, -sz * 0.36, { rx: sz * 0.9 });
      g(BOX(0.05, 0.06, 0.16), GOLD, sx * 1.62, 1.86, -sz * 0.3, { rx: sz * 0.5 });
    }
  }
  // Tür, Rahmen, Vordach
  for (const dx of [-0.26, 0.26]) g(BOX(0.08, 0.66, 0.08), DARK_WOOD, -0.7 + dx, 0.48, front * 0.69);
  g(BOX(0.64, 0.08, 0.1), DARK_WOOD, -0.7, 0.82, front * 0.7);
  g(BOX(1.0, 0.05, 0.55), 0x4b3b2c, -0.7, 0.98, front * 0.95, { rx: front * -0.35 });
  for (const dx of [-0.42, 0.42]) g(CYL(0.035, 0.04, 0.95), DARK_WOOD, -0.7 + dx, 0.5, front * 1.18);
  // Schilde an der Front
  for (const sx of [-1.15, 0.1, 0.55, 1.0]) {
    g(CYL(0.15, 0.15, 0.03, 12), sx === 0.1 ? 0xcfc6b0 : side === 'A' ? 0x2a4f7d : 0x7a2a22, sx, 0.5, front * 0.7, { rx: Math.PI / 2 });
    g(new THREE.SphereGeometry(0.045, 6, 4), GOLD, sx, 0.5, front * 0.72);
  }
  // Fässer und Kisten
  g(CYL(0.12, 0.12, 0.28, 9), 0x5a4128, 1.55, 0.14, front * 0.55);
  g(CYL(0.12, 0.12, 0.28, 9), 0x5f452b, 1.75, 0.14, front * 0.35);
  g(BOX(0.24, 0.22, 0.24), 0x6b4f33, 1.6, 0.11, front * 0.15, { ry: 0.4 });
  // Palisade hinter dem Haus
  for (let a = -95; a <= 95; a += 9) {
    const r = (a * Math.PI) / 180;
    const px = Math.sin(r) * 2.25;
    const pz = -front * Math.cos(r) * 1.65;
    const h = 0.7 + ((a * 7) % 5) * 0.03;
    g(CYL(0.06, 0.07, h, 6), 0x4a3726, px, h / 2, pz);
    g(CONE(0.07, 0.16, 6), 0x4a3726, px, h + 0.08, pz);
  }
  // Rahmenpfosten außen an den Längswänden und schräge Außenstützen
  for (let i = -3; i <= 3; i++) {
    for (const sz of [-1, 1]) {
      g(BOX(0.07, 0.68, 0.07), DARK_WOOD, i * 0.42, 0.5, sz * 0.69);
      if (i !== -2 || sz !== front) g(BOX(0.06, 0.7, 0.06), DARK_WOOD, i * 0.42, 0.42, sz * 0.86, { rx: sz * 0.42 });
    }
  }
  // Traufbretter und Firstzier
  for (const sz of [-1, 1]) g(BOX(3.25, 0.08, 0.04), 0x5a4128, 0, 0.74, sz * 0.93);
  for (let i = -5; i <= 5; i++) g(CONE(0.05, 0.13, 4), 0x5a4128, i * 0.28, 1.79, 0, { ry: Math.PI / 4 });
  // Tür: Bohlen mit Eisenbändern, halb geöffnet
  const doorG = kit.at(x - 0.92, y, z + front * 0.73, front > 0 ? -0.9 : Math.PI + 0.9);
  for (let i = 0; i < 4; i++) doorG(BOX(0.11, 0.6, 0.04), WOOD[i % 3], 0.06 + i * 0.11, 0.45, 0);
  for (const hy of [0.25, 0.65]) doorG(BOX(0.46, 0.035, 0.05), 0x2a2826, 0.22, hy, 0.005, { k: K.metal });
  doorG(new THREE.TorusGeometry(0.035, 0.008, 4, 10), GOLD, 0.38, 0.45, 0.03);
  // Geweih über der Tür
  g(BOX(0.12, 0.08, 0.06), 0xd8d0bc, -0.7, 0.92, front * 0.72);
  for (const dx of [-1, 1]) {
    g(CYL(0.012, 0.02, 0.26, 4), 0xd8d0bc, -0.7 + dx * 0.12, 1.02, front * 0.72, { rz: -dx * 0.8 });
    g(CYL(0.01, 0.015, 0.12, 4), 0xd8d0bc, -0.7 + dx * 0.2, 1.12, front * 0.72, { rz: dx * 0.2 });
  }
  // Steinweg zur Tür
  for (let i = 0; i < 5; i++) g(CYL(0.12, 0.13, 0.03, 6), 0x55595c, -0.7 + (i % 2) * 0.08 - 0.04, 0.02, front * (1.0 + i * 0.26), { ry: i, k: K.stone });
  // Holzstapel an der Giebelseite
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) g(CYL(0.055, 0.055, 0.5, 7), i % 2 ? 0x6b4f33 : 0x5a4128, -1.6, 0.06 + r * 0.1, -0.35 + i * 0.12 + r * 0.06, { rz: Math.PI / 2, k: K.wood });
  // Waffengestell mit Speeren und Schild
  g(BOX(0.05, 0.6, 0.05), DARK_WOOD, 1.25, 0.3, front * 1.2);
  g(BOX(0.05, 0.6, 0.05), DARK_WOOD, 1.65, 0.3, front * 1.2);
  g(BOX(0.46, 0.04, 0.05), DARK_WOOD, 1.45, 0.55, front * 1.2);
  for (let i = 0; i < 3; i++) {
    g(CYL(0.01, 0.012, 0.95, 4), 0x6e5036, 1.32 + i * 0.13, 0.48, front * 1.24, { rx: front * 0.15 });
    g(CONE(0.025, 0.1, 4), 0x8a8f94, 1.32 + i * 0.13, 0.98, front * 1.31, { rx: front * 0.15, k: K.metal });
  }
  g(CYL(0.15, 0.15, 0.03, 12), side === 'A' ? 0x2a4f7d : 0x7a2a22, 1.08, 0.2, front * 1.28, { rx: Math.PI / 2 - front * 0.3 });
  // glühende Fensterschlitze
  for (const wx of [0.4, 1.0]) {
    for (const sz of [-1, 1]) {
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.06), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
      slit.position.set(x + wx, y + 0.62, z + sz * 0.682);
      slit.rotation.y = sz > 0 ? 0 : Math.PI;
      scene.add(slit);
    }
  }
  // Laternen am Vordach
  for (const dx of [-0.42, 0.42]) {
    const lg = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture(), color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    lg.position.set(x - 0.7 + dx, y + 0.85, z + front * 1.2);
    lg.scale.setScalar(0.35);
    scene.add(lg);
    g(BOX(0.08, 0.1, 0.08), 0x2a2826, -0.7 + dx, 0.85, front * 1.2, { k: K.metal });
  }
  // Türlicht
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.6), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
  door.position.set(x - 0.7, y + 0.42, z + front * 0.695);
  door.rotation.y = front > 0 ? 0 : Math.PI;
  scene.add(door);
  const hearth = new THREE.PointLight(0xff9a48, 4, 4.5, 1.5);
  hearth.position.set(x - 0.7, y + 0.6, z + front * 1.3);
  scene.add(hearth);
  anim.push((t) => {
    hearth.intensity = 3.6 + Math.sin(t * 7 + front) * 0.5;
  });
  // Fackeln an der Tür, Feuerschale, Rauch, Banner
  for (const dx of [-0.6, 0.6]) {
    g(CYL(0.03, 0.035, 0.9), DARK_WOOD, -0.7 + dx, 0.45, front * 1.3);
    addFire(scene, new THREE.Vector3(x - 0.7 + dx, y + 1.0, z + front * 1.3), 0xffa050, 0.32, anim, false);
  }
  g(CYL(0.06, 0.1, 0.5, 6), 0x2a2826, 1.85, 0.25, front * 1.1);
  g(CYL(0.24, 0.14, 0.14, 8), 0x2a2826, 1.85, 0.55, front * 1.1);
  addFire(scene, new THREE.Vector3(x + 1.85, y + 0.85, z + front * 1.1), FIRE[side], 0.8, anim);
  smoke(scene, new THREE.Vector3(x + 0.5, y + 1.8, z), anim);
  g(CYL(0.03, 0.035, 2.0), DARK_WOOD, -1.85, 1.0, front * 1.05);
  banner(scene, anim, new THREE.Vector3(x - 1.85, y + 1.6, z + front * 1.05), side);
}

function banner(scene: THREE.Scene, anim: Anim, top: THREE.Vector3, side: Side) {
  const geo = new THREE.PlaneGeometry(0.42, 0.62, 8, 4);
  const base = Float32Array.from((geo.attributes.position as THREE.BufferAttribute).array);
  const mat = new THREE.MeshStandardMaterial({
    side: THREE.DoubleSide,
    roughness: 0.9,
    map: canvasTex(64, 96, (c) => {
      c.fillStyle = side === 'A' ? '#1f3f66' : '#6a1c16';
      c.fillRect(0, 0, 64, 96);
      c.fillStyle = '#c9a85c';
      c.font = 'bold 52px serif';
      c.textAlign = 'center';
      c.fillText(side === 'A' ? 'ᛏ' : 'ᚦ', 32, 62);
      c.fillRect(0, 0, 64, 6);
    }),
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(top).add(new THREE.Vector3(0.23, -0.3, 0));
  m.castShadow = true;
  scene.add(m);
  anim.push((t) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const bx = base[i * 3] + 0.21;
      p.setZ(i, Math.sin(t * 2.4 + bx * 9) * 0.06 * bx * 3);
    }
    p.needsUpdate = true;
  });
}

function watchtower(kit: Kit, scene: THREE.Scene, anim: Anim, x: number, y: number, z: number, rot: number) {
  const g = kit.at(x, y, z, rot);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g(CYL(0.04, 0.05, 1.75, 6), DARK_WOOD, sx * 0.24, 0.87, sz * 0.24);
  for (const sz of [-1, 1]) g(BOX(0.04, 0.04, 0.68), WOOD[0], sz * 0.24, 0.7, 0, { rx: 0.65 });
  g(BOX(0.66, 0.06, 0.66), WOOD[1], 0, 1.42, 0);
  for (let i = 0; i < 4; i++) g(BOX(0.66, 0.05, 0.03), WOOD[2], Math.sin((i * Math.PI) / 2) * 0.32, 1.62, Math.cos((i * Math.PI) / 2) * 0.32, { ry: (i * Math.PI) / 2 });
  g(CONE(0.55, 0.5, 4), 0x4b3b2c, 0, 2.05, 0, { ry: Math.PI / 4 });
  g(BOX(0.04, 1.45, 0.04), WOOD[0], 0.12, 0.72, 0.34, { rx: 0.12 });
  g(BOX(0.04, 1.45, 0.04), WOOD[0], -0.12, 0.72, 0.34, { rx: 0.12 });
  for (let i = 0; i < 6; i++) g(BOX(0.26, 0.03, 0.03), WOOD[1], 0, 0.2 + i * 0.22, 0.34 - i * 0.026);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  addFire(scene, new THREE.Vector3(x, y + 1.62, z), 0xffb060, 0.3, anim, false);
  void c;
  void s;
}

function runestone(kit: Kit, scene: THREE.Scene, anim: Anim, L: Layout, x: number, y: number, z: number, out: number) {
  const rand = rng(Math.round(x * 13 + z * 7));
  // Steinplatten auf der Kuppe
  for (let i = 0; i < 16; i++) {
    const a = rand() * Math.PI * 2;
    const r = 0.25 + rand() * 0.5;
    const px = x + Math.cos(a) * r;
    const pz = z + Math.sin(a) * r;
    kit.add(CYL(0.11 + rand() * 0.06, 0.12 + rand() * 0.06, 0.035, 5 + Math.floor(rand() * 2)), 0x55595c, px, y + 0.012, pz, { ry: rand() * 3, k: K.stone });
  }
  // Kreis aus stehenden Steinen (frei, wo Wege hinaufführen)
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + 0.2;
    const px = x + Math.cos(a) * 0.86;
    const pz = z + Math.sin(a) * 0.86;
    if (L.roadDist(px, pz) < 0.42) continue;
    const h = 0.22 + rand() * 0.22;
    kit.add(CYL(0.06, 0.085, h, 5), 0x5d6266, px, y + h / 2 - 0.02, pz, { ry: a, rz: (rand() - 0.5) * 0.18, s: [1, 1, 0.6], k: K.stone });
    kit.add(CONE(0.06, 0.08, 5), 0x5d6266, px, y + h + 0.015, pz, { ry: a, s: [1, 1, 0.6], k: K.stone });
  }
  // Opferschalen mit Kerzen
  for (const [dx, dz] of [[-out * 0.45, -0.5], [out * 0.15, -0.62]]) {
    const px = x + dx;
    const pz = z + dz;
    kit.add(CYL(0.07, 0.04, 0.05, 8), 0x2a2826, px, y + 0.04, pz, { k: K.metal });
    kit.add(CYL(0.015, 0.015, 0.08, 5), 0xe8e0c8, px + 0.03, y + 0.1, pz);
    addFire(scene, new THREE.Vector3(px + 0.03, y + 0.18, pz), 0xffc070, 0.12, anim, false);
  }
  // großer Runenstein, Schauseite zur Kamera, mit eingeritztem Schlangenband
  const sx = x + out * 0.72;
  const sz = z - 0.12;
  const w = 0.62;
  const h = 1.75;
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(w / 2 + 0.02, h * 0.7);
  shape.quadraticCurveTo(w / 2, h, 0.02, h);
  shape.quadraticCurveTo(-w / 2, h * 0.98, -w / 2 - 0.03, h * 0.68);
  shape.closePath();
  const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  // UVs der Schauseite auf die Steinform normieren
  const uv = slabGeo.attributes.uv as THREE.BufferAttribute;
  const pos = slabGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + w / 2 + 0.05) / (w + 0.1), pos.getY(i) / (h + 0.05));
  const tex = runestoneTextures();
  const slab = new THREE.Mesh(
    slabGeo,
    new THREE.MeshStandardMaterial({ map: tex.color, emissiveMap: tex.glow, emissive: 0x7fe0ff, emissiveIntensity: 1.6, roughness: 0.92, bumpMap: tex.bump, bumpScale: 2.5 }),
  );
  slab.position.set(sx, y - 0.05, sz - 0.1);
  slab.rotation.y = -out * 0.35;
  slab.castShadow = slab.receiveShadow = true;
  scene.add(slab);
  // Fundamentsteine
  for (let i = 0; i < 5; i++) kit.add(ROCK(0.1 + rand() * 0.05), 0x4c5257, sx + (i - 2) * 0.16, y + 0.04, sz + 0.12 + (rand() - 0.5) * 0.08, { rx: rand() * 3, ry: rand() * 3, s: [1, 0.6, 1] });
  // leuchtender Runenring am Boden
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: groundRunes(), color: 0x7fe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.03, z);
  scene.add(ring);
  const light = new THREE.PointLight(0x7fe0ff, 1.8, 3.2, 1.8);
  light.position.set(sx, y + 0.9, sz + 0.55);
  scene.add(light);
  anim.push((t) => {
    const pulse = Math.sin(t * 1.3 + x) * 0.5 + 0.5;
    light.intensity = (1.4 + pulse * 0.7) * INTRO.shrine + INTRO.stones * 0 + Math.max(0, INTRO.stones - 1) * 6;
    (slab.material as THREE.MeshStandardMaterial).emissiveIntensity = (1.1 + pulse * 0.9) * INTRO.stones;
    ring.rotation.z = t * 0.05;
    (ring.material as THREE.MeshBasicMaterial).opacity = (0.35 + pulse * 0.25) * INTRO.shrine;
    ring.scale.setScalar(0.6 + 0.4 * Math.min(1, INTRO.shrine));
  });
}

let rsTex: { color: THREE.Texture; glow: THREE.Texture; bump: THREE.Texture } | null = null;
function runestoneTextures() {
  if (rsTex) return rsTex;
  const W = 256;
  const H = 640;
  // Linienführung: Schlangenband entlang des Steinrands, Runen im Band, Knoten in der Mitte
  const carve = (c: CanvasRenderingContext2D, stroke: string, glowOnly: boolean) => {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const band = (inset: number, width: number) => {
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(inset + 6, H - 40);
      c.lineTo(inset, H * 0.33);
      c.quadraticCurveTo(inset + 4, 40 + inset * 0.4, W / 2, 34 + inset * 0.5);
      c.quadraticCurveTo(W - inset - 4, 40 + inset * 0.4, W - inset, H * 0.33);
      c.lineTo(W - inset - 6, H - 40);
      c.stroke();
    };
    c.strokeStyle = stroke;
    band(30, 4);
    band(62, 4);
    // Schlangenkopf und Schwanz
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(W - 52, H - 40, 18, 11, 0.3, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.moveTo(46, H - 40);
    c.quadraticCurveTo(30, H - 20, 60, H - 14);
    c.stroke();
    // Runen im Band
    c.fillStyle = stroke;
    c.font = 'bold 24px serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const RUNE = 'ᚦᛁᚾᚷᚠᛖᛚᛞᚱᚢᚾᛟᛋᛏᚨᛁᚾᛒᛦᚴ';
    for (let i = 0; i < 9; i++) {
      c.save();
      c.translate(46, H - 70 - i * 48);
      c.rotate(-Math.PI / 2);
      c.fillText(RUNE[i], 0, 0);
      c.restore();
      c.save();
      c.translate(W - 46, H - 70 - i * 48);
      c.rotate(Math.PI / 2);
      c.fillText(RUNE[i + 9], 0, 0);
      c.restore();
    }
    // Knotenmuster in der Mitte (Urnes-artige Schlingen)
    c.lineWidth = glowOnly ? 4 : 5;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      const cy = H * 0.42 + k * 78;
      c.ellipse(W / 2, cy, 46, 32, k % 2 ? 0.6 : -0.6, 0, Math.PI * 2);
      c.stroke();
    }
    c.beginPath();
    c.moveTo(W / 2, H * 0.24);
    c.lineTo(W / 2, H - 70);
    c.stroke();
  };
  const color = canvasTex(W, H, (c) => {
    const img = c.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = 92 + (Math.sin(x * 0.07 + y * 0.03) + Math.sin(y * 0.11) * 0.6) * 9 + Math.random() * 26;
        const o = (y * W + x) * 4;
        img.data[o] = v * 0.92;
        img.data[o + 1] = v * 0.97;
        img.data[o + 2] = v;
        img.data[o + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    // Flechten
    for (let i = 0; i < 40; i++) {
      c.fillStyle = `rgba(${120 + Math.random() * 40},${130 + Math.random() * 30},${70},${0.25 + Math.random() * 0.3})`;
      c.beginPath();
      c.arc(Math.random() * W, Math.random() * H, 3 + Math.random() * 12, 0, Math.PI * 2);
      c.fill();
    }
    carve(c, 'rgba(25,28,30,0.95)', false);
  });
  const glow = canvasTex(W, H, (c) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    c.shadowColor = '#bff4ff';
    c.shadowBlur = 8;
    carve(c, '#dff8ff', true);
  });
  const bump = canvasTex(W, H, (c) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W, H);
    carve(c, '#000', false);
  });
  bump.colorSpace = THREE.NoColorSpace;
  rsTex = { color, glow, bump };
  return rsTex;
}

let groundTex: THREE.Texture | null = null;
function groundRunes() {
  groundTex ??= canvasTex(256, 256, (c) => {
    c.strokeStyle = '#fff';
    c.fillStyle = '#fff';
    c.shadowColor = '#fff';
    c.shadowBlur = 6;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(128, 128, 118, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(128, 128, 96, 0, Math.PI * 2);
    c.stroke();
    c.font = '18px serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const R = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.save();
      c.translate(128 + Math.cos(a) * 107, 128 + Math.sin(a) * 107);
      c.rotate(a + Math.PI / 2);
      c.fillText(R[i], 0, 0);
      c.restore();
    }
  });
  return groundTex;
}

function bridge(kit: Kit, x: number, y: number, z: number) {
  const rand = rng(Math.round(x * 31));
  for (let i = -6; i <= 6; i++) {
    kit.add(BOX(0.95, 0.05, 0.12), WOOD[(i + 9) % 3], x + (rand() - 0.5) * 0.04, y + 0.02 + (rand() - 0.5) * 0.015, z + i * 0.135, { ry: (rand() - 0.5) * 0.06 });
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-0.85, 0, 0.85]) kit.add(CYL(0.035, 0.04, 0.5), DARK_WOOD, x + sx * 0.5, y + 0.2, z + sz);
    kit.add(BOX(0.04, 0.04, 1.8), WOOD[0], x + sx * 0.5, y + 0.42, z);
  }
  for (const sz of [-0.95, 0.95]) for (const sx of [-0.5, 0.5]) kit.add(BOX(0.1, 0.5, 0.1), DARK_WOOD, x + sx, y - 0.2, z + sz);
}

function fenceAround(kit: Kit, f: Field) {
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  const w = f.w / 2 + 0.08;
  const d = f.d / 2 + 0.08;
  const corners = [[-w, -d], [w, -d], [w, d], [-w, d]];
  for (let k = 0; k < 4; k++) {
    const [ax, az] = corners[k];
    const [bx, bz] = corners[(k + 1) % 4];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(len / 0.3);
    for (let i = 0; i <= n; i++) {
      const lx = ax + ((bx - ax) * i) / n;
      const lz = az + ((bz - az) * i) / n;
      kit.add(BOX(0.04, 0.26, 0.04), DARK_WOOD, f.cx + lx * c + lz * s, 0.13, f.cz - lx * s + lz * c);
    }
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    const ang = Math.atan2(bz - az, bx - ax);
    for (const hy of [0.12, 0.22]) kit.add(BOX(len, 0.025, 0.025), WOOD[1], f.cx + mx * c + mz * s, hy, f.cz - mx * s + mz * c, { ry: -ang + f.rot });
  }
}

function hut(kit: Kit, scene: THREE.Scene, anim: Anim, x: number, y: number, z: number, rot: number) {
  const g = kit.at(x, y, z, rot);
  g(BOX(1.0, 0.1, 0.7), STONE, 0, 0.05, 0);
  for (let r = 0; r < 4; r++) for (const sz of [-1, 1]) g(BOX(0.92, 0.1, 0.06), WOOD[(r + 1) % 3], 0, 0.15 + r * 0.1, sz * 0.3);
  for (const sx of [-1, 1]) g(BOX(0.06, 0.42, 0.6), WOOD[2], sx * 0.46, 0.3, 0);
  const ang = Math.atan2(0.42, 0.42);
  for (const sz of [-1, 1]) {
    g(BOX(1.12, 0.1, 0.62), 0x4d5c33, 0, 0.66, sz * 0.2, { rx: sz * ang });
    g(BOX(1.12, 0.04, 0.6), 0x5d6b3a, 0, 0.7, sz * 0.2, { rx: sz * ang });
  }
  g(BOX(0.22, 0.32, 0.05), 0x2b1d12, 0.15, 0.24, -0.33);
  g(BOX(0.12, 0.3, 0.12), STONE, -0.3, 0.92, 0.05);
  smoke(scene, new THREE.Vector3(x - 0.3 * Math.cos(rot), y + 1.1, z + 0.3 * Math.sin(rot)), anim, 4);
}

function sheep(kit: Kit, x: number, y: number, z: number, rot: number, wool: number) {
  const g = kit.at(x, y, z, rot);
  g(BOX(0.24, 0.15, 0.14), wool, 0, 0.17, 0);
  g(BOX(0.18, 0.08, 0.15), wool, 0, 0.26, 0);
  g(BOX(0.08, 0.08, 0.08), 0x2a2522, 0.15, 0.24, 0);
  for (const sx of [-0.08, 0.08]) for (const sz of [-0.05, 0.05]) g(BOX(0.03, 0.1, 0.03), 0x2a2522, sx, 0.05, sz);
}

function stand(kit: Kit, x: number, y: number, z: number, h: number, rot: number) {
  kit.add(BOX(0.12, h, 0.08), 0x5d6266, x, y + h / 2 - 0.03, z, { ry: rot, rz: (rot % 0.3) - 0.1 });
}

/* ---------- Aufbau ---------- */

export function buildProps(scene: THREE.Scene, L: Layout, anim: Anim) {
  const kit = new Kit();
  const keep = L.keepOut;
  const rand = rng(77);
  const H = (x: number, z: number) => L.height(x, z);

  for (const q of L.places) {
    const { p, w, y } = q;
    const sx = Math.sign(w.x) || 1;
    const sz = Math.sign(w.y) || 1;
    if (p.kind === 'hq') {
      longhouse(kit, scene, anim, p.side!, w.x, y, w.y);
      keep.push({ x: w.x, z: w.y, r: 2.4 });
      continue;
    }
    if (p.kind === 'entry' && p.side) {
      const bx = w.x + 0.62;
      const bz = w.y - 0.3 * (p.side === 'A' ? 1 : -1);
      kit.add(CYL(0.05, 0.09, 0.5, 5), 0x2a2826, bx, y + 0.25, bz);
      kit.add(CYL(0.2, 0.11, 0.13, 8), 0x2a2826, bx, y + 0.55, bz);
      addFire(scene, new THREE.Vector3(bx, y + 0.78, bz), FIRE[p.side], 0.75, anim);
      for (const dx of [-0.66, 0.66]) {
        kit.add(CYL(0.05, 0.06, 0.55, 6), 0x4a3726, w.x + dx, y + 0.27, w.y + 0.45 * (p.side === 'A' ? 1 : -1));
        kit.add(CONE(0.06, 0.14, 6), 0x4a3726, w.x + dx, y + 0.6, w.y + 0.45 * (p.side === 'A' ? 1 : -1));
      }
      keep.push({ x: bx, z: bz, r: 0.35 });
    }
    if (p.rune) {
      runestone(kit, scene, anim, L, w.x, y, w.y, sx);
      keep.push({ x: w.x, z: w.y, r: 1.0 });
    }
    if (p.level === 'hoehe' && !p.rune) {
      watchtower(kit, scene, anim, w.x + sx * 0.92, y, w.y + 0.05, 0);
      keep.push({ x: w.x + sx * 0.92, z: w.y, r: 0.55 });
    }
    if (p.level === 'tal') {
      // Felsinseln im Fluss mit Steinkranz
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + rand() * 0.3;
        const r = 0.78 + rand() * 0.15;
        const px = w.x + Math.cos(a) * r;
        const pz = w.y + Math.sin(a) * r;
        if (L.roadDist(px, pz) < 0.32) continue;
        kit.add(ROCK(0.09 + rand() * 0.08), 0x4b5156, px, Math.max(RIVER_Y + 0.02, H(px, pz)) + 0.02, pz, { rx: rand() * 3, ry: rand() * 3 });
      }
    }
    const b = biomeOf(p);
    if (b === 'bruecke') {
      bridge(kit, w.x, y, w.y);
      for (const dz of [-0.95, 0.95]) {
        const lx = w.x + 0.52;
        const lz = w.y + dz;
        kit.add(CYL(0.025, 0.03, 0.75, 5), DARK_WOOD, lx, y + 0.37, lz);
        kit.add(BOX(0.12, 0.14, 0.12), 0x2a2826, lx, y + 0.8, lz);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture(), color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
        glow.position.set(lx, y + 0.8, lz);
        glow.scale.setScalar(0.45);
        scene.add(glow);
      }
      for (let i = 0; i < 6; i++) {
        const px = w.x + sx * (0.7 + rand() * 2.5);
        const pz = w.y + (rand() - 0.5) * 0.5;
        kit.add(ROCK(0.07 + rand() * 0.06), 0x464c51, px, H(px, pz) + 0.02, pz, { rx: rand() * 3, ry: rand() * 3 });
      }
    }
    if (b === 'hof') {
      const hx = w.x + sx * 1.45;
      const hz = w.y - sz * 1.1;
      hut(kit, scene, anim, hx, H(hx, hz), hz, sx > 0 ? -0.3 : Math.PI + 0.3);
      keep.push({ x: hx, z: hz, r: 0.75 });
      for (const f of L.fields.filter((ff) => Math.hypot(ff.cx - w.x, ff.cz - w.y) < 2.2)) {
        fenceAround(kit, f);
        keep.push({ x: f.cx, z: f.cz, r: Math.max(f.w, f.d) / 2 + 0.1 });
      }
      for (let i = 0; i < 3; i++) {
        const px = w.x + sx * (0.9 + i * 0.22);
        const pz = w.y - sz * 0.45;
        kit.add(CYL(0.12, 0.12, 0.2, 10), 0x9a8a4a, px, H(px, pz) + 0.12, pz, { rz: Math.PI / 2, ry: 0.3 * i });
      }
      // Karren
      const cx = w.x + sx * 1.05;
      const cz = w.y - sz * 0.0 + 0.1;
      if (L.roadDist(cx, cz) > 0.4) {
        const g = kit.at(cx, H(cx, cz), cz, 0.6 * sx);
        g(BOX(0.5, 0.06, 0.3), WOOD[0], 0, 0.2, 0);
        for (const sz2 of [-1, 1]) g(BOX(0.5, 0.12, 0.03), WOOD[1], 0, 0.28, sz2 * 0.15);
        for (const sz2 of [-1, 1]) g(CYL(0.11, 0.11, 0.04, 10), DARK_WOOD, 0.08, 0.11, sz2 * 0.18, { rx: Math.PI / 2 });
        g(BOX(0.5, 0.03, 0.03), WOOD[2], -0.45, 0.2, 0, { rz: -0.25 });
        g(CYL(0.09, 0.09, 0.14, 8), 0x9a8a4a, -0.05, 0.3, 0, { rz: Math.PI / 2 });
        keep.push({ x: cx, z: cz, r: 0.4 });
      }
      // Trockengestell mit Fisch
      const rx = w.x + sx * 0.2;
      const rz = w.y + sz * 0.95;
      if (L.roadDist(rx, rz) > 0.4) {
        const g = kit.at(rx, H(rx, rz), rz, 0);
        for (const dx of [-0.25, 0.25]) g(BOX(0.03, 0.5, 0.03), DARK_WOOD, dx, 0.25, 0);
        g(BOX(0.56, 0.025, 0.025), WOOD[1], 0, 0.48, 0);
        for (let i = 0; i < 5; i++) g(BOX(0.025, 0.14, 0.05), 0x8a8f94, -0.2 + i * 0.1, 0.38, 0);
        keep.push({ x: rx, z: rz, r: 0.35 });
      }
      // Brunnen
      const wx = w.x + sx * 0.25;
      const wz = w.y - sz * 1.05;
      if (L.roadDist(wx, wz) > 0.35) {
        kit.add(CYL(0.16, 0.18, 0.2, 10), STONE, wx, H(wx, wz) + 0.1, wz);
        for (const d of [-0.14, 0.14]) kit.add(BOX(0.03, 0.4, 0.03), DARK_WOOD, wx + d, H(wx, wz) + 0.3, wz);
        kit.add(BOX(0.38, 0.03, 0.22), 0x4b3b2c, wx, H(wx, wz) + 0.52, wz);
        keep.push({ x: wx, z: wz, r: 0.28 });
      }
    }
    if (b === 'weide') {
      const ex = w.x + sx * 1.35;
      const ez = w.y + sz * 0.7;
      const er = 0.85;
      for (let a = 0; a < 360; a += 22) {
        const r = (a * Math.PI) / 180;
        const px = ex + Math.cos(r) * er;
        const pz = ez + Math.sin(r) * er * 0.8;
        kit.add(BOX(0.04, 0.28, 0.04), DARK_WOOD, px, H(px, pz) + 0.13, pz);
        const r2 = ((a + 22) * Math.PI) / 180;
        const qx = ex + Math.cos(r2) * er;
        const qz = ez + Math.sin(r2) * er * 0.8;
        const len = Math.hypot(qx - px, qz - pz);
        const ang = Math.atan2(qz - pz, qx - px);
        if (a !== 180) for (const hy of [0.12, 0.22]) kit.add(BOX(len, 0.025, 0.025), WOOD[1], (px + qx) / 2, H(px, pz) + hy, (pz + qz) / 2, { ry: -ang });
      }
      keep.push({ x: ex, z: ez, r: er + 0.1 });
      for (let i = 0; i < 7; i++) {
        const inside = i < 5;
        const a = rand() * Math.PI * 2;
        const r = inside ? rand() * 0.55 : 1.2 + rand() * 0.6;
        const px = (inside ? ex : w.x) + Math.cos(a) * r;
        const pz = (inside ? ez : w.y) + Math.sin(a) * r * 0.8;
        if (!inside && L.roadDist(px, pz) < 0.35) continue;
        sheep(kit, px, H(px, pz), pz, rand() * 6, rand() < 0.2 ? 0x3a3530 : 0xd8d2c4);
      }
      kit.add(BOX(0.5, 0.25, 0.25), 0x9a8a4a, ex - sx * 0.3, H(ex, ez) + 0.13, ez - sz * 0.35);
    }
    if (b === 'moor') {
      const pools = new THREE.MeshStandardMaterial({ color: 0x0f1a16, roughness: 0.08, metalness: 0.6 });
      for (let i = 0; i < 6; i++) {
        const a = rand() * Math.PI * 2;
        const r = 0.85 + rand() * 0.9;
        const px = w.x + Math.cos(a) * r;
        const pz = w.y + Math.sin(a) * r;
        if (L.roadDist(px, pz) < 0.42) continue;
        const pool = new THREE.Mesh(new THREE.CircleGeometry(0.18 + rand() * 0.22, 12), pools);
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(px, H(px, pz) + 0.025, pz);
        pool.scale.set(1, 0.7 + rand() * 0.6, 1);
        pool.receiveShadow = true;
        scene.add(pool);
      }
      for (let i = 0; i < 2; i++) {
        const px = w.x + sx * (1.0 + i * 0.5);
        const pz = w.y + (i ? 0.55 : -0.6);
        if (L.roadDist(px, pz) < 0.4) continue;
        kit.add(CYL(0.025, 0.035, 0.75, 5), 0x3a332c, px, H(px, pz) + 0.37, pz, { rz: (i - 0.5) * 0.15 });
        kit.add(new THREE.SphereGeometry(0.06, 6, 5), 0xd8d0bc, px, H(px, pz) + 0.78, pz);
        kit.add(BOX(0.22, 0.02, 0.02), 0x3a332c, px, H(px, pz) + 0.62, pz, { ry: 0.4 });
      }
      const wisp = new THREE.PointLight(0x7dffb0, 0.9, 2.4);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture(), color: 0x9dffc8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      glow.scale.setScalar(0.18);
      scene.add(wisp, glow);
      const ox = w.x + sx * 0.9;
      anim.push((t) => {
        const px = ox + Math.sin(t * 0.6 + w.y) * 0.5;
        const pz = w.y + Math.cos(t * 0.45) * 0.6;
        const py = y + 0.45 + Math.sin(t * 1.7 + w.y) * 0.15;
        wisp.position.set(px, py, pz);
        glow.position.set(px, py, pz);
        wisp.intensity = 0.7 + Math.sin(t * 2.3) * 0.3;
      });
      for (let i = 0; i < 3; i++) {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture(), color: 0x7d9488, transparent: true, depthWrite: false, opacity: 0.25 }));
        m.position.set(w.x + sx * (0.6 + i * 0.5), y + 0.25, w.y + (i - 1) * 0.6);
        m.scale.set(1.8, 0.6, 1);
        scene.add(m);
      }
    }
    if (b === 'wald') {
      for (let i = 0; i < 4; i++) {
        const a = rand() * Math.PI * 2;
        const r = 1.0 + rand() * 0.8;
        const px = w.x + Math.cos(a) * r;
        const pz = w.y + Math.sin(a) * r;
        if (L.roadDist(px, pz) < 0.5) continue;
        if (i < 2) kit.add(CYL(0.07, 0.085, 0.9, 7), 0x4a3726, px, H(px, pz) + 0.07, pz, { rz: Math.PI / 2, ry: rand() * 3 });
        else kit.add(CYL(0.09, 0.11, 0.14, 8), 0x5a4128, px, H(px, pz) + 0.07, pz);
        keep.push({ x: px, z: pz, r: 0.35 });
      }
    }
    if (b === 'hain') {
      // Steinkreis und Lichtstrahl in der Lichtung
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const px = w.x + Math.cos(a) * 1.2;
        const pz = w.y + Math.sin(a) * 1.2;
        if (L.roadDist(px, pz) < 0.38) continue;
        stand(kit, px, H(px, pz), pz, 0.26 + rand() * 0.18, a);
      }
      shaft(scene, anim, w.x, y, w.y);
      fireflies(scene, anim, w.x, y, w.y);
    }
  }
  // Steinmännchen an den Wegen
  for (let i = 0; i < 26; i++) {
    const x = (rand() * 2 - 1) * 7.2;
    const z = (rand() * 2 - 1) * 8.8;
    const d = L.roadDist(x, z);
    if (d < 0.32 || d > 0.5) continue;
    if (L.places.some((q) => Math.hypot(q.w.x - x, q.w.y - z) < 1.0)) continue;
    const y0 = H(x, z);
    if (y0 < -0.3) continue;
    let yy = y0;
    for (let k = 0; k < 3 + Math.floor(rand() * 2); k++) {
      const sz = 0.07 - k * 0.012;
      kit.add(ROCK(sz), 0x6a6f72, x + (rand() - 0.5) * 0.02, yy + sz * 0.8, z, { ry: rand() * 3, s: [1, 0.6, 1] });
      yy += sz * 1.2;
    }
    keep.push({ x, z, r: 0.15 });
  }
  ravens(scene, anim);
  // Wasserfall am Kopf des Grabens (Quelle des Flusses)
  waterfall(scene, anim, valleyX(-7.15), -7.15);
  scene.add(kit.mesh());
}

function shaft(scene: THREE.Scene, anim: Anim, x: number, y: number, z: number) {
  const tex = canvasTex(8, 128, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(190,215,255,0)');
    g.addColorStop(0.6, 'rgba(190,215,255,0.5)');
    g.addColorStop(1, 'rgba(190,215,255,0.9)');
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 128);
  });
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35, 0.8, 4, 24, 1, true),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0.05, fog: false }),
  );
  m.position.set(x - 0.25, y + 2.0, z - 0.1);
  m.rotation.z = 0.12;
  scene.add(m);
  anim.push((t) => {
    (m.material as THREE.MeshBasicMaterial).opacity = 0.045 + Math.sin(t * 0.5) * 0.015;
  });
}

function fireflies(scene: THREE.Scene, anim: Anim, x: number, y: number, z: number) {
  const n = 40;
  const rand = rng(Math.round(x * 100));
  const base = Array.from({ length: n }, () => [x + (rand() - 0.5) * 2.6, y + 0.15 + rand() * 0.8, z + (rand() - 0.5) * 2.6, rand() * 6]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.07, map: mistTexture(), color: 0xd8ff8a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(pts);
  anim.push((t) => {
    const p = geo.attributes.position as THREE.BufferAttribute;
    base.forEach(([bx, by, bz, ph], i) => p.setXYZ(i, bx + Math.sin(t * 0.7 + ph) * 0.2, by + Math.sin(t * 1.3 + ph * 2) * 0.12, bz + Math.cos(t * 0.6 + ph) * 0.2));
    p.needsUpdate = true;
    (pts.material as THREE.PointsMaterial).opacity = 0.6 + Math.sin(t * 3) * 0.3;
  });
}

function waterfall(scene: THREE.Scene, anim: Anim, x: number, z: number) {
  const tex = canvasTex(64, 128, (c) => {
    for (let i = 0; i < 64; i++) {
      c.fillStyle = `rgba(210,235,255,${0.25 + Math.random() * 0.5})`;
      c.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 2, 20 + Math.random() * 50);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const fall = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 1.4),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xbfe6ff, opacity: 0.85 }),
  );
  fall.position.set(x, RIVER_Y + 0.65, z + 0.05);
  scene.add(fall);
  const foam: THREE.Sprite[] = [];
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mistTexture(), color: 0xcfe4f2, transparent: true, depthWrite: false, opacity: 0.4 }));
    s.position.set(x + (i - 2) * 0.2, RIVER_Y + 0.15, z + 0.3);
    s.scale.setScalar(0.6);
    scene.add(s);
    foam.push(s);
  }
  anim.push((t) => {
    tex.offset.y = t * 1.2;
    foam.forEach((s, i) => s.scale.setScalar(0.55 + Math.sin(t * 3 + i) * 0.12));
  });
}

function ravens(scene: THREE.Scene, anim: Anim) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.6, side: THREE.DoubleSide, flatShading: true });
  const birds = Array.from({ length: 4 }, (_, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 4), mat);
    body.rotation.x = Math.PI / 2;
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.09), mat);
    wl.position.x = -0.13;
    const wr = wl.clone();
    wr.position.x = 0.13;
    const pl = new THREE.Group();
    pl.add(wl);
    const pr = new THREE.Group();
    pr.add(wr);
    g.add(body, pl, pr);
    scene.add(g);
    return { g, pl, pr, ph: i * 1.7, r: 2.2 + i * 0.6, h: 3.2 + i * 0.4 };
  });
  anim.push((t) => {
    for (const b of birds) {
      const a = t * 0.25 + b.ph;
      b.g.position.set(Math.cos(a) * b.r, b.h + Math.sin(t * 0.6 + b.ph) * 0.3, Math.sin(a) * b.r * 1.4 - 1);
      b.g.rotation.y = -a;
      const f = Math.sin(t * 7 + b.ph) * 0.6;
      b.pl.rotation.z = f;
      b.pr.rotation.z = -f;
    }
  });
}
