// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// GP-200 .prst codec. Reads 1224-byte files and the older 1176-byte ones; always writes 1224.
import { finite, readText, toAscii } from './gp5.js';
export const SIZE = 1224, OLD_SIZE = 1176;
export const SLOTS = ['PRE', 'WAH', 'DST', 'AMP', 'NR', 'CAB', 'EQ', 'MOD', 'DLY', 'RVB', 'VOL'];
export const NAME_MAX = 16;
const PARAMS = 15;
const O = { id: 0x1c, bpm: 0x36, volume: 0x38, pan: 0x3b, name: 0x44, send: 0x92, ret: 0x93, order: 0x94, block: 0xa0, exp: 0x3b8, qa: 0x448, ctrl: 0x460 };
export const EXP_NAMES = ['EXP 1A-1', 'EXP 1A-2', 'EXP 1A-3', 'EXP 1B-1', 'EXP 1B-2', 'EXP 1B-3', 'EXP 2-1', 'EXP 2-2', 'EXP 2-3'];
// What an untouched patch uses: EXP 1A = volume, EXP 1B = wah position.
const EXP_DEFAULT = { 0: [10, 0], 3: [1, 3] };

export const isGp200 = (b) => b.length > 0x14 && readText(b, 0, 4) === 'TSRP' && readText(b, 0x10, 4) === '2-PG';
const byteSum = (b, end) => { let s = 0; for (let i = 0; i < end; i++) s += b[i]; return s >>> 0; };

export function decode(b) {
  if (b.length !== SIZE && b.length !== OLD_SIZE) throw new Error(`This GP-200 file is ${b.length} bytes; the converter reads ${SIZE} or ${OLD_SIZE}. Files with extra embedded data are not supported yet.`);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = b.length === SIZE ? 8 : 4;
  const blocks = SLOTS.map(() => null);
  for (let k = 0; k < 11; k++) {
    const at = O.block + 72 * k, slot = b[at + 4];
    if (v.getUint32(at, true) !== 0x00440014 || slot > 10 || blocks[slot]) throw new Error('This GP-200 file has a layout the converter does not know yet.');
    blocks[slot] = { id: v.getUint32(at + 8, true), on: b[at + 5] === 1, params: Array.from({ length: PARAMS }, (_, i) => finite(v.getFloat32(at + 12 + 4 * i, true))) };
  }
  // Some older factory files repeat or omit an entry; keep what is valid and append the rest.
  const order = [];
  for (const x of [...b.subarray(O.order, O.order + 11), ...SLOTS.keys()]) if (x < 11 && !order.includes(x)) order.push(x);
  return {
    device: 'gp200', name: readText(b, O.name, 16), bpm: v.getUint16(O.bpm, true), volume: v.getUint16(O.volume, true), pan: v.getInt8(O.pan),
    fxLoop: [b[O.send], b[O.ret]], order, blocks,
    exp: EXP_NAMES.map((name, i) => ({ name, slot: b[O.exp + 16 * i + 5], param: v.getUint16(O.exp + 16 * i + 6, true), isDefault: b[O.exp + 16 * i + 5] === 0xff || (EXP_DEFAULT[i] || []).join() === [b[O.exp + 16 * i + 5], v.getUint16(O.exp + 16 * i + 6, true)].join() })),
    author: readText(b, 0x54, 16),
    quickKnobs: [0, 1, 2].map((i) => ({ slot: b[O.qa + 8 * i + 5], param: b[O.qa + 8 * i + 6] })),
    switches: Array.from({ length: n }, (_, i) => v.getUint32(O.ctrl + 12 * i + 8, true)),
    warnings: v.getUint32(b.length - 4, false) === byteSum(b, b.length - 4) ? [] : ['The checksum in this file is wrong, so it may be damaged. Check the values below.'],
  };
}

export function encode(p, { stamp = Math.floor(Date.now() / 1000) } = {}) {
  const b = new Uint8Array(SIZE), v = new DataView(b.buffer);
  const hex = (at, s) => b.set(s.match(/../g).map((h) => parseInt(h, 16)), at);
  hex(0, '545352500000000000000006'); hex(0x10, '322d504700010100');
  v.setUint32(O.id, stamp, true);
  v.setUint32(0x20, 0x28, true); v.setUint32(0x24, 0x494, true); hex(0x28, '4d524150'); v.setUint32(0x2c, 0x494, true);
  hex(0x30, '02005800');
  v.setUint16(O.bpm, p.bpm, true); v.setUint16(O.volume, p.volume, true); v.setInt8(O.pan, p.pan || 0);
  b.set([...toAscii(p.name, NAME_MAX)].map((c) => c.charCodeAt(0)), O.name);
  hex(0x8c, '08001000'); b[O.send] = p.fxLoop[0]; b[O.ret] = p.fxLoop[1]; b.set(p.order, O.order);
  p.blocks.forEach((x, k) => {
    const at = O.block + 72 * k;
    hex(at, '14004400'); b[at + 4] = k; b[at + 5] = x.on ? 1 : 0; b[at + 6] = PARAMS;
    v.setUint32(at + 8, x.id, true);
    x.params.slice(0, PARAMS).forEach((y, i) => v.setFloat32(at + 12 + 4 * i, y, true));
  });
  for (let i = 0; i < 9; i++) {
    const at = O.exp + 16 * i, d = EXP_DEFAULT[i];
    hex(at, '0c000c00'); b[at + 4] = (Math.floor(i / 3) << 4) | (i % 3); b[at + 5] = d ? d[0] : 0xff;
    v.setUint16(at + 6, d ? d[1] : 0, true); v.setFloat32(at + 8, 100, true);
  }
  [0xff, 0xff, 0x0b].forEach((t, i) => { const at = O.qa + 8 * i; hex(at, '10000400'); b[at + 4] = i; b[at + 5] = t; });
  for (let i = 0; i < 8; i++) {
    const at = O.ctrl + 12 * i, m = p.switches[i] || 0;
    hex(at, '0f000800'); b[at + 4] = i; v.setUint32(at + 8, m, true);
    b[at + 5] = m && p.blocks.every((x, k) => !((m >>> k) & 1) || x.on) ? 1 : 0;
  }
  v.setUint32(0x4c0, 0x4c0, true);
  v.setUint32(SIZE - 4, byteSum(b, SIZE - 4), false);
  return b;
}
