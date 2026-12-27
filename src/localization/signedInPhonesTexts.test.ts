import i18n from './i18n';
import en from './en/translations';
import el from './el/translations';
import { refusalText } from './serverText';
import { serverEn } from './server/en';
import { serverEl } from './server/el';

// Spec 0117 (AC-18, AC-19, "The words"): every new sentence in Greek and in English, word for word as in the
// spec's table. The sentences are written out here, so a changed word fails even when both files agree.
describe('the words of "Signed in phones" (spec 0117, AC-18)', () => {
  afterEach(async () => {
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  // What the app shows for a key, with its values filled in, in one language.
  const said = (
    language: 'en' | 'el',
    key: string,
    values?: Record<string, unknown>,
  ) => i18n.t(`translations:${key}`, { lng: language, ...values });

  it.each([
    [
      'Account row and title',
      'signed_in_phones',
      'Signed in phones',
      'Συνδεδεμένα κινητά',
    ],
    ['Mark', 'signed_in_phones_this', 'This phone', 'Αυτό το κινητό'],
    ['Unknown model', 'signed_in_phones_unknown', 'Phone', 'Κινητό'],
    [
      'Button',
      'signed_in_phones_sign_out',
      'Sign out the others',
      'Αποσύνδεση των άλλων',
    ],
    [
      'Could not load',
      'signed_in_phones_failed',
      'Could not load your phones.',
      'Δεν φορτώθηκαν τα κινητά σας.',
    ],
    [
      'Could not sign out',
      'signed_in_phones_sign_out_failed',
      'The other phones were not signed out. Try again.',
      'Τα άλλα κινητά δεν αποσυνδέθηκαν. Δοκιμάστε ξανά.',
    ],
    [
      'The dialog on the signed out phone, title',
      'session_signed_out_title',
      'You were signed out',
      'Αποσυνδεθήκατε',
    ],
    [
      'The dialog on the signed out phone, body',
      'session_signed_out_body',
      'Log in again.',
      'Συνδεθείτε ξανά.',
    ],
  ])('%s', (_where, key, english, greek) => {
    expect(said('en', key)).toBe(english);
    expect(said('el', key)).toBe(greek);
  });

  it('the line: "Signed in 13/12, 14:20" and "Σύνδεση 13/12, 14:20"', () => {
    const when = '13/12, 14:20';

    expect(said('en', 'signed_in_phones_since', { when })).toBe(
      'Signed in 13/12, 14:20',
    );
    expect(said('el', 'signed_in_phones_since', { when })).toBe(
      'Σύνδεση 13/12, 14:20',
    );
  });

  describe('the question, in both plural forms', () => {
    it('one other phone: no number', () => {
      expect(said('en', 'signed_in_phones_question', { count: 1 })).toBe(
        'Sign out the other phone?',
      );
      expect(said('el', 'signed_in_phones_question', { count: 1 })).toBe(
        'Αποσύνδεση του άλλου κινητού;',
      );
    });

    it.each([2, 3, 59])('%i other phones: with their number', count => {
      expect(said('en', 'signed_in_phones_question', { count })).toBe(
        `Sign out the ${count} other phones?`,
      );
      expect(said('el', 'signed_in_phones_question', { count })).toBe(
        `Αποσύνδεση των ${count} άλλων κινητών;`,
      );
    });

    it('both languages have both forms, and nothing is left unfilled', () => {
      for (const words of [en, el]) {
        expect(words.signed_in_phones_question_one).toBeTruthy();
        expect(words.signed_in_phones_question_other).toContain('{{count}}');
        expect(words.signed_in_phones_question_one).not.toContain('{{');
      }
    });
  });

  describe("the server's two sentences, copied in the app", () => {
    it.each([
      [
        'SIGNED_OUT',
        'You were signed out. Log in again.',
        'Αποσυνδεθήκατε. Συνδεθείτε ξανά.',
      ],
      [
        'SIGN_OUT_DURING_SOS',
        'You have an open SOS. Try again when it ends.',
        'Έχετε ανοιχτό SOS. Δοκιμάστε ξανά όταν λήξει.',
      ],
    ] as const)('%s', (code, english, greek) => {
      expect(serverEn.server.error[code]).toBe(english);
      expect(serverEl.server.error[code]).toBe(greek);
    });

    // AC-19: the 409's sentence is shown in the app's language, whatever language the server wrote it in.
    it("SIGN_OUT_DURING_SOS is worded in the app's language from its code", async () => {
      const refusal = {
        code: 'SIGN_OUT_DURING_SOS',
        message: "the server's own words, which the app has its own for",
        statusCode: 409,
      };

      expect(refusalText(refusal)).toBe(
        'You have an open SOS. Try again when it ends.',
      );
      await i18n.changeLanguage('el');
      expect(refusalText(refusal)).toBe(
        'Έχετε ανοιχτό SOS. Δοκιμάστε ξανά όταν λήξει.',
      );
    });
  });
});
