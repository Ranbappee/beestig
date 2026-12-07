// LED-teller in de serre: totaal, QR-code, laatste giften, wat er nu bezig is en een feestje per € 1.000.
import qrcode from '/vendor/qrcode.mjs';
import { euro, getJson, nowPlaying } from './common.js';
import { sparkBurst } from './motion.js';

// ?voor=slug toont de teller van één actie, ?qr=0 verbergt de QR-code.
const params = new URLSearchParams(location.search);
const voor = params.get('voor');
const target = voor ? `${location.origin}/actie/${encodeURIComponent(voor)}` : `${location.origin}/#doneer`;

if (params.get('qr') === '0') document.getElementById('qr-box').remove();
else {
  const qr = qrcode(0, 'M');
  qr.addData(target);
  qr.make();
  document.getElementById('qr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
}

let gifts = [];
let index = 0;
let lastTotal = null;
let program = null;

function celebrate(amount) {
  const box = document.createElement('div');
  box.className = 'milestone';
  box.innerHTML = '<div></div>';
  box.firstElementChild.textContent = `${euro(amount)}!`;
  const small = document.createElement('small');
  small.textContent = 'Bedankt, dat is beestig warm';
  box.firstElementChild.append(small);
  document.body.append(box);
  sparkBurst({ count: 220, spread: 1.4 });
  setTimeout(() => sparkBurst({ x: innerWidth * 0.2, y: innerHeight * 0.4, count: 120 }), 700);
  setTimeout(() => sparkBurst({ x: innerWidth * 0.8, y: innerHeight * 0.4, count: 120 }), 1300);
  setTimeout(() => box.remove(), 6200);
}

async function refresh() {
  try {
    const data = await getJson(`/api/donations${voor ? `?voor=${encodeURIComponent(voor)}` : ''}`);
    const project = voor ? data.projects.find((p) => p.slug === voor) : null;
    const total = project ? project.totalCents : data.totalCents;
    const totalNode = document.getElementById('total');
    document.getElementById('label').textContent = project ? project.name : 'Samen al ingezameld';
    totalNode.textContent = euro(total);
    document.getElementById('bar').style.width = `${Math.max(2, Math.min(100, (data.totalCents / data.goalCents) * 100))}%`;
    document.getElementById('sub').textContent = project
      ? `${project.count} giften · samen ${euro(data.totalCents)} van ${euro(data.goalCents)}`
      : `van ${euro(data.goalCents)} · ${data.count} online giften`;
    document.documentElement.style.setProperty('--warmth', Math.min(1, data.totalCents / data.goalCents).toFixed(3));
    gifts = data.recent.slice(0, 8);

    if (lastTotal !== null && total > lastTotal) {
      // Nieuwe gift: het getal springt even op en er vliegen vonken.
      totalNode.classList.remove('pop');
      void totalNode.offsetWidth;
      totalNode.classList.add('pop');
      sparkBurst({ x: innerWidth * 0.3, y: innerHeight * 0.45, count: 70, spread: 0.9 });
      index = 0;
      tick();
      // Elke nieuwe duizend euro: feest op het grote scherm.
      const before = Math.floor(lastTotal / 100000);
      const after = Math.floor(total / 100000);
      if (after > before) celebrate(after * 100000);
    }
    lastTotal = total;
  } catch {
    // Wifi even weg: laat het laatste getal staan.
  }
}

async function refreshProgram() {
  try {
    program = (await getJson('/api/content?type=program')).program;
  } catch {}
  showNow();
}

function showNow() {
  const node = document.getElementById('now');
  if (!program) return;
  const { now, next } = nowPlaying(program);
  node.textContent = now.length ? `Nu: ${now.map((i) => i.title).join(' · ')}${next ? `   ·   straks ${next.starts}: ${next.title}` : ''}` : next ? `Straks ${next.starts}: ${next.title}` : '';
}

function tick() {
  const ticker = document.getElementById('ticker');
  if (!gifts.length) { ticker.textContent = 'Scan de QR-code en geef warmte. Alles gaat naar Gentse daklozen en jongeren zonder thuis.'; return; }
  const gift = gifts[index++ % gifts.length];
  ticker.replaceChildren(`♥ ${gift.name || 'Iemand'} gaf ${gift.amountCents == null ? 'een warme gift' : euro(gift.amountCents)}${gift.project ? ` voor ${gift.project}` : ''} `);
  if (gift.message) { const q = document.createElement('q'); q.textContent = gift.message; ticker.append(q); }
  ticker.classList.remove('fade'); void ticker.offsetWidth; ticker.classList.add('fade');
}

await refresh();
await refreshProgram();
tick();
setInterval(refresh, 15000);
setInterval(tick, 6000);
setInterval(showNow, 60000);
setInterval(refreshProgram, 10 * 60000);
