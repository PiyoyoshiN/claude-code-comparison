export const W = 448, H = 252, HZ = 50, TAU = Math.PI * 2;
export const REWIND_TICKS = 58;
export const FRAME = { swing: 1, heavy: 2, dashStart: 4, dashing: 8, walking: 16 };
export function random(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = Math.imul(value ^ (value >>> 15), value | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
export const packAngle = angle => Math.round(angle * 65536 / TAU) & 65535;
export const unpackAngle = angle => angle * TAU / 65536;
export const snap = n => Math.round(n * 32) / 32;
