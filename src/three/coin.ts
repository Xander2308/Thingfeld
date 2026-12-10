import * as THREE from 'three';
import { canvasTex } from './world';

/** Gezeichnete Münzseite: Goldring mit Flechtband, eingelegte Knochenscheibe, Rune in Seitenfarbe. */
function faceTexture(rune: string, color: string, glow: string): THREE.CanvasTexture {
  return canvasTex(512, 512, (c) => {
    const C = 256;
    // Goldring
    const gold = c.createRadialGradient(C - 60, C - 80, 40, C, C, 256);
    gold.addColorStop(0, '#fff1b8'); gold.addColorStop(0.45, '#e2b552'); gold.addColorStop(0.8, '#a06a18'); gold.addColorStop(1, '#5a3a0a');
    c.fillStyle = gold; c.beginPath(); c.arc(C, C, 256, 0, Math.PI * 2); c.fill();
    // Rand-Kerben und Flechtband (Punkte + Bögen)
    c.strokeStyle = 'rgba(70,40,5,.75)'; c.lineWidth = 3;
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      c.beginPath(); c.moveTo(C + Math.cos(a) * 246, C + Math.sin(a) * 246); c.lineTo(C + Math.cos(a) * 232, C + Math.sin(a) * 232); c.stroke();
    }
    c.lineWidth = 5;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.beginPath(); c.arc(C + Math.cos(a) * 205, C + Math.sin(a) * 205, 22, a + Math.PI * 0.2, a + Math.PI * 1.2); c.stroke();
    }
    c.strokeStyle = 'rgba(255,240,190,.5)'; c.lineWidth = 2;
    c.beginPath(); c.arc(C, C, 228, 0, Math.PI * 2); c.stroke();
    // dunkle Fassung
    c.fillStyle = '#3a2408'; c.beginPath(); c.arc(C, C, 178, 0, Math.PI * 2); c.fill();
    // Knochenscheibe mit Maserung
    const bone = c.createRadialGradient(C - 50, C - 60, 20, C, C, 170);
    bone.addColorStop(0, '#fbf3df'); bone.addColorStop(0.6, '#e8dab8'); bone.addColorStop(1, '#bfa77c');
    c.fillStyle = bone; c.beginPath(); c.arc(C, C, 168, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(120,95,60,.25)'; c.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      c.beginPath();
      const y = C - 160 + i * 12.5 + Math.sin(i * 1.7) * 4;
      c.moveTo(C - 170, y); c.bezierCurveTo(C - 60, y + 10 * Math.sin(i), C + 60, y - 10 * Math.cos(i), C + 170, y + 3);
      c.stroke();
    }
    // Rune als gezeichnete Striche (ohne Schrift-Abhängigkeit): ᛏ Tiwaz bzw. ᚦ Thurisaz
    const strokes = rune === 'ᛏ'
      ? [[[C, C - 120], [C, C + 125]], [[C - 82, C - 40], [C, C - 120], [C + 82, C - 40]]]
      : [[[C - 40, C - 125], [C - 40, C + 125]], [[C - 40, C - 70], [C + 70, C - 5], [C - 40, C + 60]]];
    c.lineCap = 'round'; c.lineJoin = 'round';
    const path = () => { c.beginPath(); for (const s of strokes) { c.moveTo(s[0][0], s[0][1]); for (const q of s.slice(1)) c.lineTo(q[0], q[1]); } };
    c.strokeStyle = 'rgba(60,40,15,.6)'; c.lineWidth = 44; path(); c.stroke(); // eingeritzte Kerbe
    c.shadowColor = glow; c.shadowBlur = 34; c.strokeStyle = color; c.lineWidth = 32; path(); c.stroke();
    c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 8; path(); c.stroke();
  });
}

function edgeTexture(): THREE.CanvasTexture {
  const t = canvasTex(512, 32, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, '#7a4e10'); g.addColorStop(0.5, '#f2cd70'); g.addColorStop(1, '#6a420c');
    c.fillStyle = g; c.fillRect(0, 0, 512, 32);
    c.fillStyle = 'rgba(60,35,5,.55)';
    for (let x = 0; x < 512; x += 8) c.fillRect(x, 0, 3, 32); // Riffelung
  });
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
}

/**
 * Wirft eine echte 3D-Münze: steigt auf, überschlägt sich, fällt auf `land` und bleibt
 * mit der gewinnenden Seite oben liegen (blau = oben bei blueUp, sonst rot).
 */
/** Startpunkt auf dem Bildschirm (px) mit Radius – dort sitzt die Münze anfangs genau so groß, mit der Vorderseite zur Kamera. */
export interface CoinFrom { x: number; y: number; r: number; w: number; h: number }
export interface CoinOpts { from?: CoinFrom; fly?: number; holdAfter?: number }
export function tossCoin(scene: THREE.Scene, anim: ((t: number) => void)[], clock: THREE.Clock, camera: THREE.Camera, land: THREE.Vector3, blueUp: boolean, onLanded: () => void, onGone?: () => void, o: CoinOpts = {}): void {
  const R = 1.0;
  const H = 0.14;
  const geo = new THREE.CylinderGeometry(R, R, H, 72, 1);
  const edge = new THREE.MeshStandardMaterial({ map: edgeTexture(), metalness: 0.85, roughness: 0.32, emissive: 0x3a2404, emissiveIntensity: 0.6 });
  const top = new THREE.MeshStandardMaterial({ map: faceTexture('ᛏ', '#3d8fe8', '#7fc4ff'), metalness: 0.35, roughness: 0.45 });
  const bottom = new THREE.MeshStandardMaterial({ map: faceTexture('ᚦ', '#d8341f', '#ff8a6a'), metalness: 0.35, roughness: 0.45 });
  // Rune aufrecht zur Kamera ausrichten (Deckel-UVs liegen quer)
  for (const [m, rot] of [[top, Math.PI / 2], [bottom, -Math.PI / 2]] as const) { m.map!.center.set(0.5, 0.5); m.map!.rotation = rot; }
  // In der dunklen Welt leuchtet die Münze aus sich heraus (wie das Medaillon der Ladeanzeige)
  for (const m of [top, bottom]) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = o.from ? 1.05 : 0; }
  edge.emissiveIntensity = o.from ? 1.4 : 0.6;
  const coin = new THREE.Mesh(geo, [edge, top, bottom]);
  coin.castShadow = true;
  const holder = new THREE.Group();
  holder.add(coin);
  scene.add(holder);
  const light = new THREE.PointLight(0xffd58a, o.from ? 16 : 6, o.from ? 8 : 5, 1.5);
  holder.add(light);
  // Bodenschatten als weicher Fleck
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(R * 1.1, 40),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.copy(land).add(new THREE.Vector3(0, 0.02, 0));
  scene.add(shadow);

  // eigene Uhr mit begrenztem Schritt: auch bei Rucklern (Shader-Aufbau, langsames Handy) läuft jede Phase sichtbar ab
  let k = 0;
  let last = -1;
  void clock;
  const FLY = o.fly ?? 1.8;
  const spins = 3;
  const finalX = blueUp ? 0 : Math.PI;
  let start = land.clone().lerp(camera.position, 0.45).add(new THREE.Vector3(0.6, 1.2, 0));
  // Ausrichtung beim Start: Deckel (lokale y-Achse) zur Kamera, Rune aufrecht
  const q0 = new THREE.Quaternion();
  const qEnd = new THREE.Quaternion().setFromEuler(new THREE.Euler(blueUp ? 0 : Math.PI, 0, 0));
  let fromScreen = false;
  const initStart = () => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.updateMatrixWorld();
    if (o.from) {
      const f = o.from;
      const ndc = new THREE.Vector3((f.x / f.w) * 2 - 1, -(f.y / f.h) * 2 + 1, 0.5).unproject(cam);
      const dir = ndc.sub(cam.position).normalize();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const depth = (R * (f.h / 2)) / (f.r * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
      start = cam.position.clone().addScaledVector(dir, depth / Math.max(0.2, dir.dot(fwd)));
      fromScreen = true;
    }
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const yAx = cam.position.clone().sub(start).normalize();
    const zAx = up.clone().sub(yAx.clone().multiplyScalar(up.dot(yAx))).normalize().negate();
    const xAx = new THREE.Vector3().crossVectors(yAx, zAx);
    q0.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAx, yAx, zAx));
  };
  const spinAxis = new THREE.Vector3(1, 0, 0);
  const qTmp = new THREE.Quaternion();
  let landed = false;
  let goneAt = -1;
  const step = (t: number) => {
    const dbg = (window as unknown as { __tfCoinT?: number }).__tfCoinT; // nur für Tests
    if (last < 0) initStart();
    if (last >= 0) k += Math.min(/[?&]rt\b/.test(location.search) ? 10 : 1 / 30, Math.max(0, t - last));
    last = t;
    if (dbg !== undefined) k = dbg;
    if (k < FLY) {
      const p = k / FLY;
      // Wurfbahn: hoch, dann mit Schwerkraft herunter (y(p) Parabel bis Bodenhöhe)
      // startet nah vor der Kamera (groß im Bild), fliegt im Bogen in den Mittelkreis
      const e = 1 - Math.pow(1 - p, 2.2);
      holder.position.lerpVectors(start, land, e);
      holder.position.y += 0.08 + Math.sin(Math.PI * Math.min(1, p * 1.15)) * 1.6 * (1 - p);
      if (fromScreen) {
        // von der Kamera weg: Ausrichtung gleitet von „Vorderseite zur Kamera“ zur Landelage, dazu ganze Umdrehungen
        const er = 1 - Math.pow(1 - p, 1.7);
        coin.quaternion.copy(q0).slerp(qEnd, er);
        qTmp.setFromAxisAngle(spinAxis, (1 - Math.pow(1 - p, 1.5)) * spins * Math.PI * 2);
        coin.quaternion.premultiply(qTmp);
        holder.rotation.y = 0;
      } else {
        coin.rotation.x = finalX + (1 - Math.pow(1 - p, 1.6)) * spins * Math.PI * 2 - spins * Math.PI * 2;
        coin.rotation.z = Math.sin(p * 9) * 0.25 * (1 - p);
        holder.rotation.y = Math.pow(1 - p, 2) * 1.4; // dreht sich ein und landet gerade
      }
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.45 * p * p;
      shadow.scale.setScalar(0.6 + 0.4 * p);
    } else if (k < FLY + 0.9) {
      // Aufprall: kleiner Hüpfer und Ausklingen des Taumelns
      const b = (k - FLY) / 0.9;
      const hop = Math.abs(Math.sin(b * Math.PI * 2.2)) * 0.22 * Math.pow(1 - b, 2);
      holder.position.set(land.x, land.y + 0.08 + hop, land.z);
      holder.rotation.y = 0;
      coin.rotation.set(finalX, 0, Math.sin(b * 18) * 0.18 * Math.pow(1 - b, 2));
    } else {
      holder.position.set(land.x, land.y + 0.08, land.z);
      coin.rotation.set(finalX, 0, 0);
      holder.rotation.y = 0;
    }
    if (o.from) {
      // nach der Landung übernimmt das Licht der Welt
      const gl = Math.max(0.12, 1.05 - Math.max(0, k - FLY) * 0.45);
      top.emissiveIntensity = bottom.emissiveIntensity = gl;
    }
    if (k >= FLY && !landed) { landed = true; onLanded(); }
    if (goneAt < 0 && k > FLY + (o.holdAfter ?? 2.4)) goneAt = k;
    if (goneAt > 0) {
      // Ausblenden: Münze sinkt ein und verblasst
      const g = Math.min(1, (k - goneAt) / 0.8);
      for (const m of [edge, top, bottom]) { m.transparent = true; m.opacity = 1 - g; }
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - g);
      light.intensity = (o.from ? 16 : 6) * (1 - g);
      holder.position.y = land.y + 0.06 - g * 0.05;
      if (g >= 1) {
        scene.remove(holder, shadow);
        geo.dispose();
        const i = anim.indexOf(step);
        if (i >= 0) anim.splice(i, 1);
        onGone?.();
      }
    }
  };
  anim.push(step);
}
