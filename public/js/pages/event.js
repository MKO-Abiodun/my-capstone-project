import { createBooking, getEvent, pay } from '../api.js';
import { el, formatMoney } from '../ui.js';

const status = document.querySelector('#status');
const details = document.querySelector('#event-details');
const checkout = document.querySelector('#checkout');
const eventId = new URLSearchParams(window.location.search).get('id');

let countdownTimer;

function startCountdown(container, seconds = 10 * 60) {
  if (countdownTimer) window.clearInterval(countdownTimer);
  let remaining = seconds;
  const update = () => {
    const minutes = Math.floor(remaining / 60);
    const secs = remaining % 60;
    container.textContent = `Seats held for ${minutes}:${String(secs).padStart(2, '0')}`;
    if (remaining <= 0) {
      window.clearInterval(countdownTimer);
      container.textContent = 'Your seat hold has expired.';
      return;
    }
    remaining -= 1;
  };
  update();
  countdownTimer = window.setInterval(update, 1000);
}

function showPayment(booking) {
  checkout.hidden = false;
  checkout.replaceChildren();

  checkout.appendChild(el('h2', { id: 'checkout-title', text: 'Checkout' }));
  checkout.appendChild(el('p', { text: `Reference: ${booking.reference}` }));
  checkout.appendChild(el('p', { text: `Total: ${formatMoney(booking.totalPriceCents)}` }));

  const countdown = el('p', { className: 'countdown', text: 'Seats held for 10:00' });
  countdown.setAttribute('role', 'timer');
  checkout.appendChild(countdown);
  startCountdown(countdown);

  const error = el('p', { className: 'error', role: 'alert' });
  error.hidden = true;
  checkout.appendChild(error);

  const form = el('form', { className: 'payment-form', ariaLabel: 'Mock card payment' });
  form.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    error.hidden = true;
    const formData = new FormData(form);
    const cardNumber = String(formData.get('cardNumber') ?? '');
    try {
      const paid = await pay(booking.reference, { cardNumber });
      error.hidden = true;
      checkout.replaceChildren(
        el('h2', { id: 'checkout-title', text: 'Payment confirmed' }),
        el('p', { text: `Booking ${paid.reference} is paid.` }),
        el('p', { text: 'Keep this reference for your tickets.' })
      );
    } catch (paymentError) {
      error.textContent = paymentError?.code === 'PAYMENT_DECLINED'
        ? 'Payment declined. Please check the card and try again.'
        : 'Payment could not be completed. Please try again.';
      error.hidden = false;
      cardInput.focus();
    }
  });

  const cardLabel = el('label', { htmlFor: 'card-number', text: 'Card number' });
  const cardInput = el('input', {
    id: 'card-number',
    name: 'cardNumber',
    type: 'text',
    required: true,
    inputmode: 'numeric',
    autocomplete: 'cc-number',
    placeholder: '4111 1111 1111 1111',
  });
  form.append(cardLabel, cardInput);
  form.appendChild(el('button', { className: 'button', type: 'submit', text: 'Pay now' }));
  checkout.appendChild(form);
  cardInput.focus();
}

async function initialise() {
  if (!eventId) {
    status.textContent = 'No event was selected.';
    return;
  }

  try {
    status.textContent = 'Loading event...';
    const event = await getEvent(eventId);
    status.textContent = '';

    details.appendChild(el('h1', { text: event.title }));
    details.appendChild(el('p', { text: `${event.city} - ${event.venue}` }));
    details.appendChild(el('p', {
      text: new Intl.DateTimeFormat('en-NG', {
        dateStyle: 'full',
        timeStyle: 'short',
      }).format(new Date(event.startsAt)),
    }));

    const tierHeading = el('h2', { text: 'Tickets' });
    details.appendChild(tierHeading);

    for (const tier of event.tiers) {
      const seatsLeft = tier.seatsLeft;
      const soldOut = seatsLeft <= 0;
      const card = el('article', { className: 'tier-card' }, [
        el('h3', { text: tier.name }),
        el('p', { text: formatMoney(tier.priceCents) }),
      ]);
      card.appendChild(el('p', {
        className: soldOut ? 'sold-out' : 'availability',
        text: soldOut ? 'Sold out' : `${seatsLeft} seats left`,
      }));

      const form = el('form', { className: 'booking-form', ariaLabel: `Book ${tier.name}` });
      const quantityLabel = el('label', { htmlFor: `quantity-${tier.id}`, text: 'Quantity' });
      const quantity = el('input', {
        id: `quantity-${tier.id}`,
        name: 'quantity',
        type: 'number',
        min: 1,
        max: soldOut ? 0 : Math.min(10, seatsLeft),
        value: 1,
        disabled: soldOut,
      });
      const action = el('button', {
        className: 'button',
        type: 'submit',
        text: soldOut ? 'Sold out' : 'Choose tickets',
        disabled: soldOut,
      });

      quantity.addEventListener('input', () => {
        const wanted = Number(quantity.value);
        if (!Number.isInteger(wanted) || wanted < 1) quantity.setCustomValidity('Choose at least 1 ticket.');
        else if (wanted > 10) quantity.setCustomValidity('A maximum of 10 tickets can be booked.');
        else if (wanted > seatsLeft) quantity.setCustomValidity(`Only ${seatsLeft} tickets remain.`);
        else quantity.setCustomValidity('');
      });

      form.addEventListener('submit', async (submitEvent) => {
        submitEvent.preventDefault();
        const wanted = Number(quantity.value);
        if (!Number.isInteger(wanted) || wanted < 1 || wanted > 10 || wanted > seatsLeft) {
          quantity.reportValidity();
          return;
        }
        action.disabled = true;
        try {
          const booking = await createBooking({ tierId: tier.id, quantity: wanted });
          showPayment(booking);
        } catch (bookingError) {
          status.textContent = bookingError?.code === 'SOLD_OUT'
            ? 'That tier just sold out.'
            : 'The booking could not be created.';
          action.disabled = soldOut;
        }
      });

      form.append(quantityLabel, quantity, action);
      card.appendChild(form);
      details.appendChild(card);
    }
  } catch (error) {
    status.textContent = error?.code === 'NOT_FOUND'
      ? 'That event could not be found.'
      : 'The event could not be loaded.';
  }
}

initialise();
