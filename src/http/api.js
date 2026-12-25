import { createRouter } from './router.js';
import openapi from './openapi.js';
import { requireRole, requireUser } from './guards.js';
import { addAuthRoutes } from '../routes/auth.js';
import { DomainError } from '../domain/errors.js';
import {
  validateBookingInput,
  validateCancelInput,
  validateEventInput,
  validateEventSearchInput,
  validatePathIdentifier,
  validatePaymentInput,
  validateTierInput,
} from '../domain/validation.js';

function shouldDeclineMockPayment(body) {
  const paymentInput = body?.cardNumber ?? body?.card ?? body?.paymentMethod;
  const value = String(paymentInput ?? '').trim().toLowerCase();
  return !value || ['declined', 'fail', 'invalid'].some(marker => value.includes(marker));
}

export function createApiRouter({ eventService, bookingService, authService, tokenSecret, repository } = {}) {
  if (!eventService || !bookingService) {
    throw new TypeError('The API router requires event and booking services');
  }

  const router = createRouter();
  if (authService) {
    addAuthRoutes(router, { authService, tokenSecret, repository });
  }

  function currentUser(request) {
    if (authService) return requireUser(request, { tokenSecret });
    const legacyId = request.headers['x-user-id'];
    if (typeof legacyId !== 'string' || !legacyId.trim()) {
      throw new DomainError('VALIDATION', 'x-user-id header is required');
    }
    return { id: legacyId.trim(), role: 'attendee' };
  }

  function organizerUser(request) {
    if (!authService) {
      const legacyId = request.headers['x-user-id'] ?? request.headers['x-organizer-id'];
      if (typeof legacyId === 'string' && legacyId.trim()) {
        return { id: legacyId.trim(), role: 'organizer' };
      }
      return { id: 'legacy-organizer', role: 'organizer' };
    }
    const user = currentUser(request);
    requireRole(user, 'organizer');
    return user;
  }

  async function assertEventOwner(request, eventId) {
    const user = organizerUser(request);
    const event = await eventService.getEvent?.(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    if (event.organizerId !== user.id) {
      throw new DomainError('FORBIDDEN', 'You can only change your own events');
    }
    return user;
  }

  router.add('GET', '/openapi.json', async () => ({
    status: 200,
    body: openapi,
  }));

  router.add('POST', '/api/events', async ({ request, body }) => {
    const user = organizerUser(request);
    const event = await eventService.createEvent({
      ...validateEventInput(body),
      organizerId: user.id,
    });
    return { status: 201, body: event };
  });

  router.add('POST', '/api/events/:id/tiers', async ({ request, params, body }) => {
    await assertEventOwner(request, validatePathIdentifier(params.id, 'Event id'));
    const eventId = validatePathIdentifier(params.id, 'Event id');
    const tier = await eventService.addTier(eventId, validateTierInput(body));
    return { status: 201, body: tier };
  });

  router.add('POST', '/api/events/:id/publish', async ({ request, params }) => {
    await assertEventOwner(request, validatePathIdentifier(params.id, 'Event id'));
    const event = await eventService.publishEvent(validatePathIdentifier(params.id, 'Event id'));
    return { status: 200, body: event };
  });

  router.add('POST', '/api/events/:id/unpublish', async ({ request, params }) => {
    await assertEventOwner(request, validatePathIdentifier(params.id, 'Event id'));
    const event = await eventService.unpublishEvent(validatePathIdentifier(params.id, 'Event id'));
    return { status: 200, body: event };
  });

  router.add('GET', '/api/events', async ({ request }) => {
    const url = new URL(request.url, 'http://localhost');
    const maxPriceCents = url.searchParams.get('maxPriceCents');
    const filters = validateEventSearchInput({
      q: url.searchParams.get('q') ?? undefined,
      city: url.searchParams.get('city') ?? undefined,
      from: url.searchParams.get('from') ?? undefined,
      to: url.searchParams.get('to') ?? undefined,
      maxPriceCents: maxPriceCents === null ? undefined : maxPriceCents,
      onlyAvailable: url.searchParams.get('onlyAvailable') ?? undefined,
      sort: url.searchParams.get('sort') ?? 'date',
    });
    return { status: 200, body: await eventService.listEvents(filters) };
  });

  router.add('GET', '/api/events/:id', async ({ params }) => {
    const eventId = validatePathIdentifier(params.id, 'Event id');
    const event = await eventService.getEventDetails(eventId);
    if (!event) throw new DomainError('NOT_FOUND', 'Event not found');
    return { status: 200, body: event };
  });

  router.add('POST', '/api/bookings', async ({ request, body }) => {
    const user = currentUser(request);
    requireRole(user, 'attendee');
    const userId = user.id;
    const bookingInput = validateBookingInput(body);
    const booking = await bookingService.bookTickets({
      ...bookingInput,
      userId,
    });
    return { status: 201, body: booking };
  });

  router.add('POST', '/api/bookings/:reference/pay', async ({ request, params, body }) => {
    const user = currentUser(request);
    requireRole(user, 'attendee');
    const userId = user.id;
    const reference = validatePathIdentifier(params.reference, 'Booking reference');
    const paymentInput = validatePaymentInput(body);

    const booking = await bookingService.payBooking(reference, {
      userId,
      shouldDecline: shouldDeclineMockPayment(paymentInput),
    });
    return { status: 200, body: booking };
  });

  router.add('POST', '/api/bookings/:reference/cancel', async ({ request, params, body }) => {
    const user = currentUser(request);
    requireRole(user, 'attendee');
    const userId = user.id;
    const reference = validatePathIdentifier(params.reference, 'Booking reference');
    validateCancelInput(body);
    const booking = await bookingService.cancelBooking(reference, { userId });
    return { status: 200, body: booking };
  });

  router.add('GET', '/api/bookings', async ({ request }) => {
    const user = currentUser(request);
    requireRole(user, 'attendee');
    return { status: 200, body: await bookingService.listBookings({ userId: user.id }) };
  });

  router.add('GET', '/api/bookings/:reference', async ({ request, params }) => {
    const user = currentUser(request);
    requireRole(user, 'attendee');
    const reference = validatePathIdentifier(params.reference, 'Booking reference');
    const booking = await bookingService.getBooking(reference, { userId: user.id });
    return { status: 200, body: booking };
  });

  return router;
}

export default createApiRouter;
