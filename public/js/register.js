// Inschrijvingen: elke knop met data-form="brunch|quiz|..." opent hetzelfde venster.
// De velden komen van /api/register, dus de server en de site zijn nooit uit sync.
import { $, getJson, postJson } from './common.js';

const FALLBACK_MAIL = 'dekenijbeestig@gmail.com';
let specs = null;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, value);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

function fieldNode(key, field) {
  const id = `f-${key}`;
  const hint = field.hint ? el('span', { class: 'hint' }, field.hint) : null;

  if (field.checkbox) {
    return el('label', { class: 'check' }, el('input', { type: 'checkbox', name: key, id, required: field.required }), ' ', el('span', {}, field.label), hint);
  }
  if (field.multi) {
    return el(
      'fieldset',
      { class: 'field multi' },
      el('legend', {}, field.label),
      ...field.multi.map((option) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name: key, value: option }), ' ', option)),
      hint,
    );
  }

  let input;
  if (field.choice) {
    input = el('select', { name: key, id, required: field.required }, el('option', { value: '' }, 'Kies…'), ...field.choice.map((o) => el('option', { value: o }, o)));
  } else if (field.multiline) {
    input = el('textarea', { name: key, id, rows: 3, maxlength: field.max, required: field.required });
  } else {
    input = el('input', {
      name: key,
      id,
      type: field.email ? 'email' : field.int ? 'number' : 'text',
      min: field.int?.[0],
      max: field.int?.[1],
      inputmode: field.int ? 'numeric' : null,
      maxlength: field.max,
      autocomplete: field.autocomplete ?? 'off',
      required: field.required,
      // Aantal personen: standaard 2 (binnen de grenzen van het veld).
      value: field.int ? String(Math.min(Math.max(2, field.int[0]), field.int[1])) : null,
    });
  }
  const text = el('span', { class: 'label-text' }, field.label, field.required ? null : el('span', { class: 'optional' }, ' (mag leeg)'));
  return el('label', { class: 'field', for: id }, text, input, hint);
}

// Korte velden (tekst, e-mail, keuzelijst) naast elkaar op brede schermen.
// Een oneven reeks begint met één veld over de volle breedte, zodat er geen gat blijft.
function pairUp(nodes) {
  const isShort = (n) => n.classList.contains('field') && !n.classList.contains('multi') && !n.querySelector('textarea');
  for (let i = 0; i < nodes.length; ) {
    let j = i;
    while (j < nodes.length && isShort(nodes[j])) j++;
    for (let k = (j - i) % 2 ? i + 1 : i; k < j; k++) nodes[k].classList.add('half');
    i = Math.max(j, i + 1);
  }
  return nodes;
}

function render(dialog, kind) {
  const body = $('.dialog-body', dialog);
  const spec = specs?.[kind];

  if (!spec) {
    body.replaceChildren(
      el('h2', {}, 'Even geen verbinding'),
      el('p', {}, 'Het formulier kon niet geladen worden. Mail ons gerust op ', el('a', { href: `mailto:${FALLBACK_MAIL}` }, FALLBACK_MAIL), '.'),
    );
    return;
  }
  if (spec.closed) {
    body.replaceChildren(el('h2', {}, spec.title), el('p', {}, 'De inschrijvingen hiervoor zijn afgesloten. Vragen? Mail ', el('a', { href: `mailto:${FALLBACK_MAIL}` }, FALLBACK_MAIL), '.'));
    return;
  }

  const error = el('p', { class: 'form-error', role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'btn btn-warm' }, 'Verstuur');
  const form = el(
    'form',
    { class: 'reg-form', novalidate: true },
    ...pairUp(Object.entries(spec.fields).map(([key, field]) => fieldNode(key, field))),
    // Honeypot tegen spam: onzichtbaar voor mensen.
    el('div', { class: 'hp', 'aria-hidden': 'true' }, el('label', {}, 'Website', el('input', { name: 'website', tabindex: '-1', autocomplete: 'off' }))),
    error,
    submit,
    el('p', { class: 'small' }, 'We gebruiken je gegevens alleen hiervoor. ', el('a', { href: '/privacy' }, 'Privacy'), '.'),
  );

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const payload = { kind };
    for (const [key, field] of Object.entries(spec.fields)) {
      payload[key] = field.multi ? data.getAll(key) : field.checkbox ? data.has(key) : data.get(key);
    }
    payload.website = data.get('website');
    error.textContent = '';
    submit.disabled = true;
    submit.textContent = 'Even geduld…';
    try {
      const { mailed, pay } = await postJson('/api/register', payload);
      body.replaceChildren(
        ...[
        el('h2', {}, spec.approval ? 'Aanvraag ontvangen' : 'Gelukt, bedankt!'),
        spec.approval ? el('p', { class: 'approval-note' }, el('strong', {}, 'Nog niet definitief. '), 'Je krijgt een mail zodra de organisatie je inschrijving goedkeurt.') : null,
        el('p', {}, spec.confirmation),
        pay?.url
          ? el('p', { class: 'pay-now' }, el('a', { class: 'btn btn-warm', href: pay.url }, pay.ticketbalie ? 'Betaal via Ticketbalie' : `Betaal nu ${new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(pay.cents / 100)}`), ' ', el('span', { class: 'small' }, 'Of later, via de link in je mail.'))
          : null,
        el(
          'p',
          { class: 'small' },
          mailed
            ? 'Je krijgt ook een bevestiging per mail. Niets gekregen? Kijk even in je spam.'
            : 'We hebben alles goed ontvangen en nemen contact met je op via het e-mailadres dat je opgaf.',
        ),
        el('button', { type: 'button', class: 'btn btn-line', 'data-close': true }, 'Sluiten'),
        ].filter(Boolean),
      );
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
      submit.textContent = 'Verstuur';
    }
  });

  const parts = [
    el('h2', { id: 'dialog-title' }, spec.title),
    el('p', { class: 'dialog-intro' }, spec.intro),
    spec.approval
      ? el('p', { class: 'approval-note' }, el('strong', {}, kind === 'brunch' ? 'Alleen voor buurtbewoners. ' : 'Pas definitief na goedkeuring. '), kind === 'brunch' ? 'Je inschrijving is pas definitief na goedkeuring door de organisatie. Je krijgt dan een mail.' : 'De organisatie bekijkt je aanvraag. Je krijgt een mail zodra ze goedgekeurd is.')
      : null,
    spec.price ? el('p', { class: 'price-note' }, el('strong', {}, 'Prijs: '), spec.price) : null,
        // Ticketbalie-link: dan geen eigen formulier, enkel de knop (inschrijven = betalen).
    spec.ticketUrl
      ? el('p', {}, el('a', { class: 'btn btn-warm', href: spec.ticketUrl }, 'Koop je ticket via Ticketbalie'))
      : form,
  ];
  body.replaceChildren(...parts.filter(Boolean));
}

export function wireRegistrations() {
  const dialog = $('#form-dialog');
  if (!dialog) return;

  dialog.addEventListener('click', (event) => {
    // Klik op de achtergrond of op een sluitknop.
    if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
  });

  document.addEventListener('click', async (event) => {
    const trigger = event.target.closest('[data-form]');
    if (!trigger) return;
    event.preventDefault();
    const kind = trigger.dataset.form;
    $('.dialog-body', dialog).replaceChildren(el('p', {}, 'Laden…'));
    dialog.showModal();
    specs ??= await getJson('/api/register').catch(() => null);
    // Quiz en bingo: geen eigen formulier, meteen naar Ticketbalie om te betalen.
    const ticketUrl = specs?.[kind]?.ticketUrl;
    if (ticketUrl && !specs[kind].closed) {
      dialog.close();
      window.location.assign(ticketUrl);
      return;
    }
    render(dialog, kind);
    // Knop bij een sponsorpakket: dat pakket staat al gekozen.
    const pack = $('select[name=pack]', dialog);
    if (pack && trigger.dataset.pack) pack.value = trigger.dataset.pack;
    $('input:not([type=hidden]):not([tabindex="-1"]), select, textarea', dialog)?.focus();
  });
}
