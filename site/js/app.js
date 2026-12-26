// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
import { PEDALS, NOTES, blank, changeModel, convert, defaults, describe, modelsFor, other, paramsOf, read, suggestions, syncedNote, write } from './convert.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const { data, ...rest } = props, n = Object.assign(document.createElement(tag), rest);
  Object.assign(n.dataset, data);
  n.append(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  return n;
};
const STATUS = { exact: 'Exact', adjusted: 'Adjusted', swapped: 'Swapped', lost: 'Not moved' };
const MEANING = { exact: 'same model and settings', adjusted: 'same model, a setting changed', swapped: 'closest available model', lost: 'nothing suitable' };
const statusTag = (s, text) => el('span', { className: `st ${s}` }, text ?? STATUS[s]);

let state = null; // { result, edited:Set, open:Set, saved: the patch as loaded or last downloaded }

function load(patch) {
  state = { result: convert(patch), edited: new Set(), open: new Set() };
  state.saved = JSON.stringify(state.result.patch);
  document.body.classList.add('loaded');
  $('error').hidden = true;
  $('result').hidden = false;
  render();
}
function clear() {
  state = null;
  $('result').hidden = true;
  $('result').replaceChildren();
  $('error').hidden = true;
  document.body.classList.remove('loaded');
}
function startOver() {
  if (JSON.stringify(state.result.patch) !== state.saved && !confirm('Start over? Your changes to this patch haven’t been downloaded and will be lost.')) return;
  clear();
  scrollTo(0, 0);
  $('file').focus();
}
async function openFile(file) {
  try {
    if (file.size > 100000) throw new Error('This file is too large to be a patch.');
    load(read(new Uint8Array(await file.arrayBuffer())));
  } catch (e) {
    clear();
    $('error').textContent = `${file.name}: ${e.message}`;
    $('error').hidden = false;
  }
}

function render() {
  const { result } = state, { source, patch, rows } = result, S = PEDALS[source.device], T = PEDALS[patch.device];
  const live = rows.filter((r) => r.on), idle = rows.filter((r) => !r.on), count = (s) => live.filter((r) => r.status === s).length;
  const kept = live.length - count('lost');
  const mapped = new Set(rows.filter((r) => r.to !== null).map((r) => r.to));
  const spare = patch.blocks.map((_, k) => k).filter((k) => !mapped.has(k) && !(patch.device === 'gp5' && k === 9) && !(patch.device === 'gp200' && k === 10));
  const left = [...live.filter((r) => r.status === 'lost').map((r) => [describe(source.device, r.id).name, r.notes.join(' ')]),
    ...live.filter((r) => r.lost.length).map((r) => [`${describe(source.device, r.id).name}: ${r.lost.join(', ')}`, `${describe(patch.device, patch.blocks[r.to].id).name} on the ${T.name} has no such control.`])];

  $('result').replaceChildren(...[
    el('p', { className: 'restart' }, el('button', { type: 'button', className: 'btn main', id: 'restart', onclick: startOver }, 'Start over')),
    el('p', { className: 'verdict' }, `“${source.name || 'Untitled'}” from the ${S.name}: ${kept} of ${live.length} active effects made it to the ${T.name}.`),
    el('ul', { className: 'tally' }, Object.keys(STATUS).filter(count).map((s) => el('li', { title: MEANING[s] }, statusTag(s, `${count(s)} ${STATUS[s].toLowerCase()}: ${MEANING[s]}`)))),
    saveBar(patch, T),
    el('h2', {}, 'Signal chain'),
    chain(`${S.name}, original`, source), chain(`${T.name}, converted`, patch),
    result.notes.length > 0 && [el('h2', {}, 'Good to know'), list(result.notes.map((n) => [n]))],
    el('h2', {}, 'Effect by effect'),
    el('div', { className: 'rows' }, live.map((r) => rowView(r, source, patch))),
    idle.length > 0 && el('details', { className: 'group', open: state.open.has('idle'), data: { panel: 'idle' } }, el('summary', {}, `${idle.length} ${idle.length === 1 ? 'effect that was' : 'effects that were'} switched off`), el('div', { className: 'rows' }, idle.map((r) => rowView(r, source, patch)))),
    left.length > 0 && [el('h2', {}, `Left behind on the ${S.name}`), list(left)],
    result.unused.length > 0 && [el('h2', {}, `Also available on the ${T.name}, not set`), list(result.unused)],
    spare.length > 0 && [el('h2', {}, `Free blocks on the ${T.name}`), el('div', { className: 'rows' }, spare.map((k) => rowView(null, source, patch, k)))],
  ].flat(Infinity).filter(Boolean));
}
const list = (items) => el('ul', { className: 'list' }, items.map(([a, b]) => el('li', {}, a, b && el('span', {}, b))));

function chain(label, p) {
  const on = p.order.filter((k) => p.blocks[k].on && !(p.device === 'gp200' && k === 10));
  return el('div', {}, el('p', { className: 'chain-name' }, label), el('ol', { className: 'chain' }, on.length ? on.map((k) => el('li', {}, el('b', {}, describe(p.device, p.blocks[k].id).name))) : el('li', {}, 'Everything is off')));
}

function saveBar(patch, T) {
  const num = (label, key, min, max) => el('label', {}, label, el('input', { type: 'number', min, max, value: patch[key], onchange: (e) => { patch[key] = clamp(e.target.value, min, max, patch[key]); e.target.value = patch[key]; } }));
  return el('div', { className: 'save' },
    el('label', {}, `Patch name (up to ${T.codec.NAME_MAX})`, el('input', { type: 'text', maxLength: T.codec.NAME_MAX, value: patch.name, spellcheck: false, oninput: (e) => { patch.name = e.target.value.replace(/[^\x20-\x7e]/g, ''); } })),
    num('Volume', 'volume', 0, 100), num('BPM', 'bpm', ...T.bpm),
    el('button', { type: 'button', className: 'btn', id: 'undo', hidden: !state.edited.size, onclick: () => load(state.result.source) }, 'Undo my changes'),
    el('button', { type: 'button', className: 'btn main', onclick: download }, `Download for ${T.name}`));
}
const clamp = (v, min, max, old) => (v === '' || !Number.isFinite(Number(v)) ? old : Math.max(min, Math.min(max, Math.round(Number(v)))));

function fxView(device, slot, b) {
  const d = describe(device, b.id);
  return [el('div', { className: 'slot' }, PEDALS[device].slots[slot], !b.on && ' · off'), el('div', { className: 'name' }, d.name), d.gear && el('div', { className: 'gear' }, d.gear)];
}
function rowView(r, source, patch, free) {
  const slot = r ? r.to : free, edited = slot !== null && state.edited.has(slot);
  const notes = r && slot !== null ? [...r.notes, ...(r.lost.length ? [`Not carried over: ${r.lost.join(', ')}`] : [])] : [];
  return el('section', { className: 'row' },
    el('div', { className: 'fx' }, r ? fxView(source.device, r.slot, r) : el('span', { className: 'off' }, 'Nothing used this block')),
    r ? statusTag(edited ? 'edited' : r.status, edited ? 'Edited' : undefined) : statusTag(edited ? 'edited' : 'off', edited ? 'Edited' : 'Free'),
    el('div', { className: 'fx' }, slot === null ? el('p', { className: 'gear' }, r.notes.join(' ')) : [fxView(patch.device, slot, patch.blocks[slot]), editor(r, patch, slot, source)]),
    notes.length > 0 && !edited && el('ul', { className: 'why' }, notes.map((n) => el('li', {}, n))));
}

function editor(r, patch, slot, source) {
  const b = patch.blocks[slot], dev = patch.device, name = describe(dev, b.id).name;
  const touch = (redraw, from) => {
    state.edited.add(slot);
    if (redraw) return rerender();
    // Knob moves change nothing else on the page, so update in place and leave focus alone.
    const row = from.closest('.row');
    row.querySelector(':scope > .st').replaceWith(statusTag('edited', 'Edited'));
    row.querySelector('.why')?.remove();
    $('undo').hidden = false;
  };
  const all = modelsFor(dev, slot), best = r ? suggestions(source.device, r.id, patch.blocks[3].id).filter((x) => all.includes(x)) : [];
  if (!all.includes(b.id)) all.unshift(b.id);
  const opt = (id) => { const d = describe(dev, id); return el('option', { value: id, selected: id === b.id }, d.gear ? `${d.name} (${d.gear})` : d.name); };
  const model = el('select', { ariaLabel: `Model for ${PEDALS[dev].slots[slot]}`, data: { f: 'model' }, onchange: (e) => { changeModel(patch, slot, Number(e.target.value)); touch(true); } },
    best.length > 0 && el('optgroup', { label: 'Closest matches' }, best.map(opt)), el('optgroup', { label: 'All models' }, all.filter((x) => !best.includes(x)).map(opt)));
  return el('details', { open: state.open.has(String(slot)), data: { panel: slot } }, el('summary', {}, 'Tweak'),
    el('div', { className: 'edit' },
      el('label', { className: 'field' }, 'Switched on', el('input', { type: 'checkbox', checked: b.on, data: { f: 'on' }, onchange: (e) => { b.on = e.target.checked; touch(true); } })),
      el('label', { className: 'field' }, 'Model', model),
      paramsOf(dev, b.id).filter((p) => p.i < b.params.length).map((p) => knob(p, b, patch, name, touch))));
}
function knob(p, b, patch, fxName, touch) {
  const aria = `${fxName} ${p.n}`, f = `p${p.i}`;
  if (p.o) return el('label', { className: 'field' }, p.n, el('select', { data: { f }, onchange: (e) => { b.params[p.i] = Number(e.target.value); touch(true); } }, p.o.map((o, i) => el('option', { value: i, selected: i === Math.round(b.params[p.i]) }, o))));
  const sync = syncedNote(paramsOf(patch.device, b.id), p, b.params, patch.bpm);
  if (sync) return el('label', { className: 'field' }, p.n, el('select', { data: { f }, onchange: (e) => { b.params[p.i] = Number(e.target.value); touch(true); } }, NOTES.map(([n], i) => el('option', { value: i, selected: n === sync.note }, n))));
  const v = Number(b.params[p.i].toFixed(2)), same = { min: p.min, max: p.max, step: p.s, value: v };
  const range = el('input', { type: 'range', ...same, value: v, ariaLabel: aria }), num = el('input', { type: 'number', ...same, value: v, ariaLabel: `${aria}, exact value` });
  const put = (x) => { b.params[p.i] = x; touch(false, num); };
  range.oninput = () => { num.value = range.value; put(Number(range.value)); };
  num.onchange = () => { const x = num.value === '' ? b.params[p.i] : Math.max(p.min, Math.min(p.max, Number(num.value))); num.value = range.value = x; put(x); };
  return el('div', { className: 'field' }, el('span', {}, p.n, p.u && ` (${p.u})`), range, num);
}
/** Redraw after an edit without losing the focused control. */
function rerender() {
  const a = document.activeElement, rowsNow = [...document.querySelectorAll('.row')];
  const at = rowsNow.findIndex((x) => x.contains(a)), f = a?.dataset?.f;
  state.open = new Set([...document.querySelectorAll('details[open]')].map((d) => d.dataset.panel));
  render();
  if (at >= 0 && f) document.querySelectorAll('.row')[at]?.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true });
}

function download() {
  const { patch } = state.result;
  const url = URL.createObjectURL(new Blob([write(patch)], { type: 'application/octet-stream' }));
  const a = el('a', { href: url, download: `${patch.name.trim().replace(/[\\/:*?"<>|]/g, '-') || 'Converted'} (${PEDALS[patch.device].name}).prst` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  state.saved = JSON.stringify(patch);
}

function examplePatch() {
  const p = Object.assign(blank('gp200'), { name: 'Example Lead', exp: [], bpm: 110 });
  const set = (slot, id, params = {}) => { p.blocks[slot] = { id, on: true, params: Object.assign(defaults('gp200', id), params) }; };
  set(0, 0x01, { 0: 35 }); set(1, 0x05000008); set(2, 0x03000014, { 0: 42, 1: 60 }); set(3, 0x07000035, { 0: 62 }); set(4, 0x1d, { 0: 30 });
  set(5, 0x0a00001f, { 5: 80 }); set(8, 0x0b000004, { 0: 28, 1: 35, 2: 8, 3: 1 }); set(9, 0x0c000001, { 0: 22, 1: 20 });
  p.switches[0] = 0b100; p.switches[1] = 1 << 8;
  return p;
}

$('file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; });
$('example').addEventListener('click', () => load(examplePatch()));
for (const t of ['dragover', 'drop']) document.addEventListener(t, (e) => e.preventDefault());
document.addEventListener('dragover', () => $('drop').classList.add('over'));
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('drop').classList.remove('over'); });
document.addEventListener('drop', (e) => { $('drop').classList.remove('over'); const f = e.dataTransfer?.files[0]; if (f) openFile(f); });
