// Row 227: the rider's emergency contact is the number the co-op calls during an SOS, so it must be one a
// phone can dial from anywhere: + then the country code. A COPY of the backend's rule
// (opencourier-backend src/domains/courier/emergency-contact-phone.ts, `normalizeEmergencyContactPhone`),
// checked here only so the rider sees the refusal before anything is sent; the server checks it again
// and decides. Keep the two the same.

// + then the country code (which never starts with 0) and the rest: 7 to 15 digits in all (E.164).
// `(?!300)`: no Greek number starts with 0 after its +30 (row 349).
const INTERNATIONAL_NUMBER = /^\+(?!300)[1-9][0-9]{6,14}$/;

// The number as the server will store it: spaces, dashes, dots and brackets taken out. '' means the
// phone is cleared (allowed), null means it is not an international number.
export const normalizeEmergencyContactPhone = (
  typed: string,
): string | null => {
  // Row 349: "+30 (0)691 234 5678" loses its 0, which no phone can dial.
  const compact = typed
    .replace(/[\s().-]/g, '')
    .replace(/^\+300(?=[0-9]{10}$)/, '+30');
  if (compact === '') {
    return '';
  }
  return INTERNATIONAL_NUMBER.test(compact) ? compact : null;
};
