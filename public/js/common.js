// Gedeeld door alle pagina's: bedragen, de teller, de warme muur en de formulieren.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const euro = (cents) =>
  new Intl.NumberFormat('nl-BE', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(cents / 100);

/** Vandaag in Gent, als "2026-12-18". */
export const todayInGent = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Brussels' }).format(new Date());

export async function getJson(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Er ging iets mis. Probeer het opnieuw.');
  return data;
}

export const postJson = (url, body) =>
  getJson(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Vult alle [data-total], [data-goal], [data-count] en .meter op de pagina. */
export function renderCounter(data, root = document) {
  const pct = Math.min(100, (data.totalCents / data.goalCents) * 100);
  $$('[data-total]', root).forEach((el) => (el.textContent = euro(data.totalCents)));
  $$('[data-goal]', root).forEach((el) => (el.textContent = euro(data.goalCents)));
  $$('[data-percent]', root).forEach((el) => (el.textContent = `${Math.floor(pct)}%`));
  $$('[data-count]', root).forEach((el) => {
    el.textContent = data.count === 1 ? '1 online gift' : `${data.count} online giften`;
  });
  $$('.meter', root).forEach((el) => {
    el.style.setProperty('--fill', `${pct}%`);
    el.setAttribute('aria-valuenow', String(Math.round(pct)));
  });
}

/** De warme muur: laatste giften. Altijd textContent, nooit innerHTML met namen. */
export function renderWall(list, gifts, emptyText = 'Nog geen giften. Wordt jij de eerste?') {
  if (!list) return;
  if (!gifts.length) {
    const li = document.createElement('li');
    li.className = 'wall-empty';
    li.textContent = emptyText;
    list.replaceChildren(li);
    return;
  }
  list.replaceChildren(
    ...gifts.map((gift) => {
      const li = document.createElement('li');
      const who = document.createElement('strong');
      who.textContent = gift.name || 'Iemand';
      const what = document.createElement('span');
      what.textContent = ` gaf ${euro(gift.amountCents)}${gift.project ? ` voor ${gift.project}` : ''}`;
      li.append(who, what);
      if (gift.message) {
        const quote = document.createElement('q');
        quote.textContent = gift.message;
        li.append(quote);
      }
      return li;
    }),
  );
}

/** Bedrag uit het formulier: gekozen knop of zelf ingevuld ("12,50" mag). */
export function amountFromForm(form) {
  const custom = String(new FormData(form).get('custom') ?? '').trim();
  if (custom) return Math.round(parseFloat(custom.replace(',', '.')) * 100);
  return Number(new FormData(form).get('amount'));
}

/** Koppelt een donatieformulier aan /api/donate. project: vaste slug of uit het formulier. */
export function wireDonateForm(form, { project } = {}) {
  if (!form) return;
  const error = $('.form-error', form);
  const button = $('button[type=submit]', form);
  const custom = $('[name=custom]', form);

  // Zelf een bedrag typen haalt het vinkje bij de knoppen weg, en omgekeerd.
  custom?.addEventListener('input', () => {
    if (custom.value) $$('[name=amount]', form).forEach((r) => (r.checked = false));
  });
  $$('[name=amount]', form).forEach((r) => r.addEventListener('change', () => custom && (custom.value = '')));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const amountCents = amountFromForm(form);
    error.textContent = '';
    if (!Number.isInteger(amountCents) || amountCents < 200) {
      error.textContent = 'Kies een bedrag van minstens € 2.';
      return;
    }
    button.disabled = true;
    const label = button.textContent;
    button.textContent = 'Even geduld…';
    try {
      const { url } = await postJson('/api/donate', {
        amountCents,
        project: project ?? data.get('project'),
        name: data.get('name'),
        message: data.get('message'),
      });
      location.href = url;
    } catch (err) {
      error.textContent = err.message;
      button.disabled = false;
      button.textContent = label;
    }
  });
}

/** Zet het donatieformulier op "nog niet open" als Stripe nog niet ingesteld is. */
export function markDonationsClosed(form) {
  if (!form) return;
  const note = $('.donate-closed', form);
  if (note) note.hidden = false;
  $('button[type=submit]', form).disabled = true;
}

/** Delen: native deelmenu op gsm, anders link kopiëren. */
export async function share({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'gedeeld';
    } catch {
      return null;
    }
  }
  await navigator.clipboard?.writeText(url);
  return 'link gekopieerd';
}
