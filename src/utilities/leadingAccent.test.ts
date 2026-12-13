import fs from 'fs';
import path from 'path';
import { withRoomForAccent } from './leadingAccent';

// Row 237 (item 2): Roboto clips the overhanging left accent of Έ, Ή, Ί and Ύ at the start of a Text.
// A hair space (U+200A) in front makes room; nothing else gets one.
describe('withRoomForAccent (row 237, item 2)', () => {
  it.each([
    ['Έφτασα', 'Έ'],
    ['Ήχος προτάσεων', 'Ή'],
    ['Ίσως', 'Ί'],
    ['Ύψος', 'Ύ'],
  ])('prepends a hair space (U+200A) when text starts with %s (%s)', text => {
    const out = withRoomForAccent(text);
    expect(out.charCodeAt(0)).toBe(0x200a);
    expect(out).toBe(`\u200A${text}`);
  });

  it.each([
    'Άκυρο',
    'Όχι',
    'Ώρα',
    'Εφτασα',
    'Ηχος',
    'Ισως',
    'Υψος',
    'έτοιμο',
    'ήχος',
    'ίσως',
    'ύψος',
    'Arrived',
    'Offer sound and volume',
    'Ready',
    '',
    'Το Έτοιμο στη μέση',
  ])(
    'returns text unchanged when it does not start with Έ, Ή, Ί or Ύ (%p)',
    text => {
      const out = withRoomForAccent(text);
      expect(out).toBe(text);
      expect(out.charCodeAt(0)).not.toBe(0x200a);
    },
  );

  it('writes the hair space as the \\u200A escape in source so it cannot be swapped unseen', () => {
    const source = fs.readFileSync(
      path.join(__dirname, 'leadingAccent.ts'),
      'utf8',
    );
    expect(source).toContain("'\\u200A'");
  });
});
