import { $, euro, getJson, markDonationsClosed, renderCounter, renderWall, share, wireDonateForm } from './common.js';
import { wireRegistrations } from './register.js';

const slug = decodeURIComponent(location.pathname.split('/').filter(Boolean)[1] ?? '');
const url = `${location.origin}/actie/${encodeURIComponent(slug)}`;
const form = $('#donate-form');

wireDonateForm(form, { project: slug });
wireRegistrations();

async function load() {
  let data;
  try {
    data = await getJson(`/api/donations?voor=${encodeURIComponent(slug)}`);
  } catch {
    return;
  }
  const project = data.projects.find((p) => p.slug === slug);
  if (!project) {
    $('#not-found').hidden = false;
    $('#geef').hidden = true;
    $('.share-row').hidden = true;
    return;
  }

  document.title = `${project.name} · Een Beestig Warme Winter`;
  $('#action-name').textContent = project.name;
  $('#action-description').textContent = project.description;
  if (project.ownerName) {
    const owner = $('#action-owner');
    owner.textContent = `Een actie van ${project.ownerName}`;
    owner.hidden = false;
  }
  $('#action-total').textContent = euro(project.totalCents);
  $('#action-count').textContent = `opgehaald via deze actie · ${project.count === 1 ? '1 gift' : `${project.count} giften`}`;
  renderCounter(data);
  renderWall($('#wall'), data.recent);
  if (!data.donationsOpen) markDonationsClosed(form);

  const text = `Ik steun "${project.name}" voor Gentse jongeren zonder thuis. Doe je mee?`;
  $('#whatsapp').href = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
  $('#share').onclick = async () => {
    const result = await share({ title: project.name, text, url });
    if (result) $('#share-status').textContent = result === 'link gekopieerd' ? 'Link gekopieerd. Plak hem waar je wilt!' : 'Bedankt om te delen!';
  };
}

load();
setInterval(() => document.visibilityState === 'visible' && load(), 30_000);
