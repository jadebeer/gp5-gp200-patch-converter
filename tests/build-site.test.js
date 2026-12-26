// SPDX-FileCopyrightText: 2026 Johannes de Beer
// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildSite } from '../tools/build-site.js';

test('published files get an address per version, and every import resolves', (t) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'site-'));
  t.after(() => fs.rmSync(out, { recursive: true }));
  buildSite(out, 'abc1234');
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /href="v\/abc1234\/css\/style\.css"/);
  assert.match(html, /src="v\/abc1234\/js\/app\.js"/);
  assert.match(html, /href="https:\/\/github\.com\/jadebeer/); // outside links stay as they are
  const seen = new Set(), follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const [, to] of fs.readFileSync(file, 'utf8').matchAll(/from '(\.[^']+)'/g)) follow(path.resolve(path.dirname(file), to));
  };
  follow(path.join(out, 'v/abc1234/js/app.js'));
  assert.ok(seen.size >= 6, `only ${seen.size} modules found`);
  assert.throws(() => buildSite(out, 'abc1234'), /not empty/);
  assert.throws(() => buildSite(path.join(out, 'x'), '../bad'), /version/);
});
