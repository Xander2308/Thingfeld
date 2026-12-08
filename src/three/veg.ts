import * as THREE from 'three';
import { fbm, rng } from './noise';
import { type Biome, inField, type Layout, SEA_Y } from './world';

/** Vegetation je Biom, instanziert: Tannen, Birken, tote Bäume, Felsen, Gras, Schilf, Blumen, Pilze. */

function merge(geos: THREE.BufferGeometry[], colors: number[]): THREE.BufferGeometry {
  const parts = geos.map((g, i) => {
    const ng = g.index ? g.toNonIndexed() : g;
    ng.deleteAttribute('uv');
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

const pineGeo = () =>
  merge(
    [
      new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5).translate(0, 0.25, 0),
      new THREE.ConeGeometry(0.4, 0.85, 8).translate(0, 0.7, 0),
      new THREE.ConeGeometry(0.33, 0.75, 8).translate(0, 1.08, 0),
      new THREE.ConeGeometry(0.24, 0.62, 8).translate(0, 1.44, 0),
      new THREE.ConeGeometry(0.13, 0.45, 7).translate(0, 1.76, 0),
    ],
    [0x2b2018, 0x1b2c22, 0x1e3126, 0x21352a, 0x26392c],
  );
const pineFarGeo = () =>
  merge([new THREE.CylinderGeometry(0.06, 0.08, 0.4, 4).translate(0, 0.2, 0), new THREE.ConeGeometry(0.42, 1.5, 6).translate(0, 1.05, 0)], [0x2b2018, 0x1c2c22]);
const birchGeo = () =>
  merge(
    [
      new THREE.CylinderGeometry(0.035, 0.05, 1.1, 6).translate(0, 0.55, 0),
      new THREE.IcosahedronGeometry(0.34, 0).scale(1, 1.3, 1).translate(0, 1.25, 0),
      new THREE.IcosahedronGeometry(0.24, 0).translate(0.16, 1.0, 0.08),
    ],
    [0xd9d4c8, 0x6f7232, 0x7e7634],
  );
const deadGeo = () =>
  merge(
    [
      new THREE.CylinderGeometry(0.03, 0.08, 1.3, 5).translate(0, 0.65, 0),
      new THREE.CylinderGeometry(0.015, 0.035, 0.6, 4).rotateZ(-0.9).translate(0.2, 0.9, 0),
      new THREE.CylinderGeometry(0.015, 0.035, 0.5, 4).rotateZ(0.8).translate(-0.16, 1.05, 0),
    ],
    [0x3d362f, 0x3d362f, 0x3d362f],
  );
const tuftGeo = () =>
  merge(
    [
      new THREE.ConeGeometry(0.045, 0.3, 3).translate(0.04, 0.15, 0),
      new THREE.ConeGeometry(0.045, 0.24, 3).translate(-0.05, 0.12, 0.03),
      new THREE.ConeGeometry(0.04, 0.27, 3).translate(0, 0.13, -0.05),
      new THREE.ConeGeometry(0.035, 0.2, 3).translate(0.02, 0.1, 0.06),
    ],
    [0xffffff, 0xf0f0f0, 0xe6e6e6, 0xffffff],
  );
const reedGeo = () =>
  merge(
    [
      new THREE.CylinderGeometry(0.008, 0.012, 0.55, 3).translate(0, 0.27, 0),
      new THREE.CylinderGeometry(0.008, 0.012, 0.45, 3).rotateZ(0.12).translate(0.04, 0.22, 0.02),
      new THREE.CylinderGeometry(0.02, 0.02, 0.1, 5).translate(0, 0.56, 0),
    ],
    [0x6b6a3e, 0x5e6038, 0x4a3324],
  );
const flowerGeo = () => merge([new THREE.CylinderGeometry(0.005, 0.005, 0.12, 3).translate(0, 0.06, 0), new THREE.IcosahedronGeometry(0.025, 0).translate(0, 0.13, 0)], [0x4a5a30, 0xffffff]);
const mushroomGeo = () => merge([new THREE.CylinderGeometry(0.012, 0.016, 0.06, 5).translate(0, 0.03, 0), new THREE.SphereGeometry(0.035, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.06, 0)], [0xe8e0d0, 0xb8261c]);

const TUFT: Partial<Record<Biome | 'out' | 'plain', number[]>> = {
  plain: [0x4f6136, 0x5a6b3a, 0x46582f],
  weide: [0x7d8a45, 0x8e9150, 0x6f7d3e],
  moor: [0x4d5232, 0x5b5a36, 0x3f4429],
  hain: [0x5c7a3a, 0x6a8a40, 0x50703a],
  hof: [0x6b7a40, 0x7b8446],
  out: [0x3f4c2e, 0x46532f],
};
const FLOWER = [0xe9e2c4, 0xe3c34a, 0xb68ad8, 0xd9d9e8];

export function buildVegetation(scene: THREE.Scene, L: Layout) {
  const rand = rng(5);
  const slope = (x: number, z: number) => Math.abs(L.height(x + 0.12, z) - L.height(x - 0.12, z)) + Math.abs(L.height(x, z + 0.12) - L.height(x, z - 0.12));
  const blocked = (x: number, z: number, roadMin: number, placeMin: number) => {
    for (const q of L.places) {
      const d = Math.hypot(q.w.x - x, q.w.y - z);
      if (d < (q.p.kind === 'hq' ? 2.0 : placeMin)) return true;
    }
    if (L.roadDist(x, z) < roadMin) return true;
    for (const k of L.keepOut) if (Math.hypot(k.x - x, k.z - z) < k.r) return true;
    for (const f of L.fields) if (inField({ ...f, w: f.w + 0.2, d: f.d + 0.2 }, x, z)[0]) return true;
    return false;
  };
  const nearPlaceDist = (x: number, z: number, b: Biome) => {
    let d = Infinity;
    for (const q of L.places) if (q.p.id.startsWith(b)) d = Math.min(d, Math.hypot(q.w.x - x, q.w.y - z));
    return d;
  };

  type Inst = { m: THREE.Matrix4; c?: THREE.Color };
  const sets: Record<string, Inst[]> = { pine: [], pineFar: [], birch: [], dead: [], rock: [], tuft: [], reed: [], flower: [], mushroom: [] };
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const put = (k: string, x: number, y: number, z: number, s: number | THREE.Vector3, rx = 0, ry = rand() * 6, rz = 0, color?: number) => {
    e.set(rx, ry, rz);
    const sc = typeof s === 'number' ? new THREE.Vector3(s, s, s) : s;
    sets[k].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e).clone(), sc), c: color !== undefined ? new THREE.Color(color).offsetHSL(0, 0, (rand() - 0.5) * 0.06) : undefined });
  };
  const pick = (arr: number[]) => arr[Math.floor(rand() * arr.length)];
  // Bäume halten Abstand zu Orten, damit Medaillons frei bleiben
  const nearestPlace = (x: number, z: number) => Math.min(...L.places.map((q) => Math.hypot(q.w.x - x, q.w.y - z)));
  const tree = (k: string, x: number, y: number, z: number, s: number | THREE.Vector3) => {
    if (Math.abs(x) < 7.8 && Math.abs(z) < 9.4 && nearestPlace(x, z) < 1.25) return;
    put(k, x, y, z, s);
  };

  // Innenbereich: dicht und biomabhängig
  for (let i = 0; i < 16000; i++) {
    const x = (rand() * 2 - 1) * 14.6;
    const z = (rand() * 2 - 1) * 15.4;
    const y = L.height(x, z);
    if (y < SEA_Y + 0.8) continue;
    const sl = slope(x, z);
    const inPlay = Math.abs(x) < 7.8 && Math.abs(z) < 9.4;
    const b = inPlay ? L.biomeAt(x, z) : 'none';
    const r = rand();
    const s = 0.65 + rand() * 0.7;
    if (sl > 0.45) {
      if (r < 0.06 && !blocked(x, z, 0.35, 0.8)) put('rock', x, y, z, new THREE.Vector3(s, s * 0.7, s), rand() * 3, rand() * 3, rand() * 3);
      continue;
    }
    if (y < -0.3) {
      if (r < 0.03 && y > -0.95 && !blocked(x, z, 0.3, 0.75)) put('reed', x, y, z, s);
      continue;
    }
    const onPlateau = y > 0.95 && inPlay;
    if (blocked(x, z, 0.38, 0.82)) {
      // dicht am Weg: nur niedriges Gras am Rand
      if (r < 0.15 && L.roadDist(x, z) > 0.26 && !blocked(x, z, 0.26, 0.6)) put('tuft', x, y, z, s * 0.8, 0, rand() * 6, 0, pick(TUFT.plain!));
      continue;
    }
    if (!inPlay) {
      if (r < 0.5) put('pine', x, y, z, new THREE.Vector3(s, s * (0.9 + rand() * 0.5), s));
      else if (r < 0.55) put('dead', x, y, z, s);
      else if (r < 0.6) put('rock', x, y + 0.04, z, new THREE.Vector3(s, s * 0.6, s), rand() * 3, rand() * 3, rand() * 3);
      else if (r < 0.75) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.out!));
      continue;
    }
    if (onPlateau) {
      if (r < 0.05) put('rock', x, y + 0.03, z, new THREE.Vector3(s * 0.8, s * 0.55, s * 0.8), rand() * 3, rand() * 3, rand() * 3);
      else if (r < 0.08) tree('pine', x, y, z, s * 0.7);
      else if (r < 0.2) put('tuft', x, y, z, s * 0.7, 0, rand() * 6, 0, 0x8a9286);
      continue;
    }
    switch (b) {
      case 'wald': {
        const d = nearPlaceDist(x, z, 'wald');
        if (r < (d < 2.1 ? 0.6 : 0.3)) tree('pine', x, y, z, new THREE.Vector3(s * 1.1, s * (1.0 + rand() * 0.5), s * 1.1));
        else if (r < 0.66) put('mushroom', x, y, z, 0.8 + rand() * 0.8);
        else if (r < 0.75) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.out!));
        break;
      }
      case 'moor':
        if (r < 0.12) tree('dead', x, y, z, s * 0.9);
        else if (r < 0.55) put('reed', x, y, z, s);
        else if (r < 0.75) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.moor!));
        break;
      case 'weide':
        if (r < 0.015) tree('birch', x, y, z, s);
        else if (r < 0.2) put('flower', x, y, z, 0.8 + rand() * 0.6, 0, rand() * 6, 0, pick(FLOWER));
        else if (r < 0.7) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.weide!));
        break;
      case 'hof':
        if (r < 0.02) tree('birch', x, y, z, s);
        else if (r < 0.45) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.hof!));
        break;
      case 'hain': {
        const d = nearPlaceDist(x, z, 'hain');
        if (d > 1.45 && d < 2.1 && r < 0.22) tree('birch', x, y, z, new THREE.Vector3(s, s * (1 + rand() * 0.4), s));
        else if (d < 1.35 && r < 0.3) put('flower', x, y, z, 0.8 + rand() * 0.7, 0, rand() * 6, 0, pick(FLOWER));
        else if (r < 0.7) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.hain!));
        break;
      }
      default: {
        const nearTrench = Math.abs(x - Math.sin(z * 0.55) * 0.45) < 2.3;
        if (r < (nearTrench ? 0.0 : 0.06)) tree('pine', x, y, z, new THREE.Vector3(s * 0.85, s * (0.75 + rand() * 0.35), s * 0.85));
        else if (r < 0.09) tree('birch', x, y, z, s);
        else if (r < 0.11) put('rock', x, y + 0.03, z, new THREE.Vector3(s * 0.7, s * 0.5, s * 0.7), rand() * 3, rand() * 3, rand() * 3);
        else if (r < 0.5) put('tuft', x, y, z, s, 0, rand() * 6, 0, pick(TUFT.plain!));
        else if (r < 0.53 && fbm(x, z) > 0.1) put('flower', x, y, z, 0.8, 0, rand() * 6, 0, pick(FLOWER));
      }
    }
  }

  // Wald bis zum Horizont (oben und unten), einfache Tannen
  for (let i = 0; i < 9000; i++) {
    const x = (rand() * 2 - 1) * 18;
    const top = rand() < 0.72;
    const z = top ? -15 - rand() * 36 : 15 + rand() * 12;
    const y = L.height(x, z);
    if (y < SEA_Y + 1.2 || y > 7.5) continue;
    if (slope(x, z) > 0.9) continue;
    const s = 0.9 + rand() * 0.9;
    put('pineFar', x, y, z, new THREE.Vector3(s, s * (0.9 + rand() * 0.6), s));
  }

  // Wald links und rechts bis an den Bildrand
  for (let i = 0; i < 9000; i++) {
    const side = rand() < 0.5 ? -1 : 1;
    const x = side * (12.5 + rand() * 22);
    const z = (rand() * 2 - 1) * 26;
    const y = L.height(x, z);
    if (y < SEA_Y + 1.2 || y > 9) continue;
    if (slope(x, z) > 0.9) continue;
    const s = 0.9 + rand() * 0.9;
    put(rand() < 0.15 ? 'pine' : 'pineFar', x, y, z, new THREE.Vector3(s, s * (0.9 + rand() * 0.6), s));
  }

  const vc = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 });
  const geos: Record<string, THREE.BufferGeometry> = {
    pine: pineGeo(), pineFar: pineFarGeo(), birch: birchGeo(), dead: deadGeo(), rock: new THREE.DodecahedronGeometry(0.26, 0),
    tuft: tuftGeo(), reed: reedGeo(), flower: flowerGeo(), mushroom: mushroomGeo(),
  };
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x585e63, flatShading: true, roughness: 0.95 });
  for (const [k, list] of Object.entries(sets)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(geos[k], k === 'rock' ? rockMat : vc, list.length);
    list.forEach((it, i) => {
      inst.setMatrixAt(i, it.m);
      if (it.c) inst.setColorAt(i, it.c);
    });
    inst.castShadow = !['tuft', 'flower', 'mushroom', 'reed'].includes(k);
    inst.receiveShadow = true;
    scene.add(inst);
  }
}
