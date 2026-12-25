import { cancelBooking, listBookings } from '../api.js';
import { getSession } from '../session.js';
import { el, formatMoney } from '../ui.js';

const status = document.querySelector('#status');
const tickets = document.querySelector('#tickets');

async function render() {
  if (!getSession()) {
    status.textContent = 'Please log in to see your tickets.';
    return;
  }
  status.textContent = 'Loading tickets...';
  tickets.replaceChildren();
  try {
    const bookings = await listBookings();
    status.textContent = bookings.length ? '' : 'You have no bookings.';
    for (const booking of bookings) {
      const card = el('article', { className: 'booking-card' }, [
        el('h2', { text: booking.reference }),
        el('p', { text: `${booking.quantity} ticket(s) - ${formatMoney(booking.amountCents)}` }),
        el('p', { text: `Status: ${booking.status}` }),
      ]);
      if (booking.status === 'pending') {
        const button = el('button', { className: 'button', type: 'button', text: 'Cancel booking' });
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            await cancelBooking(booking.reference);
            await render();
          } catch (error) {
            status.textContent = 'Could not cancel this booking.';
            button.disabled = false;
          }
        });
        card.appendChild(button);
      }
      tickets.appendChild(card);
    }
  } catch (error) {
    status.textContent = error?.code === 'UNAUTHENTICATED'
      ? 'Please log in again.'
      : 'Could not load tickets.';
  }
}

render();
