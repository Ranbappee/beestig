import { query } from './db.js';
import { clean, DATE, isEmail, newId, normalizeEmail, TIME } from './util.js';

export const SIGNUP_STATUSES = ['ingeschreven', 'bevestigd', 'geannuleerd'];

const ACTIVE = `status <> 'geannuleerd'`;
// Een shift die al begonnen is (Gentse tijd), kan je niet meer kiezen.
const UPCOMING = `(s.day + s.starts::time) > (now() at time zone 'Europe/Brussels')`;

/** Publiek: de komende shifts met het aantal vrije plaatsen (zonder namen). */
export async function publicShifts() {
  const rows = await query(`select s.id, s.day::text as day, s.starts, s.ends, s.role, s.capacity, s.notes,
       (select count(*) from shift_signups g where g.shift_id = s.id and g.${ACTIVE})::int as taken
     from shifts s where ${UPCOMING} order by s.day, s.starts, s.role`);
  return rows.map((s) => ({ id: s.id, day: s.day, starts: s.starts, ends: s.ends, role: s.role, notes: s.notes, capacity: s.capacity, free: Math.max(0, s.capacity - s.taken) }));
}

/** Beheer: shifts met de mensen erin. */
export async function adminShifts() {
  const [shifts, signups] = await Promise.all([
    query(`select id, day::text as day, starts, ends, role, capacity, notes from shifts order by day, starts, role`),
    query(`select id, shift_id, name, email, phone, status, created_at from shift_signups order by created_at`),
  ]);
  return shifts.map((s) => ({
    ...s,
    signups: signups
      .filter((g) => g.shift_id === s.id)
      .map((g) => ({ id: g.id, name: g.name, email: g.email, phone: g.phone, status: g.status, createdAt: g.created_at })),
  }));
}

export function parseShift(body) {
  const day = String(body.day ?? '');
  const starts = String(body.starts ?? '');
  const ends = String(body.ends ?? '');
  const role = clean(body.role, 60);
  const capacity = Number(body.capacity);
  if (!DATE.test(day)) return { error: 'Kies een dag (JJJJ-MM-DD).' };
  if (!TIME.test(starts) || !TIME.test(ends)) return { error: 'Geef een begin- en einduur (UU:MM).' };
  if (!role) return { error: 'Wat moet er gebeuren? (bv. Bar, Soep, Opbouw)' };
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 50) return { error: 'Aantal plaatsen moet tussen 1 en 50 liggen.' };
  return { shift: { day, starts, ends, role, capacity, notes: clean(body.notes, 300) } };
}

export async function saveShift(id, shift) {
  if (id) {
    const rows = await query(
      `update shifts set day = $2, starts = $3, ends = $4, role = $5, capacity = $6, notes = $7 where id = $1 returning id`,
      [id, shift.day, shift.starts, shift.ends, shift.role, shift.capacity, shift.notes],
    );
    return rows[0]?.id ?? null;
  }
  const newShiftId = newId();
  await query(`insert into shifts (id, day, starts, ends, role, capacity, notes) values ($1, $2, $3, $4, $5, $6, $7)`, [
    newShiftId, shift.day, shift.starts, shift.ends, shift.role, shift.capacity, shift.notes,
  ]);
  return newShiftId;
}

export async function deleteShift(id) {
  const rows = await query('delete from shifts where id = $1 returning id', [id]);
  return rows.length > 0;
}

export function parseSignup(body) {
  const name = clean(body.name, 80);
  const email = normalizeEmail(body.email);
  const phone = clean(body.phone, 30);
  if (!name) return { error: 'Vul je naam in.' };
  if (!isEmail(email)) return { error: 'Dat e-mailadres lijkt niet te kloppen.' };
  if (typeof body.shiftId !== 'string' || !body.shiftId) return { error: 'Kies een shift.' };
  return { signup: { shiftId: body.shiftId, name, email, phone } };
}

/**
 * Inschrijven op een shift. Eén SQL-statement, zodat twee mensen tegelijk nooit de laatste
 * plaats allebei krijgen. Geeft { id } of { error }.
 */
export async function signupForShift({ shiftId, name, email, phone }) {
  const [shift] = await query(`select s.id, s.day::text as day, s.starts, s.ends, s.role, ${UPCOMING} as upcoming from shifts s where s.id = $1`, [shiftId]);
  if (!shift) return { error: 'Deze shift bestaat niet meer.' };
  if (!shift.upcoming) return { error: 'Deze shift is al begonnen. Kies gerust een andere.' };
  const [dupe] = await query(`select 1 from shift_signups where shift_id = $1 and email = $2 and ${ACTIVE}`, [shiftId, email]);
  if (dupe) return { error: 'Je staat al ingeschreven voor deze shift.' };
  const rows = await query(
    `insert into shift_signups (id, shift_id, name, email, phone)
     select $1, $2, $3, $4, $5
     where (select count(*) from shift_signups where shift_id = $2 and ${ACTIVE}) < (select capacity from shifts where id = $2)
     returning id`,
    [newId(), shiftId, name, email, phone || null],
  );
  if (!rows.length) return { error: 'Deze shift is net volzet. Kies gerust een andere.' };
  return { id: rows[0].id, shift };
}

export async function setSignupStatus(id, status) {
  if (!SIGNUP_STATUSES.includes(status)) return false;
  const rows = await query('update shift_signups set status = $2 where id = $1 returning id', [id, status]);
  return rows.length > 0;
}

export async function shiftsForEmail(email) {
  return query(
    `select g.id, g.status, s.day::text as day, s.starts, s.ends, s.role from shift_signups g join shifts s on s.id = g.shift_id
     where g.email = $1 order by s.day, s.starts`,
    [normalizeEmail(email)],
  );
}

/** Een vrijwilliger annuleert zelf (vanuit het account). */
export async function cancelOwnSignup(id, email) {
  const rows = await query(`update shift_signups set status = 'geannuleerd' where id = $1 and email = $2 returning id`, [id, normalizeEmail(email)]);
  return rows.length > 0;
}
