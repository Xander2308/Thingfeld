/** Easing-Kurven für Animationen (k: 0..1). */
const c1 = 1.70158;
const c3 = c1 + 1;
export const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
export const inQuad = (k: number) => k * k;
export const outQuad = (k: number) => 1 - (1 - k) * (1 - k);
export const outCubic = (k: number) => 1 - Math.pow(1 - k, 3);
export const inCubic = (k: number) => k * k * k;
export const inOutCubic = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const outQuint = (k: number) => 1 - Math.pow(1 - k, 5);
export const outExpo = (k: number) => (k >= 1 ? 1 : 1 - Math.pow(2, -10 * k));
export const inOutSine = (k: number) => -(Math.cos(Math.PI * k) - 1) / 2;
export const outBack = (k: number, s = c1) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
export const inBack = (k: number) => c3 * k * k * k - c1 * k * k;
export const outElastic = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1);
/** Gedämpftes Nachschwingen um 0 (für Squash & Stretch nach einem Aufprall). */
export const wobble = (k: number, freq = 3, damp = 5) => Math.exp(-damp * k) * Math.cos(k * freq * Math.PI * 2);
/** Teilabschnitt [a,b] von k auf 0..1 abbilden. */
export const seg = (k: number, a: number, b: number) => clamp01((k - a) / (b - a));
