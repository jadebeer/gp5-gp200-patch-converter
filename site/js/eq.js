// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// Sets one graphic EQ so that its whole curve follows another's.
// Valeton publishes neither slider strength nor band width, so these are assumptions:
// full travel is 12 dB, and bands are standard peaking filters. A listening test on a
// GP-200 (December 2026, one patch) preferred this to reading the curve at each band.
const RATE = 48000, FULL_DB = 12;
const POINTS = [];
for (let f = 80; f <= 8000; f *= 2 ** (1 / 6)) POINTS.push(f); // the guitar's range

const width = (bands) => (bands.length > 5 ? 1.4 : 1); // more bands are narrower
function band(f0, db, q) {
  const A = 10 ** (db / 40), w = (2 * Math.PI * f0) / RATE, a = Math.sin(w) / (2 * q), k = -2 * Math.cos(w);
  const power = (p, x) => (p[0] + p[1] * Math.cos(x) + p[2] * Math.cos(2 * x)) ** 2 + (p[1] * Math.sin(x) + p[2] * Math.sin(2 * x)) ** 2;
  return POINTS.map((f) => { const x = (2 * Math.PI * f) / RATE; return 10 * Math.log10(power([1 + a * A, k, 1 - a * A], x) / power([1 + a / A, k, 1 - a / A], x)); });
}
/** Response in dB at each point. bands: [{ hz, max }], values: slider positions. */
export function curve(bands, values) {
  const sum = POINTS.map(() => 0);
  bands.forEach((b, i) => { if (values[i]) band(b.hz, (values[i] / b.max) * FULL_DB, width(bands)).forEach((v, j) => { sum[j] += v; }); });
  return sum;
}
export const distance = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length);

/** Slider positions on `to` whose curve is closest to `from` at `values`. */
export function fitCurve(from, values, to) {
  const want = curve(from, values);
  let best = to.map(() => 0), error = distance(want, curve(to, best));
  for (const step of [16, 8, 4, 2, 1]) {
    for (let better = true; better;) {
      better = false;
      for (let i = 0; i < to.length; i++) for (const d of [-step, step]) {
        const v = Math.max(-to[i].max, Math.min(to[i].max, best[i] + (d * to[i].max) / 50));
        const next = best.with(i, Math.round(v) + 0), e = distance(want, curve(to, next));
        if (e < error - 1e-5) { best = next; error = e; better = true; }
      }
    }
  }
  return best;
}
