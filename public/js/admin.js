// Beheer: opstart, tabs, overzicht, kassa en giften, acties, inschrijvingen, QR en Claude.
import qrcode from '/vendor/qrcode.mjs';
import { $, $$, euro } from './common.js';
import { act, api, date, download, esc, setRefresher, setUnauthorizedHandler, state, store, stored, toast, toCents } from './admin-core.js';
import { renderPartners, renderPosts, renderProgram, renderShifts, wireContent } from './admin-content.js';

const STATUSES = ['nieuw', 'bevestigd', 'wachtlijst', 'geannuleerd', 'afgehandeld', 'online'];
const KINDS = {
  brunch: 'Kerstbrunch',
  quiz: 'Quiz',
  bingo: 'Bingo',
  makers: 'Makersmarkt / closet sale',
  vrijwilliger: 'Vrijwilligers',
  actie: 'Eigen acties',
  plein: 'Iets doen op het plein',
  sponsor: 'Sponsors',
  contact: 'Berichten',
};

/* ---------- inloggen ---------- */

function showLogin(message) {
  $('#app').hidden = true;
  $('#login').hidden = false;
  $('#login-error').textContent = message && state.password ? message : '';
  $('#login [name=password]').focus();
}
setUnauthorizedHandler(showLogin);

$('#login').addEventListener('submit', async (event) => {
  event.preventDefault();
  state.password = new FormData(event.target).get('password');
  try {
    await load();
    store(state.password);
  } catch {
    // showLogin toont de fout al.
  }
});

$('#logout').addEventListener('click', () => {
  state.password = '';
  store(null);
  showLogin();
});
$('#refresh').addEventListener('click', () => load().then(() => toast('Bijgewerkt')));

/* ---------- tabs (via #anker, zodat vernieuwen op dezelfde plek blijft) ---------- */

function showTab() {
  const tab = location.hash.slice(1) || 'overzicht';
  $$('[data-tab-panel]').forEach((panel) => (panel.hidden = panel.dataset.tabPanel !== tab));
  $$('#tabs a').forEach((link) => link.classList.toggle('is-active', link.hash === `#${tab}`));
}
addEventListener('hashchange', showTab);

/* ---------- tekenen ---------- */

function renderOverview() {
  const d = state.data;
  const tiles = [
    ['Totaal op de teller', euro(d.totalCents)],
    ['Van het doel', `${d.percent ?? 0}%`],
    ['Online giften', `${euro(d.onlineCents)} · ${d.onlineCount}×`],
    ['Kassa (ter plekke)', euro(d.kassaCents)],
    ['Tickets quiz en bingo', euro(d.ticketCents ?? 0)],
    ['Terugbetaald', euro(d.refundedCents ?? 0)],
    ['Accounts', String(d.users ?? 0)],
    ['Nieuwsbrief', String(d.subscriberCounts?.confirmed ?? 0)],
  ];
  for (const [kind, label] of Object.entries(KINDS)) {
    const list = d.registrations.filter((r) => r.kind === kind && r.status !== 'geannuleerd');
    const people = list.reduce((sum, r) => sum + (r.people ?? 0), 0);
    tiles.push([label, `${list.length}${people ? ` · ${people} pers.` : ''}`]);
  }
  $('#tiles').innerHTML = tiles.map(([label, value]) => `<div class="tile"><span class="muted">${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('');

  const c = d.config;
  const chips = [
    [c.stripe, c.stripe ? `Stripe (${c.stripeMode})` : 'Stripe ontbreekt'],
    [c.webhook, c.webhook ? 'Stripe-webhook' : 'Webhook ontbreekt'],
    [c.mail, c.mail ? 'Mails (Resend)' : 'Mails ontbreken'],
    [c.notifyEmail, c.notifyEmail ? `Meldingen → ${c.notifyEmail}` : 'Geen meldingsadres'],
    [c.accounts, c.accounts ? 'Accounts' : 'Accounts uit (SESSION_SECRET)'],
    [c.mcp, c.mcp ? 'Claude (MCP)' : 'MCP uit (MCP_TOKEN)'],
    [c.siteUrl, c.siteUrl ? `Domein: ${c.siteUrl}` : 'SITE_URL niet gezet'],
  ];
  $('#config').innerHTML = chips.map(([ok, label]) => `<span class="chip ${ok ? 'ok' : ''}">${esc(label)}</span>`).join('');
  const waiting = d.mailWaiting ?? 0;
  $('#mail-waiting').hidden = !waiting;
  $('#mail-waiting span').textContent = `${waiting === 1 ? '1 mail wacht' : `${waiting} mails wachten`} om te vertrekken${c.mail ? '.' : ' tot Resend ingesteld is.'}`;
  $('#flush-mail').hidden = !c.mail;

  const pending = d.registrations.filter((r) => r.kind === 'actie' && r.status === 'nieuw').length;
  const fresh = d.registrations.filter((r) => r.status === 'nieuw' && r.kind !== 'actie').length;
  setCount('actions', pending);
  setCount('registrations', fresh);
}

function setCount(name, value) {
  const badge = $(`[data-count="${name}"]`);
  badge.textContent = String(value);
  badge.hidden = !value;
}

const projectName = (slug) => state.data.projects.find((p) => p.slug === slug)?.name ?? slug;

function projectOptions(selected = 'warme-pot') {
  return state.data.projects.map((p) => `<option value="${esc(p.slug)}" ${p.slug === selected ? 'selected' : ''}>${esc(p.name)}${p.active ? '' : ' (gesloten)'}</option>`).join('');
}

function renderMoney() {
  $('#kassa-project').innerHTML = projectOptions($('#kassa-project').value || 'warme-pot');
  const kassa = state.data.donations.filter((d) => d.source === 'kassa');
  $('#kassa-table').innerHTML = kassa.length
    ? `<tr><th>Datum</th><th>Omschrijving</th><th>Voor</th><th>Bedrag</th><th></th></tr>${kassa
        .map((d) => `<tr><td>${date(d.createdAt)}</td><td>${esc(d.name)}</td><td>${esc(projectName(d.project))}</td><td>${euro(d.amountCents)}</td>
          <td><button class="linkish" data-delete-kassa="${esc(d.id)}">Wis</button></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog niets ingegeven.</td></tr>';

  const online = state.data.donations.filter((d) => d.source === 'online');
  $('#donations-table').innerHTML = online.length
    ? `<tr><th>Datum</th><th>Naam</th><th>Bedrag</th><th>Voor</th><th>Boodschap</th><th>E-mail</th><th></th></tr>${online
        .map((d) => `<tr class="${d.hidden ? 'is-hidden' : ''}"><td>${date(d.createdAt)}</td><td>${esc(d.name ?? 'anoniem')}</td>
          <td>${euro(d.amountCents)}${d.refundedCents ? `<br><span class="tag">−${euro(d.refundedCents)} terug</span>` : ''}${d.hideAmount ? '<br><span class="muted">bedrag verborgen</span>' : ''}</td>
          <td>${esc(projectName(d.project))}</td><td>${esc(d.message)}</td><td>${d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : ''}</td>
          <td><button class="linkish" data-hide-donation="${esc(d.id)}" data-hidden="${d.hidden ? '0' : '1'}">${d.hidden ? 'Toon' : 'Verberg'}</button></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog geen online giften.</td></tr>';
}

function renderProjects() {
  const pending = state.data.registrations.filter((r) => r.kind === 'actie' && r.status === 'nieuw');
  $('#pending-table').innerHTML = pending.length
    ? `<tr><th>Datum</th><th>Actie</th><th>Van</th><th>Uitleg</th><th></th></tr>${pending
        .map((r) => `<tr><td>${date(r.createdAt)}</td><td><strong>${esc(r.data.title)}</strong>${r.data.goal ? `<br><span class="muted">doel ${euro(r.data.goal * 100)}</span>` : ''}</td>
          <td>${esc(r.name)}<br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td>
          <td class="details">${esc(r.data.description)}${r.data.where ? `\n\nWaar en wanneer: ${esc(r.data.where)}` : ''}</td>
          <td><button class="btn btn-warm btn-small" data-approve="${esc(r.id)}">Zet online</button><br><button class="linkish" data-reject="${esc(r.id)}">Niet doen</button></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Geen nieuwe acties om na te kijken.</td></tr>';

  $('#projects-table').innerHTML = `<tr><th>Naam</th><th>Uitleg</th><th>Doel (€)</th><th>Volgorde</th><th>Actief</th><th>Opgehaald</th><th>Pagina</th><th></th></tr>${state.data.projects
    .map((p) => `<tr data-slug="${esc(p.slug)}">
      <td><input type="text" name="name" value="${esc(p.name)}" maxlength="60" aria-label="Naam"></td>
      <td><input type="text" name="description" value="${esc(p.description)}" maxlength="500" aria-label="Uitleg"></td>
      <td><input type="text" name="goalEur" value="${p.goalCents ? p.goalCents / 100 : ''}" style="width:80px" aria-label="Doel"></td>
      <td><input type="number" name="sort" value="${p.sort}" style="width:70px" aria-label="Volgorde"></td>
      <td><input type="checkbox" name="active" ${p.active ? 'checked' : ''} aria-label="Actief"></td>
      <td>${euro(p.totalCents)}<br><span class="muted">${p.count} online</span>${p.ownerEmail ? `<br><span class="muted">${esc(p.ownerName)} · ${esc(p.ownerEmail)}</span>` : ''}</td>
      <td><a href="/actie/${encodeURIComponent(p.slug)}" target="_blank">/actie/${esc(p.slug)}</a></td>
      <td><button class="btn btn-line btn-small" data-save-project>Bewaar</button></td></tr>`)
    .join('')}`;
}

function details(r) {
  const fields = state.specs[r.kind]?.fields ?? {};
  return Object.entries(r.data)
    .filter(([key]) => !['name', 'email', 'people', 'rules'].includes(key))
    .map(([key, value]) => `${fields[key]?.label ?? key}: ${Array.isArray(value) ? value.join(', ') : value === true ? 'ja' : value === false ? 'nee' : value}`)
    .join('\n');
}

const filteredRegistrations = () => state.data.registrations.filter((r) => !$('#kind-filter').value || r.kind === $('#kind-filter').value);

function renderRegistrations() {
  const filter = $('#kind-filter');
  const current = filter.value;
  filter.innerHTML = `<option value="">Alles (${state.data.registrations.length})</option>${Object.entries(KINDS)
    .map(([kind, label]) => `<option value="${kind}" ${kind === current ? 'selected' : ''}>${label} (${state.data.registrations.filter((r) => r.kind === kind).length})</option>`)
    .join('')}`;
  const rows = filteredRegistrations();
  const active = rows.filter((r) => r.status !== 'geannuleerd');
  const people = active.reduce((sum, r) => sum + (r.people ?? 0), 0);
  $('#kind-summary').textContent = `${active.length} actief${people ? ` · ${people} personen` : ''}`;
  $('#registrations-table').innerHTML = rows.length
    ? `<tr><th>Datum</th><th>Soort</th><th>Naam</th><th>E-mail</th><th>Aantal</th><th>Details</th><th>Status</th></tr>${rows
        .map((r) => `<tr><td>${date(r.createdAt)}</td><td>${esc(KINDS[r.kind] ?? r.kind)}</td><td>${esc(r.name)}</td>
          <td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td>${r.people ?? ''}</td><td class="details">${esc(details(r))}</td>
          <td><select data-status="${esc(r.id)}" aria-label="Status">${STATUSES.map((s) => `<option ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}</select></td></tr>`)
        .join('')}`
    : '<tr><td class="muted">Nog geen inschrijvingen.</td></tr>';
}

function renderQrShortcuts() {
  const links = [['Geefpagina', `${location.origin}/#doneer`], ['Programma', `${location.origin}/#programma`], ['Vrijwilligers', `${location.origin}/vrijwilligers`]];
  for (const p of state.data.projects.filter((p) => p.active && p.slug !== 'warme-pot')) links.push([p.name, `${location.origin}/actie/${encodeURIComponent(p.slug)}`]);
  $('#qr-shortcuts').innerHTML = `Snel: ${links.map(([label, url]) => `<button class="linkish" type="button" data-qr="${esc(url)}">${esc(label)}</button>`).join(' · ')}`;
  if (!$('#qr-url').value) $('#qr-url').value = `${location.origin}/#doneer`;
}

function renderClaude() {
  const site = state.data.config.siteUrl || location.origin;
  $('#mcp-command').textContent = `claude mcp add --transport http beestig ${site}/api/mcp --header "Authorization: Bearer <MCP_TOKEN>"`;
  $('#mcp-tools').innerHTML = (state.data.mcpTools ?? []).map((t) => `<li><strong>${esc(t.title)}</strong> <span class="muted">(${esc(t.name)})</span><br>${esc(t.description)}</li>`).join('');
}

async function load() {
  state.data = await api('GET');
  $('#login').hidden = true;
  $('#app').hidden = false;
  renderOverview();
  renderMoney();
  renderProjects();
  renderRegistrations();
  renderProgram();
  renderPosts();
  renderPartners();
  renderShifts();
  renderQrShortcuts();
  renderClaude();
  showTab();
}
setRefresher(load);

/* ---------- handelingen ---------- */

$('#kassa-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const f = new FormData(event.target);
  const cents = toCents(f.get('amount'));
  if (!Number.isInteger(cents) || cents < 1) return toast('Ongeldig bedrag.');
  const result = await act({ action: 'kassa', label: f.get('label'), amountCents: cents, project: f.get('project') }, 'Toegevoegd aan de teller');
  if (result) event.target.reset();
});

$('#project-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const f = new FormData(event.target);
  const result = await act({ action: 'project', name: f.get('name'), description: f.get('description'), goalEur: f.get('goalEur'), sort: Number(f.get('sort')), active: true }, 'Actie aangemaakt');
  if (result) event.target.reset();
});

document.addEventListener('click', async (event) => {
  const t = event.target;
  if (t.dataset.deleteKassa && confirm('Deze kassaregel wissen?')) {
    await act({ action: 'delete-kassa', id: t.dataset.deleteKassa }, 'Gewist');
  } else if (t.dataset.hideDonation) {
    await act({ action: 'hide-donation', id: t.dataset.hideDonation, hidden: t.dataset.hidden === '1' }, t.dataset.hidden === '1' ? 'Verborgen op de muur' : 'Weer zichtbaar');
  } else if (t.dataset.approve) {
    const result = await act({ action: 'approve-actie', registrationId: t.dataset.approve }, 'Actie staat online');
    if (result && !result.mailed) toast(`Online op /actie/${result.slug}. Mail niet verstuurd: laat het de indiener zelf weten.`);
  } else if (t.dataset.reject) {
    await act({ action: 'status', id: t.dataset.reject, status: 'afgehandeld' }, 'Gemarkeerd als afgehandeld');
  } else if (t.hasAttribute('data-save-project')) {
    const row = t.closest('tr');
    await act({
      action: 'project',
      slug: row.dataset.slug,
      name: row.querySelector('[name=name]').value,
      description: row.querySelector('[name=description]').value,
      goalEur: row.querySelector('[name=goalEur]').value,
      sort: Number(row.querySelector('[name=sort]').value),
      active: row.querySelector('[name=active]').checked,
    });
  } else if (t.dataset.qr) {
    $('#qr-url').value = t.dataset.qr;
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

$('#flush-mail').addEventListener('click', async () => {
  await act({ action: 'flush-mail' }, (result) => `${result.sent} verstuurd${result.waiting ? `, nog ${result.waiting} wachtend: druk nog eens` : ''}`);
});

$('#export-registrations').addEventListener('click', () => {
  download(`inschrijvingen-${$('#kind-filter').value || 'alles'}.csv`, [
    ['Datum', 'Soort', 'Naam', 'E-mail', 'Aantal', 'Status', 'Details'],
    ...filteredRegistrations().map((r) => [date(r.createdAt), KINDS[r.kind] ?? r.kind, r.name, r.email, r.people, r.status, details(r)]),
  ]);
});

$('#export-donations').addEventListener('click', () => {
  download('giften.csv', [
    ['Datum', 'Naam', 'Bedrag (EUR)', 'Terugbetaald (EUR)', 'Voor', 'Boodschap', 'E-mail', 'Bron', 'Verborgen', 'Stripe-ID'],
    ...state.data.donations.map((d) => [
      date(d.createdAt),
      d.name,
      (d.amountCents / 100).toFixed(2).replace('.', ','),
      (d.refundedCents / 100).toFixed(2).replace('.', ','),
      projectName(d.project),
      d.message,
      d.email,
      d.source,
      d.hidden ? 'ja' : '',
      d.id,
    ]),
  ]);
});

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

wireContent();
state.password = stored();
fetch('/api/register')
  .then((res) => res.json())
  .then((json) => (state.specs = json))
  .catch(() => {});
// Eerst proberen zonder wachtwoord: een ingelogde beheerder (ADMIN_EMAILS) komt meteen binnen.
load().catch(() => showLogin());
