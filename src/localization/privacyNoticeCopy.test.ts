import en from './en/translations';
import el from './el/translations';

// Operator's call (23 Nov, restated in the slice 4 review): rider app text stays short.
describe('privacy notice copy (spec 0078 review)', () => {
  it('says Draft, the short load failure and Privacy in Greek', () => {
    expect(el.privacy_notice_draft).toBe('Προσχέδιο');
    expect(el.privacy_notice_failed).toBe('Δεν φορτώθηκε. Τραβήξτε κάτω.');
    expect(el.privacy_notice_once_title).toBe('Απόρρητο');
  });

  it('says the same in English', () => {
    expect(en.privacy_notice_draft).toBe('Draft');
    expect(en.privacy_notice_failed).toBe("Couldn't load. Pull down.");
    expect(en.privacy_notice_once_title).toBe('Privacy');
  });
});
