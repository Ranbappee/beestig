// Per dag: wat er bij elk café te doen is, en welk goed doel die dag in de kijker staat.
// Het goede doel van de dag volgt nog: een lege plaats toont "Volgt nog" op de site.
import { el } from './common.js';

export const CAFES = ['CLAW', 'BarBroos', 'Café en Club Copain', 'Café Guido'];

/** Donderdag 17 december is dag 0, dinsdag 22 december dag 5. */
export const DAYS = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];

/*
 * Wat de cafés zelf doen, per dag (teksten van Ran, 07/12). Zelfde inhoud als het blok
 * "Ook in de cafés rond het plein" op de homepagina: pas beide samen aan.
 * Een dag zonder cafés (dag 0) toont geen lijst. goedDoel: { naam, tekst } of null.
 */
const CLAW = 'Open van 10u tot 18u: koffie en warme dranken';
const weekend = {
  CLAW,
  BarBroos: 'Nightlife',
  'Café Guido': 'Open tot de late uurtjes',
};
const week = {
  CLAW,
  BarBroos: 'DJ Spotify',
  'Café en Club Copain': 'Open van 12u tot middernacht',
  'Café Guido': 'Open van 11u tot middernacht',
};
export const PER_DAY = {
  '2026-12-17': { cafes: {}, goedDoel: null },
  '2026-12-18': { cafes: { ...weekend, 'Café en Club Copain': 'Stoverij afterwork vanaf 18u, clubnight vanaf 01u in de club' }, goedDoel: null },
  '2026-12-19': { cafes: { ...weekend, 'Café en Club Copain': 'Sidequest vanaf 23u in de club' }, goedDoel: null },
  '2026-12-20': { cafes: week, goedDoel: null },
  '2026-12-21': { cafes: week, goedDoel: null },
  '2026-12-22': { cafes: week, goedDoel: null },
};

/** Het blok "Bij de cafés" en "Goed doel van de dag" voor één dag. */
export function cafeBlock(day) {
  const info = PER_DAY[day] ?? { cafes: {}, goedDoel: null };
  const goal = info.goedDoel;
  const hasCafes = Object.keys(info.cafes ?? {}).length > 0;
  return el(
    'div',
    { class: 'per-cafe' },
    hasCafes ? el('h4', { class: 'per-cafe-title' }, 'In de cafés rond het plein') : null,
    hasCafes
      ? el(
          'ul',
          { class: 'per-cafe-list' },
          ...CAFES.filter((cafe) => info.cafes[cafe]).map((cafe) => el('li', {}, el('strong', {}, cafe), el('span', {}, info.cafes[cafe]))),
        )
      : null,
    el(
      'div',
      { class: `per-cafe-goal${goal ? '' : ' is-empty'}` },
      el('h4', { class: 'per-cafe-title' }, 'Goed doel van de dag'),
      goal
        ? el('p', {}, el('strong', {}, goal.naam), goal.tekst ? ` · ${goal.tekst}` : '')
        : el('p', {}, 'Volgt nog: elke dag stelt een van de goede doelen zich voor en vult een deel van het programma in.'),
    ),
  );
}
