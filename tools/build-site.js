// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
// Copies site/ for publishing, with everything except index.html in v/<version>/.
// GitHub Pages lets browsers keep a file for 10 minutes. A new address per release
// means a page never mixes old and new files. Don Parker's Patch Manager does the same.
//   node tools/build-site.js <output folder> <version>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function buildSite(out, version) {
  if (!/^[\w.-]+$/.test(version ?? '')) throw new Error('Give a version, such as a commit ID.');
  if (fs.existsSync(out) && fs.readdirSync(out).length) throw new Error(`${out} is not empty.`);
  const site = fileURLToPath(new URL('../site/', import.meta.url)), base = path.join(out, 'v', version);
  fs.mkdirSync(base, { recursive: true });
  for (const f of fs.readdirSync(site)) if (f !== 'index.html' && !f.startsWith('.')) fs.cpSync(path.join(site, f), path.join(base, f), { recursive: true });
  let count = 0;
  const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8').replace(/\b(href|src)="(?![a-z]+:|#|\/)([^"]+)"/g, (_, attr, file) => {
    if (!fs.existsSync(path.join(base, file))) throw new Error(`index.html points to ${file}, which does not exist.`);
    count++;
    return `${attr}="v/${version}/${file}"`;
  });
  if (count < 2) throw new Error('Expected at least a stylesheet and a script in index.html.');
  fs.writeFileSync(path.join(out, 'index.html'), html);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) buildSite(process.argv[2], process.argv[3]);
