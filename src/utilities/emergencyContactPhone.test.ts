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

// Row 349: a Greek number written with a 0 before it can't be dialled so. The same samples stand in the backend, adminweb
// and the rider app, because each has its own copy of the rule.
describe('normalizeEmergencyContactPhone: a Greek number with an extra 0 (row 349)', () => {
  it.each([
    ['+30 (0)691 234 5678', '+306912345678'],
    ['+30 0691 234 5678', '+306912345678'],
    ['+3006912345678', '+306912345678'],
    ['(+30) (0) 24210-12.345', '+302421012345'],
  ])('%s is kept as %s', (typed, kept) => {
    expect(normalizeEmergencyContactPhone(typed)).toBe(kept);
  });

  it.each([
    ['one digit short', '+30 (0)691 234 567'],
    ['one digit long', '+30 (0)691 234 56789'],
    ['two extra zeros', '+30 00 691 234 5678'],
    ['still a 0 after the extra one', '+30 (0)091 234 5678'],
    ['short', '+30 0112 3456'],
  ])('refuses any other +30 0…: %s (%s)', (_what, typed) => {
    expect(normalizeEmergencyContactPhone(typed)).toBeNull();
  });

  it.each([
    ['Italian, which keeps its 0', '+39 06 6982 1234', '+390669821234'],
    ['French with a 0', '+33 (0)6 12 34 56 78', '+330612345678'],
    ['American, 300 inside', '+1 300 555 0199', '+13005550199'],
    ['Greek without the extra 0', '+30 691 234 5678', '+306912345678'],
    ['Greek with a 0 further in', '+30 690 000 0000', '+306900000000'],
  ])('%s stays as typed: %s', (_what, typed, kept) => {
    expect(normalizeEmergencyContactPhone(typed)).toBe(kept);
  });
});
