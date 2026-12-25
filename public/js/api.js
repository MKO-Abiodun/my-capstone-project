import { getToken } from './session.js';

const mockBookings = new Map();
let mockReference = 1000;

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('accept', 'application/json');
  const token = getToken();
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (options.body !== undefined) headers.set('content-type', 'application/json');

  let response;
  try {
    response = await fetch(path, { ...options, headers });
  } catch {
    throw Object.assign(new Error('Network request failed'), { code: 'NETWORK_ERROR' });
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = data?.error ?? { code: 'REQUEST_FAILED', message: 'Request failed' };
    throw Object.assign(new Error(error.message), { code: error.code, status: response.status });
  }
  return data;
}

export async function signup({ email, password, role }) {
  return request('/api/auth/signup', { method: 'POST', body: JSON.stringify({ email, password, role }) });
}

export async function login({ email, password }) {
  return request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export async function me() {
  return request('/api/auth/me');
}

export async function listEvents(criteria = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(criteria)) {
    if (value !== undefined && value !== '' && value !== null) params.set(key, String(value));
  }
  const query = params.toString();
  return request(`/api/events${query ? `?${query}` : ''}`);
}

export async function getEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}`);
}

export async function createEvent(input) {
  return request('/api/events', { method: 'POST', body: JSON.stringify(input) });
}

export async function addTier(eventId, input) {
  return request(`/api/events/${encodeURIComponent(eventId)}/tiers`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function publishEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}/publish`, { method: 'POST' });
}

export async function unpublishEvent(eventId) {
  return request(`/api/events/${encodeURIComponent(eventId)}/unpublish`, { method: 'POST' });
}

export async function createBooking({ tierId, quantity }) {
  if (typeof window === 'undefined') {
    const { availableSeats, mockEvents } = await import('./mockData.js');
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      throw Object.assign(new Error('Quantity must be from 1 through 10'), { code: 'VALIDATION' });
    }
    let foundTier;
    for (const event of mockEvents) {
      foundTier = event.tiers.find((tier) => tier.id === tierId);
      if (foundTier) break;
    }
    if (!foundTier) throw Object.assign(new Error('Tier not found'), { code: 'NOT_FOUND' });
    if (quantity > availableSeats(foundTier)) {
      throw Object.assign(new Error('Not enough seats'), { code: 'SOLD_OUT' });
    }
    foundTier.sold += quantity;
    const reference = `TKT-MOCK-${mockReference++}`;
    mockBookings.set(reference, {
      id: `booking-${reference}`,
      reference,
      tierId,
      quantity,
      amountCents: foundTier.priceCents * quantity,
      totalPriceCents: foundTier.priceCents * quantity,
      status: 'pending',
    });
    return { ...mockBookings.get(reference) };
  }
  return request('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({ tierId, quantity }),
  });
}

export async function pay(reference, { cardNumber } = {}) {
  if (typeof window === 'undefined') {
    const booking = mockBookings.get(reference);
    if (!booking) throw Object.assign(new Error('Booking not found'), { code: 'NOT_FOUND' });
    if (booking.status !== 'pending') {
      throw Object.assign(new Error('Booking cannot be paid'), { code: 'INVALID_TRANSITION' });
    }
    const value = String(cardNumber ?? '').trim().toLowerCase();
    if (!value || ['declined', 'fail', 'invalid'].some((marker) => value.includes(marker))) {
      throw Object.assign(new Error('Payment was declined'), { code: 'PAYMENT_DECLINED' });
    }
    booking.status = 'paid';
    return { ...booking };
  }
  return request(`/api/bookings/${encodeURIComponent(reference)}/pay`, {
    method: 'POST',
    body: JSON.stringify({ cardNumber }),
  });
}

export async function cancelBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}/cancel`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function listBookings() {
  return request('/api/bookings');
}
