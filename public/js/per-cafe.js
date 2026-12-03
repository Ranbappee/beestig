// Per dag: wat er bij elk café te doen is, en welk goed doel die dag in de kijker staat.
// PLAATSHOUDERS: de invulling volgt nog (Ran levert ze aan). Vul de teksten hieronder in;
// een lege tekst toont "Volgt nog" op de site.
import { el } from './common.js';

export const CAFES = ['Café Copain', 'BarBroos', 'CLAW', 'Café Guido'];

/** Donderdag 17 december is dag 0, dinsdag 22 december dag 5. */
export const DAYS = ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];

/*
 * Invulling per dag. Voorbeeld:
 *   '2026-12-18': {
 *     cafes: { 'Café Copain': 'Glühwein en oliebollen aan het raam', BarBroos: 'DJ vanaf 20 uur' },
 *     goedDoel: { naam: 'Exit vzw', tekst: 'Exit vertelt om 18 uur in de serre over hun werking.' },
 *   },
 */
export const PER_DAY = {
  '2026-12-17': { cafes: {}, goedDoel: null },
  '2026-12-18': { cafes: {}, goedDoel: null },
  '2026-12-19': { cafes: {}, goedDoel: null },
  '2026-12-20': { cafes: {}, goedDoel: null },
  '2026-12-21': { cafes: {}, goedDoel: null },
  '2026-12-22': { cafes: {}, goedDoel: null },
};

/** Het blok "Bij de cafés" en "Goed doel van de dag" voor één dag. */
export function cafeBlock(day) {
  const info = PER_DAY[day] ?? { cafes: {}, goedDoel: null };
  const goal = info.goedDoel;
  return el(
    'div',
    { class: 'per-cafe' },
    el('h4', { class: 'per-cafe-title' }, 'Bij de cafés'),
    el(
      'ul',
      { class: 'per-cafe-list' },
      ...CAFES.map((cafe) => {
        const text = info.cafes?.[cafe];
        return el('li', { class: text ? '' : 'is-empty' }, el('strong', {}, cafe), el('span', {}, text || 'Volgt nog'));
      }),
    ),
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
