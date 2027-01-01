// Row 217: no screen size lives here. A size read once when the JavaScript
// starts stays wrong if the app started sideways; components read the window's
// current size with `useWindowDimensions` instead.

// Offer timing on the phone (spec 0002). The deadline itself always comes
// from the server; these only say when the phone looks again or alerts again.
//
// The server ends an expired offer 3 s after its deadline (a network
// allowance). The phone fetches the list once, 1 s after that, in case the
// socket message saying the offer ended was missed. It sends nothing.
export const OFFER_END_CHECK_DELAY_MS = 4000;
// With Offer expiry off, a waiting offer alerts again this often (AC-4)...
export const OFFER_REMINDER_EVERY_MS = 30000;
// ...and vibrates longer once it has waited this long (AC-4).
export const OFFER_REMINDER_LONGER_AFTER_MS = 120000;
// Logging out sets the rider Offline first, but waits at most this long for
// the server, so a bad network never holds the rider at the logout button.
// Taking this phone off the rider's push list, just before, waits the same
// (row 58).
export const LOGOUT_OFFLINE_TIMEOUT_MS = 3000;
