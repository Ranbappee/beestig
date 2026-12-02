// Beheer van de inhoud: programma, berichten en nieuwsbrief, partners, shifts en abonnees.
import { $, $$ } from './common.js';
import { act, api, date, dayName, download, esc, fillForm, state, toast } from './admin-core.js';

/* ---------- programma ---------- */

export function renderProgram() {
  const days = state.data.program;
  $('#program-days').innerHTML = days
    .map(
      (day) => `<h3>${esc(dayName(day.day))}</h3>
      <form class="row-form" data-day-form="${esc(day.day)}">
        <label class="field"><span class="label-text">Thema van de dag</span><input name="title" value="${esc(day.title)}" maxlength="80"></label>
        <label class="field"><span class="label-text">Voetnoot</span><input name="foot" value="${esc(day.foot)}" maxlength="80" placeholder="Muziek tot 23 uur"></label>
        <button class="btn btn-line btn-small" type="submit">Bewaar dag</button>
      </form>
      ${day.items
        .map(
          (item) => `<div class="item-row">
            <span class="when">${esc(item.starts)}${item.ends ? `–${esc(item.ends)}` : ''}</span>
            <span><strong>${esc(item.title)}</strong>${item.highlight ? ' ★' : ''}<br><span class="muted">${esc(item.description)}</span>${item.link ? `<br><code>${esc(item.link)}</code>` : ''}</span>
            <span class="actions-col"><button class="linkish" data-edit-item="${esc(item.id)}">Bewerk</button><button class="linkish" data-delete-item="${esc(item.id)}">Wis</button></span>
          </div>`,
        )
        .join('')}`,
    )
    .join('');
}

function findItem(id) {
  for (const day of state.data.program) {
    const item = day.items.find((i) => i.id === id);
    if (item) return { ...item, day: day.day };
  }
  return null;
}

/* ---------- berichten ---------- */

export function renderPosts() {
  const posts = state.data.posts;
  $('#posts-table').innerHTML = posts.length
    ? `<tr><th>Titel</th><th>Status</th><th>Nieuwsbrief</th><th></th></tr>${posts
        .map(
          (p) => `<tr><td><strong>${esc(p.title)}</strong><br><span class="muted">${date(p.createdAt)}</span></td>
          <td>${p.published ? 'Op de site' : 'Concept'}</td>
          <td>${p.sentAt ? `Verstuurd ${date(p.sentAt)} (${p.sentCount})` : 'Nog niet'}</td>
          <td style="white-space:nowrap"><button class="linkish" data-edit-post="${esc(p.id)}">Bewerk</button> ·
            <button class="linkish" data-test-post="${esc(p.id)}">Test</button> ·
            <button class="linkish" data-send-post="${esc(p.id)}"${p.sentAt ? ' disabled' : ''}>Verstuur</button> ·
            <button class="linkish" data-delete-post="${esc(p.id)}">Wis</button></td></tr>`,
        )
        .join('')}`
    : '<tr><td class="muted">Nog geen berichten.</td></tr>';

  const counts = state.data.subscriberCounts ?? {};
  $('#subscriber-tiles').innerHTML = [
    ['Bevestigd', counts.confirmed ?? 0],
    ['Wacht op bevestiging', counts.pending ?? 0],
    ['Uitgeschreven', counts.unsubscribed ?? 0],
  ]
    .map(([label, value]) => `<div class="tile"><span class="muted">${label}</span><strong>${value}</strong></div>`)
    .join('');
}

/* ---------- partners ---------- */

const TIERS = { diamond: 'Diamond', goud: 'Goud', zilver: 'Zilver', brons: 'Brons', partner: 'Partner' };

export function renderPartners() {
  const partners = state.data.partners;
  $('#partners-table').innerHTML = partners.length
    ? `<tr><th>Logo</th><th>Naam</th><th>Pakket</th><th>Website</th><th>Op de site</th><th></th></tr>${partners
        .map(
          (p) => `<tr><td>${p.logoUrl ? `<img class="logo-thumb" src="${esc(p.logoUrl)}" alt="">` : '<span class="muted">geen</span>'}</td>
          <td><strong>${esc(p.name)}</strong></td><td>${esc(TIERS[p.tier] ?? p.tier)}</td>
          <td>${p.url ? `<a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a>` : ''}</td>
          <td>${p.active ? 'ja' : 'nee'}</td>
          <td><button class="linkish" data-edit-partner="${esc(p.id)}">Bewerk</button> · <button class="linkish" data-delete-partner="${esc(p.id)}">Wis</button></td></tr>`,
        )
        .join('')}`
    : '<tr><td class="muted">Nog geen partners.</td></tr>';
}

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

/* ---------- shifts ---------- */

export function renderShifts() {
  const shifts = state.data.shifts;
  $('#shifts-list').innerHTML = shifts.length
    ? shifts
        .map((s) => {
          const active = s.signups.filter((g) => g.status !== 'geannuleerd');
          return `<div class="item-row">
            <span class="when">${esc(dayName(s.day).split(' ').slice(0, 2).join(' '))}<br>${esc(s.starts)}–${esc(s.ends)}</span>
            <span><strong>${esc(s.role)}</strong> · ${active.length}/${s.capacity} ingevuld${s.notes ? `<br><span class="muted">${esc(s.notes)}</span>` : ''}
              ${s.signups.length ? `<br>${s.signups.map((g) => `<span class="${g.status === 'geannuleerd' ? 'muted' : ''}">${esc(g.name)}${g.phone ? ` (${esc(g.phone)})` : ''} <select data-signup-status="${esc(g.id)}" aria-label="Status van ${esc(g.name)}">${['ingeschreven', 'bevestigd', 'geannuleerd'].map((st) => `<option ${st === g.status ? 'selected' : ''}>${st}</option>`).join('')}</select></span>`).join('<br>')}` : ''}</span>
            <span class="actions-col"><button class="linkish" data-edit-shift="${esc(s.id)}">Bewerk</button><button class="linkish" data-delete-shift="${esc(s.id)}">Wis</button></span>
          </div>`;
        })
        .join('')
    : '<p class="muted">Nog geen shifts. Voeg er hieronder een toe.</p>';
}

/* ---------- formulieren en knoppen ---------- */

export function wireContent() {
  const itemForm = $('#item-form');
  itemForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const f = new FormData(itemForm);
    const result = await act({
      action: 'program-item',
      id: f.get('id') || undefined,
      day: f.get('day'),
      starts: f.get('starts'),
      ends: f.get('ends'),
      title: f.get('title'),
      description: f.get('description'),
      link: f.get('link'),
      linkLabel: f.get('linkLabel'),
      sort: Number(f.get('sort')),
      highlight: f.has('highlight'),
    });
    if (result) {
      itemForm.reset();
      itemForm.elements.id.value = '';
      $('#item-form-title').textContent = 'Onderdeel toevoegen';
    }
  });
  itemForm.addEventListener('reset', () => {
    itemForm.elements.id.value = '';
    $('#item-form-title').textContent = 'Onderdeel toevoegen';
  });

  const postForm = $('#post-form');
  postForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const f = new FormData(postForm);
    const result = await act({ action: 'post', id: f.get('id') || undefined, title: f.get('title'), body: f.get('body'), published: f.has('published') });
    if (result) {
      postForm.reset();
      postForm.elements.id.value = '';
      $('#post-form-title').textContent = 'Nieuw bericht';
    }
  });
  postForm.addEventListener('reset', () => {
    postForm.elements.id.value = '';
    $('#post-form-title').textContent = 'Nieuw bericht';
  });

  const partnerForm = $('#partner-form');
  partnerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const f = new FormData(partnerForm);
    const file = f.get('logo');
    let logo;
    if (file && file.size) {
      if (file.size > 400 * 1024) return toast('Logo is te groot (max. 400 kB).');
      logo = await readFile(file);
    }
    const result = await act({ action: 'partner', id: f.get('id') || undefined, name: f.get('name'), tier: f.get('tier'), url: f.get('url'), sort: Number(f.get('sort')), active: f.has('active'), logo });
    if (result) {
      partnerForm.reset();
      partnerForm.elements.id.value = '';
      $('#partner-form-title').textContent = 'Partner toevoegen';
    }
  });

  const shiftForm = $('#shift-form');
  shiftForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const f = new FormData(shiftForm);
    const result = await act({ action: 'shift', id: f.get('id') || undefined, day: f.get('day'), starts: f.get('starts'), ends: f.get('ends'), role: f.get('role'), capacity: Number(f.get('capacity')), notes: f.get('notes') });
    if (result) {
      shiftForm.elements.id.value = '';
      $('#shift-form-title').textContent = 'Shift toevoegen';
    }
  });
  shiftForm.addEventListener('reset', () => {
    shiftForm.elements.id.value = '';
    $('#shift-form-title').textContent = 'Shift toevoegen';
  });

  $$('#program-days').forEach((root) =>
    root.addEventListener('submit', async (event) => {
      const form = event.target.closest('[data-day-form]');
      if (!form) return;
      event.preventDefault();
      await act({ action: 'program-day', day: form.dataset.dayForm, title: form.elements.title.value, foot: form.elements.foot.value }, 'Dag bewaard');
    }),
  );

  document.addEventListener('click', async (event) => {
    const t = event.target;
    if (t.dataset.editItem) {
      const item = findItem(t.dataset.editItem);
      $('#item-form-title').textContent = `Bewerk: ${item.title}`;
      fillForm(itemForm, { ...item, linkLabel: item.linkLabel });
    } else if (t.dataset.deleteItem && confirm('Dit onderdeel uit het programma wissen?')) {
      await act({ action: 'program-item-delete', id: t.dataset.deleteItem }, 'Gewist');
    } else if (t.dataset.editPost) {
      const post = state.data.posts.find((p) => p.id === t.dataset.editPost);
      $('#post-form-title').textContent = `Bewerk: ${post.title}`;
      fillForm(postForm, post);
    } else if (t.dataset.testPost) {
      try {
        const result = await api('POST', { action: 'post-send', id: t.dataset.testPost, test: true });
        toast(`Testmail verstuurd (${result.sent}).`);
      } catch (error) {
        toast(error.message);
      }
    } else if (t.dataset.sendPost) {
      const confirmed = state.data.subscriberCounts?.confirmed ?? 0;
      if (confirm(`Dit bericht versturen naar ${confirmed} bevestigde abonnees? Dit kan niet ongedaan gemaakt worden.`)) {
        await act({ action: 'post-send', id: t.dataset.sendPost }, 'Nieuwsbrief verstuurd');
      }
    } else if (t.dataset.deletePost && confirm('Dit bericht wissen?')) {
      await act({ action: 'post-delete', id: t.dataset.deletePost }, 'Gewist');
    } else if (t.dataset.editPartner) {
      const partner = state.data.partners.find((p) => p.id === t.dataset.editPartner);
      $('#partner-form-title').textContent = `Bewerk: ${partner.name}`;
      fillForm(partnerForm, partner);
    } else if (t.dataset.deletePartner && confirm('Deze partner wissen?')) {
      await act({ action: 'partner-delete', id: t.dataset.deletePartner }, 'Gewist');
    } else if (t.dataset.editShift) {
      const shift = state.data.shifts.find((s) => s.id === t.dataset.editShift);
      $('#shift-form-title').textContent = `Bewerk: ${shift.role}`;
      fillForm(shiftForm, shift);
    } else if (t.dataset.deleteShift && confirm('Deze shift wissen? De inschrijvingen erop verdwijnen ook.')) {
      await act({ action: 'shift-delete', id: t.dataset.deleteShift }, 'Gewist');
    }
  });

  document.addEventListener('change', async (event) => {
    if (event.target.dataset.signupStatus) await act({ action: 'signup-status', id: event.target.dataset.signupStatus, status: event.target.value }, 'Status aangepast');
  });

  $('#export-subscribers').addEventListener('click', () => {
    download('nieuwsbrief-abonnees.csv', [
      ['E-mail', 'Naam', 'Status', 'Bron', 'Ingeschreven', 'Bevestigd', 'Uitgeschreven'],
      ...state.data.subscribers.map((s) => [s.email, s.name, s.status, s.source, date(s.created_at), s.confirmed_at ? date(s.confirmed_at) : '', s.unsubscribed_at ? date(s.unsubscribed_at) : '']),
    ]);
  });

  $('#export-shifts').addEventListener('click', () => {
    const rows = [['Dag', 'Van', 'Tot', 'Taak', 'Naam', 'E-mail', 'Gsm', 'Status']];
    for (const s of state.data.shifts) {
      if (!s.signups.length) rows.push([s.day, s.starts, s.ends, s.role, '(nog niemand)', '', '', '']);
      for (const g of s.signups) rows.push([s.day, s.starts, s.ends, s.role, g.name, g.email, g.phone, g.status]);
    }
    download('vrijwilligersrooster.csv', rows);
  });
}
