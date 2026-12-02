import { $, $$, euro, getJson, markDonationsClosed, renderCounter, renderWall, todayInGent, wireDonateForm } from './common.js';
import { wireRegistrations } from './register.js';

const params = new URLSearchParams(location.search);
const form = $('#donate-form');
const select = $('#project');
let projects = [];
let firstLoad = true;

/* ---------- teller, acties en warme muur ---------- */

function showProjectDescription() {
  const project = projects.find((p) => p.slug === select.value);
  $('#project-description').textContent = project?.description ?? '';
}

function selectProject(slug) {
  if (projects.some((p) => p.slug === slug)) {
    select.value = slug;
    showProjectDescription();
  }
}

function renderActions() {
  const list = $('#actions');
  list.replaceChildren(
    ...projects.map((p) => {
      const li = document.createElement('li');
      li.className = 'action';
      const title = document.createElement('h3');
      const link = document.createElement('a');
      link.href = p.slug === 'warme-pot' ? '#doneer' : `/actie/${encodeURIComponent(p.slug)}`;
      link.textContent = p.name;
      title.append(link);
      const text = document.createElement('p');
      text.textContent = p.description;
      const total = document.createElement('p');
      total.className = 'action-total';
      total.textContent = `${euro(p.totalCents)} · ${p.count === 1 ? '1 gift' : `${p.count} giften`}`;
      if (p.ownerName) {
        const by = document.createElement('p');
        by.className = 'small';
        by.textContent = `Een actie van ${p.ownerName}`;
        li.append(title, by, text, total);
      } else {
        li.append(title, text, total);
      }
      const give = document.createElement('a');
      give.className = 'btn btn-line btn-small';
      give.href = '#doneer';
      give.dataset.project = p.slug;
      give.textContent = 'Geef hiervoor';
      li.append(give);
      return li;
    }),
  );
}

async function loadSummary() {
  try {
    const data = await getJson('/api/donations');
    projects = data.projects;
    renderCounter(data);
    renderWall($('#wall'), data.recent);
    const current = select.value;
    select.replaceChildren(...projects.map((p) => new Option(p.name, p.slug)));
    // ?voor=slug kiest bij de eerste keer de actie; daarna blijft de keuze van de bezoeker staan.
    selectProject(firstLoad && params.get('voor') ? params.get('voor') : current);
    firstLoad = false;
    renderActions();
    if (!data.donationsOpen) markDonationsClosed(form);
  } catch {
    // Geen verbinding met de teller: de pagina blijft gewoon bruikbaar.
  }
}

select.addEventListener('change', showProjectDescription);

// Links als "Vraag een verzoeknummer aan" kiezen meteen de juiste actie.
document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-project]');
  if (link) selectProject(link.dataset.project);
});

wireDonateForm(form);
wireRegistrations();
loadSummary();
setInterval(() => document.visibilityState === 'visible' && loadSummary(), 30_000);

if (params.has('bedankt')) $('#bedankt').hidden = false;

/* ---------- aftellen en "vandaag" ---------- */

const today = todayInGent();
const start = '2026-12-18';
const end = '2026-12-22';
const countdown = $('#countdown');
if (today < start) {
  const days = Math.round((Date.parse(start) - Date.parse(today)) / 86_400_000);
  countdown.textContent = days === 1 ? 'Morgen is het zover! Vr 18 t.e.m. di 22 december' : `Nog ${days} dagen · vr 18 t.e.m. di 22 december`;
} else if (today <= end) {
  countdown.textContent = 'Nu open op de Oude Beestenmarkt!';
} else {
  countdown.textContent = 'Bedankt voor de warme winter! De teller loopt nog even door.';
}
const todayCard = $(`.day[data-date="${today}"], .day-zero[data-date="${today}"]`);
if (todayCard) {
  todayCard.classList.add('is-today');
  const badge = document.createElement('span');
  badge.className = 'badge';
  badge.textContent = 'Vandaag';
  todayCard.prepend(badge);
}

/* ---------- grondplan: zone en uitleg lichten samen op ---------- */

function highlight(zone) {
  $$('.zone, .legend > div').forEach((el) => el.classList.toggle('is-active', zone !== null && el.dataset.zone === zone));
}
$$('.zone').forEach((el) => {
  const zone = el.dataset.zone;
  el.addEventListener('mouseenter', () => highlight(zone));
  el.addEventListener('focus', () => highlight(zone));
  el.addEventListener('click', () => {
    highlight(zone);
    $(`.legend > div[data-zone="${zone}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
});
$$('.legend > div').forEach((el) => {
  el.addEventListener('mouseenter', () => highlight(el.dataset.zone));
  el.addEventListener('click', () => highlight(el.dataset.zone));
});
$('.plan')?.addEventListener('mouseleave', () => highlight(null));

/* ---------- zwevende doneerknop: na de hero, niet bij het formulier ---------- */

const floating = $('#float-donate');
const seen = { hero: true, donate: false };
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) seen[entry.target.id === 'top' ? 'hero' : 'donate'] = entry.isIntersecting;
  floating.hidden = seen.hero || seen.donate;
});
observer.observe($('#top'));
observer.observe($('#doneer'));
