import { $ } from './common.js';

/* Waar de betaallink van de quiz of bingo eindigt: gelukt, al betaald, of waarom het niet lukte. */
const q = new URLSearchParams(location.search);
const TEXTS = {
  al: ['Dit is al betaald', 'Deze inschrijving is al betaald. Je plaats is zeker, je hoeft niets meer te doen.'],
  link: ['Deze link werkt niet', 'We vinden deze inschrijving niet terug. Antwoord op je bevestigingsmail, dan helpen we je verder.'],
  geannuleerd: ['Deze inschrijving is geannuleerd', 'Er valt niets meer te betalen. Was dat een vergissing? Antwoord op je bevestigingsmail.'],
  wachtlijst: ['Je staat op de wachtlijst', 'Betalen kan pas als er een plaats vrijkomt. We laten je iets weten per mail.'],
  niets: ['Niets te betalen', 'Voor deze inschrijving betaal je ter plaatse. Tot in de kerstserre!'],
  dicht: ['Online betalen lukt nog niet', 'Online betalen staat nog niet open. Probeer het later opnieuw via de link in je mail.'],
  stripe: ['Even geen betaalpagina', 'De betaalpagina kon niet geopend worden. Probeer het over een paar minuten opnieuw via de link in je mail.'],
  druk: ['Even rustig aan', 'Probeer het over een paar minuten opnieuw via de link in je mail.'],
};
const key = q.has('al') ? 'al' : q.get('fout');
const text = TEXTS[key] ?? (q.has('ok') ? null : TEXTS.link);
if (text) {
  $('#pay-title').textContent = text[0];
  $('#pay-text').textContent = text[1];
  document.title = `${text[0]} · Een Beestig Warme Winter`;
}
