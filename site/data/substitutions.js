// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// Closest matches for effects whose exact model is missing on the other pedal.
// Row: id: [modelled gear, closeness, target ids (best first), optional reason]
//   'close' = same circuit family or same gear under another ID;  'rough' = same job, audibly different.
//   No targets = nothing on the other pedal does this job, so the block is left off.
// These are editorial choices made from the gear each effect models. Correct them after listening tests.
const A = 0x07000000, C = 0x0a000000, D = 0x03000000, M = 0x04000000, L = 0x0b000000, R = 0x0c000000, P = 0x01000000;
const c = 'close', r = 'rough';
const PEDAL = 'It needs an expression pedal, which the GP-5 does not have.';
const ACOUSTIC = 'It imitates an acoustic instrument body; a guitar cab would sound wrong.';

export const TO_GP5 = {
  // ---- PRE
  0x03: ['Studio-style compressor', r, [0x01, 0x00]],
  0x0a: ['Xotic AC Booster', c, [0x0b, 0x1a]],
  0x0c: ['Xotic RC Booster', c, [0x0b, 0x14]],
  0x0e: ['Fortin Grind', c, [0x14, 0x1a]],
  0x19: ['Clean boost / preamp', r, [0x0b, 0x1a]],
  [P + 0x00]: ['Acoustic refiner', r, []],
  [P + 0x01]: ['Acoustic simulator', r, []],
  [P + 0x19]: ['4-step auto filter', r, [P + 0x15]],
  [P + 0x24]: ['Pitch bender', r, [], PEDAL],
  [P + 0x49]: ['Whammy-style pitch', r, [], PEDAL],
  [P + 0x4d]: ['Key-aware harmonizer', r, [], 'The GP-5 only has fixed intervals (Harmony), which would play wrong notes.'],
  [P + 0x4e]: ['Key-aware dual harmonizer', r, [], 'The GP-5 only has fixed intervals (Harmony), which would play wrong notes.'],
  [P + 0x2f]: ['Ring modulator', r, []],
  [P + 0x33]: ['Tape saturation', r, [0x1a]],
  [M + 0x2d]: ['Auto swell', r, []],
  [M + 0x2f]: ['Sound hold', r, []],
  [M + 0x30]: ['Sound freeze', r, []],
  // ---- WAH: no wah block on the GP-5, only a touch-controlled wah in PRE
  ...Object.fromEntries([[1, 'Vox V846 wah'], [8, 'Dunlop Cry Baby'], [0x0a, 'Rack-style Cry Baby'], [6, 'Classic wah'], [7, 'Bass wah']]
    .map(([k, g]) => [0x05000000 + k, [g, r, [P + 0x0f], 'The GP-5 has no pedal wah, so this one follows your picking instead.']])),
  // ---- DST
  [D + 0x01]: ['Ibanez TS9', c, [D + 0x00]],
  [D + 0x14]: ['Klon Centaur', r, [D + 0x00, 0x0b]],
  [D + 0x09]: ['Boss Blues Driver', r, [D + 0x06, 0x0b]],
  [D + 0x04]: ['Providence Stampede OD', r, [D + 0x00]],
  [D + 0x08]: ['Tube Screamer variant', c, [D + 0x00]],
  [D + 0x0a]: ['Fulltone OCD', r, [D + 0x30, D + 0x06]],
  [D + 0x0b]: ['Butler Tube Driver', r, [D + 0x06]],
  [D + 0x0e]: ['Marshall Bluesbreaker', r, [D + 0x02, 0x0b]],
  [D + 0x0f]: ['EQ-rich overdrive', r, [D + 0x06]],
  [D + 0x10]: ['Hermida Zendrive', r, [D + 0x00]],
  [D + 0x1e]: ['Paul Cochrane Timmy', r, [0x0b, D + 0x02]],
  [D + 0x1c]: ['Horizon Precision Drive', c, [D + 0x00]],
  [D + 0x50]: ['Analog.Man Prince of Tone', r, [D + 0x02, 0x0b]],
  [D + 0x26]: ['Sola Sound Tone Bender', c, [D + 0x22]],
  [D + 0x22]: ['Electro-Harmonix Big Muff', r, [D + 0x22, D + 0x2b], 'This ID exists on both pedals but is a different fuzz on each.'],
  [D + 0x2d]: ["Marshall Guv'nor", r, [D + 0x30]],
  [D + 0x2e]: ['Marshall Shredmaster', r, [D + 0x30]],
  [D + 0x32]: ['Suhr Riot', r, [D + 0x30]],
  [D + 0x52]: ['Modern British high-gain pedal', r, [D + 0x30]],
  [D + 0x3f]: ['Guitar/bass distortion', r, [D + 0x40]],
  [D + 0x44]: ['Darkglass B7K', r, [D + 0x40]],
  [D + 0x51]: ['Aguilar Tone Hammer', r, [D + 0x40]],
  // ---- AMP
  [A + 0x05]: ['Fender Deluxe', c, [A + 0x04]],
  [A + 0x09]: ['Fender Vibroverb', c, [A + 0x04]],
  [A + 0x0d]: ['Fender Silverface Twin', c, [A + 0x04]],
  [A + 0x0f]: ['Supro Dual-Tone, clean', c, [A + 0x28]],
  [A + 0x10]: ['Vox AC15', c, [A + 0x27]],
  [A + 0x48]: ['Matchless Chieftain, driven', c, [A + 0x15, A + 0x27]],
  [A + 0x4a]: ['Mesa Lone Star CH2', r, [A + 0x47, A + 0x19]],
  [A + 0x1a]: ['Bogner Shiva CH1', r, [A + 0x19]],
  [A + 0x3d]: ['Bogner Shiva CH2', r, [A + 0x6d]],
  [A + 0x43]: ['Bogner XTC blue, vintage', r, [A + 0x35, A + 0x6d]],
  [A + 0x44]: ['Bogner XTC blue, modern', r, [A + 0x35, A + 0x6d]],
  [A + 0x6e]: ['Bogner XTC red, modern', c, [A + 0x6d]],
  [A + 0x1b]: ['Dr. Z Maz 38, clean', c, [A + 0x49]],
  [A + 0x1f]: ['Grindrod PG20C', r, [A + 0x11]],
  [A + 0x7b]: ['Grindrod PG20C, bright', r, [A + 0x27]],
  [A + 0x7c]: ['Grindrod PG20C, drive', r, [A + 0x35]],
  [A + 0x22]: ['Bad Cat Hot Cat, clean', c, [A + 0x4b, A + 0x15]],
  [A + 0x23]: ['Soldano SLO100, clean', r, [A + 0x19, A + 0x47]],
  [A + 0x2b]: ['Marshall JTM45, bright', c, [A + 0x2a]],
  [A + 0x2c]: ['Marshall JTM45, jumped', c, [A + 0x2a]],
  [A + 0x2d]: ['Marshall JMP50', c, [A + 0x2f]],
  [A + 0x2e]: ['Marshall JMP50, bright', c, [A + 0x2f]],
  [A + 0x30]: ['Marshall Super Lead', c, [A + 0x2f]],
  [A + 0x4e]: ['Marshall JCM900', c, [A + 0x35]],
  [A + 0x40]: ['Friedman BE100, BE', c, [A + 0x5d, A + 0x35]],
  [A + 0x41]: ['Friedman BE100, BE', c, [A + 0x5d, A + 0x35]],
  [A + 0x5e]: ['Friedman BE100, HBE', c, [A + 0x5d]],
  ...Object.fromEntries([[0x39, 'Mark II C+'], [0x3a, 'Mark II C+'], [0x3b, 'Mark II C+'], [0x55, 'Mark IV'], [0x56, 'Mark IV'], [0x57, 'Mark IV']]
    .map(([k, g]) => [A + k, ['Mesa ' + g + ', lead', r, [A + 0x59, A + 0x68]]])),
  [A + 0x3e]: ['Orange AD30', r, [A + 0x53]],
  [A + 0x60]: ['ENGL Savage 120', c, [A + 0x5f]],
  [A + 0x66]: ['Diezel VH4 CH3', c, [A + 0x65]],
  [A + 0x6b]: ['Diezel VH4 CH4', c, [A + 0x6a]],
  0x08000075: ['Ampeg B-15', c, [A + 0x73]],
  0x08000076: ['Alembic F-2B', r, [A + 0x73]],
  // ---- NR
  0x1d: ['Gate with attack/release', c, [0x1b]],
  0x21: ['Inverse expander', c, [0x1b]],
  // ---- CAB
  [C + 0x00]: ['Supro 1x6"', r, [C + 0x01]],
  [C + 0x02]: ['Fender Princeton 1x10"', r, [C + 0x04]],
  [C + 0x14]: ['Fender Tweed 2x10"', r, [C + 0x16, C + 0x1b]],
  [C + 0x0b]: ['Fender Tweed Deluxe 1x12"', c, [C + 0x04]],
  [C + 0x03]: ['Fender Deluxe 1x12"', c, [C + 0x04]],
  [C + 0x1e]: ['Fender Bassman 4x10"', c, [C + 0x16]],
  [C + 0x0e]: ['Marshall 1x12"', r, [C + 0x13]],
  [C + 0x1f]: ['Marshall 1960AV 4x12"', c, [C + 0x22]],
  [C + 0x20]: ['Marshall Basketweave 4x12"', c, [C + 0x22], 'This ID exists on both pedals but is a different cab on each.'],
  [C + 0x21]: ['Marshall 4x12", modified', c, [C + 0x22]],
  [C + 0x30]: ['Marshall 4x12", T-75', c, [C + 0x22]],
  [C + 0x2b]: ['Marshall 4x12", 1968', c, [C + 0x22]],
  [C + 0x05]: ['Carr Rambler 1x12"', r, [C + 0x04]],
  [C + 0x06]: ['Bogner Shiva 1x12"', r, [C + 0x09]],
  [C + 0x07]: ['Bad Cat Hot Cat 1x12"', r, [C + 0x08]],
  [C + 0x10]: ['Matchless Chieftain 2x12"', r, [C + 0x0f]],
  [C + 0x0a]: ['Swart Atomic Space 1x12"', r, [C + 0x04]],
  [C + 0x0d]: ['Morgan AC-20 1x12"', r, [C + 0x08]],
  [C + 0x0c]: ['Mesa 1x12", 1980s', c, [C + 0x09]],
  [C + 0x15]: ['Boutique 2x12"', r, [C + 0x19]],
  [C + 0x17]: ['Supro 2x12"', r, [C + 0x1b]],
  [C + 0x18]: ['Matchless 2x12"', r, [C + 0x0f]],
  [C + 0x1a]: ['Fryette Deliverance 2x12"', r, [C + 0x19]],
  [C + 0x1c]: ['Two-Rock 2x12"', r, [C + 0x12]],
  [C + 0x1d]: ['2x12" with Alnico Blues', r, [C + 0x0f]],
  [C + 0x23]: ['Peavey 6505 4x12"', c, [C + 0x20]],
  [C + 0x27]: ['Bogner Uberkab 4x12"', c, [C + 0x25]],
  [C + 0x2a]: ['Hiwatt 4x12"', r, [C + 0x22]],
  [C + 0x2c]: ['WEM 4x12"', r, [C + 0x22]],
  [C + 0x2d]: ['Dumble 4x12"', r, [C + 0x12]],
  [C + 0x2f]: ['Hughes & Kettner 4x12"', r, [C + 0x26]],
  [C + 0x31]: ['Mesa Road King 4x12"', c, [C + 0x24]],
  ...Object.fromEntries([[0x32, 'David Eden 1x15"'], [0x37, 'David Eden 4x10"'], [0x33, 'SWR 1x15"'], [0x39, 'SWR 4x10"'], [0x35, 'Mesa 2x10" bass'], [0x36, 'Markbass 2x10"'], [0x34, 'Ampeg 1x15"'], [0x3b, 'Ampeg 8x10"'], [0x3a, 'Hartke bass cab']]
    .map(([k, g]) => [C + k, [g, k === 0x3b ? c : r, [C + 0x38]]])),
  ...Object.fromEntries([[0x3c, 'Dreadnought'], [0x3d, 'Dreadnought'], [0x3e, 'OM acoustic'], [0x3f, 'Jumbo acoustic'], [0x40, 'Hummingbird-style'], [0x41, 'GA acoustic'], [0x42, 'Classical guitar'], [0x43, 'Mandolin'], [0x44, 'Fretless bass'], [0x45, 'Double bass']]
    .map(([k, g]) => [C + k, [g, r, [], ACOUSTIC]])),
  // ---- EQ
  [P + 0x43]: ['10-band graphic EQ', r, [P + 0x36, P + 0x35]],
  // ---- MOD
  [M + 0x01]: ['Boss CE-1, chorus', c, [M + 0x00]],
  [M + 0x02]: ['Boss Dimension C', r, [M + 0x00]],
  [M + 0x0f]: ['Multi-voice chorus', r, [M + 0x00]],
  [M + 0x12]: ['Bass flanger', c, [M + 0x11]],
  [M + 0x14]: ['Flanger + tremolo', r, [M + 0x11]],
  [M + 0x16]: ['Boss CE-1, vibrato', c, [M + 0x15]],
  [M + 0x18]: ['Touch-sensitive vibrato', r, [M + 0x17]],
  [M + 0x1a]: ['Green BBD phaser', c, [M + 0x19]],
  [M + 0x1b]: ['EHX Small Stone', c, [M + 0x19]],
  [M + 0x1e]: ['Panning phaser', r, [M + 0x19]],
  [M + 0x20]: ['Shin-Ei Uni-Vibe', c, [M + 0x1f]],
  [M + 0x27]: ['Triangle tremolo', c, [M + 0x26]],
  [P + 0x2e]: ['Bit crusher', r, []],
  // ---- DLY
  [L + 0x1d]: ['Stereo BBD delay', c, [L + 0x01]],
  [L + 0x1f]: ['Stereo digital delay', c, [L + 0x00]],
  [L + 0x21]: ['Stereo tape delay', c, [L + 0x02]],
  [L + 0x2a]: ['Multi-tap ambience', r, [L + 0x02]],
  [L + 0x2e]: ['Multi-tap ambience', r, [L + 0x02]],
  [L + 0x0c]: ['4-head tape echo', r, [L + 0x02]],
  [L + 0x12]: ['Maxon AD900', c, [L + 0x01]],
  [L + 0x14]: ['1980s rack delay', r, [L + 0x00]],
  [L + 0x26]: ['Lo-fi delay', r, [L + 0x02]],
  [L + 0x28]: ['Reverse delay', c, [L + 0x13]],
  [L + 0x03]: ['Dual delay', r, [L + 0x04, L + 0x00]],
  [L + 0x33]: ['Pitched slice delay', r, [L + 0x00]],
  [L + 0x32]: ['Fragmented delay', r, [L + 0x00]],
  // ---- RVB
  [R + 0x03]: ['Plate reverb', c, [R + 0x10, R + 0x0f]],
  [R + 0x12]: ['Tube spring', c, [R + 0x04]],
  [R + 0x11]: ['Combo amp spring', c, [R + 0x04]],
  [R + 0x0c]: ['Club', r, [R + 0x00]],
  [R + 0x0d]: ['Concert hall', c, [R + 0x01]],
  [R + 0x0e]: ['Arena', r, [R + 0x01]],
  [R + 0x08]: ['Lush modulated reverb', r, [R + 0x15]],
  [R + 0x09]: ['Shimmer', r, [R + 0x06]],
};

export const TO_GP200 = {
  [D + 0x22]: ['Sola Sound Tone Bender Mk II', c, [D + 0x26], 'This ID exists on both pedals but is a different fuzz on each.'],
  [C + 0x20]: ['Peavey 6505 4x12"', c, [C + 0x23], 'Same modelled cab; the GP-200 stores it under a different ID.'],
  [L + 0x13]: ['Reverse delay', c, [L + 0x28]],
  [R + 0x10]: ['Large plate reverb', c, [R + 0x03]],
  [R + 0x0f]: ['Small plate reverb', c, [R + 0x03]],
  [R + 0x15]: ['Lush reverb', r, [R + 0x08]],
};

// IDs that exist on both pedals but are NOT the same model.
export const NOT_SAME = new Set([D + 0x22, C + 0x20]);

// Only used when an effect's own GP-5 slot is already taken by another block.
export const SLOT_FALLBACK_GP5 = {
  [D + 0x00]: [0x0b], [D + 0x01]: [0x0b], [D + 0x02]: [0x0b], [D + 0x06]: [0x0b],
  0x0b: [D + 0x02], 0x1a: [D + 0x02], 0x0a: [D + 0x02], 0x0c: [D + 0x02],
  [P + 0x29]: [M + 0x00],
};

// A cab that suits each amp, for when the original cab was a user IR. IDs work on both pedals.
const S = { 1: 4, 3: 0x16, 4: 0x12, 0x11: 0x0f, 0x14: 0x11, 0x15: 0x0f, 0x19: 0x19, 0x2a: 0x22, 0x2f: 0x22, 0x35: 0x22, 0x24: 0x16, 0x27: 0x0f, 0x28: 0x1b, 0x47: 0x28, 0x49: 0x0f, 0x4b: 0x0f, 0x53: 0x29, 0x65: 0x2e, 0x6a: 0x2e, 0x5f: 0x26, 0x5a: 0x24, 0x59: 0x28, 0x68: 0x24, 0x69: 0x24, 0x63: 0x26, 0x5d: 0x22, 0x6d: 0x25, 0x73: 0x38, 0x75: 0x38, 0x77: 0x38 };
export const CAB_FOR_AMP = Object.fromEntries(Object.entries(S).map(([a, k]) => [A + Number(a), C + k]));
