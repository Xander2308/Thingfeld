import * as THREE from 'three';
import { clamp01, inBack, inCubic, inOutCubic, inOutSine, inQuad, outBack, outCubic, outElastic, outExpo, outQuad, seg, wobble } from './ease';
import { effectiveAtk } from '../core/abilities';
import { CARDS } from '../core/cards';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { MatchState, Side, Unit } from '../core/types';
import { rng } from './noise';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { buildProps, INTRO, FIRE } from './props';
import { type CoinFrom, tossCoin } from './coin';
import { buildVegetation } from './veg';
import { type Anim, buildSky, buildTerrain, buildWater, canvasTex, type Layout, makeLayout, placeY, toWorld } from './world';

/**
 * 2,5D-Spielfeld, düster-mythisch: modelliertes Gelände (Low-Poly-Facetten), Mondlicht, Nebel,
 * Feuerschalen in Seitenfarbe, glühende Runensteine. Zeichnet einen Spielzustand mit three.js.
 */

const HALF_W = 11;
const HALF_D = 11.5;
export { toWorld };

export interface BoardFx {
  arrow?: { from: string; to: string };
  pops: { place: string; text: string }[];
  /** Neu erschienene Einheiten (Beschwörung). */
  summons?: { place: string; rarity: string }[];
}

const MOVE_DUR = 0.62;
/** Nur für Tests (?rt): echte Zeit statt begrenzter Schritte. */
const REALTIME = typeof location !== 'undefined' && /[?&]rt\b/.test(location.search);
const MELEE_DUR = 0.82;
const RANGED_DUR = 0.6;
const HIT_DUR = 0.55;
const SPAWN_DUR = 0.72;
const DEATH_DUR = 0.95;
const IMPACT_MELEE = MELEE_DUR * 0.5;
const RANGED_RELEASE = RANGED_DUR * 0.35;
const IMPACT_RANGED = RANGED_RELEASE + 0.42;
const RARITY_GLOW: Record<string, number> = { gewoehnlich: 0xdfe8f0, selten: 0x6fc0ff, episch: 0xb98cff, legendaer: 0xffc65a };
export interface BoardView {
  selected?: string;
  /** Felder für Zug/Einsatz (golden). */
  highlight?: string[];
  /** Angriffsziele (rot). */
  targets?: string[];
  /** vorgemerktes Ziel (pulsiert). */
  pending?: string;
  fx?: BoardFx;
  /** Lebensanzeige der Langhäuser ausblenden (Desktop zeigt sie im HUD). */
  hideHqHp?: boolean;
}

export interface Board3D {
  renderer: THREE.WebGLRenderer;
  update(state: MatchState, opts?: BoardView): void;
  /** Ort unter einem Bildschirmpunkt (für Klicks). */
  pick(clientX: number, clientY: number, prefer?: Set<string>): string | null;
  /** Bildschirmposition eines Orts (für Tests und spätere Tutorials). */
  screenOf(placeId: string, height?: number): { x: number; y: number };
  /** Zur Gesamtansicht zurück. */
  resetView(): void;
  /** Freiräume für Anzeigen über der Karte setzen (px). */
  setInsets(i: { top: number; right: number; bottom: number; left: number }): void;
  /** Cineastischer Auftakt: Münze aus der Ladeanzeige, Aufprall in der Mitte, Licht breitet sich aus. */
  cinematic(o: { blueUp: boolean; from?: CoinFrom; onLanded: () => void; onCoinGone?: () => void; onDone: () => void }): void;
  /** Münzwurf: echte 3D-Münze landet in der Mitte (blau oben = Blau beginnt). */
  coinToss(blueUp: boolean, onLanded: () => void, onGone?: () => void): void;
  isZoomed(): boolean;
  resize(): void;
  dispose(): void;
}

export type Quality = 'low' | 'mid' | 'high';

export function createBoard3D(container: HTMLElement, state: MatchState, opts: { quality?: Quality; still?: boolean; ao?: boolean; introPending?: boolean } = {}): Board3D {
  // Qualität: Desktop maximal, Handy etwas schlanker
  const mobile = window.matchMedia('(pointer: coarse)').matches;
  const quality: Quality = opts.quality ?? (mobile ? 'mid' : 'high');
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(quality === 'high' ? 2 : quality === 'mid' ? 1.75 : 1.25, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.6;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1d2b36, 0.012);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 220);
  const hemi = new THREE.HemisphereLight(0x7f97b8, 0x2a2018, 1.15);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xb4c8ff, 2.6);
  moon.position.set(-7, 13, 7);
  moon.castShadow = true;
  const sm = quality === 'high' ? 4096 : quality === 'mid' ? 2048 : 1024;
  moon.shadow.mapSize.set(sm, sm);
  Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 13, bottom: -13, near: 1, far: 50 });
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.025;
  moon.shadow.radius = 3;
  scene.add(moon);
  const rim = new THREE.DirectionalLight(0x6f8fc9, 0.9);
  rim.position.set(6, 8, -10);
  scene.add(rim);

  const places = new Map(state.map.places.map((p) => [p.id, p]));
  const P = (id: string) => {
    const p = places.get(id)!;
    const w = toWorld(p.x, p.y);
    return new THREE.Vector3(w.x, placeY(p), w.y);
  };

  const anim: Anim = [];
  const layout = makeLayout(state);
  buildSky(scene, anim);
  buildTerrain(scene, layout);
  const { river, waters } = buildWater(scene, layout, anim);
  // Ereignis-Optik: Frost (Wasser friert) und Bergnebel (Plateaus im Nebel)
  const waterBase = waters.map((m) => ({ color: m.color.clone(), emissive: m.emissive.clone(), rough: m.roughness, metal: m.metalness, ns: m.normalScale.clone() }));
  const ice = { color: new THREE.Color(0xbcd6e4), emissive: new THREE.Color(0x0a1820), rough: 0.55, metal: 0.05 };
  const fogGroup = new THREE.Group();
  {
    const tex = mistTextureBoard();
    for (const q of layout.places.filter((x) => x.p.level === 'hoehe')) {
      for (let i = 0; i < 7; i++) {
        const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xc4d0d8, transparent: true, depthWrite: false, opacity: 0 }));
        m.position.set(q.w.x + (Math.random() - 0.5) * 2.4, q.y + 0.4 + Math.random() * 0.9, q.w.y + (Math.random() - 0.5) * 2.0);
        m.scale.set(2.6 + Math.random() * 1.6, 1.6 + Math.random(), 1);
        m.renderOrder = 450;
        m.userData.ph = Math.random() * 6;
        fogGroup.add(m);
      }
    }
    scene.add(fogGroup);
  }
  let frostK = 0;
  let fogK = 0;
  let frostOn = false;
  let fogOn = false;
  buildProps(scene, layout, anim);
  buildVegetation(scene, layout);
  const { pickables, markers } = buildPlaces(scene, state, P);
  const pathLines = buildPathLines(scene, state, layout);
  buildParticles(scene, anim);


  // Einheiten bleiben zwischen Updates bestehen und werden animiert
  interface Piece {
    g: THREE.Group;
    token: THREE.Sprite;
    ring: THREE.Mesh;
    key: string;
    from: THREE.Vector3;
    to: THREE.Vector3;
    t0: number;
    born: number;
    dying: number;
    lunge?: { dir: THREE.Vector3; t0: number; ranged: boolean };
    hit?: number;
    hitDir?: THREE.Vector3;
    moveDir?: THREE.Vector3;
    embers?: boolean;
  }
  const pieces = new Map<string, Piece>();
  const hpSprites: THREE.Sprite[] = [];
  const effects: { obj: THREE.Object3D; t0: number; dur: number; step(k: number): void }[] = [];
  let lastFx: BoardFx | undefined;
  let now = 0;
  let shakeT0 = -9;
  let introT0 = -99;
  let shakeAmp = 0;
  let flooded = false;
  let view: BoardView = {};
  const unitKey = (st: MatchState, u: Unit) => `${u.side}|${u.cardId}|${effectiveAtk(st, u)}|${u.hp}|${u.maxHp}|${u.level}|${st.turn < u.frozenUntilTurn}|${u.keywords.join()}`;

  function makePiece(st: MatchState, u: Unit): Piece {
    const g = new THREE.Group();
    const circle = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.05),
      new THREE.MeshBasicMaterial({ map: circleTexture(), color: FIRE[u.side], transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.02;
    g.add(circle);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.57, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    ring.visible = false;
    g.add(ring);
    const token = new THREE.Sprite(new THREE.SpriteMaterial({ map: unitTexture(st, u), depthTest: false, depthWrite: false, transparent: true }));
    token.scale.set(1.3, 1.52, 1);
    token.center.set(0.5, 0.2);
    token.position.y = 0.15;
    g.add(token);
    const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.1, 10), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    caster.position.y = 0.8;
    caster.castShadow = true;
    g.add(caster);
    const at = P(u.place).add(new THREE.Vector3(0, 0.03, 0));
    g.position.copy(at);
    scene.add(g);
    return { g, token, ring, key: unitKey(st, u), from: at.clone(), to: at.clone(), t0: -1, born: now + 0.22, dying: -1 };
  }

  function popText(place: string, text: string) {
    const heal = text.startsWith('+');
    const tex = canvasTex(256, 128, (c) => {
      c.font = "800 96px 'Grenze', Georgia, serif";
      c.textAlign = 'center';
      c.lineJoin = 'round';
      c.lineWidth = 16;
      c.strokeStyle = '#07090a';
      c.strokeText(text, 128, 98);
      const g = c.createLinearGradient(0, 30, 0, 100);
      if (text === '✝') { g.addColorStop(0, '#fff7e0'); g.addColorStop(1, '#bfb49a'); }
      else if (heal) { g.addColorStop(0, '#d8ffb0'); g.addColorStop(1, '#3fbf4a'); }
      else { g.addColorStop(0, '#ffe08a'); g.addColorStop(0.45, '#ff7a2e'); g.addColorStop(1, '#c0231a'); }
      c.fillStyle = g;
      c.fillText(text, 128, 98);
    });
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    spr.renderOrder = 400;
    const base = P(place).add(new THREE.Vector3(0.25 + (Math.random() - 0.5) * 0.3, 1.5, 0));
    const drift = (Math.random() - 0.5) * 0.5;
    spr.position.copy(base);
    scene.add(spr);
    effects.push({
      obj: spr, t0: now, dur: 1.25,
      step: (k) => {
        // Herausploppen mit Überschwingen, dann langsam steigen und verblassen
        const pop = seg(k, 0, 0.22);
        const sc = k < 0.22 ? outBack(pop, 3.2) * 1.15 : 1.15 - 0.15 * seg(k, 0.22, 0.4);
        const squash = k < 0.3 ? 1 + 0.25 * wobble(seg(k, 0.05, 0.3), 1.5, 3) : 1;
        spr.scale.set(1.25 * sc * squash, 0.62 * sc / squash, 1);
        spr.position.set(base.x + drift * outCubic(k), base.y + outCubic(k) * 0.9, base.z);
        spr.material.opacity = k < 0.72 ? 1 : 1 - inQuad(seg(k, 0.72, 1));
      },
    });
  }

  /** Treffer: Funkenstoß in Schlagrichtung, Schockwellenring, Aufblitzen. */
  function impactBurst(place: string, dir: THREE.Vector3) {
    const base = P(place).add(new THREE.Vector3(0, 0.75, 0));
    flash(place, 0xffb060);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 40), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(P(place)).add(new THREE.Vector3(0, 0.08, 0));
    ring.renderOrder = 345;
    scene.add(ring);
    effects.push({ obj: ring, t0: now, dur: 0.45, step: (k) => {
      ring.scale.setScalar(0.6 + 3.2 * outExpo(k));
      (ring.material as THREE.MeshBasicMaterial).opacity = 1 - outQuad(k);
    } });
    for (let i = 0; i < 18; i++) {
      const spread = new THREE.Vector3((Math.random() - 0.5) * 1.6, Math.random() * 1.2 + 0.2, (Math.random() - 0.5) * 1.6).add(dir.clone().multiplyScalar(1.6)).normalize();
      const speed = 1.6 + Math.random() * 2.2;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: circleTexture(), color: Math.random() < 0.5 ? 0xffd27a : 0xff7a2e, blending: THREE.AdditiveBlending, transparent: true, depthTest: false }));
      spr.renderOrder = 355;
      spr.position.copy(base);
      scene.add(spr);
      const life = 0.35 + Math.random() * 0.3;
      effects.push({ obj: spr, t0: now, dur: life, step: (k) => {
        const e = outCubic(k);
        spr.position.set(base.x + spread.x * speed * e * 0.6, base.y + spread.y * speed * e * 0.6 - 1.2 * k * k, base.z + spread.z * speed * e * 0.6);
        spr.scale.set(0.09 + 0.18 * (1 - k), 0.09 + 0.18 * (1 - k), 1);
        spr.material.opacity = 1 - k;
      } });
    }
  }

  /** Nordischer Grabstein erscheint, steht kurz und wird dann als Pixel vom Wind verweht. */
  function gravestone(at: THREE.Vector3) {
    const W = 64, H = 84;
    const cnv = document.createElement('canvas');
    cnv.width = W; cnv.height = H;
    const c = cnv.getContext('2d')!;
    c.fillStyle = '#07090a';
    c.beginPath(); c.moveTo(8, H - 4); c.lineTo(8, 26); c.quadraticCurveTo(10, 3, 32, 3); c.quadraticCurveTo(54, 3, 56, 26); c.lineTo(56, H - 4); c.closePath(); c.fill();
    const g = c.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#9aa3a6'); g.addColorStop(0.6, '#6c7578'); g.addColorStop(1, '#4b5356');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(11, H - 6); c.lineTo(11, 27); c.quadraticCurveTo(13, 6, 32, 6); c.quadraticCurveTo(51, 6, 53, 27); c.lineTo(53, H - 6); c.closePath(); c.fill();
    c.fillStyle = '#5b7a3a'; c.fillRect(11, H - 14, 42, 8); c.fillRect(13, H - 18, 10, 4); c.fillRect(40, H - 17, 9, 3);
    c.strokeStyle = '#2b3133'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.arc(32, 32, 11, 0, Math.PI * 2); c.moveTo(32, 18); c.lineTo(32, 46); c.moveTo(18, 32); c.lineTo(46, 32); c.stroke();
    c.fillStyle = '#2b3133'; c.font = 'bold 13px serif'; c.textAlign = 'center'; c.fillText('ᚱᛁᛈ', 32, 63);
    const tex = new THREE.CanvasTexture(cnv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    spr.renderOrder = 120;
    spr.center.set(0.5, 0.05);
    const base = at.clone().add(new THREE.Vector3(0, 0.05, 0));
    spr.position.copy(base);
    scene.add(spr);
    const sw = 0.75, sh = sw * (H / W);
    // Pixel für das Verwehen aus dem Bild abtasten
    const data = c.getImageData(0, 0, W, H).data;
    const pts: { x: number; y: number; col: THREE.Color; d: number; j: number }[] = [];
    const step = 3;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
      const i = (y * W + x) * 4;
      if (data[i + 3] < 128) continue;
      pts.push({ x: (x / W - 0.5) * sw, y: (1 - y / H) * sh, col: new THREE.Color(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255).convertSRGBToLinear(), d: x / W, j: Math.random() });
    }
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(pts.length * 3);
    const col = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => { col.set([p.col.r, p.col.g, p.col.b], i * 3); });
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, depthTest: false, sizeAttenuation: true });
    const cloud = new THREE.Points(geo, mat);
    cloud.renderOrder = 121;
    cloud.visible = false;
    scene.add(cloud);
    const STAND = 1.0, BLOW = 2.0;
    effects.push({ obj: spr, t0: now, dur: STAND + 0.35, step: (k) => {
      const tt = k * (STAND + 0.35);
      // aus dem Boden springen mit Überschwingen, dann stehen
      const rise = outBack(clamp01(tt / 0.35), 2.4);
      spr.scale.set(sw * (1 + 0.15 * wobble(clamp01(tt / 0.6), 2, 5)), sh * Math.max(0.01, rise), 1);
      spr.material.opacity = tt > STAND ? 1 - (tt - STAND) / 0.35 : 1;
    } });
    effects.push({ obj: cloud, t0: now + STAND, dur: BLOW, step: (k) => {
      if (k < 0) return;
      cloud.visible = true;
      const a = geo.attributes.position as THREE.BufferAttribute;
      pts.forEach((p, i) => {
        // Wind von links: Pixel lösen sich spaltenweise, treiben nach rechts oben und flattern
        const lk = clamp01((k - p.d * 0.35 - p.j * 0.12) / 0.6);
        const e = inQuad(lk);
        a.setXYZ(i, base.x + p.x + e * (2.6 + p.j * 1.4), base.y + p.y + e * (0.9 + p.j) + Math.sin(lk * 9 + p.j * 6) * 0.08 * lk, base.z + Math.sin(lk * 5 + p.j * 3) * 0.25 * lk);
      });
      a.needsUpdate = true;
      mat.opacity = 1 - inQuad(clamp01((k - 0.45) / 0.55));
    } });
  }

  /** Langhaus getroffen: starkes Beben, rotes Aufblitzen, Holzsplitter und Rauch. */
  function hqHit(place: string, amount: number) {
    const base = P(place);
    shakeT0 = clock.getElapsedTime();
    shakeAmp = Math.min(0.45, 0.18 + amount * 0.006);
    flash(place, 0xff3a20);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.05, 48), new THREE.MeshBasicMaterial({ color: 0xff7040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(base).add(new THREE.Vector3(0, 0.1, 0));
    ring.renderOrder = 345;
    scene.add(ring);
    effects.push({ obj: ring, t0: now, dur: 0.6, step: (k) => { ring.scale.setScalar(0.8 + 3.5 * outExpo(k)); (ring.material as THREE.MeshBasicMaterial).opacity = 1 - outQuad(k); } });
    for (let i = 0; i < 26; i++) {
      const wood = i % 3 !== 0;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: wood ? null : circleTexture(), color: wood ? (i % 2 ? 0x6b4428 : 0x8a5a32) : 0x50484a, transparent: true, depthTest: false }));
      spr.renderOrder = 356;
      const v = new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.6 + Math.random() * 2.2, (Math.random() - 0.5) * 1.6);
      const st = base.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 1.0 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8));
      const rot = (Math.random() - 0.5) * 12;
      spr.position.copy(st);
      scene.add(spr);
      effects.push({ obj: spr, t0: now, dur: wood ? 0.9 : 1.4, step: (k) => {
        const tt = k * (wood ? 0.9 : 1.4);
        spr.position.set(st.x + v.x * tt, st.y + v.y * tt - (wood ? 4.5 : 0.6) * tt * tt, st.z + v.z * tt);
        spr.material.rotation = rot * tt;
        const sz = wood ? 0.12 : 0.3 + tt * 0.5;
        spr.scale.set(sz * (wood ? 1.8 : 1), sz, 1);
        spr.material.opacity = wood ? 1 - inQuad(k) : 0.6 * (1 - k);
      } });
    }
  }

  /** Tod: Glut und Asche steigen auf und verwehen. */
  function embers(at: THREE.Vector3) {
    for (let i = 0; i < 26; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: circleTexture(), color: i % 3 === 0 ? 0x6b625a : i % 3 === 1 ? 0xff8a3a : 0xffc46a, blending: i % 3 === 0 ? THREE.NormalBlending : THREE.AdditiveBlending, transparent: true, depthTest: false }));
      spr.renderOrder = 352;
      const o = new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4);
      const sway = Math.random() * Math.PI * 2;
      const rise = 1.2 + Math.random() * 1.6;
      spr.position.copy(at).add(o);
      scene.add(spr);
      effects.push({ obj: spr, t0: now + Math.random() * 0.15, dur: 1.1 + Math.random() * 0.7, step: (k) => {
        if (k < 0) { spr.material.opacity = 0; return; }
        const e = outQuad(k);
        spr.position.set(at.x + o.x + Math.sin(sway + k * 6) * 0.18 * k + 0.35 * e, at.y + o.y + rise * e, at.z + o.z);
        spr.scale.setScalar((i % 3 === 0 ? 0.22 : 0.11) * (1 - 0.6 * k));
        spr.material.opacity = (i % 3 === 0 ? 0.5 : 1) * (1 - inQuad(k));
      } });
    }
  }

  function flash(place: string, color: number) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: circleTexture(), color, blending: THREE.AdditiveBlending, transparent: true, depthTest: false }));
    spr.renderOrder = 350;
    const base = P(place).add(new THREE.Vector3(0, 0.8, 0));
    spr.position.copy(base);
    scene.add(spr);
    effects.push({
      obj: spr, t0: now, dur: 0.45,
      step: (k) => {
        spr.scale.setScalar(0.4 + k * 2.2);
        spr.material.opacity = 1 - k;
      },
    });
  }

  function update(s: MatchState, opts: BoardView = {}) {
    view = opts;
    // Langhaus-Leben
    for (const sp of hpSprites.splice(0)) {
      sp.material.map?.dispose();
      scene.remove(sp);
    }
    for (const side of opts.hideHqHp ? [] : (['A', 'B'] as const)) {
      const hq = s.map.places.find((p) => p.kind === 'hq' && p.side === side)!;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: hpTexture(Math.max(0, s.players[side].hqHp), side), depthTest: false }));
      spr.scale.set(1.3, 0.65, 1);
      spr.position.copy(P(hq.id)).add(new THREE.Vector3(1.9, 1.5, side === 'A' ? 0.9 : -0.6));
      spr.renderOrder = 300;
      scene.add(spr);
      hpSprites.push(spr);
    }
    // Ortsmarken
    const hl = new Set(opts.highlight ?? []);
    const tg = new Set(opts.targets ?? []);
    for (const [id, m] of markers) {
      const mat = m.material as THREE.MeshBasicMaterial;
      const isHq = id.startsWith('hq_');
      const broken = s.collapsed.includes(id);
      mat.color.set(tg.has(id) ? 0xff5a3c : hl.has(id) ? 0xffd27a : broken ? 0x8a2a20 : 0xe8eef4);
      mat.opacity = tg.has(id) || hl.has(id) ? 1 : isHq ? 0 : broken ? 0.9 : 0.66;
      m.userData.pulse = opts.pending === id;
    }
    flooded = !!s.flood && s.flood.untilTurn > s.turn;
    frostOn = !!s.events?.some((e) => e.id === 'fjordfrost' && s.turn <= e.until);
    fogOn = !!s.events?.some((e) => e.id === 'bergnebel' && s.turn <= e.until);
    // Einheiten abgleichen
    const alive = new Set(s.units.map((u) => u.uid));
    const newFx = !!opts.fx && opts.fx !== lastFx;
    const arrowFx = newFx ? opts.fx!.arrow : undefined;
    const ranged = !!arrowFx && P(arrowFx.to).sub(P(arrowFx.from)).length() > 3.2;
    /** Zeitpunkt des Treffers (nach Ausholen bzw. Flugzeit des Geschosses). */
    const impact = arrowFx ? (ranged ? IMPACT_RANGED : IMPACT_MELEE) : 0;
    for (const [uid, pc] of pieces) if (!alive.has(uid) && pc.dying < 0) pc.dying = now + impact;
    for (const u of s.units) {
      let pc = pieces.get(u.uid);
      if (!pc) {
        pc = makePiece(s, u);
        pieces.set(u.uid, pc);
      }
      const key = unitKey(s, u);
      if (key !== pc.key) {
        pc.token.material.map?.dispose();
        pc.token.material.map = unitTexture(s, u);
        pc.token.material.needsUpdate = true;
        pc.key = key;
      }
      const to = P(u.place).add(new THREE.Vector3(0, 0.03, 0));
      if (to.distanceToSquared(pc.to) > 1e-4) {
        pc.from.copy(pc.g.position);
        pc.to.copy(to);
        pc.moveDir = to.clone().sub(pc.from).setY(0).normalize();
        pc.t0 = now;
      }
      pc.ring.visible = opts.selected === u.uid;
      pc.token.userData.place = u.place;
    }
    // Effekte nur einmal je neuem Ereignis
    if (opts.fx && opts.fx !== lastFx) {
      lastFx = opts.fx;
      if (opts.fx.arrow) {
        const { from, to } = opts.fx.arrow;
        const attacker = s.units.find((u) => u.place === from) ?? null;
        const pc = attacker ? pieces.get(attacker.uid) : undefined;
        const dir = P(to).sub(P(from)).setY(0).normalize();
        if (pc) pc.lunge = { dir, t0: now, ranged };
        if (ranged) setTimeout(() => projectile(from, to), RANGED_RELEASE * 1000);
        setTimeout(() => {
          impactBurst(to, dir);
          for (const [, p2] of pieces) if (p2.to.distanceTo(P(to).add(new THREE.Vector3(0, 0.03, 0))) < 0.05) { p2.hit = now; p2.hitDir = dir.clone(); }
          shakeT0 = clock.getElapsedTime();
          shakeAmp = Math.max(shakeAmp * 0.5, 0.06);
        }, impact * 1000);
      }
      opts.fx.pops.forEach((pp, i) => setTimeout(() => {
        popText(pp.place, pp.text);
        if (pp.place.startsWith('hq_')) hqHit(pp.place, Math.abs(parseInt(pp.text.replace('−', '-'), 10)) || 10);
      }, impact * 1000 + 40 + i * 110));
      for (const sm of opts.fx.summons ?? []) setTimeout(() => summon(sm.place, sm.rarity), 260);
    }
  }

  /** Beschwörung: Runenkreis, Lichtsäule, Staub – legendär mit Kamerawackeln. */
  function summon(place: string, rarity: string) {
    const color = RARITY_GLOW[rarity] ?? 0xdfe8f0;
    const base = P(place);
    const big = rarity === 'legendaer' ? 1.5 : rarity === 'episch' ? 1.2 : 1;
    // Runenkreis, der sich ausdehnt und dreht
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: markerTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(base).add(new THREE.Vector3(0, 0.06, 0));
    ring.renderOrder = 340;
    scene.add(ring);
    effects.push({ obj: ring, t0: now, dur: 0.9, step: (k) => {
      ring.scale.setScalar((0.4 + 2.6 * outExpo(k)) * big);
      ring.rotation.z = outCubic(k) * 3.2;
      (ring.material as THREE.MeshBasicMaterial).opacity = k < 0.25 ? k / 0.25 : 1 - (k - 0.25) / 0.75;
    } });
    // Lichtsäule
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38 * big, 0.5 * big, 5, 20, 1, true), new THREE.MeshBasicMaterial({ map: pillarTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    pillar.position.copy(base).add(new THREE.Vector3(0, 2.5, 0));
    pillar.renderOrder = 330;
    scene.add(pillar);
    effects.push({ obj: pillar, t0: now, dur: 0.85, step: (k) => {
      const up = outBack(seg(k, 0, 0.3), 1.8);
      pillar.scale.set((1 - inQuad(k) * 0.8) * (1 + 0.3 * (1 - seg(k, 0, 0.15))), Math.max(0.01, up), 1 - inQuad(k) * 0.8);
      pillar.position.y = base.y + 2.5 * up;
      (pillar.material as THREE.MeshBasicMaterial).opacity = k < 0.2 ? 1 : 1 - (k - 0.2) / 0.8;
    } });
    // Staub
    const n = Math.round(14 * big);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: circleTexture(), color: 0xb9a888, transparent: true, depthWrite: false }));
      spr.renderOrder = 320;
      const sp = 0.6 + Math.random() * 0.8;
      spr.position.copy(base).add(new THREE.Vector3(0, 0.15, 0));
      scene.add(spr);
      effects.push({ obj: spr, t0: now, dur: 0.7 + Math.random() * 0.4, step: (k) => {
        const e = 1 - (1 - k) * (1 - k);
        spr.position.set(base.x + Math.cos(ang) * e * sp * big, base.y + 0.15 + e * 0.45 + Math.sin(k * 3) * 0.1, base.z + Math.sin(ang) * e * sp * big);
        spr.scale.setScalar(0.18 + k * 0.35);
        spr.material.opacity = 0.55 * (1 - k);
      } });
    }
    flash(place, color);
    if (rarity === 'legendaer') { shakeT0 = clock.getElapsedTime(); shakeAmp = 0.16; }
    else if (rarity === 'episch') { shakeT0 = clock.getElapsedTime(); shakeAmp = 0.05; }
  }

  function projectile(from: string, to: string) {
    const a = P(from).add(new THREE.Vector3(0, 1.0, 0));
    const b = P(to).add(new THREE.Vector3(0, 0.8, 0));
    const arcH = 0.8 + a.distanceTo(b) * 0.12;
    const at = (k: number) => {
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const v = a.clone().lerp(b, 0.15 * k + 0.85 * e);
      v.y += Math.sin(k * Math.PI) * arcH;
      return v;
    };
    const parts: THREE.Sprite[] = [];
    for (let i = 0; i < 7; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: circleTexture(), color: i === 0 ? 0xfff0c0 : 0xffa040, blending: THREE.AdditiveBlending, transparent: true, depthTest: false }));
      spr.renderOrder = 360 - i;
      scene.add(spr);
      parts.push(spr);
      const lag = i * 0.045;
      effects.push({ obj: spr, t0: now, dur: 0.42 + lag, step: (k) => {
        const tk = clamp01((k * (0.42 + lag) - lag) / 0.42);
        spr.position.copy(at(tk));
        const sc = (i === 0 ? 0.42 : 0.3 * (1 - i / 8)) * (0.8 + 0.4 * Math.sin(tk * Math.PI));
        spr.scale.set(sc, sc, 1);
        spr.material.opacity = tk <= 0 ? 0 : i === 0 ? 1 : 0.7 * (1 - i / 8);
      } });
    }
  }

  function animate(t: number) {
    now = t;
    for (const [uid, pc] of pieces) {
      // Squash & Stretch: sx/sy multiplizieren die Grundgröße des Medaillons
      let sx = 1;
      let sy = 1;
      let pos = pc.to.clone();
      // Bewegung: Ausholen (in die Knie) → Sprung mit Strecken → Aufprall mit Stauchen → Nachfedern
      if (pc.t0 >= 0) {
        const k = (t - pc.t0) / MOVE_DUR;
        const dir = pc.moveDir ?? new THREE.Vector3();
        const ant = seg(k, 0, 0.18);
        const air = seg(k, 0.18, 0.78);
        const land = seg(k, 0.78, 1);
        const e = air <= 0 ? 0 : air >= 1 ? 1 : (air < 0.5 ? 2 * air * air : 1 - Math.pow(-2 * air + 2, 2) / 2);
        pos = pc.from.clone().lerp(pc.to, e);
        if (k < 0.18) {
          const q = Math.sin(ant * Math.PI * 0.5);
          sx = 1 + 0.18 * q; sy = 1 - 0.22 * q;
          pos.sub(dir.clone().multiplyScalar(0.08 * q));
        } else if (k < 0.78) {
          pos.y += Math.sin(air * Math.PI) * 0.75;
          const st = Math.sin(air * Math.PI) ;
          const v = Math.abs(Math.cos(air * Math.PI)); // schnell am Anfang/Ende → stärker gestreckt
          sx = 1 - 0.14 * v * (1 - st * 0.5); sy = 1 + 0.22 * v * (1 - st * 0.5);
        } else {
          const w = wobble(land, 2.2, 4.5);
          sx = 1 + 0.26 * w; sy = 1 - 0.3 * w;
        }
        if (k >= 1) pc.t0 = -1;
      }
      // Angriff: Ausholen nach hinten → Vorschnellen (gestreckt) → Treffer → Zurückfedern (overshoot)
      if (pc.lunge) {
        const k = (t - pc.lunge.t0) / (pc.lunge.ranged ? RANGED_DUR : MELEE_DUR);
        const d = pc.lunge.dir;
        if (k >= 1) pc.lunge = undefined;
        else if (pc.lunge.ranged) {
          // Fernkampf: kurz zurückziehen, Schuss, Rückstoß
          const pull = seg(k, 0, 0.35);
          const kick = seg(k, 0.35, 1);
          const off = k < 0.35 ? -0.22 * outCubic(pull) : -0.22 * (1 - outElastic(kick)) - 0.12 * Math.exp(-6 * kick) * Math.sin(kick * 9);
          pos.add(d.clone().multiplyScalar(off));
          if (k < 0.35) { sx *= 1 + 0.1 * pull; sy *= 1 - 0.12 * pull; } else { const w = wobble(kick, 2, 5); sx *= 1 - 0.12 * w; sy *= 1 + 0.15 * w; }
        } else {
          const wind = seg(k, 0, 0.36);
          const dash = seg(k, 0.36, 0.5);
          const back = seg(k, 0.56, 1);
          let off: number;
          if (k < 0.36) { off = -0.38 * outCubic(wind); sx *= 1 + 0.16 * wind; sy *= 1 - 0.18 * wind; }
          else if (k < 0.5) { off = -0.38 + 1.33 * inQuad(dash); sx *= 1 - 0.2 * dash; sy *= 1 + 0.28 * dash; }
          else if (k < 0.56) { off = 0.95; const q = seg(k, 0.5, 0.56); sx *= 1.25 - 0.1 * q; sy *= 0.78 + 0.08 * q; }
          else { off = 0.95 * (1 - outBack(back, 2.2)); const w = wobble(back, 2, 5); sx *= 1 + 0.12 * w; sy *= 1 - 0.14 * w; }
          pos.add(d.clone().multiplyScalar(off));
          pos.y += k > 0.36 && k < 0.56 ? Math.sin(seg(k, 0.36, 0.56) * Math.PI) * 0.18 : 0;
        }
      }
      // Treffer: Stauchen, Rückstoß weg vom Angreifer, weißes Aufblitzen, Zittern
      let flashW = 0;
      if (pc.hit !== undefined) {
        const k = (t - pc.hit) / HIT_DUR;
        if (k >= 1) { pc.hit = undefined; pc.hitDir = undefined; }
        else {
          const kb = k < 0.25 ? outQuad(k / 0.25) : 1 - outElastic(seg(k, 0.25, 1));
          if (pc.hitDir) pos.add(pc.hitDir.clone().multiplyScalar(0.32 * kb));
          pos.x += Math.sin(k * 55) * 0.05 * (1 - k);
          const w = wobble(k, 2.5, 5);
          sx *= 1 + 0.3 * w; sy *= 1 - 0.26 * w;
          flashW = Math.max(0, 1 - k * 4);
        }
      }
      pc.g.position.copy(pos);
      // Erscheinen: fällt von oben, gestreckt → Aufprall gestaucht → elastisch einschwingen
      let op = 1;
      const kb = (t - pc.born) / SPAWN_DUR;
      if (kb < 0) { op = 0; }
      else if (kb < 1) {
        const fall = seg(kb, 0, 0.38);
        const settle = seg(kb, 0.38, 1);
        if (kb < 0.38) {
          pc.g.position.y += (1 - inCubic(fall)) * 3.2;
          sx *= 0.75 + 0.1 * fall; sy *= 1.35 - 0.1 * fall;
          op = clamp01(fall * 3);
        } else {
          const w = wobble(settle, 2.4, 4);
          sx *= 1 + 0.35 * w; sy *= 1 - 0.38 * w;
        }
      }
      // Sterben: Zittern → weiß aufblitzen → flach stauchen → in Glut zerfallen
      if (pc.dying >= 0) {
        const kd = (t - pc.dying) / DEATH_DUR;
        if (kd >= 1) {
          scene.remove(pc.g);
          pc.token.material.map?.dispose();
          pieces.delete(uid);
          continue;
        }
        if (kd > 0) {
          if (kd < 0.25) { pc.g.position.x += Math.sin(t * 70) * 0.05; flashW = Math.max(flashW, kd / 0.25); }
          else {
            const q = seg(kd, 0.25, 1);
            if (!pc.embers) { pc.embers = true; embers(pc.g.position.clone()); gravestone(pc.g.position.clone()); }
            sx *= 1 + 0.5 * outCubic(q); sy *= 1 - 0.85 * inBack(Math.min(1, q * 1.1)) ; op = 1 - outExpo(q);
            flashW = Math.max(0, 1 - q * 3);
          }
        }
      }
      pc.token.scale.set(1.3 * sx, 1.52 * Math.max(0.05, sy), 1);
      pc.token.material.opacity = op;
      const f = 1 + flashW * 2.2;
      pc.token.material.color.setRGB(f, f, f);
      pc.token.renderOrder = 100 + Math.round((pc.g.position.z + 30) * 10);
      pc.ring.rotation.z = t * 0.8;
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const ef = effects[i];
      const k = (t - ef.t0) / ef.dur;
      if (k >= 1) {
        scene.remove(ef.obj);
        effects.splice(i, 1);
        continue;
      }
      ef.step(Math.max(0, k));
    }
    for (const [, m] of markers) {
      if (m.userData.pulse) (m.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(t * 8) * 0.4;
    }
    river.position.y += ((flooded ? -0.32 : -1.0) - river.position.y) * 0.04;
    frostK += ((frostOn ? 1 : 0) - frostK) * 0.04;
    fogK += ((fogOn ? 1 : 0) - fogK) * 0.04;
    waters.forEach((m, i) => {
      const b = waterBase[i];
      m.color.copy(b.color).lerp(ice.color, frostK);
      m.emissive.copy(b.emissive).lerp(ice.emissive, frostK);
      m.roughness = THREE.MathUtils.lerp(b.rough, ice.rough, frostK);
      m.metalness = THREE.MathUtils.lerp(b.metal, ice.metal, frostK);
      m.normalScale.copy(b.ns).multiplyScalar(1 - frostK * 0.85);
    });
    for (const c of fogGroup.children as THREE.Sprite[]) {
      c.material.opacity = fogK * (0.55 + Math.sin(t * 0.4 + c.userData.ph) * 0.15);
      c.position.x += Math.sin(t * 0.3 + c.userData.ph) * 0.002;
    }
    void view;
  }

  // Leichte Parallaxe
  const tilt = new THREE.Vector2();
  const target = new THREE.Vector2();
  const onMove = (e: PointerEvent) => {
    const r = renderer.domElement.getBoundingClientRect();
    target.set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
  };
  window.addEventListener('pointermove', onMove);

  const ray = new THREE.Raycaster();
  // Zoom & Verschieben: Pinch/Mausrad/Doppeltipp, Ziehen verschiebt (nur gezoomt)
  const MAX_ZOOM = 2.8;
  let zoomTarget = 1;
  let zoom = 1;
  const pan = new THREE.Vector2();
  const panTarget = new THREE.Vector2();
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDist = 0;
  let dragDist = 0;
  let suppressClick = false;
  const canvas = renderer.domElement;
  canvas.style.touchAction = 'none';
  const clampPan = () => {
    const f = 1 - 1 / zoomTarget;
    panTarget.x = THREE.MathUtils.clamp(panTarget.x, -7.2 * f, 7.2 * f);
    panTarget.y = THREE.MathUtils.clamp(panTarget.y, -8.6 * f, 8.6 * f);
  };
  const worldPerPx = () => (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * (camDist / zoom)) / (canvas.clientHeight || 1);
  const groundAt = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? hit : null;
  };
  const zoomBy = (factor: number, cx?: number, cy?: number) => {
    const before = zoomTarget;
    zoomTarget = THREE.MathUtils.clamp(zoomTarget * factor, 1, MAX_ZOOM);
    // zum Zeiger hin zoomen
    if (cx !== undefined && cy !== undefined && zoomTarget > before) {
      const g = groundAt(cx, cy);
      if (g) panTarget.lerp(new THREE.Vector2(g.x, g.z - 0.6), 1 - before / zoomTarget);
    }
    if (zoomTarget <= 1.001) panTarget.set(0, 0);
    clampPan();
  };
  // Gesten: eine Geste beginnt mit dem ersten Finger und endet, wenn alle Finger oben sind.
  let multi = false; // in dieser Geste waren zwei Finger auf dem Display
  let mid = { x: 0, y: 0 };
  let downAt = 0;
  let downPos = { x: 0, y: 0 };
  let lastTap = { t: 0, x: 0, y: 0 };
  const TAP_SLOP = mobile ? 14 : 8;
  canvas.addEventListener('pointerdown', (e) => {
    if (pointers.size === 0 || e.isPrimary) {
      pointers.clear();
      multi = false;
      dragDist = 0;
      suppressClick = false;
      downAt = performance.now();
      downPos = { x: e.clientX, y: e.clientY };
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch { /* egal */ }
    if (pointers.size >= 2) {
      multi = true;
      suppressClick = true;
      const [p1, p2] = [...pointers.values()];
      pinchDist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, cur);
    if (pointers.size >= 2) {
      const [p1, p2] = [...pointers.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const m = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      if (pinchDist > 0 && d > 0) zoomBy(d / pinchDist, m.x, m.y);
      // gleichzeitig mit zwei Fingern verschieben
      if (zoomTarget > 1.01) {
        const w = worldPerPx();
        panTarget.x -= (m.x - mid.x) * w;
        panTarget.y -= (m.y - mid.y) * w * 1.25;
        clampPan();
      }
      pinchDist = d;
      mid = m;
      return;
    }
    if (multi) return; // nach einem Pinch erst wieder, wenn alle Finger oben waren
    const dx = cur.x - prev.x;
    const dy = cur.y - prev.y;
    dragDist = Math.max(dragDist, Math.hypot(cur.x - downPos.x, cur.y - downPos.y));
    if (dragDist > TAP_SLOP && zoomTarget > 1.01) {
      const w = worldPerPx();
      panTarget.x -= dx * w;
      panTarget.y -= dy * w * 1.25;
      clampPan();
      suppressClick = true;
    }
  });
  const up = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 1) { const [p1] = [...pointers.values()]; mid = p1; }
    if (pointers.size > 0 || multi || e.type !== 'pointerup') return;
    // Doppeltipp (zwei kurze, ruhige Tipps an fast derselben Stelle): hineinzoomen bzw. zurück
    const t = performance.now();
    const isTap = dragDist <= TAP_SLOP && t - downAt < 300;
    if (!isTap) { lastTap.t = 0; return; }
    if (t - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
      suppressClick = true;
      if (zoomTarget > 1.3) { zoomTarget = 1; panTarget.set(0, 0); } else zoomBy(2.2 / zoomTarget, e.clientX, e.clientY);
      lastTap.t = 0;
    } else lastTap = { t, x: e.clientX, y: e.clientY };
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
  // Klick nach Verschieben/Pinch nicht als Antippen werten
  container.addEventListener('click', (e) => {
    if (suppressClick) {
      e.stopImmediatePropagation();
      suppressClick = false;
    }
  }, true);

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  let gtao: GTAOPass | null = null;
  if (opts.ao) {
    gtao = new GTAOPass(scene, camera, 4, 4);
    gtao.blendIntensity = 0.85;
    gtao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.4, thickness: 1.2, scale: 1.0, samples: 12 });
    composer.addPass(gtao);
  }
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let camDist = 20;
  // Freiräume für Anzeigen über der Karte (px) und Neigung je nach Bildschirmform
  let insets = { top: 0, right: 0, bottom: 0, left: 0 };
  let basePitch = 50;
  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const aw = Math.max(1, w - insets.left - insets.right);
    const ah = Math.max(1, h - insets.top - insets.bottom);
    // hochkant: steiler (füllt die Höhe), quer: flacher (mehr Weite)
    const a = aw / ah;
    basePitch = THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(a, 0.5, 1.8, 68, 40), 40, 68);
    const pr = THREE.MathUtils.degToRad(basePitch);
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const vAvail = Math.atan(Math.tan(vfov / 2) * (ah / h));
    const hAvail = Math.atan(Math.tan(vfov / 2) * camera.aspect * (aw / w));
    // Tiefe des Bretts erscheint mit sin(Neigung) verkürzt, dazu die Höhe der Langhäuser
    const halfDepth = 9.0 * Math.sin(pr) + 1.2 * Math.cos(pr);
    camDist = Math.max(halfDepth / Math.tan(vAvail), 7.4 / Math.tan(hAvail));
    // Bildmitte in die Mitte des freien Bereichs schieben
    camera.setViewOffset(w, h, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, w, h);
    camera.updateProjectionMatrix();
    composer.setSize(w, h);
    bloom.setSize(w, h);
    gtao?.setSize(w, h);
  }
  resize();

  // ===== Cineastischer Auftakt =====
  // 0 s: Münze fliegt aus der Ladeanzeige · LAND: Aufprall in der Mitte, Lichtwelle
  // LAND…LAND+FRONT: Licht breitet sich von der Mitte aus (Wege, Ortsmarken, Schreine, Langhäuser),
  // Kamera fährt dabei aus der Nähe hoch in die Spielansicht · danach erstrahlen die Schreinsteine.
  const CIN = { FLY: 1.9, LAND: 1.9, FRONT: 4.9, DONE: 8.6 };
  const centerW = places.has('furt') ? P('furt') : new THREE.Vector3();
  const flat = (v: THREE.Vector3) => Math.hypot(v.x - centerW.x, v.z - centerW.z);
  const runeDist = Math.min(...state.map.places.filter((p) => p.rune).map((p) => flat(P(p.id))), 5);
  const hqDist = Math.min(...state.map.places.filter((p) => p.kind === 'hq').map((p) => flat(P(p.id))), 9);
  const frontMax = Math.max(hqDist + 3.5, 12);
  const markerDist = new Map([...markers.keys()].map((id) => [id, flat(P(id))]));
  // Lichtquelle in der Mitte + zwei Bodenwellen
  const dawn = (() => {
    const group = new THREE.Group();
    group.position.copy(centerW);
    const light = new THREE.PointLight(0xffc27a, 0, 1, 1.2);
    light.position.set(0, 1.6, 0);
    group.add(light);
    const ringTex = canvasTex(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 90, 128, 128, 127);
      g.addColorStop(0, 'rgba(255,220,150,0)');
      g.addColorStop(0.75, 'rgba(255,214,140,0.9)');
      g.addColorStop(0.86, 'rgba(255,245,220,1)');
      g.addColorStop(1, 'rgba(255,200,120,0)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
    const waves = [0, 1].map(() => {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 }));
      w.rotation.x = -Math.PI / 2;
      w.position.y = 0.35;
      w.renderOrder = 6;
      group.add(w);
      return w;
    });
    const glowTex = canvasTex(128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,250,230,1)'); g.addColorStop(0.25, 'rgba(255,220,150,.7)'); g.addColorStop(1, 'rgba(255,190,110,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff0c8, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    flash.position.y = 0.4;
    group.add(flash);
    group.visible = false;
    scene.add(group);
    return { group, light, waves, flash };
  })();
  const sph = new THREE.Spherical();
  const camOff = new THREE.Vector3();
  const camTgt = new THREE.Vector3();
  const DARK = { hemi: 0.2, moon: 0.07, rim: 0.3, exp: 0.56 };
  const lerp = THREE.MathUtils.lerp;
  function cinematicFrame(ts: number) {
    // Kamera: nah und tief an der Mitte, nach dem Aufprall weiter Bogen hoch in die Spielansicht
    camTgt.set(pan.x, -0.3 / zoom, pan.y + 0.9 / zoom);
    sph.setFromVector3(camOff.subVectors(camera.position, camTgt));
    const ck = inOutCubic(clamp01((ts - CIN.LAND + 0.15) / 6.2));
    const push = ts < CIN.LAND ? 1 - 0.04 * (ts / CIN.LAND) : 0.96 + 0.04 * clamp01((ts - CIN.LAND) / 0.6);
    sph.radius *= lerp(0.68, 1, ck) * lerp(push, 1, ck);
    sph.phi = lerp(Math.min(sph.phi + 0.1, 1.25), sph.phi, ck);
    sph.theta += lerp(-0.5, 0, ck);
    camera.position.copy(camTgt).add(camOff.setFromSpherical(sph));
    // Aufprall: Lichtblitz + Wellen
    const tl = ts - CIN.LAND;
    dawn.group.visible = tl > -0.05;
    const fr = clamp01(tl / CIN.FRONT);
    const R = tl <= 0 ? 0 : frontMax * Math.pow(fr, 0.8);
    const fl = Math.max(0, tl);
    (dawn.flash.material as THREE.SpriteMaterial).opacity = tl < 0 ? 0 : Math.exp(-fl * 4) * 1.2;
    dawn.flash.scale.setScalar(2 + fl * 7);
    dawn.waves.forEach((w, i) => {
      const wt = tl - i * 0.45;
      const wr = wt <= 0 ? 0 : frontMax * 1.05 * (1 - Math.pow(1 - clamp01(wt / (CIN.FRONT * 0.85)), 2.1));
      w.scale.setScalar(Math.max(0.01, wr));
      (w.material as THREE.MeshBasicMaterial).opacity = wt <= 0 ? 0 : (i ? 0.45 : 0.85) * Math.pow(1 - clamp01(wt / (CIN.FRONT * 0.85)), 1.3);
    });
    // Helligkeit folgt der Lichtfront: zuerst nur die Mitte (Punktlicht), dann die ganze Welt
    const br = inOutSine(clamp01((R - 4.5) / (frontMax - 4.5)));
    dawn.light.distance = 0.6 + R * 1.15;
    dawn.light.intensity = tl < 0 ? 0 : (Math.exp(-fl * 2.2) * 140 + 55) * (1 - br * 0.92);
    hemi.intensity = 1.15 * lerp(DARK.hemi, 1, br);
    moon.intensity = 2.6 * lerp(DARK.moon, 1, br);
    rim.intensity = 0.9 * lerp(DARK.rim, 1, br);
    renderer.toneMappingExposure = 1.6 * lerp(DARK.exp, 1, Math.max(br, Math.exp(-fl * 3) * 0.25 * (tl > 0 ? 1 : 0)));
    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = 0.012 + (1 - br) * 0.022;
    // Wege laufen mit der Front von der Mitte nach außen, kurz überstrahlt
    for (const l of pathLines) {
      const lk = clamp01((R - l.d) / (l.d2 - l.d));
      const mat = l.m.material as THREE.MeshBasicMaterial;
      l.m.geometry.setDrawRange(0, Math.max(0, Math.floor((lk * l.n) / 6) * 6));
      const glow = clamp01((R - l.d2) / 2.5);
      mat.opacity = lk <= 0 ? 0 : l.base * (1 + 2.2 * (1 - glow) * (lk < 1 ? 1 : 1));
    }
    for (const [id, m] of markers) m.visible = R >= (markerDist.get(id) ?? 0) - 0.2;
    // Schreine zünden, sobald die Front sie erreicht; Fackeln an den Langhäusern danach
    INTRO.shrine = outBack(clamp01((R - runeDist + 0.4) / 1.4), 2.2);
    INTRO.torch = clamp01((R - hqDist + 0.8) / 1.6);
    // Zum Schluss erstrahlen die Runensteine
    const sk = clamp01((ts - (CIN.LAND + CIN.FRONT + 0.15)) / 0.9);
    INTRO.stones = sk <= 0 ? 0.15 : 0.15 + 0.85 * sk + Math.sin(sk * Math.PI) * 1.8;
  }

  let raf = 0;
  let frames = 0;
  let introSettled = false;
  let introClock = 0;
  let introCb: (() => void) | null = null;
  let lastT = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    frames++;
    const t = clock.getElapsedTime();
    tilt.lerp(zoomTarget > 1.01 ? new THREE.Vector2() : target, 0.05);
    zoom += (zoomTarget - zoom) * 0.18;
    pan.lerp(panTarget, 0.18);
    const pitch = THREE.MathUtils.degToRad(basePitch + (zoom - 1) * 4);
    const dist = camDist / zoom;
    camera.position.set(pan.x + tilt.x * 0.8, Math.sin(pitch) * dist, pan.y + Math.cos(pitch) * dist + 0.9 / zoom + tilt.y * 0.4);
    const dbgT = (window as unknown as { __tfIntroT?: number }).__tfIntroT; // nur für Tests
    // Intro-Uhr mit begrenztem Schritt, damit bei Rucklern keine Phase übersprungen wird
    if (introT0 > -50) { introClock += Math.min(REALTIME ? 10 : 1 / 20, Math.max(0, t - lastT)); }
    lastT = t;
    const ts = dbgT ?? (introT0 > -50 ? introClock : -1); // Sekunden seit Intro-Beginn
    if (ts >= 0 && ts < CIN.DONE + 0.4) cinematicFrame(ts);
    if (introCb && ts >= CIN.DONE) { const f = introCb; introCb = null; f(); }
    if (ts >= CIN.DONE + 0.4 && !introSettled && introT0 > -50) {
      // Endzustand sicher herstellen (auch auf langsamen Geräten)
      introSettled = true;
      INTRO.shrine = INTRO.torch = INTRO.stones = 1;
      hemi.intensity = 1.15; moon.intensity = 2.6; rim.intensity = 0.9; renderer.toneMappingExposure = 1.6;
      if (scene.fog instanceof THREE.FogExp2) scene.fog.density = 0.012;
      for (const l of pathLines) { (l.m.material as THREE.MeshBasicMaterial).opacity = l.base; l.m.geometry.setDrawRange(0, Infinity); }
      for (const [, m] of markers) m.visible = true;
      dawn.light.intensity = 0; dawn.group.visible = false;
    }
    const sk = t - shakeT0;
    if (sk < 0.6) {
      const a = shakeAmp * (1 - sk / 0.6);
      camera.position.x += Math.sin(t * 61) * a;
      camera.position.y += Math.sin(t * 47 + 1) * a * 0.6;
    }
    camera.lookAt(pan.x, -0.3 / zoom, pan.y + 0.9 / zoom);
    for (const f of anim) f(t);
    animate(t);
    composer.render();
    if (opts.still && frames > 2) return;
    raf = requestAnimationFrame(loop);
  };
  if (opts.introPending) {
    // Schon das erste Bild ist die dunkle Intro-Szene (kein Aufblitzen der fertigen Karte)
    introT0 = clock.getElapsedTime();
    introClock = 0;
    for (const l of pathLines) { (l.m.material as THREE.MeshBasicMaterial).opacity = 0; l.m.geometry.setDrawRange(0, 0); }
    for (const [, m] of markers) m.visible = false;
    INTRO.shrine = 0; INTRO.torch = 0; INTRO.stones = 0;
    hemi.intensity = 1.15 * 0.2; moon.intensity = 2.6 * 0.07; rim.intensity = 0.9 * 0.3; renderer.toneMappingExposure = 1.6 * 0.56;
    if (scene.fog instanceof THREE.FogExp2) scene.fog.density = 0.034;
  }
  loop();

  function pick(cx: number, cy: number, prefer?: Set<string>): string | null {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    // 1. Medaillons (liegen immer obenauf) – das vorderste zuerst
    const tokens = [...pieces.values()].filter((pc) => pc.dying < 0).map((pc) => pc.token);
    const hits = ray.intersectObjects(tokens, false).sort((a, b) => b.object.renderOrder - a.object.renderOrder);
    if (hits.length) return hits[0].object.userData.place as string;
    // 2. Orte und Langhäuser
    // Der Treffbereich der Langhäuser ist groß – ein hervorgehobener Ort dahinter hat Vorrang
    const all = ray.intersectObjects(pickables, false);
    const preferred = prefer ? all.find((h) => prefer.has(h.object.userData.place as string)) : undefined;
    return ((preferred ?? all[0])?.object.userData.place as string) ?? null;
  }

  function screenOf(id: string, height = 0.1) {
    const v = P(id).add(new THREE.Vector3(0, height, 0)).project(camera);
    const r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  update(state);
  return {
    renderer,
    update,
    pick,
    screenOf,
    setInsets(i) {
      if (i.top === insets.top && i.bottom === insets.bottom && i.left === insets.left && i.right === insets.right) return;
      insets = i;
      resize();
    },
    cinematic(o) {
      introT0 = clock.getElapsedTime();
      introClock = 0;
      introSettled = false;
      for (const l of pathLines) { (l.m.material as THREE.MeshBasicMaterial).opacity = 0; l.m.geometry.setDrawRange(0, 0); }
      for (const [, m] of markers) m.visible = false;
      INTRO.shrine = 0; INTRO.torch = 0; INTRO.stones = 0;
      introCb = o.onDone;
      tossCoin(scene, anim, clock, camera, centerW.clone(), o.blueUp, o.onLanded, o.onCoinGone, { from: o.from, fly: CIN.FLY, holdAfter: 1.9 });
    },
    coinToss(blueUp, onLanded, onGone) {
      const mid = places.has('furt') ? P('furt') : new THREE.Vector3(0, 0, 0);
      tossCoin(scene, anim, clock, camera, mid, blueUp, onLanded, onGone);
    },
    resetView() {
      zoomTarget = 1;
      panTarget.set(0, 0);
    },
    isZoomed: () => zoomTarget > 1.01,
    resize,
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const mt of mats) { for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose(); mt.dispose(); }
      });
      composer.dispose?.();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

/* ---------- Wege: gut lesbare Pfadlinien auf dem Gelände ---------- */

function buildPathLines(scene: THREE.Scene, state: MatchState, L: Layout) {
  const solid = canvasTex(32, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 32, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 32, 64);
  });
  solid.wrapT = THREE.RepeatWrapping;
  const dashed = canvasTex(32, 64, (c) => {
    c.fillStyle = 'rgba(255,255,255,0.95)';
    c.beginPath();
    c.arc(16, 20, 9, 0, Math.PI * 2);
    c.fill();
  });
  dashed.wrapT = THREE.RepeatWrapping;
  const lines: { m: THREE.Mesh; base: number; d: number; d2: number; n: number }[] = [];
  const bridges = L.places.filter((q) => q.p.terrain === 'bruecke');
  const pos = new Map(L.places.map((q) => [q.p.id, q]));
  // Intro: das Licht breitet sich von der Mitte aus – jeder Weg läuft vom mittennahen Ende nach außen
  const center = pos.get('furt')?.w ?? new THREE.Vector2(0, 0);
  const cd = (id: string) => pos.get(id)!.w.distanceTo(center);
  for (const e0 of state.map.edges) {
    const e = cd(e0.b) < cd(e0.a) ? { ...e0, a: e0.b, b: e0.a } : e0;
    const a = pos.get(e.a)!;
    const b = pos.get(e.b)!;
    const len = a.w.distanceTo(b.w);
    const dNear = a.w.distanceTo(center), dFar = b.w.distanceTo(center);
    const start = a.p.kind === 'hq' ? 1.5 : 0.58;
    const end = b.p.kind === 'hq' ? 1.5 : 0.58;
    const n = Math.max(2, Math.ceil((len - start - end) / 0.1));
    const dir = new THREE.Vector2().subVectors(b.w, a.w).normalize();
    const side = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(0.075);
    const verts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const d = start + ((len - start - end) * i) / n;
      const px = a.w.x + dir.x * d;
      const pz = a.w.y + dir.y * d;
      let y = L.height(px, pz);
      for (const br of bridges) if (Math.hypot(br.w.x - px, br.w.y - pz) < 0.95) y = Math.max(y, br.y + 0.06);
      y += 0.04;
      verts.push(px - side.x, y, pz - side.y, px + side.x, y, pz + side.y);
      uvs.push(0, d * 3, 1, d * 3);
      if (i < n) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        map: e.serpentine ? dashed : solid,
        color: e.serpentine ? 0xbfe4ff : 0xf0dcae,
        transparent: true,
        opacity: e.serpentine ? 0.7 : 0.42,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        side: THREE.DoubleSide,
      }),
    );
    m.renderOrder = 5;
    scene.add(m);
    lines.push({ m, base: (m.material as THREE.MeshBasicMaterial).opacity, d: dNear, d2: Math.max(dNear + 0.3, dFar), n: idx.length });
  }
  return lines;
}

/* ---------- Orte: feine Runenkreise als Marke + Klickflächen ---------- */

function buildPlaces(scene: THREE.Scene, state: MatchState, P: (id: string) => THREE.Vector3) {
  const pickables: THREE.Object3D[] = [];
  const markers = new Map<string, THREE.Mesh>();
  for (const p of state.map.places) {
    const pos = P(p.id);
    const hq = p.kind === 'hq';
    const hit = new THREE.Mesh(hq ? new THREE.BoxGeometry(3.2, 2.2, 1.8) : new THREE.CylinderGeometry(0.7, 0.7, 0.6, 12), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.copy(pos).add(new THREE.Vector3(0, hq ? 1.0 : 0.2, 0));
    hit.userData.place = p.id;
    scene.add(hit);
    pickables.push(hit);
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(p.kind === 'hq' ? 3.4 : 1.12, p.kind === 'hq' ? 3.4 : 1.12),
      new THREE.MeshBasicMaterial({ map: markerTexture(), color: 0xe8eef4, transparent: true, opacity: 0.66, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(pos).add(new THREE.Vector3(0, p.terrain === 'bruecke' ? 0.06 : 0.025, 0));
    scene.add(ring);
    markers.set(p.id, ring);
  }
  return { pickables, markers };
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

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

let markerTex: THREE.Texture | null = null;
function markerTexture() {
  markerTex ??= canvasTex(256, 256, (c) => {
    // dunkle Unterlage für Kontrast auf Schnee und Gras
    c.strokeStyle = 'rgba(0,0,0,0.55)';
    c.lineWidth = 12;
    c.beginPath();
    c.arc(128, 128, 110, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.10)';
    c.beginPath();
    c.arc(128, 128, 104, 0, Math.PI * 2);
    c.fill();
    c.shadowColor = 'rgba(200,225,255,0.9)';
    c.shadowBlur = 10;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 6;
    c.beginPath();
    c.arc(128, 128, 110, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(128, 128, 86, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = 'bold 17px serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.save();
      c.translate(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
      c.rotate(a + Math.PI / 2);
      c.fillText(RUNES[i % RUNES.length], 0, 0);
      c.restore();
    }
  });
  return markerTex;
}

let circleTex: THREE.Texture | null = null;
let pillarTex: THREE.Texture | null = null;
function pillarTexture() {
  if (pillarTex) return pillarTex;
  const c = document.createElement('canvas');
  c.width = 4; c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0.95)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  pillarTex = new THREE.CanvasTexture(c);
  return pillarTex;
}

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
      if (gem) {
        // Lebenskugel: dunkles Glas, rote Füllung sinkt mit verlorenem Leben
        c.fillStyle = '#2a0d0a';
        c.arc(x, 236, 33, 0, Math.PI * 2);
        c.fill();
        const frac = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
        c.save();
        c.beginPath();
        c.arc(x, 236, 33, 0, Math.PI * 2);
        c.clip();
        const lvl = 236 + 33 - frac * 66;
        const g = c.createLinearGradient(0, lvl, 0, 269);
        g.addColorStop(0, '#ff6a4d');
        g.addColorStop(1, '#a8160c');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - 34, lvl + 2);
        c.quadraticCurveTo(x - 17, lvl - 3, x, lvl + 1);
        c.quadraticCurveTo(x + 17, lvl + 5, x + 34, lvl);
        c.lineTo(x + 34, 270);
        c.lineTo(x - 34, 270);
        c.closePath();
        c.fill();
        // Glanzlicht
        c.fillStyle = 'rgba(255,255,255,.28)';
        c.beginPath();
        c.ellipse(x - 11, 222, 12, 7, -0.5, 0, Math.PI * 2);
        c.fill();
        c.restore();
        c.beginPath();
      } else {
        c.moveTo(x, 203);
        c.lineTo(x + 32, 236);
        c.lineTo(x, 269);
        c.lineTo(x - 32, 236);
        c.fill();
      }
      c.fillStyle = '#fff';
      c.strokeStyle = '#0d0c0b';
      c.lineWidth = 6;
      c.font = 'bold 36px system-ui, sans-serif';
      c.strokeText(text, x, 249);
      c.fillText(text, x, 249);
    };
    if (s.turn < u.frozenUntilTurn) {
      c.fillStyle = 'rgba(160,220,255,0.35)';
      c.beginPath();
      c.ellipse(cx, cy, 86, 104, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#e6f6ff';
      c.font = 'bold 44px serif';
      c.fillText('❄', cx + 62, cy - 70);
    }
    badge(46, '#d99a1e', String(atk), false);
    badge(210, u.hp < u.maxHp ? '#e0402f' : '#a8261c', String(u.hp), true);
    // Verstärkungen sichtbar machen: +X über Angriff bzw. Leben
    const plus = (x: number, d: number) => {
      const t = `${d > 0 ? '+' : '−'}${Math.abs(d)}`;
      c.font = 'bold 30px system-ui, sans-serif';
      const w = c.measureText(t).width + 18;
      c.fillStyle = '#0d0c0b';
      c.beginPath(); c.roundRect(x - w / 2 - 3, 160, w + 6, 40, 12); c.fill();
      c.fillStyle = d > 0 ? '#3fbf4a' : '#8a7f6a';
      c.beginPath(); c.roundRect(x - w / 2, 163, w, 34, 10); c.fill();
      c.fillStyle = '#fff';
      c.fillText(t, x, 191);
    };
    const dAtk = atk - (card?.atk ?? atk);
    const dHp = u.maxHp - (card?.hp ?? u.maxHp);
    if (dAtk) plus(46, dAtk);
    if (dHp > 0) plus(210, dHp);
  });
}

let boardMist: THREE.CanvasTexture | null = null;
function mistTextureBoard() {
  boardMist ??= canvasTex(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(220,230,238,0.85)');
    g.addColorStop(1, 'rgba(220,230,238,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  return boardMist;
}
