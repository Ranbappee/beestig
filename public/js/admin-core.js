// Gedeeld door de beheermodules: inloggen, API, meldingen, opmaak en CSV.
import { $ } from './common.js';

export const state = { password: '', data: null, specs: {} };
const KEY = 'beestig-admin';

export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const date = (iso) => new Date(iso).toLocaleString('nl-BE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Brussels' });
export const dayName = (day) => new Date(`${day}T12:00:00+01:00`).toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Brussels' });

/** "312,50" · "1.250,50" · "12.5" · "1.250" → centen. */
export function toCents(text) {
  let s = String(text).trim().replace(/[\s€]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Math.round(parseFloat(s) * 100);
}

export function toast(text) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.setAttribute('role', 'status');
  node.textContent = text;
  document.body.append(node);
  setTimeout(() => node.remove(), 2800);
}

export function store(value) {
  try {
    if (value) sessionStorage.setItem(KEY, value);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Privévenster zonder opslag: dan log je opnieuw in na herladen.
  }
}

export function stored() {
  try {
    return sessionStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function authHeader() {
  if (!state.password) return {};
  const bytes = new TextEncoder().encode(`beheer:${state.password}`);
  return { authorization: `Basic ${btoa(String.fromCharCode(...bytes))}` };
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

/** Roept /api/admin aan. Werkt met het wachtwoord of met een sessie van een beheerder. */
export async function api(method, body) {
  const res = await fetch('/api/admin', {
    method,
    headers: { ...authHeader(), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) {
    onUnauthorized(json.error);
    throw new Error(json.error || 'Log opnieuw in.');
  }
  if (!res.ok) throw new Error(json.error || 'Er ging iets mis.');
  return json;
}

let refresher = async () => {};
export const setRefresher = (fn) => (refresher = fn);
export const refresh = () => refresher();

/** Een beheerhandeling: uitvoeren, melden, alles opnieuw laden. */
export async function act(body, done = 'Bewaard') {
  try {
    const result = await api('POST', body);
    toast(typeof done === 'function' ? done(result) : done);
    await refresh();
    return result;
  } catch (error) {
    toast(error.message);
    return null;
  }
}

/** CSV met puntkomma's en BOM: opent meteen goed in Excel (Belgische instellingen). */
export function download(filename, rows) {
  const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Vult een formulier met de velden van een object (voor bewerken). */
export function fillForm(form, values) {
  for (const [key, value] of Object.entries(values)) {
    const input = form.elements[key];
    if (!input || input.type === 'file') continue;
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = value ?? '';
  }
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('input:not([type=hidden])', form)?.focus({ preventScroll: true });
}
