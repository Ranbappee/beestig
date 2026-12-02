import qrcode from '/vendor/qrcode.mjs';
import { $, euro } from './common.js';

const KEY = 'beestig-admin';
const STATUSES = ['nieuw', 'bevestigd', 'wachtlijst', 'geannuleerd', 'afgehandeld', 'online'];
const KINDS = {
  brunch: 'Kerstbrunch',
  quiz: 'Quiz',
  bingo: 'Bingo',
  makers: 'Makersmarkt',
  vrijwilliger: 'Vrijwilligers',
  actie: 'Eigen acties',
  sponsor: 'Sponsors',
  contact: 'Berichten',
};

let password = '';
let data = null;
let specs = {};

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const date = (iso) => new Date(iso).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });
/** "312,50" · "1.250,50" · "12.5" · "1.250" → centen. */
function toCents(text) {
  let s = String(text).trim().replace(/[\s€]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Math.round(parseFloat(s) * 100);
}

function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

function store(value) {
  try {
    if (value) sessionStorage.setItem(KEY, value);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Privévenster zonder opslag: dan log je opnieuw in na herladen.
  }
}

function authHeader() {
  const bytes = new TextEncoder().encode(`beheer:${password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

async function api(method, body) {
  const res = await fetch('/api/admin', {
    method,
    headers: { authorization: authHeader(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    showLogin(json.error);
    throw new Error(json.error || 'Log opnieuw in.');
  }
  if (!res.ok) throw new Error(json.error || 'Er ging iets mis.');
  return json;
}

async function act(body, done) {
  try {
    const result = await api('POST', body);
    toast(done ?? 'Bewaard');
    await refresh();
    return result;
  } catch (error) {
    toast(error.message);
    return null;
  }
}

/* ---------- login ---------- */

function showLogin(message) {
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#login-error').textContent = message && password ? message : '';
  $('#login [name=password]').focus();
}

$('#login').addEventListener('submit', async (event) => {
  event.preventDefault();
  password = new FormData(event.target).get('password');
  try {
    await refresh();
    store(password);
  } catch {
    // showLogin toont al de fout.
  }
});

$('#logout').addEventListener('click', () => {
  password = '';
  store(null);
  showLogin();
});

/* ---------- tekenen ---------- */

function renderOverview() {
  const tiles = [
    ['Totaal op de teller', euro(data.totalCents)],
    ['Online giften', `${euro(data.onlineCents)} · ${data.onlineCount}×`],
    ['Kassa (ter plekke)', euro(data.kassaCents)],
  ];
  for (const [kind, label] of Object.entries(KINDS)) {
    const list = data.registrations.filter((r) => r.kind === kind && r.status !== 'geannuleerd');
    const people = list.reduce((sum, r) => sum + (r.people ?? 0), 0);
    tiles.push([label, `${list.length}${people ? ` · ${people} pers.` : ''}`]);
  }
  $('#tiles').innerHTML = tiles.map(([label, value]) => `<div class="tile"><span class="muted">${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');

  const c = data.config;
  const chips = [
    [c.stripe, c.stripe ? `Stripe (${c.stripeMode})` : 'Stripe ontbreekt'],
    [c.webhook, c.webhook ? 'Stripe-webhook' : 'Webhook ontbreekt'],
    [c.mail, c.mail ? 'Mails (Resend)' : 'Mails ontbreken'],
    [c.notifyEmail, c.notifyEmail ? `Meldingen → ${c.notifyEmail}` : 'Geen meldingsadres'],
    [c.siteUrl, c.siteUrl ? `Domein: ${c.siteUrl}` : 'SITE_URL niet gezet'],
  ];
  $('#config').innerHTML = chips.map(([ok, label]) => `<span class="chip ${ok ? 'ok' : ''}">${esc(label)}</span>`).join('');
}

function projectOptions(selected = 'warme-pot') {
  return data.projects.map((p) => `<option value="${esc(p.slug)}" ${p.slug === selected ? 'selected' : ''}>${esc(p.name)}${p.active ? '' : ' (gesloten)'}</option>`).join('');
}

function renderKassa() {
  $('#kassa-project').innerHTML = projectOptions($('#kassa-project').value || 'warme-pot');
  const rows = data.donations.filter((d) => d.source === 'kassa');
  const names = Object.fromEntries(data.projects.map((p) => [p.slug, p.name]));
  $('#kassa-table').innerHTML = rows.length
    ? `<tr><th>Datum</th><th>Omschrijving</th><th>Voor</th><th>Bedrag</th><th></th></tr>${rows
        .map((d) => `<tr><td>${date(d.createdAt)}</td><td>${esc(d.name)}</td><td>${esc(names[d.project] ?? d.project)}</td><td>${euro(d.amountCents)}</td>
          <td><button class="linkish" data-delete-kassa="${esc(d.id)}">Wis</button></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog niets ingegeven.</td></tr>';
}

function renderProjects() {
  // Alleen nieuwe inzendingen: wat online staat of afgehandeld is, komt hier niet meer terug.
  const pending = data.registrations.filter((r) => r.kind === 'actie' && r.status === 'nieuw');
  $('#pending-table').innerHTML = pending.length
    ? `<tr><th>Datum</th><th>Actie</th><th>Van</th><th>Uitleg</th><th></th></tr>${pending
        .map((r) => `<tr><td>${date(r.createdAt)}</td><td><strong>${esc(r.data.title)}</strong></td><td>${esc(r.name)}<br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td>
          <td class="details">${esc(r.data.description)}</td>
          <td><button class="btn btn-warm btn-small" data-approve="${esc(r.id)}">Zet online</button><br>
          <button class="linkish" data-reject="${esc(r.id)}">Niet doen</button></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Geen nieuwe acties om na te kijken.</td></tr>';

  $('#projects-table').innerHTML = `<tr><th>Naam</th><th>Uitleg</th><th>Volgorde</th><th>Actief</th><th>Opgehaald</th><th>Pagina</th><th></th></tr>${data.projects
    .map((p) => `<tr data-slug="${esc(p.slug)}">
      <td><input type="text" name="name" value="${esc(p.name)}" maxlength="60"></td>
      <td><input type="text" name="description" value="${esc(p.description)}" maxlength="300"></td>
      <td><input type="number" name="sort" value="${p.sort}" style="width:70px"></td>
      <td><input type="checkbox" name="active" ${p.active ? 'checked' : ''}></td>
      <td>${euro(p.totalCents)}<br><span class="muted">${p.count} online</span>${p.ownerEmail ? `<br><span class="muted">${esc(p.ownerName)} · ${esc(p.ownerEmail)}</span>` : ''}</td>
      <td><a href="/actie/${encodeURIComponent(p.slug)}" target="_blank">/actie/${esc(p.slug)}</a></td>
      <td><button class="btn btn-line btn-small" data-save-project>Bewaar</button></td></tr>`)
    .join('')}`;
}

function details(r) {
  const fields = specs[r.kind]?.fields ?? {};
  return Object.entries(r.data)
    .filter(([key]) => !['name', 'email', 'people'].includes(key))
    .map(([key, value]) => `${fields[key]?.label ?? key}: ${Array.isArray(value) ? value.join(', ') : value === true ? 'ja' : value === false ? 'nee' : value}`)
    .join('\n');
}

function filteredRegistrations() {
  const kind = $('#kind-filter').value;
  return data.registrations.filter((r) => !kind || r.kind === kind);
}

function renderRegistrations() {
  const filter = $('#kind-filter');
  const current = filter.value;
  filter.innerHTML = `<option value="">Alles (${data.registrations.length})</option>${Object.entries(KINDS)
    .map(([kind, label]) => `<option value="${kind}" ${kind === current ? 'selected' : ''}>${label} (${data.registrations.filter((r) => r.kind === kind).length})</option>`)
    .join('')}`;

  const rows = filteredRegistrations();
  const active = rows.filter((r) => r.status !== 'geannuleerd');
  const people = active.reduce((sum, r) => sum + (r.people ?? 0), 0);
  $('#kind-summary').textContent = `${active.length} actief${people ? ` · ${people} personen` : ''}`;

  $('#registrations-table').innerHTML = rows.length
    ? `<tr><th>Datum</th><th>Soort</th><th>Naam</th><th>E-mail</th><th>Aantal</th><th>Details</th><th>Status</th></tr>${rows
        .map((r) => `<tr><td>${date(r.createdAt)}</td><td>${esc(KINDS[r.kind] ?? r.kind)}</td><td>${esc(r.name)}</td>
          <td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td>${r.people ?? ''}</td><td class="details">${esc(details(r))}</td>
          <td><select data-status="${esc(r.id)}">${STATUSES.map((s) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog geen inschrijvingen.</td></tr>';
}

function renderDonations() {
  const names = Object.fromEntries(data.projects.map((p) => [p.slug, p.name]));
  $('#donations-table').innerHTML = data.donations.length
    ? `<tr><th>Datum</th><th>Naam</th><th>Bedrag</th><th>Voor</th><th>Boodschap</th><th>E-mail</th><th>Bron</th></tr>${data.donations
        .map((d) => `<tr><td>${date(d.createdAt)}</td><td>${esc(d.name ?? 'anoniem')}</td><td>${euro(d.amountCents)}</td><td>${esc(names[d.project] ?? d.project)}</td>
          <td>${esc(d.message)}</td><td>${d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}</td><td>${esc(d.source)}</td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog geen giften.</td></tr>';
}

function renderQrShortcuts() {
  const links = [['Doneerpagina', `${location.origin}/#doneer`], ['Programma', `${location.origin}/#programma`]];
  for (const p of data.projects.filter((p) => p.active && p.slug !== 'warme-pot')) links.push([p.name, `${location.origin}/actie/${encodeURIComponent(p.slug)}`]);
  $('#qr-shortcuts').innerHTML = `Snel: ${links.map(([label, url]) => `<button class="linkish" type="button" data-qr="${esc(url)}">${esc(label)}</button>`).join(' · ')}`;
  if (!$('#qr-url').value) $('#qr-url').value = `${location.origin}/#doneer`;
}

async function refresh() {
  data = await api('GET');
  $('#login').hidden = true;
  $('#app').hidden = false;
  renderOverview();
  renderKassa();
  renderProjects();
  renderRegistrations();
  renderDonations();
  renderQrShortcuts();
}

/* ---------- acties van de gebruiker ---------- */

$('#kassa-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const result = await act({ action: 'kassa', label: form.get('label'), amountCents: toCents(form.get('amount')), project: form.get('project') }, 'Toegevoegd aan de teller');
  if (result) event.target.reset();
});

$('#project-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const result = await act({ action: 'project', name: form.get('name'), description: form.get('description'), sort: Number(form.get('sort')), active: true }, 'Actie aangemaakt');
  if (result) event.target.reset();
});

document.addEventListener('click', async (event) => {
  const target = event.target;
  if (target.dataset.deleteKassa && confirm('Deze kassa-regel wissen?')) {
    await act({ action: 'delete-kassa', id: target.dataset.deleteKassa }, 'Gewist');
  } else if (target.dataset.approve) {
    const result = await act({ action: 'approve-actie', registrationId: target.dataset.approve }, 'Actie staat online');
    if (result && !result.mailed) toast(`Online op /actie/${result.slug}. Mail niet verstuurd: laat het de indiener zelf weten.`);
  } else if (target.dataset.reject) {
    await act({ action: 'status', id: target.dataset.reject, status: 'afgehandeld' }, 'Gemarkeerd als afgehandeld');
  } else if (target.hasAttribute('data-save-project')) {
    const row = target.closest('tr');
    await act({
      action: 'project',
      slug: row.dataset.slug,
      name: row.querySelector('[name=name]').value,
      description: row.querySelector('[name=description]').value,
      sort: Number(row.querySelector('[name=sort]').value),
      active: row.querySelector('[name=active]').checked,
    });
  } else if (target.dataset.qr) {
    $('#qr-url').value = target.dataset.qr;
    makeQr();
  }
});

document.addEventListener('change', async (event) => {
  if (event.target.dataset.status) await act({ action: 'status', id: event.target.dataset.status, status: event.target.value }, 'Status aangepast');
  if (event.target.id === 'kind-filter') renderRegistrations();
});

$('#test-mail').addEventListener('click', async () => {
  try {
    const result = await api('POST', { action: 'test-mail' });
    toast(`Testmail verstuurd naar ${result.to}`);
  } catch (error) {
    toast(error.message);
  }
});

/* ---------- CSV (puntkomma's en BOM: opent meteen goed in Excel) ---------- */

function download(filename, rows) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

$('#export-registrations').addEventListener('click', () => {
  const kind = $('#kind-filter').value || 'alles';
  download(`inschrijvingen-${kind}.csv`, [
    ['Datum', 'Soort', 'Naam', 'E-mail', 'Aantal', 'Status', 'Details'],
    ...filteredRegistrations().map((r) => [date(r.createdAt), KINDS[r.kind] ?? r.kind, r.name, r.email, r.people, r.status, details(r)]),
  ]);
});

$('#export-donations').addEventListener('click', () => {
  download('giften.csv', [
    ['Datum', 'Naam', 'Bedrag (EUR)', 'Voor', 'Boodschap', 'E-mail', 'Bron', 'Stripe-ID'],
    ...data.donations.map((d) => [date(d.createdAt), d.name, (d.amountCents / 100).toFixed(2).replace('.', ','), d.project, d.message, d.email, d.source, d.id]),
  ]);
});

/* ---------- QR ---------- */

function makeQr() {
  const url = $('#qr-url').value.trim();
  if (!url) return;
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const svg = qr.createSvgTag({ cellSize: 10, margin: 20, scalable: true });
  $('#qr-out').innerHTML = svg;
  const link = $('#qr-download');
  link.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  link.hidden = false;
}

$('#qr-form').addEventListener('submit', (event) => {
  event.preventDefault();
  makeQr();
});

/* ---------- start ---------- */

try {
  password = sessionStorage.getItem(KEY) ?? '';
} catch {
  password = '';
}
fetch('/api/register')
  .then((res) => res.json())
  .then((json) => (specs = json))
  .catch(() => {});
if (password) refresh().catch(() => {});
else showLogin();
