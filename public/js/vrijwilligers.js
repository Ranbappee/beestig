import { $, el, getJson, initAccountNav, postJson, todayInGent } from './common.js';
import { reveal } from './motion.js';
import { wireRegistrations } from './register.js';

const dialog = $('#shift-dialog');
const form = $('#shift-form');
const dayName = (day) => new Date(`${day}T12:00:00+01:00`).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });

function openShift(shift) {
  form.shiftId.value = shift.id;
  $('#shift-title').textContent = shift.role;
  $('#shift-when').textContent = `${dayName(shift.day)}, van ${shift.starts} tot ${shift.ends}${shift.notes ? ` · ${shift.notes}` : ''}`;
  $('.form-error', form).textContent = '';
  form.hidden = false;
  $('#shift-done').hidden = true;
  dialog.showModal();
  form.name.focus();
}

async function load() {
  const container = $('#shifts');
  try {
    const { shifts } = await getJson('/api/content?type=shifts');
    if (!shifts.length) {
      const over = todayInGent() > '2026-12-22';
      container.replaceChildren(el('p', { class: 'card' }, over
        ? 'Het festival is voorbij. Bedankt aan iedereen die een shift deed: zonder jullie was het niet zo warm geweest!'
        : 'Het dienstrooster komt hier binnenkort. Laat nu al weten dat je wilt helpen met de knop hieronder.'));
      return;
    }
    const days = [...new Set(shifts.map((s) => s.day))];
    container.replaceChildren(
      ...days.map((day, i) =>
        el(
          'section',
          { class: 'shift-day', 'data-reveal': '', style: `--i:${i}` },
          el('h2', { class: 'h3' }, dayName(day)),
          el(
            'ul',
            { class: 'shift-list' },
            ...shifts
              .filter((s) => s.day === day)
              .map((s) => {
                const full = s.free === 0;
                const button = el('button', { class: `btn ${full ? 'btn-line' : 'btn-warm'} btn-small`, type: 'button', disabled: full }, full ? 'Volzet' : 'Kies deze shift');
                button.addEventListener('click', () => openShift(s));
                return el(
                  'li',
                  { class: `shift${full ? ' is-full' : ''}` },
                  el('div', {}, el('strong', {}, s.role), el('span', { class: 'shift-time' }, `${s.starts}–${s.ends}`), s.notes ? el('span', { class: 'muted' }, s.notes) : null),
                  el('span', { class: 'spots' }, full ? 'volzet' : s.free === 1 ? 'nog 1 plaats' : `nog ${s.free} plaatsen`),
                  button,
                );
              }),
          ),
        ),
      ),
    );
    reveal();
  } catch {
    container.replaceChildren(el('p', { class: 'card' }, 'Het rooster kon niet geladen worden. Probeer het straks opnieuw.'));
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const error = $('.form-error', form);
  error.textContent = '';
  try {
    const result = await postJson('/api/register', {
      kind: 'shift',
      shiftId: form.shiftId.value,
      name: form.name.value,
      email: form.email.value,
      phone: form.phone.value,
      website: form.website.value,
    });
    form.hidden = true;
    $('#shift-mail').textContent = result.mailed ? 'Je krijgt een bevestiging per mail.' : 'We nemen contact met je op met de praktische afspraken.';
    $('#shift-done').hidden = false;
    load();
  } catch (err) {
    error.textContent = err.message;
  }
});

dialog.addEventListener('click', (event) => {
  if (event.target === dialog || event.target.closest('[data-close]')) dialog.close();
});

initAccountNav();
wireRegistrations();
load();
