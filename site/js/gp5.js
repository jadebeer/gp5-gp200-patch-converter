// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// GP-5 .prst codec (507 bytes). Little-endian records behind a CRC-8.
export const SIZE = 507;
export const SLOTS = ['NR', 'PRE', 'DST', 'AMP', 'CAB', 'EQ', 'MOD', 'DLY', 'RVB', 'NS'];
export const DEFAULT_ORDER = [0, 1, 2, 9, 3, 4, 5, 6, 7, 8];
/** DST, SnapTone, AMP, CAB, EQ always stay together in this order. */
export const CORE = [2, 9, 3, 4, 5];
export const NAME_MAX = 10;
const PARAMS = 8;
const O = { crc: 0x14, name: 0x19, vol: 0x59, bpm: 0x61, mask: 0x6d, order: 0x75, fx: 0x83, params: 0xaf, fs: 0x1f3 };

// Everything that never changes: header, record tags and lengths.
const RECORDS = [
  [0x00, '47502d3500000000000000000000000000000100'], [0x15, 'ffffffff'],
  [0x29, 'ff00100001000400010000000200040' + '00a454d51'], [0x3d, '00001000011004000a0000000210040008000000'],
  [0x51, '0100100001200400'], [0x5d, '02200400'], [0x65, '0200860101300400'], [0x71, '02300a00'],
  [0x7f, '03302800'], [0xab, '04304001'], [0x1ef, '03000800'],
];

export function crc8(b) {
  let c = 0;
  for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c & 0x80 ? ((c << 1) ^ 7) & 255 : (c << 1) & 255; }
  return c;
}
export const isGp5 = (b) => b.length >= 5 && b[0] === 0x47 && b[1] === 0x50 && b[2] === 0x2d && b[3] === 0x35 && b[4] === 0;
export const toAscii = (s, n) => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').slice(0, n).trimEnd();
export const readText = (b, o, n) => { let s = ''; for (let i = o; i < o + n && b[i]; i++) s += b[i] >= 0x20 && b[i] < 0x7f ? String.fromCharCode(b[i]) : '?'; return s.trim(); };

/** Patch model: { device, name, bpm, volume, order[], blocks[{ id, on, params }], switches[mask] } */
export function decode(b) {
  if (b.length !== SIZE) throw new Error(`This GP-5 file is ${b.length} bytes; a GP-5 patch is ${SIZE}. It may be damaged.`);
  for (const [at, hex] of RECORDS.slice(4)) hex.match(/../g).forEach((h, i) => { if (b[at + i] !== parseInt(h, 16)) throw new Error('This GP-5 file has a layout the converter does not know yet.'); });
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const mask = v.getUint32(O.mask, true);
  const order = [...b.subarray(O.order, O.order + 10)];
  return {
    device: 'gp5', name: readText(b, O.name, 16), bpm: v.getUint32(O.bpm, true), volume: v.getUint32(O.vol, true),
    order: new Set(order).size === 10 && order.every((x) => x < 10) ? order : [...DEFAULT_ORDER],
    blocks: SLOTS.map((_, k) => ({
      id: v.getUint32(O.fx + 4 * k, true), on: !!((mask >>> k) & 1),
      params: Array.from({ length: PARAMS }, (_, i) => finite(v.getFloat32(O.params + 4 * (k * PARAMS + i), true))),
    })),
    switches: [v.getUint32(O.fs, true), v.getUint32(O.fs + 4, true)],
    warnings: crc8(b.subarray(0x15)) === b[O.crc] ? [] : ['The checksum in this file is wrong, so it may be damaged. Check the values below.'],
  };
}
export const finite = (x) => (Number.isFinite(x) ? x : 0);

export function encode(p) {
  const b = new Uint8Array(SIZE), v = new DataView(b.buffer);
  for (const [at, hex] of RECORDS) b.set(hex.match(/../g).map((h) => parseInt(h, 16)), at);
  b.set([...toAscii(p.name, 16)].map((c) => c.charCodeAt(0)), O.name);
  v.setUint32(O.vol, p.volume, true);
  v.setUint32(O.bpm, p.bpm, true);
  v.setUint32(O.mask, p.blocks.reduce((m, x, k) => m | (x.on ? 1 << k : 0), 0), true);
  b.set(p.order, O.order);
  p.blocks.forEach((x, k) => {
    v.setUint32(O.fx + 4 * k, x.id, true);
    x.params.slice(0, PARAMS).forEach((y, i) => v.setFloat32(O.params + 4 * (k * PARAMS + i), y, true));
  });
  v.setUint32(O.fs, p.switches[0], true);
  v.setUint32(O.fs + 4, p.switches[1], true);
  b[O.crc] = crc8(b.subarray(0x15));
  return b;
}
