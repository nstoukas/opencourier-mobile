import en from './en/translations';
import el from './el/translations';

// Spec 0078 (AC-10), decision 46.61: after an SOS the co-op keeps its trail for some weeks, also when the
// rider was Offline. So the three texts about the rider's position no longer say, without exception, that
// no history is kept or that the position is used only while Online or on a job: they name the SOS, in
// both languages.
describe('the texts about position name the SOS (spec 0078, AC-10, decision 46.61)', () => {
  describe('"no history is kept" adds "except for an SOS"', () => {
    it.each([
      'online_service_body_waiting',
      'online_sign_hidden_body',
    ] as const)('%s in English', key => {
      expect(en[key]).toMatch(/No history is kept, except for an SOS\./i);
      // Never the old, unqualified sentence.
      expect(en[key]).not.toMatch(/no history is kept\./i);
    });

    it.each([
      'online_service_body_waiting',
      'online_sign_hidden_body',
    ] as const)('%s in Greek', key => {
      expect(el[key]).toMatch(/δεν κρατιέται ιστορικό, εκτός από SOS\./i);
      expect(el[key]).not.toMatch(/δεν κρατιέται ιστορικό\./i);
    });
  });

  describe('"Before you ride", location: the position is also used in an SOS', () => {
    it('in English', () => {
      expect(en.permission_location_why).toContain(
        'only while you are Online, on a job or in an SOS',
      );
      expect(en.permission_location_why).toMatch(/never to watch you/);
    });

    it('in Greek', () => {
      expect(el.permission_location_why).toContain(
        'μόνο όσο είστε σε σύνδεση, σε παραγγελία ή σε SOS',
      );
      expect(el.permission_location_why).toMatch(
        /ποτέ για να σας παρακολουθεί/,
      );
    });
  });
});
