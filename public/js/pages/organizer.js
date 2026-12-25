import { addTier, createEvent, publishEvent, unpublishEvent } from '../api.js';
import { getSession } from '../session.js';

const status = document.querySelector('#status');
const eventForm = document.querySelector('#event-form');
const eventTools = document.querySelector('#event-tools');
const tierForm = document.querySelector('#tier-form');
const selectedTitle = document.querySelector('#selected-title');
let selectedEventId;

const session = getSession();
if (!session) {
  status.textContent = 'Please log in as an organizer.';
  eventForm.querySelector('button').disabled = true;
} else if (session.role !== 'organizer') {
  status.textContent = 'Only organizer accounts can use this dashboard.';
  eventForm.querySelector('button').disabled = true;
}

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  status.textContent = 'Creating event...';
  const data = new FormData(eventForm);
  try {
    const startsAt = new Date(String(data.get('startsAt'))).toISOString();
    const created = await createEvent({
      title: String(data.get('title')),
      city: String(data.get('city')),
      venue: String(data.get('venue')),
      startsAt,
    });
    selectedEventId = created.id;
    selectedTitle.textContent = created.title;
    eventTools.hidden = false;
    status.textContent = 'Event created. Add a ticket tier, then publish.';
  } catch (error) {
    status.textContent = error?.code === 'FORBIDDEN'
      ? 'Organizer access is required.'
      : 'Could not create the event.';
  }
});

tierForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!selectedEventId) return;
  status.textContent = 'Adding tier...';
  const data = new FormData(tierForm);
  try {
    await addTier(selectedEventId, {
      name: String(data.get('name')),
      priceCents: Math.round(Number(data.get('price')) * 100),
      capacity: Number(data.get('capacity')),
    });
    status.textContent = 'Ticket tier added.';
  } catch (error) {
    status.textContent = 'Could not add the tier.';
  }
});

async function setPublished(operation, label) {
  if (!selectedEventId) return;
  status.textContent = `${label}...`;
  try {
    await operation(selectedEventId);
    status.textContent = `Event ${label.toLowerCase()} successfully.`;
  } catch {
    status.textContent = `Could not ${label.toLowerCase()} the event.`;
  }
}

document.querySelector('#publish').addEventListener('click', () => setPublished(publishEvent, 'Publish'));
document.querySelector('#unpublish').addEventListener('click', () => setPublished(unpublishEvent, 'Unpublish'));
