// Beweging: van koud naar warm. Alles valt weg bij prefers-reduced-motion en pauzeert buiten beeld.
import { $, $$, animateMoney, euro, reducedMotion } from './common.js';

/* ---------- elementen komen binnen bij het scrollen ---------- */

let revealObserver = null;

function flushPending(node) {
  $$('[data-pending]', node).forEach((n) => {
    animateMoney(n, Number(n.dataset.pending));
    delete n.dataset.pending;
  });
}

/** Observeert [data-reveal]-elementen (ook later toegevoegde: roep opnieuw aan). */
export function reveal(root = document) {
  const items = $$('[data-reveal]:not(.is-in)', root);
  if (reducedMotion() || !('IntersectionObserver' in window)) {
    items.forEach((node) => {
      node.classList.add('is-in');
      flushPending(node);
    });
    return;
  }
  revealObserver ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        flushPending(entry.target);
        revealObserver.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.1 },
  );
  items.forEach((node) => revealObserver.observe(node));
}

/* ---------- sprites: zachte sneeuwvlok en gloeiende vonk ---------- */

function sprite(size, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

const SNOW = () => sprite(32, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.85)'], [1, 'rgba(200,235,250,0)']]);
const EMBERS = () => [
  sprite(32, [[0, 'rgba(255,240,200,1)'], [0.3, 'rgba(255,170,60,0.9)'], [1, 'rgba(255,122,26,0)']]),
  sprite(32, [[0, 'rgba(255,220,230,1)'], [0.3, 'rgba(229,51,122,0.85)'], [1, 'rgba(229,51,122,0)']]),
  sprite(32, [[0, 'rgba(255,250,220,1)'], [0.3, 'rgba(255,200,61,0.9)'], [1, 'rgba(255,200,61,0)']]),
];

/* ---------- hero: sneeuw valt en smelt, vonken stijgen op ---------- */

export function heroParticles(canvas) {
  if (!canvas || reducedMotion()) return;
  const ctx = canvas.getContext('2d');
  const snow = SNOW();
  const embers = EMBERS();
  const count = innerWidth < 700 ? 46 : 96;
  let width = 0;
  let height = 0;
  let visible = true;
  let frame = 0;
  const particles = [];

  function resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn(p, initial = false) {
    p.ember = false; // stijlgids: enkel vallende sneeuw op rood
    p.x = Math.random() * width;
    p.y = initial ? Math.random() * height : p.ember ? height + 12 : -12;
    p.size = p.ember ? 5 + Math.random() * 7 : 6 + Math.random() * 9;
    p.vy = p.ember ? -(0.35 + Math.random() * 0.75) : 0.35 + Math.random() * 0.8;
    p.vx = (Math.random() - 0.5) * 0.25;
    p.phase = Math.random() * Math.PI * 2;
    p.sway = 0.2 + Math.random() * 0.5;
    p.img = p.ember ? embers[Math.floor(Math.random() * embers.length)] : snow;
    return p;
  }

  function tick() {
    if (!visible) return;
    ctx.clearRect(0, 0, width, height);
    for (const p of particles) {
      p.phase += 0.012;
      p.x += p.vx + Math.sin(p.phase) * p.sway;
      p.y += p.vy;
      const depth = p.y / height; // 0 = boven (koud), 1 = onder (warm)
      // Sneeuw smelt naarmate ze zakt, vonken doven naarmate ze stijgen: ze ontmoeten elkaar in het midden.
      const alpha = p.ember ? Math.min(1, Math.max(0, (depth - 0.18) * 1.6)) : Math.min(1, Math.max(0, (1 - depth) * 8));
      if (p.ember ? p.y < -12 || alpha === 0 : p.y > height + 12 || alpha === 0) spawn(p);
      ctx.globalAlpha = alpha * (p.ember ? 0.95 : 0.85);
      ctx.drawImage(p.img, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    frame = requestAnimationFrame(tick);
  }

  resize();
  for (let i = 0; i < count; i++) particles.push(spawn({}, true));
  addEventListener('resize', resize, { passive: true });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && document.visibilityState === 'visible';
    cancelAnimationFrame(frame);
    if (visible) frame = requestAnimationFrame(tick);
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => {
    visible = document.visibilityState === 'visible';
    cancelAnimationFrame(frame);
    if (visible) frame = requestAnimationFrame(tick);
  });
  frame = requestAnimationFrame(tick);
}

/* ---------- thermometer: hoe verder je scrolt, hoe warmer ---------- */

export function thermometer(node) {
  if (!node) return;
  const label = $('.thermo-label', node);
  let queued = false;
  const update = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    node.style.setProperty('--p', progress.toFixed(4));
    if (label) label.textContent = `${Math.round(-4 + progress * 26)}°`;
  };
  addEventListener(
    'scroll',
    () => {
      if (!queued) {
        queued = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  addEventListener('resize', update, { passive: true });
  update();
}

/* ---------- lint met de laatste giften ---------- */

export function giftTicker(node, gifts) {
  if (!node) return;
  const track = $('.ticker-track', node);
  if (!gifts.length) {
    node.hidden = true;
    return;
  }
  node.hidden = false;
  const items = gifts.map((g) => {
    const li = document.createElement('li');
    li.textContent = `${g.name || 'Iemand'} gaf ${g.amountCents == null ? 'een warme gift' : euro(g.amountCents)}${g.project ? ` voor ${g.project}` : ''}${g.message ? ` · “${g.message}”` : ''}`;
    return li;
  });
  // Twee keer dezelfde reeks: de animatie schuift precies één reeks op en begint naadloos opnieuw.
  const copies = items.map((li) => {
    const copy = li.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    return copy;
  });
  track.replaceChildren(...items, ...copies);
  track.style.setProperty('--duration', `${Math.max(24, gifts.length * 7)}s`);
}

/* ---------- vonkenregen (na een gift, op het LED-scherm) ---------- */

export function sparkBurst({ x = innerWidth / 2, y = innerHeight / 2, count = 90, spread = 1 } = {}) {
  if (reducedMotion()) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'spark-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  const embers = EMBERS();
  const sparks = Array.from({ length: count }, () => {
    const angle = Math.random() * Math.PI * 2;
    const speed = (2 + Math.random() * 7) * spread;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 3, size: 6 + Math.random() * 10, life: 1, decay: 0.008 + Math.random() * 0.014, img: embers[Math.floor(Math.random() * embers.length)] };
  });
  const step = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const s of sparks) {
      if (s.life <= 0) continue;
      alive++;
      s.vx *= 0.985;
      s.vy = s.vy * 0.985 + 0.06;
      s.x += s.vx;
      s.y += s.vy;
      s.life -= s.decay;
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.drawImage(s.img, s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    if (alive) requestAnimationFrame(step);
    else canvas.remove();
  };
  requestAnimationFrame(step);
}
