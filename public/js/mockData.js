export const mockEvents = [
  {
    id: 'event-tech-summit',
    title: 'Tech Summit Lagos',
    city: 'Lagos',
    venue: 'Main Hall',
    startsAt: '2026-12-10T09:00:00Z',
    organizerId: 'org-1',
    status: 'published',
    tiers: [
      { id: 'tier-vip', name: 'VIP', priceCents: 250000, capacity: 20, sold: 20 },
      { id: 'tier-general', name: 'General', priceCents: 50000, capacity: 100, sold: 35 },
    ],
  },
  {
    id: 'event-jazz-night',
    title: 'Abuja Jazz Night',
    city: 'Abuja',
    venue: 'The Blue Theatre',
    startsAt: '2026-12-12T19:30:00Z',
    organizerId: 'org-2',
    status: 'published',
    tiers: [
      { id: 'tier-jazz', name: 'Standard', priceCents: 12000, capacity: 80, sold: 22 },
    ],
  },
  {
    id: 'event-startup',
    title: 'Startup Showcase',
    city: 'Lagos',
    venue: 'Tech Hub',
    startsAt: '2027-01-15T17:00:00Z',
    organizerId: 'org-3',
    status: 'published',
    tiers: [
      { id: 'tier-showcase', name: 'Community', priceCents: 7500, capacity: 150, sold: 60 },
    ],
  },
];

export function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function availableSeats(tier) {
  return Math.max(0, tier.capacity - tier.sold);
}
