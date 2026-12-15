import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../public/js/home.js', import.meta.url), 'utf8');

test('band bovenaan: onder de cafés schuift "Met de steun van" met drankenpartners en Stad Gent', () => {
  const top = home.match(/<section class="cowork-band logo-band"[^>]*>([\s\S]*?)<\/section>/);
  assert.ok(top, 'band bovenaan gevonden');
  assert.match(top[1], /data-sponsor-band/);
  for (const logo of ['abinbev', 'coca-cola', 'logo-stad-gent']) assert.match(top[1], new RegExp(logo));
  // Sponsors uit /admin komen erbij, partners niet (die staan in "Zij steunen al").
  assert.match(js, /fillBand\(\$\('\[data-sponsor-band\]'\), partners\.filter\(\(p\) => p\.tier !== 'partner'\)\)/);
});
