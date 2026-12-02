import { $, el, getJson, initAccountNav, paragraphs, postJson } from './common.js';
import { reveal } from './motion.js';

const date = (iso) => new Date(iso).toLocaleDateString('nl-BE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Brussels' });

async function loadPosts() {
  try {
    const { posts } = await getJson('/api/content?type=posts');
    if (!posts.length) return;
    $('#posts').replaceChildren(
      ...posts.map((post, i) =>
        el(
          'li',
          { class: 'post card', id: post.id, 'data-reveal': '', style: `--i:${i}` },
          el('p', { class: 'kicker' }, date(post.publishedAt ?? post.createdAt)),
          el('h2', {}, post.title),
          ...paragraphs(post.body),
        ),
      ),
    );
    reveal();
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  } catch {
    // Geen verbinding: de lege toestand blijft staan.
  }
}

const STATUS = {
  bevestigd: ['ok', 'Je bent ingeschreven. Welkom! Het volgende warme nieuws komt naar jouw mailbox.'],
  uitgeschreven: ['ok', 'Je bent uitgeschreven. Je krijgt geen nieuwsbrief meer van ons.'],
  ongeldig: ['warn', 'Deze link werkt niet (meer). Schrijf je gerust opnieuw in.'],
};
const status = STATUS[new URLSearchParams(location.search).get('nieuwsbrief')];
if (status) {
  const box = $('#nb-status');
  box.className = `notice notice-${status[0]}`;
  box.textContent = status[1];
  box.hidden = false;
}

$('#nb-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const error = $('.form-error', form);
  error.textContent = '';
  try {
    const result = await postJson('/api/newsletter', { email: form.email.value, name: form.name.value, website: form.website.value, source: 'nieuws' });
    const box = $('#nb-status');
    box.className = 'notice notice-ok';
    box.textContent =
      result.status === 'confirmed'
        ? 'Je was al ingeschreven. Tot in je mailbox!'
        : result.mailed
          ? 'Bijna klaar: check je mailbox en bevestig je inschrijving.'
          : 'Bedankt! We hebben je inschrijving genoteerd.';
    box.hidden = false;
    form.reset();
  } catch (err) {
    error.textContent = err.message;
  }
});

initAccountNav();
loadPosts();
