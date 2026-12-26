// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { GP5, GP200 } from '../site/data/catalog.js';
import { TO_GP5, TO_GP200, NOT_SAME, SLOT_FALLBACK_GP5, CAB_FOR_AMP } from '../site/data/substitutions.js';
import * as gp5 from '../site/js/gp5.js';
import * as gp200 from '../site/js/gp200.js';
import { blank, changeModel, convert, defaults, isSnapTone, isUserIr, paramsOf, read, write } from '../site/js/convert.js';

const set = (p, slot, id, params = {}, on = true) => { p.blocks[slot] = { id, on, params: Object.assign(defaults(p.device, id), params) }; };
const make = (device, name = 'Test') => Object.assign(blank(device), { name, exp: [] });
const row = (r, slot) => r.rows.find((x) => x.slot === slot);

test('GP-5 file has the right size, header and a valid checksum', () => {
  const b = write(make('gp5'));
  assert.equal(b.length, 507);
  assert.equal(gp5.crc8(b.subarray(0x15)), b[0x14]);
  assert.deepEqual(read(b).warnings, []);
});
test('GP-200 file has the right size and a valid checksum', () => {
  const b = write(make('gp200'), { stamp: 1 });
  assert.equal(b.length, 1224);
  assert.deepEqual(read(b).warnings, []);
  b[0x44] ^= 1;
  assert.equal(read(b).warnings.length, 1);
});
test('unknown, GP-50 and cut-off files are refused', () => {
  assert.throws(() => read(new Uint8Array(600)), /not a GP-5 or GP-200/);
  assert.throws(() => read(new TextEncoder().encode('GP-50\0\0\0')), /GP-50/);
  assert.throws(() => read(write(make('gp5')).subarray(0, 400)), /400 bytes/);
});

test('every GP-200-only effect has a decision, and every target exists', () => {
  const user = (id) => isSnapTone(id) || isUserIr(id);
  for (const id of Object.keys(GP200).map(Number)) if ((!GP5[id] || NOT_SAME.has(id)) && !user(id) && id !== 0x06000003) assert.ok(TO_GP5[id], `0x${id.toString(16)} ${GP200[id].n}`);
  for (const id of Object.keys(GP5).map(Number)) if ((!GP200[id] || NOT_SAME.has(id)) && !user(id)) assert.ok(TO_GP200[id], GP5[id].n);
  for (const [id, r] of Object.entries(TO_GP5)) { assert.ok(GP200[id], id); for (const t of r[2]) assert.ok(GP5[t], `${id} -> ${t.toString(16)}`); }
  for (const [id, r] of Object.entries(TO_GP200)) { assert.ok(GP5[id], id); for (const t of r[2]) assert.ok(GP200[t], `${id} -> ${t.toString(16)}`); }
  for (const l of Object.values(SLOT_FALLBACK_GP5)) for (const t of l) assert.ok(GP5[t]);
  for (const [a, c] of Object.entries(CAB_FOR_AMP)) assert.ok(GP5[a] && GP5[c] && GP200[c]);
});

test('Ping Pong: time and feedback swap position, long times are limited', () => {
  const p = make('gp200'); set(p, 8, 0x0b000004, { 0: 25, 1: 40, 2: 1400 });
  const r = convert(p);
  assert.deepEqual(r.patch.blocks[7].params.slice(0, 3), [25, 500, 40]);
  assert.equal(row(r, 8).status, 'adjusted');
  assert.deepEqual(convert(r.patch).patch.blocks[8].params.slice(0, 3), [25, 40, 500]);
});
test('tempo-synced time and rate become fixed values', () => {
  const p = make('gp200'); p.bpm = 100;
  set(p, 8, 0x0b000000, { 1: 8, 3: 1 }); // 1/8D at 100 BPM
  set(p, 7, 0x04000000, { 1: 4, 3: 1 }); // 1/4 at 100 BPM
  const r = convert(p);
  assert.equal(r.patch.blocks[7].params[1], 450);
  assert.equal(r.patch.blocks[6].params[1], 1.7);
});
test('a synced time over the limit is halved so it stays in rhythm', () => {
  const p = make('gp200'); p.bpm = 60; set(p, 8, 0x0b000004, { 2: 4, 3: 1 });
  assert.equal(convert(p).patch.blocks[7].params[1], 500);
});
test('same ID but different gear is swapped, not copied', () => {
  const p = make('gp5'); set(p, 2, 0x03000022, { 0: 70, 1: 60 });
  const r = convert(p);
  assert.equal(r.patch.blocks[2].id, 0x03000026);
  assert.deepEqual(r.patch.blocks[2].params.slice(0, 2), [70, 60]);
  assert.equal(row(r, 2).status, 'swapped');
});
test('two effects wanting one block: exact match wins, the other finds another block', () => {
  const p = make('gp200'); set(p, 0, 0x03000009); set(p, 2, 0x03000000);
  const r = convert(p);
  assert.equal(r.patch.blocks[2].id, 0x03000000);
  assert.equal(r.patch.blocks[1].id, 0x0b);
});
test('an effect in its own block beats one moved in from elsewhere', () => {
  const p = make('gp5'); set(p, 1, 0x01000029); set(p, 6, 0x04000000);
  const r = convert(p);
  assert.equal(r.patch.blocks[7].id, 0x04000000);
  assert.equal(row(r, 1).status, 'lost');
});
test('user IR gets a cab that suits the amp; SnapTone is reported', () => {
  const p = make('gp5'); set(p, 3, 0x07000014); set(p, 4, 0x0a100002); set(p, 9, 0x0f000003);
  const r = convert(p);
  assert.equal(r.patch.blocks[5].id, 0x0a000011);
  assert.equal(row(r, 9).status, 'lost');
});
test('GP-5 order keeps its core together and preserves the rest', () => {
  const p = make('gp200'); for (const [s, id] of [[0, 0], [3, 0x07000001], [7, 0x04000000], [8, 0x0b000000]]) set(p, s, id);
  p.order = [7, 0, 1, 2, 3, 4, 5, 6, 9, 8, 10];
  const o = convert(p).patch.order;
  assert.equal([...o].sort((a, b) => a - b).join(), '0,1,2,3,4,5,6,7,8,9');
  assert.ok(o.join().includes(gp5.CORE.join()));
  assert.ok(o.indexOf(6) < o.indexOf(1) && o.indexOf(1) < o.indexOf(3) && o.indexOf(7) > o.indexOf(5));
});
test('a volume block driven by the expression pedal never lowers patch volume', () => {
  const p = make('gp200'); p.blocks[10].params[0] = 0;
  assert.equal(convert(p).patch.volume, 0); // set by hand: respected
  const saved = read(write(p)); // files carry EXP 1 -> volume by default
  const r = convert(saved);
  assert.equal(r.patch.volume, 50);
  assert.ok(r.notes.some((n) => /expression pedal controls volume/.test(n)));
});
test('quick-access knobs and author are reported as not moved', () => {
  const b = write(make('gp200')); b[0x44d] = 7; b[0x44e] = 1; b[0x54] = 0x4a;
  const { notes } = convert(gp200.decode(b));
  assert.ok(notes.some((n) => /knob 1 → A-Chorus \(Rate\)/.test(n)) && notes.some((n) => /Author name “J”/.test(n)));
});
test('changing a model keeps matching knobs', () => {
  const p = make('gp200'); set(p, 3, 0x07000035, { 0: 77 });
  changeModel(p, 3, 0x0700004e);
  assert.equal(p.blocks[3].params[0], 77);
});

// Optional: point PATCHES at a folder of real .prst files to check them all.
test('real patches convert cleanly', { skip: !process.env.PATCHES && 'set PATCHES=/folder to run' }, () => {
  const files = fs.readdirSync(process.env.PATCHES, { recursive: true }).filter((f) => f.endsWith('.prst'));
  let n = 0;
  for (const f of files) {
    const b = new Uint8Array(fs.readFileSync(path.join(process.env.PATCHES, f)));
    if (!gp200.isGp200(b) && !(gp5.isGp5(b) && b.length === 507)) continue;
    const p = read(b);
    if (p.device === 'gp5') assert.deepEqual(write(p), b, f);
    const { patch } = convert(p), back = read(write(patch));
    assert.deepEqual(back.order, patch.order, f);
    patch.blocks.forEach((x) => { for (const q of paramsOf(patch.device, x.id)) assert.ok(x.params[q.i] >= q.min - 1e-6 && x.params[q.i] <= q.max + 1e-6, `${f} ${q.n}`); });
    n++;
  }
  assert.ok(n > 0);
  console.log(n, 'real patches checked');
});
