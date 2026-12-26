// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import { convertParams, defaults, paramsOf } from '../site/js/convert.js';
import { curve, distance } from '../site/js/eq.js';

const HYPER = 0x01000043, GUITAR2 = 0x01000036;
const bands = (device, id) => paramsOf(device, id).filter((p) => /Hz$/.test(p.n)).map((p) => ({ hz: parseFloat(p.n) * (/k/.test(p.n) ? 1000 : 1), max: p.max }));
const hyper = (values, volume = 50) => Object.assign(defaults('gp200', HYPER), [...values, volume]);
const toGuitar2 = (values, volume) => convertParams('gp200', HYPER, hyper(values, volume), 'gp5', GUITAR2, 120);

test('Hyper EQ gives the settings chosen in the listening test, and names what is out of range', () => {
  const r = toGuitar2([-8, -6, -2, 0, 2, 5, 3, 2, 0, -9]);
  assert.deepEqual(r.params.slice(0, 6), [-20, 5, 22, 11, 0, 50]);
  assert.ok(r.changes.some((n) => /range: 31Hz -8, 16kHz -9$/.test(n)), r.changes.join('; '));
});

test('a flat EQ stays flat, volume carries over, and nothing is reported as out of range', () => {
  const r = toGuitar2(new Array(10).fill(0), 62);
  assert.deepEqual(r.params.slice(0, 6), [0, 0, 0, 0, 0, 62]);
  assert.ok(!r.changes.some((n) => /range/.test(n)));
});

test('fitted curves stay within range and land closer than a flat EQ, even at extremes', () => {
  const from = bands('gp200', HYPER), to = bands('gp5', GUITAR2);
  for (const v of [new Array(10).fill(12), new Array(10).fill(-12), [-12, -12, -6, -3, -6, 0, 0, 0, 0, 0], [0, 0, 0, 0, 1, -3, -6, -9, -11, 0], [12, -12, 12, -12, 12, -12, 12, -12, 12, -12]]) {
    const out = toGuitar2(v).params.slice(0, 5), want = curve(from, v);
    assert.ok(out.every((x) => Number.isInteger(x) && Math.abs(x) <= 50), out.join());
    assert.ok(distance(want, curve(to, out)) < distance(want, curve(to, [0, 0, 0, 0, 0])), v.join());
  }
});
