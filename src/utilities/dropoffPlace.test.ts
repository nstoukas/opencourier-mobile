import { dropoffPlaceOf, streetLineOf } from './dropoffPlace';

describe('dropoffPlace (spec 0083, AC-1 to AC-4)', () => {
  describe('streetLineOf', () => {
    it('returns the street as typed when the house number is inside street and houseNumber is empty (AC-2)', () => {
      expect(streetLineOf({ street: 'Κωνσταντά 112', houseNumber: '' })).toBe(
        'Κωνσταντά 112',
      );
    });

    it('joins street and houseNumber with a single space when both are set (AC-2)', () => {
      expect(streetLineOf({ street: 'Κωνσταντά', houseNumber: '112' })).toBe(
        'Κωνσταντά 112',
      );
    });

    it('shows a number twice when it is stored in both street and houseNumber (AC-2: twice is better than missing)', () => {
      expect(streetLineOf({ street: 'Iasonos 50', houseNumber: '50' })).toBe(
        'Iasonos 50 50',
      );
      expect(streetLineOf({ street: 'Πάροδος 3', houseNumber: '3' })).toBe(
        'Πάροδος 3 3',
      );
    });

    it('turns line breaks, tabs and repeated spaces into one space and trims the ends (AC-2)', () => {
      expect(
        streetLineOf({
          street: '  Κωνσταντά \n\n  112  ',
          houseNumber: ' \r\n\t 2ος   όροφος  ',
        }),
      ).toBe('Κωνσταντά 112 2ος όροφος');
    });

    it('returns houseNumber alone when street is empty or whitespace only', () => {
      expect(streetLineOf({ street: '', houseNumber: '42' })).toBe('42');
      expect(streetLineOf({ street: '   \n\t ', houseNumber: '42' })).toBe(
        '42',
      );
    });

    it('returns an empty string when both fields are empty, whitespace only, or missing, and never crashes on missing location (AC-2, AC-3)', () => {
      expect(streetLineOf({ street: '', houseNumber: '' })).toBe('');
      expect(streetLineOf({ street: '  \n ', houseNumber: ' \t ' })).toBe('');
      expect(streetLineOf(undefined)).toBe('');
      expect(streetLineOf(null)).toBe('');
      expect(
        streetLineOf({
          street: undefined as unknown as string,
          houseNumber: null as unknown as string,
        }),
      ).toBe('');
    });
  });

  describe('dropoffPlaceOf', () => {
    it('joins area and street with a comma and space (AC-1)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: 'Κέντρο',
          dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' },
        }),
      ).toBe('Κέντρο, Κωνσταντά 112');
    });

    it('keeps a Latin area from the English app and leaves a Greek street exactly as typed (AC-4)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: 'Center',
          dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' },
        }),
      ).toBe('Center, Κωνσταντά 112');
    });

    it('keeps a repeated house number and collapses line breaks and repeated spaces in area and street (AC-2)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: '  Ανάληψη \n Βόλου  ',
          dropoffLocation: {
            street: '  Iasonos   50\n',
            houseNumber: ' 50 ',
          },
        }),
      ).toBe('Ανάληψη Βόλου, Iasonos 50 50');
    });

    it('returns the area alone with no comma or extra words when there is no street (AC-3)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: 'Κέντρο',
          dropoffLocation: { street: '', houseNumber: '' },
        }),
      ).toBe('Κέντρο');
      expect(
        dropoffPlaceOf({
          dropoffArea: 'Κέντρο',
          dropoffLocation: undefined,
        }),
      ).toBe('Κέντρο');
      expect(
        dropoffPlaceOf({
          dropoffArea: 'Κέντρο',
          dropoffLocation: null,
        }),
      ).toBe('Κέντρο');
    });

    it('returns the street alone with no leading comma when there is no area (AC-3)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: '',
          dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' },
        }),
      ).toBe('Κωνσταντά 112');
      expect(
        dropoffPlaceOf({
          dropoffArea: undefined,
          dropoffLocation: { street: 'Κωνσταντά 112', houseNumber: '' },
        }),
      ).toBe('Κωνσταντά 112');
      expect(
        dropoffPlaceOf({
          dropoffArea: '   \n ',
          dropoffLocation: { street: 'Κωνσταντά', houseNumber: '112' },
        }),
      ).toBe('Κωνσταντά 112');
    });

    it('returns an empty string when neither area nor street is present, or both are only spaces (AC-3)', () => {
      expect(
        dropoffPlaceOf({
          dropoffArea: '',
          dropoffLocation: { street: '', houseNumber: '' },
        }),
      ).toBe('');
      expect(
        dropoffPlaceOf({
          dropoffArea: '   \n ',
          dropoffLocation: { street: ' \t ', houseNumber: '  ' },
        }),
      ).toBe('');
      expect(dropoffPlaceOf({})).toBe('');
    });
  });
});
