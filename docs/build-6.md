# Build 6: Frontend on mock data

Build 6 adds the browser experience while data is still supplied by the mock
API module.

## Acceptance criteria

- The home page can search and filter published events and sort them by date,
  price, or availability.
- The event page shows an event, its tiers, quantity controls, and checkout.
- Whole cents are formatted by the shared UI formatting function.
- Quantities are limited to 1 through 10 and cannot exceed seats left.
- A sold-out tier is visibly marked "Sold out" and has a disabled booking
  control.
- Booking a tier opens checkout with a 10-minute countdown.
- Mock payment success confirms the booking.
- A declined mock card shows an error and leaves the form available to retry.
- Browser pages never call `fetch`; all data access goes through
  `public/js/api.js`.

## Run and verify

```powershell
npm test
npm start
```

Open `http://localhost:3000/index.html`. Use card number
`4111 1111 1111 1111` for success and a card containing `declined` for a
declined payment.
