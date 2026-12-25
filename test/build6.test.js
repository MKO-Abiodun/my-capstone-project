import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Build 6 frontend files use safe DOM and centralized mock API access', async () => {
  const ui = await readFile(new URL('../public/js/ui.js', import.meta.url), 'utf8');
  const home = await readFile(new URL('../public/js/pages/home.js', import.meta.url), 'utf8');
  const event = await readFile(new URL('../public/js/pages/event.js', import.meta.url), 'utf8');
  const api = await readFile(new URL('../public/js/api.js', import.meta.url), 'utf8');

  assert.doesNotMatch(ui, /innerHTML/);
  assert.doesNotMatch(`${home}\n${event}`, /\bfetch\s*\(/);
  assert.match(api, /export async function listEvents/);
  assert.match(api, /export async function getEvent/);
  assert.match(api, /export async function createBooking/);
  assert.match(api, /export async function pay/);
});

test('Build 6 mock API validates quantity and preserves booking on declined payment', async () => {
  const { createBooking, pay } = await import('../public/js/api.js');

  await assert.rejects(
    createBooking({ tierId: 'tier-general', quantity: 11 }),
    (error) => error.code === 'VALIDATION'
  );

  const booking = await createBooking({ tierId: 'tier-general', quantity: 2 });
  await assert.rejects(
    pay(booking.reference, { cardNumber: '4000 declined' }),
    (error) => error.code === 'PAYMENT_DECLINED'
  );
  const paid = await pay(booking.reference, { cardNumber: '4111 1111 1111 1111' });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.reference, booking.reference);
});
