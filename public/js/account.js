import { $, el, euro, getJson, postJson } from './common.js';

const views = ['login-view', 'verify-view', 'account-view'];
const show = (id) => views.forEach((v) => ($(`#${v}`).hidden = v !== id));
const date = (iso) => new Date(iso).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });
const dayName = (day) => new Date(`${day}T12:00:00+01:00`).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });

/* ---------- inloggen ---------- */

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const error = $('.form-error', form);
  const button = $('button', form);
  error.textContent = '';
  button.disabled = true;
  try {
    const email = form.email.value.trim();
    const result = await postJson('/api/account', { action: 'login', email });
    $('#sent-to').textContent = email;
    $('#login-sent').hidden = false;
    form.hidden = true;
    if (result.devLink) {
      // Alleen lokaal: er is geen mailserver, dus tonen we de link meteen.
      const dev = $('#dev-link');
      dev.replaceChildren('Lokaal testen: ', el('a', { href: result.devLink }, 'inloglink'));
      dev.hidden = false;
    }
  } catch (err) {
    error.textContent = err.message;
  } finally {
    button.disabled = false;
  }
});

async function verify(token) {
  show('verify-view');
  history.replaceState(null, '', '/account');
  try {
    await postJson('/api/account', { action: 'verify', token });
    await load();
  } catch (err) {
    $('#verify-error').textContent = err.message;
    $('#verify-retry').hidden = false;
  }
}

/* ---------- account ---------- */

function renderDonations(donations) {
  const list = $('#my-donations');
  if (!donations.length) {
    list.replaceChildren(el('li', { class: 'muted' }, 'Nog geen giften met dit e-mailadres. '), el('li', {}, el('a', { href: '/#doneer' }, 'Doe je eerste gift')));
    return;
  }
  list.replaceChildren(
    ...donations.map((d) =>
      el(
        'li',
        {},
        el('strong', {}, euro(d.amountCents - d.refundedCents)),
        ` voor ${d.project ?? 'Een Beestig Warme Winter'}`,
        el('span', { class: 'muted' }, ` · ${date(d.createdAt)}`),
        d.refundedCents ? el('span', { class: 'tag' }, 'terugbetaald') : null,
        // Online giften (Stripe Checkout, id cs_…): betaalbewijs om af te drukken of te bewaren.
        String(d.id).startsWith('cs_') ? el('span', {}, ' · ', el('a', { href: `/betaalbewijs?session_id=${encodeURIComponent(d.id)}` }, 'Betaalbewijs')) : null,
      ),
    ),
  );
}

function renderProjects(projects) {
  $('#my-projects-block').hidden = !projects.length;
  $('#my-projects').replaceChildren(
    ...projects.map((p) => {
      const form = el(
        'form',
        { class: 'card', novalidate: true, dataset: { slug: p.slug } },
        el('h3', {}, p.name),
        el(
          'p',
          { class: 'action-total' },
          `${euro(p.totalCents)} opgehaald`,
          p.goalCents ? ` van ${euro(p.goalCents)}` : '',
          ` · ${p.count === 1 ? '1 gift' : `${p.count} giften`}`,
        ),
        el('p', { class: 'small' }, el('a', { href: `/actie/${encodeURIComponent(p.slug)}` }, `/actie/${p.slug}`), p.active ? '' : ' (nog niet of niet meer actief)'),
        el('label', { class: 'field' }, el('span', { class: 'label-text' }, 'Naam'), el('input', { name: 'name', maxlength: 60, value: p.name })),
        el('label', { class: 'field' }, el('span', { class: 'label-text' }, 'Uitleg'), Object.assign(el('textarea', { name: 'description', rows: 4, maxlength: 500 }), { value: p.description })),
        el('label', { class: 'field' }, el('span', { class: 'label-text' }, 'Doel (€, leeg = geen doel)'), el('input', { name: 'goalEur', inputmode: 'decimal', value: p.goalCents ? String(p.goalCents / 100) : '' })),
        el('button', { class: 'btn btn-warm', type: 'submit' }, 'Bewaar'),
        el('p', { class: 'form-error', role: 'alert' }),
        el('p', { class: 'small form-ok', role: 'status' }),
      );
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        $('.form-error', form).textContent = '';
        $('.form-ok', form).textContent = '';
        try {
          const data = await postJson('/api/account', { action: 'project', slug: p.slug, name: form.name.value, description: form.description.value, goalEur: form.goalEur.value });
          render(data);
          $(`form[data-slug="${p.slug}"] .form-ok`).textContent = 'Bewaard. Je pagina is meteen bijgewerkt.';
        } catch (err) {
          $('.form-error', form).textContent = err.message;
        }
      });
      return form;
    }),
  );
}

function renderRegistrations(registrations) {
  $('#my-registrations').replaceChildren(
    ...(registrations.length
      ? registrations.map((r) => el('li', {}, el('strong', {}, r.title), el('span', { class: 'muted' }, ` · ${date(r.createdAt)} · ${r.statusLabel ?? r.status}`)))
      : [el('li', { class: 'muted' }, 'Nog geen inschrijvingen.')]),
  );
}

function renderShifts(shifts) {
  $('#my-shifts').replaceChildren(
    ...(shifts.length
      ? shifts.map((s) => {
          const li = el('li', {}, el('strong', {}, s.role), ` · ${dayName(s.day)}, ${s.starts}–${s.ends}`, el('span', { class: 'muted' }, ` · ${s.status}`));
          if (s.status !== 'geannuleerd') {
            const cancel = el('button', { class: 'linkish', type: 'button' }, 'Annuleer');
            cancel.addEventListener('click', async () => {
              if (!confirm('Deze shift annuleren?')) return;
              render(await postJson('/api/account', { action: 'cancel-shift', id: s.id }));
            });
            li.append(' ', cancel);
          }
          return li;
        })
      : [el('li', { class: 'muted' }, 'Nog geen shifts.')]),
  );
}

function render(data) {
  const { user } = data;
  $('#hello').textContent = user.name ? `Hallo ${user.name.split(' ')[0]}!` : 'Hallo!';
  const total = data.donations.reduce((sum, d) => sum + d.amountCents - d.refundedCents, 0);
  $('#account-summary').textContent = total
    ? `Je gaf al ${euro(total)} voor Gentse daklozen en jongeren zonder thuis. Bedankt, dat is beestig warm.`
    : 'Welkom bij Een Beestig Warme Winter.';
  const form = $('#profile-form');
  form.email.value = user.email;
  form.name.value = user.name ?? '';
  form.newsletter.checked = data.newsletter === 'confirmed';
  renderDonations(data.donations);
  renderProjects(data.projects);
  renderRegistrations(data.registrations);
  renderShifts(data.shifts);
  show('account-view');
}

async function load() {
  try {
    const data = await getJson('/api/account');
    if (data.user) return render(data);
    show('login-view');
    if (data.accountsEnabled === false) $('#login-form .form-error').textContent = 'Inloggen kan nog niet.';
  } catch (err) {
    show('login-view');
    $('#login-form .form-error').textContent = err.message;
  }
}

$('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  $('.form-error', form).textContent = '';
  $('.form-ok', form).textContent = '';
  try {
    render(await postJson('/api/account', { action: 'profile', name: form.name.value, newsletter: form.newsletter.checked }));
    $('#profile-form .form-ok').textContent = 'Bewaard.';
  } catch (err) {
    $('.form-error', form).textContent = err.message;
  }
});

$('#export').addEventListener('click', async () => {
  const data = await postJson('/api/account', { action: 'export' });
  const link = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })), download: 'mijn-gegevens-beestig.json' });
  link.click();
  URL.revokeObjectURL(link.href);
});

$('#logout').addEventListener('click', async () => {
  await postJson('/api/account', { action: 'logout' });
  location.href = '/';
});

$('#delete').addEventListener('click', async () => {
  const answer = prompt('Je account wordt gewist: inschrijvingen, shifts en nieuwsbrief verdwijnen. Typ WISSEN om te bevestigen.');
  if (answer === null) return;
  try {
    await postJson('/api/account', { action: 'delete', confirm: answer.trim() });
    location.href = '/?account=gewist';
  } catch (err) {
    $('#danger-error').textContent = err.message;
  }
});

const token = new URLSearchParams(location.search).get('token');
if (token) verify(token);
else load();
