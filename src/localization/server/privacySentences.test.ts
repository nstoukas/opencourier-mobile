import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { renderServerText } from '@app/localization/serverText';
import { serverEn } from './en';
import { serverEl } from './el';

// Spec 0078 (AC-9, AC-11): two new server sentences copied word for word from the backend's
// src/localization (translationsParity.test.ts compares the whole copy with the backend beside this repo).
// TIME_WORKED_NOT_KEPT is shown to riders (Earnings, Statements); ACCOUNT_ERASED is kept because the app
// holds a full copy of the server's sentences.
describe('server sentences of spec 0078 (AC-9, AC-11)', () => {
  afterEach(async () => {
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
  });

  it('TIME_WORKED_NOT_KEPT is there in both languages', () => {
    expect(serverEn.server.error.TIME_WORKED_NOT_KEPT).toBe(
      'The hours of these days are no longer kept. Choose later days.',
    );
    expect(serverEl.server.error.TIME_WORKED_NOT_KEPT).toBe(
      'Οι ώρες αυτών των ημερών δεν κρατιούνται πια. Διαλέξτε μεταγενέστερες ημέρες.',
    );
  });

  it('ACCOUNT_ERASED is there in both languages', () => {
    expect(serverEn.server.error.ACCOUNT_ERASED).toBe(
      "This rider's details were erased, so the account can't be reactivated. Create a new one.",
    );
    expect(serverEl.server.error.ACCOUNT_ERASED).toBe(
      'Τα στοιχεία του διανομέα διαγράφηκαν, οπότε ο λογαριασμός δεν ενεργοποιείται ξανά. Φτιάξτε νέο.',
    );
  });

  it('the app renders TIME_WORKED_NOT_KEPT in the language it is in', async () => {
    expect(renderServerText('server.error.TIME_WORKED_NOT_KEPT')).toBe(
      'The hours of these days are no longer kept. Choose later days.',
    );
    await i18n.changeLanguage('el');
    expect(renderServerText('server.error.TIME_WORKED_NOT_KEPT')).toBe(
      'Οι ώρες αυτών των ημερών δεν κρατιούνται πια. Διαλέξτε μεταγενέστερες ημέρες.',
    );
  });
});
