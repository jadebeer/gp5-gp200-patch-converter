// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// Conversion engine. Pure functions: patch in, new patch plus a full account of what happened out.
import { fitCurve } from './eq.js';
import { GP5, GP200 } from '../data/catalog.js';
import { TO_GP5, TO_GP200, NOT_SAME, SLOT_FALLBACK_GP5, CAB_FOR_AMP } from '../data/substitutions.js';
import * as gp5 from './gp5.js';
import * as gp200 from './gp200.js';

export const PEDALS = {
  gp5: { name: 'GP-5', fx: GP5, slots: gp5.SLOTS, codec: gp5, params: 8, bpm: [40, 260] },
  gp200: { name: 'GP-200', fx: GP200, slots: gp200.SLOTS, codec: gp200, params: 15, bpm: [40, 250] },
};
export const other = (d) => (d === 'gp5' ? 'gp200' : 'gp5');
export const isSnapTone = (id) => id >>> 24 === 0x0f;
export const isUserIr = (id) => id >>> 20 === 0x0a1;
const isUserSlot = (id) => isSnapTone(id) || isUserIr(id);
const HOME5 = { NR: 4, PRE: 0, DST: 2, AMP: 3, CAB: 5, EQ: 6, MOD: 7, DLY: 8, RVB: 9 }; // GP-5 module -> GP-200 slot
const NEEDS_FIRMWARE = { 0x04000000: '1.8.0' };
const BLANK_GP5 = [0x1b, 0, 0x03000000, 0x07000001, 0x0a000001, 0x01000035, 0x04000000, 0x0b000000, 0x0c00000b, 0x0f000000];
const BLANK_GP200 = [0, 0x05000001, 0x03000000, 0x07000001, 0x1b, 0x0a000001, 0x01000035, 0x04000000, 0x0b000000, 0x0c000000, 0x06000003];

/** What a GP-200 Time/Rate knob means when its Sync switch is on, in beats. */
export const NOTES = [['1/1', 4], ['1/2', 2], ['1/2D', 3], ['1/2T', 4 / 3], ['1/4', 1], ['1/4D', 1.5], ['1/4T', 2 / 3], ['1/8', 0.5], ['1/8D', 0.75], ['1/8T', 1 / 3], ['1/16', 0.25]];

export function identify(bytes) {
  if (gp5.isGp5(bytes)) return 'gp5';
  if (gp200.isGp200(bytes)) return 'gp200';
  if (bytes.length > 5 && String.fromCharCode(...bytes.subarray(0, 4)) === 'GP-5') throw new Error('This looks like a GP-50 patch. Only the GP-5 and GP-200 are supported so far.');
  throw new Error('This is not a GP-5 or GP-200 patch. Export a .prst file from the Valeton app and try that.');
}
export const read = (bytes) => PEDALS[identify(bytes)].codec.decode(bytes);
export const write = (patch, opts) => PEDALS[patch.device].codec.encode(patch, opts);

/** Name and modelled gear of an effect. */
export function describe(device, id) {
  const f = PEDALS[device].fx[id];
  if (isSnapTone(id)) return { name: `SnapTone ${(id & 0xff) + 1}`, gear: 'NAM capture stored on the pedal' };
  if (isUserIr(id)) return { name: `User IR ${(id & 0xff) + 1}`, gear: 'Cab file stored on the pedal' };
  const table = device === 'gp200' ? TO_GP5 : TO_GP200;
  const gear = table[id]?.[0] || (device === 'gp5' || !NOT_SAME.has(id) ? GP5[id]?.g : '') || '';
  return { name: f?.n ?? `Unknown effect 0x${id.toString(16)}`, gear };
}
export const paramsOf = (device, id) => PEDALS[device].fx[id]?.p ?? [];
export const modelsFor = (device, slot) => Object.entries(PEDALS[device].fx)
  .filter(([id, f]) => (device === 'gp5' ? f.m === PEDALS.gp5.slots[slot] : f.m.includes(PEDALS.gp200.slots[slot])) && !isUserSlot(Number(id)))
  .map(([id]) => Number(id));

// ------------------------------------------------------------------ knobs

const ALIAS = { vol: 'volume', output: 'volume', level: 'volume', fuzz: 'gain', gain1: 'gain', clip: 'clipping', thre: 'threshold', fback: 'feedback', mid: 'middle', pres: 'presence', pdelay: 'predelay', damp: 'hidamp', highdamp: 'hidamp', midrange: 'midfreq', dlymix: 'mix', rmix: 'ringmix', sdepth: 'sweepdepth', srate: 'sweeprate', hipitch: 'pitchup', lowpitch: 'pitchdown', hivol: 'pitchupvol', lowvol: 'pitchdownvol', hvol: 'pitchupvol', lvol: 'pitchdownvol', saturation: 'gain', flgdepth: 'depth', flgrate: 'rate', phsdepth: 'depth', phsrate: 'rate', mixa: 'mix', timea: 'time', feedbacka: 'feedback' };
const PER_EFFECT = { 0x01000021: { low: 'lowoct', high: 'highoct' }, 0x01000023: { low: 'pitchdown', high: 'pitchup' }, 0x07000014: { gain: 'volume' } };
const key = (id, n) => { const k = n.replace(/[^\w+-]/g, '').replace(/^F\.?Back$/i, 'feedback').toLowerCase().replace('-', ''); return PER_EFFECT[id]?.[k] ?? ALIAS[k] ?? k; };
const hz = (n) => { const m = /^([\d.]+)\s*(k?)Hz$/i.exec(n); return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null; };
const round = (x, s) => Number((Math.round(x / s) * s).toFixed(2));
export const show = (p, v) => (p.o ? p.o[Math.round(v)] ?? String(v) : `${Number(v.toFixed(2))}${p.u ? ' ' + p.u : ''}`);

export function defaults(device, id) {
  const out = new Array(PEDALS[device].params).fill(0);
  for (const p of paramsOf(device, id)) if (p.i < out.length) out[p.i] = p.d;
  return out;
}

/** If this knob is locked to tempo, its note name and length in ms. */
export function syncedNote(defs, p, params, bpm) {
  if (p.sync === undefined || !(params[p.sync] >= 0.5) || !defs.some((q) => q.i === p.sync && q.o)) return null;
  const v = params[p.i];
  const at = v <= 10 ? Math.round(v) : Math.round(((v - p.min) / (p.max - p.min)) * 10);
  const [note, beats] = NOTES[Math.max(0, Math.min(10, at))];
  return { note, ms: (beats * 60000) / bpm, guessed: v > 10 };
}

/** Carry knob settings from one effect to another by meaning, never by position. */
export function convertParams(from, fromId, params, to, toId, bpm) {
  const src = paramsOf(from, fromId), dst = paramsOf(to, toId);
  const out = defaults(to, toId), changes = [], lost = [], extras = [], used = new Set(), filled = new Set();
  const bandsS = src.filter((p) => hz(p.n)), bandsD = dst.filter((p) => hz(p.n));
  if (fromId !== toId && bandsS.length > 2 && bandsD.length > 2) {
    const asBands = (l) => l.map((p) => ({ hz: hz(p.n), max: p.max }));
    fitCurve(asBands(bandsS), bandsS.map((p) => params[p.i]), asBands(bandsD)).forEach((v, k) => { out[bandsD[k].i] = v; filled.add(bandsD[k]); });
    bandsS.forEach((p) => used.add(p));
    changes.push(`${bandsS.length} EQ bands fitted to ${bandsD.length}; check the curve by ear`);
    const f = bandsD.map((p) => hz(p.n)), outside = bandsS.filter((p) => params[p.i] && (hz(p.n) < Math.min(...f) / 2 || hz(p.n) > Math.max(...f) * 2));
    if (outside.length) changes.push(`Outside the new EQ’s range: ${outside.map((p) => `${p.n} ${show(p, params[p.i])}`).join(', ')}`);
  }
  for (const p of src) {
    if (used.has(p)) continue;
    const q = dst.find((d) => !filled.has(d) && key(toId, d.n) === key(fromId, p.n) && !!d.o === !!p.o && (!p.o || d.o.length === p.o.length));
    if (!q || q.i >= out.length) {
      const neutral = p.n.endsWith('Sync') || (/^Low Cut/.test(p.n) && params[p.i] <= p.min) || (p.n === 'High Cut' && params[p.i] >= p.max) || (/Delay$|^Mod$/.test(p.n) && params[p.i] === 0);
      if (!neutral) lost.push(`${p.n} ${show(p, params[p.i])}`);
      continue;
    }
    filled.add(q);
    let v = params[p.i];
    const sync = syncedNote(src, p, params, bpm), canSync = q.sync !== undefined;
    if (sync && canSync) { out[q.i] = v; continue; } // both sides understand note values
    if (sync) {
      let ms = sync.ms;
      if (p.u === 'Hz') v = 1000 / ms;
      else {
        while (ms > q.max && ms / 2 >= q.min) ms /= 2;
        v = ms;
      }
      v = round(Math.max(q.min, Math.min(q.max, v)), q.s);
      changes.push(`${p.n} followed the tempo (${sync.note} at ${bpm} BPM); now fixed at ${show(q, v)}${p.u !== 'Hz' && ms !== sync.ms ? `, shortened to stay in rhythm because the limit is ${show(q, q.max)}` : ''}`);
      if (sync.guessed) changes.push(`${p.n} was stored in an unusual way; check it by ear`);
    } else {
      const c = Math.max(q.min, Math.min(q.max, v));
      // Out-of-range by a rounding error is not worth reporting.
      if (Math.abs(c - v) > 0.01) changes.push(`${p.n} ${show(p, v)} → ${show(q, c)} (limit)`);
      v = c;
    }
    out[q.i] = v;
  }
  for (const q of dst) if (!filled.has(q)) extras.push(q.n);
  return { params: out, changes, lost, extras };
}

// ------------------------------------------------------------------ choosing effects

function candidates(from, id, ampId) {
  const to = other(from), fx = PEDALS[to].fx, table = from === 'gp5' ? TO_GP200 : TO_GP5;
  if (isSnapTone(id)) return { list: [], reason: 'A SnapTone lives in the pedal’s memory, not in the patch file. Load the same capture on the other pedal and select it there.' };
  if (isUserIr(id)) {
    const cab = CAB_FOR_AMP[ampId];
    return { list: cab ? [{ id: cab, how: 'rough' }] : [], reason: `A user IR lives in the pedal’s memory, not in the patch file.${cab ? ' This built-in cab suits the amp.' : ''}` };
  }
  if (fx[id] && !NOT_SAME.has(id)) return { list: [{ id, how: 'same' }] };
  const row = table[id];
  if (!row) return { list: [], reason: `The converter does not know this effect.` };
  return { list: row[2].filter((x) => fx[x]).map((x, i) => ({ id: x, how: i ? 'rough' : row[1] })), reason: row[3] ?? (row[2].length ? '' : `Nothing on the ${PEDALS[to].name} does this job.`) };
}
/** Ranked suggestions for a source effect, for the "choose another" list. */
export const suggestions = (from, id, ampId) => candidates(from, id, ampId).list.map((x) => x.id);

function homeSlot(to, id, fromSlotName) {
  if (to === 'gp5') return PEDALS.gp5.slots.indexOf(GP5[id].m);
  const mods = GP200[id].m;
  return PEDALS.gp200.slots.indexOf(mods.includes(fromSlotName) ? fromSlotName : mods[0]);
}

export function blank(device) {
  const ids = device === 'gp5' ? BLANK_GP5 : BLANK_GP200;
  const p = { device, name: '', bpm: 120, volume: 50, warnings: [], blocks: ids.map((id) => ({ id, on: false, params: defaults(device, id) })) };
  if (device === 'gp5') return { ...p, order: [...gp5.DEFAULT_ORDER], switches: [7, 7] };
  p.blocks[10] = { id: BLANK_GP200[10], on: true, params: [100, ...new Array(14).fill(0)] };
  return { ...p, order: [...Array(11).keys()], switches: new Array(8).fill(0), pan: 0, fxLoop: [4, 4] };
}

/**
 * Convert a patch to the other pedal.
 * rows: one per source block { slot, on, id, params, to, status, how, notes[], lost[], extras[] }
 *   status: 'exact' | 'adjusted' (same model, something changed) | 'swapped' (different model) | 'lost'
 */
export function convert(source) {
  const from = source.device, to = other(from), S = PEDALS[from], T = PEDALS[to];
  const patch = blank(to), notes = [...source.warnings], rows = [], taken = new Map();
  patch.name = gp5.toAscii(source.name, T.codec.NAME_MAX) || 'Converted';
  if (patch.name !== source.name) notes.push(`Name shortened to “${patch.name}”: the ${T.name} fits ${T.codec.NAME_MAX} characters.`);
  patch.bpm = Math.max(T.bpm[0], Math.min(T.bpm[1], source.bpm));
  if (patch.bpm !== source.bpm) notes.push(`Tempo ${source.bpm} → ${patch.bpm} BPM (limit).`);
  patch.volume = Math.max(0, Math.min(100, source.volume));

  const isVol = (k) => from === 'gp200' && k === 10;
  if (from === 'gp200' && source.blocks[10].on && Math.round(source.blocks[10].params[0]) !== 100) {
    const v = source.blocks[10].params[0];
    if (source.exp?.some((e) => e.slot === 10 && e.param === 0)) {
      // The stored value is just where the pedal rested when the patch was saved; heel-down would mean silence.
      notes.push(`The expression pedal controls volume and was at ${Math.round(v)} when this patch was saved. The GP-5 has no pedal, so it plays at full patch volume (${patch.volume}).`);
    } else {
      patch.volume = Math.round((patch.volume * Math.max(0, Math.min(100, v))) / 100);
      notes.push(`The volume block was at ${Math.round(v)}, so patch volume was lowered from ${source.volume} to ${patch.volume}. Check the level.`);
    }
  }

  // Blocks that are on choose first, exact matches before substitutes; cabs go last because an IR's stand-in depends on the amp.
  const todo = source.blocks.map((b, slot) => ({ ...b, slot })).filter((b) => !isVol(b.slot) && !(from === 'gp5' && b.slot === 9 && !b.on));
  const atHome = (b) => { const c = candidates(from, b.id).list[0]; return !c || (to === 'gp5' ? S.slots[b.slot] === GP5[c.id].m : HOME5[S.slots[b.slot]] === homeSlot(to, c.id, S.slots[b.slot])); };
  const rank = (b) => (b.on ? 0 : 100) + (atHome(b) ? 0 : 5) + (S.slots[b.slot] === 'CAB' ? 20 : 0) + (candidates(from, b.id).list[0]?.how === 'same' ? 0 : 10);
  todo.sort((a, b) => rank(a) - rank(b) || source.order.indexOf(a.slot) - source.order.indexOf(b.slot));

  for (const b of todo) {
    const row = { slot: b.slot, on: b.on, id: b.id, params: b.params, to: null, status: 'lost', how: null, notes: [], lost: [], extras: [] };
    rows.push(row);
    const ampRow = rows.find((r) => S.slots[r.slot] === 'AMP' && r.to !== null && r.on);
    const { list, reason } = candidates(from, b.id, ampRow && patch.blocks[ampRow.to].id);
    const all = [...list];
    if (to === 'gp5') for (const x of new Set([b.id, ...list.map((c) => c.id)].flatMap((i) => SLOT_FALLBACK_GP5[i] ?? []))) all.push({ id: x, how: 'rough', fallback: true });
    const pick = all.find((c) => !taken.has(homeSlot(to, c.id, S.slots[b.slot])));
    if (!pick) {
      if (list.length) {
        const slot = homeSlot(to, list[0].id, S.slots[b.slot]), rival = taken.get(slot);
        row.notes.push(`The ${T.name} has one ${T.slots[slot]} block and ${describe(from, rival.id).name} is using it.`);
      } else row.notes.push(reason);
      continue;
    }
    const slot = homeSlot(to, pick.id, S.slots[b.slot]);
    const r = convertParams(from, b.id, b.params, to, pick.id, source.bpm);
    taken.set(slot, b);
    patch.blocks[slot] = { id: pick.id, on: b.on, params: r.params };
    Object.assign(row, { to: slot, how: pick.how, notes: r.changes, lost: r.lost, extras: r.extras });
    row.status = pick.how !== 'same' ? 'swapped' : r.changes.length || r.lost.length ? 'adjusted' : 'exact';
    if (pick.how !== 'same' && reason) row.notes.unshift(reason);
    if (pick.fallback) row.notes.unshift(`Its usual ${GP5[(list[0] ?? pick).id].m} block was taken, so a similar effect went into ${T.slots[slot]}.`);
    if (to === 'gp200' && NEEDS_FIRMWARE[pick.id]) row.notes.push(`Needs GP-200 firmware ${NEEDS_FIRMWARE[pick.id]} or newer`);
  }
  rows.sort((a, b) => source.order.indexOf(a.slot) - source.order.indexOf(b.slot));

  placeOrder(source, patch, rows, notes);
  mapSwitches(source, patch, rows, notes);
  if (from === 'gp200') {
    const knobs = (source.quickKnobs ?? []).map((q, i) => (q.slot < 11 ? `knob ${i + 1} → ${describe(from, source.blocks[q.slot].id).name}${pName(source.blocks[q.slot].id, q.param)}` : null)).filter(Boolean);
    if (knobs.length) notes.push(`Quick-access knobs were not moved: ${knobs.join(', ')}.`);
    if (source.author) notes.push(`Author name “${source.author}” was not moved: the GP-5 has no field for it.`);
    if (source.pan) notes.push('Patch pan was not moved: the GP-5 has no pan.');
    if (source.fxLoop[0] !== source.fxLoop[1]) notes.push('The FX loop position was not moved: the GP-5 has no effects loop.');
    const exp = source.exp.filter((e) => !e.isDefault && e.slot < 11);
    if (exp.length) notes.push(`Expression pedal control was not moved: ${exp.map((e) => `${e.name} → ${describe(from, source.blocks[e.slot].id).name}${pName(source.blocks[e.slot].id, e.param)}`).join(', ')}.`);
  } else if (source.blocks[9].on) notes.push('This patch gets its main sound from a SnapTone, which replaces the amp and cab on the GP-5. Pick an amp and cab below, or load the same capture on the GP-200.');
  return { source, patch, rows, notes, unused: to === 'gp200' ? unusedOnGp200(patch, rows) : [] };
}
const pName = (id, i) => { const p = paramsOf('gp200', id).find((x) => x.i === i); return p ? ` (${p.n})` : ''; };

function placeOrder(source, patch, rows, notes) {
  const placed = new Map(rows.filter((r) => r.to !== null).map((r) => [r.to, r]));
  if (patch.device === 'gp5') {
    const at = (k) => source.order.indexOf(placed.get(k).slot);
    const amp = placed.has(3) ? at(3) : source.order.indexOf(3);
    const isBefore = (k) => (placed.has(k) ? at(k) < amp : k < 2);
    const movable = gp5.DEFAULT_ORDER.filter((k) => !gp5.CORE.includes(k));
    const sort = (l) => l.map((k, i) => [k, placed.has(k) ? at(k) : k < 2 ? -1 : 99, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
    patch.order = [...sort(movable.filter(isBefore)), ...gp5.CORE, ...sort(movable.filter((k) => !isBefore(k)))];
  } else {
    const byGp5 = new Map(rows.filter((r) => r.to !== null).map((r) => [r.slot, r.to])), seq = [];
    for (const k of source.order) {
      const s = byGp5.get(k) ?? HOME5[gp5.SLOTS[k]];
      if (s !== undefined && !seq.includes(s) && (byGp5.has(k) || !placed.has(s))) seq.push(s);
    }
    seq.splice(seq.indexOf(0) + 1, 0, 1);
    for (let s = 0; s < 10; s++) if (!seq.includes(s)) seq.push(s);
    patch.order = [...seq, 10];
  }
  const live = rows.filter((r) => r.on && r.to !== null);
  const before = live.map((r) => r.to), after = patch.order.filter((k) => before.includes(k));
  if (before.join() !== after.join()) {
    notes.push('Effect order changed: the GP-5 keeps DST, AMP, CAB and EQ together. Compare the two chains above.');
  }
}

function mapSwitches(source, patch, rows, notes) {
  const bits = (m, n) => [...Array(n).keys()].filter((k) => (m >>> k) & 1);
  const move = (m) => bits(m, 11).map((k) => rows.find((r) => r.slot === k)?.to).filter((x) => x !== null && x !== undefined);
  const mask = (l) => l.reduce((m, k) => m | (1 << k), 0);
  if (source.device === 'gp5') {
    patch.switches[0] = mask(move(source.switches[0]));
    return;
  }
  const set = source.switches.map((m, i) => ({ i, to: move(m), any: m !== 0 })).filter((x) => x.any), first = set.find((x) => x.to.length);
  if (first) {
    patch.switches[0] = mask(first.to.slice(0, 3));
    notes.push(`Footswitch CTRL ${first.i + 1} now controls ${first.to.slice(0, 3).map((k) => describe('gp5', patch.blocks[k].id).name).join(', ')}.`);
  }
  const rest = set.filter((x) => x !== first).map((x) => `CTRL ${x.i + 1}`);
  if (rest.length) notes.push(`Not moved, because the GP-5 stores one footswitch assignment: ${rest.join(', ')}.`);
}

function unusedOnGp200(patch, rows) {
  const out = [];
  const empty = patch.blocks.map((b, k) => (b.on ? null : gp200.SLOTS[k])).filter(Boolean);
  if (empty.length) out.push([`Blocks still off: ${empty.join(', ')}`, 'You can switch any of them on below.']);
  for (const r of rows.filter((x) => x.on && x.to !== null)) {
    const ex = r.extras.filter((n) => n !== 'Trail');
    if (ex.length) out.push([`${describe('gp200', patch.blocks[r.to].id).name}: ${ex.join(', ')}`, 'Extra controls the GP-5 does not have, left at their default.']);
  }
  out.push(['Expression pedals', 'EXP 1 controls volume and wah by default. EXP 1 and EXP 2 can each move up to three controls.']);
  out.push(['Footswitches CTRL 2–8', 'Only CTRL 1 was set from the GP-5 patch.']);
  out.push(['FX loop, patch pan and quick knobs', 'Left at factory settings. Set these on the pedal or in Valeton’s editor.']);
  return out;
}

/** Tweaks: swap the model in one slot, keeping every knob setting that still makes sense. */
export function changeModel(patch, slot, id) {
  const b = patch.blocks[slot];
  patch.blocks[slot] = { id, on: b.on, params: convertParams(patch.device, b.id, b.params, patch.device, id, patch.bpm).params };
}
