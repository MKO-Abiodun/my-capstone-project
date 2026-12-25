import { listEvents } from '../api.js';
import { el, formatMoney } from '../ui.js';

const form = document.querySelector('#filters');
const citySelect = document.querySelector('#city');
const eventList = document.querySelector('#events');
const status = document.querySelector('#status');

async function renderEvents() {
  status.textContent = 'Loading events...';
  eventList.replaceChildren();

  const formData = new FormData(form);
  const rawPrice = String(formData.get('maxPriceCents') ?? '').trim();
  let criteria;
  try {
    criteria = {
      q: String(formData.get('q') ?? ''),
      city: String(formData.get('city') ?? ''),
      sort: String(formData.get('sort') ?? 'date'),
      maxPriceCents: rawPrice ? Math.round(Number(rawPrice) * 100) : undefined,
    };
    const events = await listEvents(criteria);
    status.textContent = `${events.length} event${events.length === 1 ? '' : 's'} found`;

    for (const event of events) {
      const cheapest = event.minPriceCents ?? event.cheapestPriceCents ?? null;
      const date = new Intl.DateTimeFormat('en-NG', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(event.startsAt));
      const card = el('article', { className: 'event-card' }, [
        el('h2', { text: event.title }),
        el('p', { text: `${event.city} - ${event.venue}` }),
        el('p', { text: date }),
        el('p', { className: 'price', text: cheapest === null ? 'No tickets yet' : `From ${formatMoney(cheapest)}` }),
        el('a', { className: 'button', href: `/event.html?id=${encodeURIComponent(event.id)}`, text: 'View event' }),
      ]);
      eventList.appendChild(card);
    }
  } catch (error) {
    status.textContent = error?.code === 'VALIDATION'
      ? 'Please enter a valid maximum price.'
      : 'Could not load events.';
  }
}

async function initialise() {
  try {
    const events = await listEvents();
    const cities = [...new Set(events.map((event) => event.city))].sort();
    for (const city of cities) {
      citySelect.appendChild(el('option', { value: city, text: city }));
    }
  } finally {
    await renderEvents();
  }
}

form.addEventListener('input', renderEvents);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  renderEvents();
});

initialise();
