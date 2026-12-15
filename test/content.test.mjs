import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePartner, parseProgramItem, validLink } from '../api/_lib/content.js';
import { parseShift, parseSignup } from '../api/_lib/shifts.js';
import { parsePost } from '../api/_lib/newsletter.js';

test('programmalinks: formulieren, acties, https en ankers; geen javascript:', () => {
  for (const ok of ['', 'form:brunch', 'project:verzoeknummer', 'https://barbroos.be', '#doneer', '/vrijwilligers']) assert.equal(validLink(ok), true, ok);
  for (const bad of ['form:bestaatniet', 'javascript:alert(1)', 'http://onveilig.be', 'project:Met Spatie', '#"><script>']) assert.equal(validLink(bad), false, bad);
});

test('programmaonderdeel: dag en titel verplicht, einduur UU:MM', () => {
  assert.ok(parseProgramItem({ day: '2026-12-19', title: 'Xmas Open Air', starts: '16:00', ends: '23:00' }).item);
  assert.ok(parseProgramItem({ day: '19/12', title: 'x' }).error);
  assert.ok(parseProgramItem({ day: '2026-12-19', title: '' }).error);
  assert.ok(parseProgramItem({ day: '2026-12-19', title: 'x', ends: 'laat' }).error);
  assert.equal(parseProgramItem({ day: '2026-12-19', title: 'x', link: 'form:quiz' }).item.linkLabel, 'Meer info');
});

test('partnerlogo: alleen PNG/JPG/WEBP, geen SVG, niet te groot', () => {
  const png = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;
  assert.equal(parsePartner({ name: 'Brouwerij', logo: png }).partner.logoType, 'image/png');
  assert.ok(parsePartner({ name: 'X', logo: 'data:image/svg+xml;base64,PHN2Zz4=' }).error);
  const big = `data:image/png;base64,${Buffer.alloc(500 * 1024).toString('base64')}`;
  assert.match(parsePartner({ name: 'X', logo: big }).error, /te groot/);
  assert.ok(parsePartner({ name: 'X', url: 'http://onveilig.be' }).error);
  assert.equal(parsePartner({ name: 'X', tier: 'platina' }).partner.tier, 'partner');
});

test('shift en inschrijving op een shift', () => {
  assert.ok(parseShift({ day: '2026-12-18', starts: '16:00', ends: '20:00', role: 'Bar', capacity: 3 }).shift);
  assert.ok(parseShift({ day: '2026-12-18', starts: '16u', ends: '20:00', role: 'Bar', capacity: 3 }).error);
  assert.ok(parseShift({ day: '2026-12-18', starts: '16:00', ends: '20:00', role: 'Bar', capacity: 0 }).error);
  assert.deepEqual(parseSignup({ shiftId: 's1', name: ' An ', email: 'AN@x.be', phone: '' }).signup, { shiftId: 's1', name: 'An', email: 'an@x.be', phone: '' });
  assert.ok(parseSignup({ shiftId: 's1', name: 'An', email: 'geen-mail' }).error);
});

test('bericht: titel en tekst verplicht, alinea’s blijven', () => {
  const { post } = parsePost({ title: 'Line-up bekend!', body: 'Zondag spelen ...\n\nTot dan!', published: true });
  assert.equal(post.body, 'Zondag spelen ...\n\nTot dan!');
  assert.ok(parsePost({ title: 'x', body: 'y' }).error);
});

test('voorpagina: resultaat kerstboompkes-actie van Sioen (€ 9.468,05), zichtbaar tot na het evenement', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const block = page.slice(page.indexOf('id="kerstboompkes"'), page.indexOf('id="over"'));
  assert.match(block, /€ 9\.468,05/);
  assert.match(block, /data-until="2026-12-23/);
  assert.doesNotMatch(block, /Route naar Trefpunt/);
});

test('voorpagina: cijferstrook telt drie organisaties (zonder Exit vzw)', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(page, /<strong>3<\/strong><span>Gentse organisaties die we steunen/);
});
