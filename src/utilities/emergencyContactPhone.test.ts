import { normalizeEmergencyContactPhone } from './emergencyContactPhone';

// Row 227: the rider's emergency contact is the number the co-op calls during an SOS, so it must be a
// callable international number (+ followed by country code and 7 to 15 digits total), or empty to clear.
describe('normalizeEmergencyContactPhone (row 227)', () => {
  it('clears empty strings and separator-only input to an empty string', () => {
    expect(normalizeEmergencyContactPhone('')).toBe('');
    expect(normalizeEmergencyContactPhone('   ')).toBe('');
    expect(normalizeEmergencyContactPhone(' - (). ')).toBe('');
  });

  it('strips spaces, dashes, dots, and brackets from valid international numbers', () => {
    expect(normalizeEmergencyContactPhone('+30 691 234 5678')).toBe(
      '+306912345678',
    );
    expect(normalizeEmergencyContactPhone('(+30) 691-234.5678')).toBe(
      '+306912345678',
    );
  });

  it('accepts the shortest (7 digits) and longest (15 digits) E.164 lengths', () => {
    expect(normalizeEmergencyContactPhone('+1234567')).toBe('+1234567');
    expect(normalizeEmergencyContactPhone('+123456789012345')).toBe(
      '+123456789012345',
    );
  });

  // Every case below cannot be dialled reliably as an international number and must be refused (null).
  it.each([
    ['too short with no +', '123'],
    ['local Greek mobile without +', '6912345678'],
    ['00 international prefix instead of +', '0030 6912345678'],
    ['country code starting with 0', '+0123456789'],
    ['6 digits after + (below 7-digit minimum)', '+123456'],
    ['16 digits after + (above 15-digit maximum)', '+1234567890123456'],
    ['letters in the number', '+30 691 CALL ME'],
    ['trailing letter after valid digits', '+30691234567a'],
    ['a lone plus sign', '+'],
    ['a second plus sign inside the number', '+30+6912345678'],
  ])('refuses %s (%s) with null', (_label, typed) => {
    expect(normalizeEmergencyContactPhone(typed)).toBeNull();
  });
});
