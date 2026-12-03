// Op elke publieke pagina: een knop "Naar boven" (verschijnt na wat scrollen),
// en op subpagina's een link "Terug naar de hoofdpagina" bovenaan en in de zwevende knoppen.
const isHome = location.pathname === '/' || location.pathname === '/index.html';

const bar = document.createElement('nav');
bar.className = 'back-bar';
bar.setAttribute('aria-label', 'Terug');
if (!isHome) {
  const home = document.createElement('a');
  home.href = '/';
  home.className = 'back-btn';
  home.textContent = '← Hoofdpagina';
  bar.append(home);
}
const top = document.createElement('a');
top.href = '#';
top.className = 'back-btn back-top';
top.textContent = '↑ Naar boven';
top.addEventListener('click', (event) => {
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  document.querySelector('main, h1')?.focus?.({ preventScroll: true });
});
bar.append(top);
document.body.append(bar);

// "Naar boven" pas na wat scrollen; "Hoofdpagina" op subpagina's altijd.
const toggle = () => {
  const scrolled = window.scrollY > 500;
  top.hidden = !scrolled;
  bar.classList.toggle('is-shown', scrolled || !isHome);
};
window.addEventListener('scroll', toggle, { passive: true });
toggle();

// Subpagina's: ook bovenaan een duidelijke link terug.
if (!isHome) {
  const main = document.querySelector('main');
  if (main && !main.querySelector('.back-link')) {
    const link = document.createElement('a');
    link.href = '/';
    link.className = 'back-link';
    link.textContent = '← Terug naar de hoofdpagina';
    main.prepend(link);
  }
}
