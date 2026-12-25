import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/http/app.js';
import { createApiRouter } from '../src/http/api.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/gateways/mockPaymentGateway.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createAuthService } from '../src/services/authService.js';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { signToken, verifyToken } from '../src/lib/token.js';

describe('Build 7 authentication and ownership', () => {
  let app;
  let baseUrl;
  const tokenSecret = 'build7-test-secret';

  before(async () => {
    const repository = createMemoryRepository();
    const eventService = createEventService({ repository });
    const bookingService = createBookingService({
      repository,
      paymentGateway: createMockPaymentGateway(),
    });
    const authService = createAuthService({ repository, tokenSecret });
    app = createApp({
      router: createApiRouter({
        eventService,
        bookingService,
        authService,
        repository,
        tokenSecret,
      }),
    });
    await new Promise((resolve, reject) => {
      app.once('error', reject);
      app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${app.address().port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) => app.close((error) => (error ? reject(error) : resolve())));
  });

  it('hashes passwords and signs, verifies and expires tokens', () => {
    const hash = hashPassword('password123');
    assert.notEqual(hash, 'password123');
    assert.equal(verifyPassword('password123', hash), true);
    assert.equal(verifyPassword('wrong-password', hash), false);

    const token = signToken({ sub: 'user-1', role: 'attendee' }, {
      secret: tokenSecret,
      expiresInSeconds: 60,
    });
    assert.equal(verifyToken(token, { secret: tokenSecret }).sub, 'user-1');
    assert.throws(
      () => verifyToken(signToken({ sub: 'expired' }, {
        secret: tokenSecret,
        nowSeconds: 100,
        expiresInSeconds: 1,
      }), { secret: tokenSecret, nowSeconds: 102 }),
      /UNAUTHENTICATED/
    );
  });

  it('signs up and logs in with private credentials', async () => {
    const signup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'attendee@example.com',
        password: 'password123',
        role: 'attendee',
      }),
    });
    assert.equal(signup.status, 201);
    const signedUp = await signup.json();
    assert.ok(signedUp.token);
    assert.equal(signedUp.user.email, 'attendee@example.com');
    assert.equal(JSON.stringify(signedUp).includes('password123'), false);

    const duplicate = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'attendee@example.com',
        password: 'anotherpassword',
        role: 'attendee',
      }),
    });
    assert.equal(duplicate.status, 409);
    assert.equal((await duplicate.json()).error.code, 'EMAIL_TAKEN');

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'attendee@example.com', password: 'wrong-password' }),
    });
    assert.equal(login.status, 401);
    assert.equal((await login.json()).error.code, 'INVALID_CREDENTIALS');

    const unknown = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'unknown@example.com', password: 'password123' }),
    });
    assert.equal(unknown.status, 401);
    assert.equal((await unknown.json()).error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects bad tokens and enforces attendee and organizer roles', async () => {
    const protectedResponse = await fetch(`${baseUrl}/api/bookings`);
    assert.equal(protectedResponse.status, 401);
    assert.equal((await protectedResponse.json()).error.code, 'UNAUTHENTICATED');

    const edited = await fetch(`${baseUrl}/api/bookings`, {
      headers: { authorization: 'Bearer aaa.bbb.ccc' },
    });
    assert.equal(edited.status, 401);

    const attendeeSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'wrong-role@example.com', password: 'password123', role: 'attendee' }),
    });
    const attendee = await attendeeSignup.json();

    const createEvent = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${attendee.token}`,
      },
      body: JSON.stringify({
        title: 'Forbidden',
        city: 'Lagos',
        startsAt: '2027-01-01T10:00:00Z',
      }),
    });
    assert.equal(createEvent.status, 403);
    assert.equal((await createEvent.json()).error.code, 'FORBIDDEN');
  });

  it('keeps bookings private between attendees', async () => {
    const organizerSignup = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'organizer@example.com', password: 'password123', role: 'organizer' }),
    });
    const organizer = await organizerSignup.json();
    const eventResponse = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${organizer.token}` },
      body: JSON.stringify({ title: 'Private Event', city: 'Abuja', venue: 'Hall', startsAt: '2027-02-01T10:00:00Z' }),
    });
    assert.equal(eventResponse.status, 201);
    const event = await eventResponse.json();
    const tierResponse = await fetch(`${baseUrl}/api/events/${event.id}/tiers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${organizer.token}` },
      body: JSON.stringify({ name: 'General', priceCents: 1000, capacity: 10 }),
    });
    const tier = await tierResponse.json();
    await fetch(`${baseUrl}/api/events/${event.id}/publish`, {
      method: 'POST',
      headers: { authorization: `Bearer ${organizer.token}` },
    });

    const attendeeAResponse = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', password: 'password123', role: 'attendee' }),
    });
    const attendeeA = await attendeeAResponse.json();
    const attendeeBResponse = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'b@example.com', password: 'password123', role: 'attendee' }),
    });
    const attendeeB = await attendeeBResponse.json();

    const bookingResponse = await fetch(`${baseUrl}/api/bookings`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${attendeeA.token}` },
      body: JSON.stringify({ tierId: tier.id, quantity: 1 }),
    });
    assert.equal(bookingResponse.status, 201);
    const booking = await bookingResponse.json();

    const ownList = await fetch(`${baseUrl}/api/bookings`, {
      headers: { authorization: `Bearer ${attendeeA.token}` },
    });
    assert.equal((await ownList.json()).length, 1);

    const otherRead = await fetch(`${baseUrl}/api/bookings/${booking.reference}`, {
      headers: { authorization: `Bearer ${attendeeB.token}` },
    });
    assert.equal(otherRead.status, 404);
    assert.equal((await otherRead.json()).error.code, 'NOT_FOUND');

    const wrongCancel = await fetch(`${baseUrl}/api/bookings/${booking.reference}/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${attendeeB.token}` },
      body: JSON.stringify({}),
    });
    assert.equal(wrongCancel.status, 404);
  });
});
