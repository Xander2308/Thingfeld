import * as THREE from 'three';
import { effectiveAtk } from '../core/abilities';
import { CARDS } from '../core/cards';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { MatchState, Side, Unit } from '../core/types';
import { rng } from './noise';
import { type Anim, buildWorld, canvasTex, LEVEL_Y, toWorld } from './world';

/**
 * 2,5D-Spielfeld, düster-mythisch: modelliertes Gelände (Low-Poly-Facetten), Mondlicht, Nebel,
 * Feuerschalen in Seitenfarbe, glühende Runensteine. Zeichnet einen Spielzustand mit three.js.
 */

const FIRE: Record<Side, number> = { A: 0x4aa8ff, B: 0xff5a2e };
const HALF_W = 11;
const HALF_D = 11.5;
export { toWorld };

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
  renderer.toneMappingExposure = 1.6;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x1d2b36, 0.012);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 220);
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
  buildWorld(scene, state, anim);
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

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let camDist = 20;
  function resize() {
    const w = container.clientWidth || 1;
    const h = container.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    camDist = Math.max(9.2 / Math.tan(vfov / 2), 7.6 / Math.tan(hfov / 2));
    camera.updateProjectionMatrix();
    composer.setSize(w, h);
    bloom.setSize(w, h);
  }
  resize();

  let raf = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    const t = clock.getElapsedTime();
    tilt.lerp(target, 0.05);
    const pitch = THREE.MathUtils.degToRad(50);
    camera.position.set(tilt.x * 0.8, Math.sin(pitch) * camDist, Math.cos(pitch) * camDist + 0.9 + tilt.y * 0.4);
    camera.lookAt(0, -0.3, 0.9);
    for (const f of anim) f(t);
    composer.render();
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
  const wall = new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 0.95, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x5e4a36, roughness: 1, flatShading: true });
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
  // warmes Licht aus dem Langhaus
  const hearth = new THREE.PointLight(0xff9a48, 4, 4.5, 1.5);
  hearth.position.set(-0.6, 0.6, front * 1.2);
  g.add(hearth);
  const back = new THREE.PointLight(0xffb36a, 2.5, 4, 1.5);
  back.position.set(0, 1.2, -front * 1.3);
  g.add(back);
  anim.push((t) => {
    hearth.intensity = 3.6 + Math.sin(t * 7 + front) * 0.5;
  });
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
