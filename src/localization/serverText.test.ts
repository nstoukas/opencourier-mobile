import i18n from 'i18next';
import { AxiosError } from 'axios';
import {
  dayText,
  hasServerText,
  refusalText,
  renderServerText,
  whenText,
} from './serverText';
import {
  serverMessage,
  serverCode,
  serverSentence,
} from '@app/hooks/useMoveDropoffPin';
import { answerFailureOf } from '@app/utilities/answerFailure';
import { setAppLocale } from '@app/utilities/locale';
import { serverEn } from './server/en';
import { serverEl } from './server/el';

describe('serverText (spec 0054, AC-4, AC-6, decisions 47.31, 47.35, 47.46)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  describe('hasServerText', () => {
    it('returns true for known server keys and false for unknown', () => {
      expect(hasServerText('server.error.ORDER_CHANGED')).toBe(true);
      expect(hasServerText('server.error.SHIFT_FULL')).toBe(true);
      expect(hasServerText('server.error.NON_EXISTENT_ERROR')).toBe(false);
    });
  });

  describe('renderServerText', () => {
    it('renders server refusal template in English when language is en', async () => {
      await i18n.changeLanguage('en');
      setAppLocale('en');

      const rendered = renderServerText('server.error.ORDER_CHANGED');
      expect(rendered).toBe('This order changed. Check your jobs.');
    });

    it('renders server refusal template in Greek when language is el', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      const rendered = renderServerText('server.error.ORDER_CHANGED');
      expect(rendered).toBe('Η παραγγελία άλλαξε. Ελέγξτε τις δουλειές σας.');
    });

    it('falls back to English when code is missing from Greek templates (spec 0054, AC-6)', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      // Add a server error key that exists ONLY in English, missing from Greek
      i18n.addResource(
        'en',
        'server',
        'error.CODE_MISSING_IN_GREEK',
        'English server message for new un-translated error code',
      );

      const rendered = renderServerText('server.error.CODE_MISSING_IN_GREEK');
      expect(rendered).toBe(
        'English server message for new un-translated error code',
      );
    });

    it('interpolates params into templates (e.g. minutes, boxUnits)', async () => {
      await i18n.changeLanguage('en');
      setAppLocale('en');

      const rendered = renderServerText('server.error.LEAVE_WAIT_TOO_SOON', {
        minutes: 10,
      });
      expect(rendered).toContain('10 min');

      await i18n.changeLanguage('el');
      setAppLocale('el');

      const renderedEl = renderServerText('server.error.LEAVE_WAIT_TOO_SOON', {
        minutes: 10,
      });
      expect(renderedEl).toContain('10 λεπτά');
    });

    it('formats clock parameter with HH:mm in Athens timezone', async () => {
      await i18n.changeLanguage('en');
      setAppLocale('en');

      // 12:30 UTC is 14:30 in Athens (UTC+2)
      const rendered = renderServerText('server.error.SHIFT_DROP_TOO_LATE', {
        until: '2026-11-20T12:30:00Z',
      });
      expect(rendered).toContain('14:30');
    });

    it('formats money and decimal with language decimal mark', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      // In Greek, 350 cents is 3,50 €
      const rendered = renderServerText(
        'server.event.PARTNER_CHARGED_FOR_SPLIT',
        {
          amount: 350,
          currency: 'EUR',
          splitId: 'split-1',
        },
      );
      expect(rendered).toMatch(/3,50[\s\u00A0]€/);

      await i18n.changeLanguage('en');
      setAppLocale('en');

      const renderedEn = renderServerText(
        'server.event.PARTNER_CHARGED_FOR_SPLIT',
        {
          amount: 350,
          currency: 'EUR',
          splitId: 'split-1',
        },
      );
      expect(renderedEn).toContain('350 EUR');
    });

    it('renders BOX_SIZE_CONFIRMED_BY_SPLIT in English and Greek resolving nested boxSize enum (spec 0059, AC-2, AC-7)', async () => {
      const params = { adminId: 'admin-1', size: 'MEDIUM', units: 60 };

      await i18n.changeLanguage('en');
      setAppLocale('en');
      const renderedEn = renderServerText(
        'server.event.BOX_SIZE_CONFIRMED_BY_SPLIT',
        params,
      );
      // Prove $t(server.enum.boxSize.{{size}}) resolves through the app's own enum table
      expect(renderedEn).toBe(
        `Admin admin-1 confirmed the size ${serverEn.server.enum.boxSize.MEDIUM} (60 units) with the split`,
      );
      expect(renderedEn).toBe(
        'Admin admin-1 confirmed the size Medium (60 units) with the split',
      );
      expect(renderedEn).not.toContain('$t(');
      expect(renderedEn).not.toContain('MEDIUM');

      await i18n.changeLanguage('el');
      setAppLocale('el');
      const renderedEl = renderServerText(
        'server.event.BOX_SIZE_CONFIRMED_BY_SPLIT',
        params,
      );
      expect(renderedEl).toBe(
        `Ο διαχειριστής admin-1 επιβεβαίωσε το μέγεθος ${serverEl.server.enum.boxSize.MEDIUM} (60 μονάδες) με τον διαχωρισμό`,
      );
      expect(renderedEl).toBe(
        'Ο διαχειριστής admin-1 επιβεβαίωσε το μέγεθος Μεσαίο (60 μονάδες) με τον διαχωρισμό',
      );
      expect(renderedEl).not.toContain('$t(');
      expect(renderedEl).not.toContain('MEDIUM');
    });

    it('returns the raw key when template is not found in either language', () => {
      expect(renderServerText('server.unknown.key')).toBe('server.unknown.key');
    });
  });

  describe('refusalText', () => {
    it('returns undefined when refusal is undefined or null', () => {
      expect(refusalText(undefined)).toBeUndefined();
      expect(refusalText(null as any)).toBeUndefined();
    });

    it('renders translated text for known error code with params', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      const text = refusalText({
        code: 'LEAVE_WAIT_TOO_SOON',
        params: { minutes: 15 },
        message: 'Leave wait too soon English fallback',
      });

      expect(text).toContain('15 λεπτά');
    });

    it('falls back to server message when code is unknown', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      const text = refusalText({
        code: 'SOME_NEW_UNCODED_ERROR',
        message: 'Direct server English sentence',
      });

      expect(text).toBe('Direct server English sentence');
    });

    it('returns undefined when refusal has unknown code and no message', () => {
      expect(refusalText({ code: 'UNKNOWN_EMPTY' })).toBeUndefined();
      expect(
        refusalText({ code: 'UNKNOWN_EMPTY', message: '   ' }),
      ).toBeUndefined();
    });
  });

  describe('serverMessage, serverCode, serverSentence and answerFailureOf', () => {
    const makeError = (status: number, data: unknown): AxiosError => {
      const err = new AxiosError('Request failed');
      err.response = {
        status,
        statusText: 'Error',
        headers: {},
        config: {} as any,
        data,
      };
      return err;
    };

    it('serverMessage extracts and translates 4xx refusal by code in rider language', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      const error = makeError(409, {
        result: [{ code: 'ORDER_CHANGED', message: 'Order changed' }],
      });

      expect(serverMessage(error)).toBe(
        'Η παραγγελία άλλαξε. Ελέγξτε τις δουλειές σας.',
      );
      expect(serverCode(error)).toBe('ORDER_CHANGED');
      expect(serverSentence(error)).toBe('Order changed');
    });

    it('serverMessage returns undefined for 500 errors', () => {
      const error500 = makeError(500, {
        result: [{ code: 'ORDER_CHANGED', message: 'Server crash' }],
      });

      expect(serverMessage(error500)).toBeUndefined();
      expect(serverCode(error500)).toBeUndefined();
    });

    it('answerFailureOf takes the translated sentence of a 409 refusal', async () => {
      await i18n.changeLanguage('en');
      setAppLocale('en');

      const error = makeError(409, {
        result: [{ code: 'STACK_CHANGED' }],
      });

      expect(answerFailureOf(error, false).sentence).toBe(
        'One order of this pair changed before your answer arrived, so nothing was accepted. Check your offers again.',
      );
    });

    it('answerFailureOf has no sentence for a 500', () => {
      const error500 = makeError(500, {
        result: [{ code: 'STACK_CHANGED' }],
      });
      expect(answerFailureOf(error500, false).sentence).toBeUndefined();
    });
  });

  describe('dayText and whenText', () => {
    it('dayText returns "today" / "σήμερα" for timestamps today', () => {
      const now = Date.now();
      expect(dayText(now, 'en')).toBe('today');
      expect(dayText(now, 'el')).toBe('σήμερα');
    });

    it('dayText returns "tomorrow" / "αύριο" for timestamps tomorrow', () => {
      const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
      expect(dayText(tomorrow, 'en')).toBe('tomorrow');
      expect(dayText(tomorrow, 'el')).toBe('αύριο');
    });

    it('whenText returns just HH:mm when time is today', () => {
      const now = Date.now();
      const text = whenText(now, 'en');
      expect(text).toMatch(/^\d{2}:\d{2}$/);
      expect(text).not.toContain('today');
    });

    it('whenText appends day when time is not today', () => {
      const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
      const text = whenText(tomorrow, 'en');
      expect(text).toMatch(/^\d{2}:\d{2} tomorrow$/);
    });
  });
});

// Row 387: refusals a rider met in English now have words here.
describe('refusals of row 387 read in the rider\u2019s language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each([
    'SOS_CLOSED',
    'CANT_UPDATE_DELIVERY_STATUS',
    'DELIVERY_CANT_BE_ACCEPTED',
  ])('%s reads in Greek, not as the server\u2019s sentence', async code => {
    await i18n.changeLanguage('el');
    const said = refusalText({
      code,
      message: 'Delivery clx123abc cannot be updated',
    });

    expect(said).toMatch(/[\u0370-\u03ff]/);
    expect(said).not.toContain('clx123abc');
  });
});

// Row 414 (spec 0110): render each of the six new event codes through the app's own i18n
// in both languages, including from: UNKNOWN and every partnerChargeReason enum value.
describe('spec 0110 (row 414): rendering correction and partner charge server texts', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  const expectCleanRender = (text: string) => {
    expect(text.trim().length).toBeGreaterThan(0);
    expect(text).not.toContain('{{');
    expect(text).not.toContain('}}');
    expect(text).not.toContain('$t(');
    expect(text).not.toContain('server.');
  };

  // Match the formatted 420-cent amount in each language, as PARTNER_CHARGED_FOR_SPLIT does.
  const expectAmount420 = (text: string, lang: 'en' | 'el') => {
    if (lang === 'el') {
      expect(text).toMatch(/4,20[\s\u00A0]€/);
    } else {
      expect(text).toContain('420 EUR');
    }
  };

  const correctionCodes = [
    'CANCELLATION_CORRECTED',
    'CANCELLATION_CORRECTED_CHARGE_ADDED',
    'CANCELLATION_CORRECTED_CHARGE_WAIVED',
    'CANCELLATION_CORRECTED_CHARGE_PUT_BACK',
  ] as const;

  const chargeCodes = [
    'PARTNER_CHARGE_WAIVED',
    'PARTNER_CHARGE_PUT_BACK',
  ] as const;

  const chargeReasons = [
    'CANCELLATION',
    'WAITING',
    'REMOVAL',
    'SPLIT_LEG',
  ] as const;

  it.each(['en', 'el'] as const)(
    'renders all four CANCELLATION_CORRECTED* codes cleanly in %s (with known from and with UNKNOWN)',
    async lang => {
      await i18n.changeLanguage(lang);
      setAppLocale(lang);
      const enums =
        lang === 'en'
          ? serverEn.server.enum.cancelledBy
          : serverEl.server.enum.cancelledBy;

      for (const code of correctionCodes) {
        const params = {
          from: 'COOP',
          to: 'CUSTOMER',
          amount: 420,
          currency: 'EUR',
          chargeId: 'chg-42',
          note: 'Wrong party chosen',
        };
        const rendered = renderServerText(`server.event.${code}`, params);
        expectCleanRender(rendered);
        expect(rendered).toContain(enums.COOP);
        expect(rendered).toContain(enums.CUSTOMER);
        expect(rendered).toContain('Wrong party chosen');
        expect(rendered).not.toContain('COOP');
        expect(rendered).not.toContain('CUSTOMER');
        if (code !== 'CANCELLATION_CORRECTED') {
          expect(rendered).toContain('chg-42');
          expectAmount420(rendered, lang);
        }

        const withUnknown = renderServerText(`server.event.${code}`, {
          ...params,
          from: 'UNKNOWN',
          to: 'RESTAURANT',
        });
        expectCleanRender(withUnknown);
        expect(enums.UNKNOWN?.trim().length).toBeGreaterThan(0);
        expect(withUnknown).toContain(enums.UNKNOWN);
        expect(withUnknown).toContain(enums.RESTAURANT);
        expect(withUnknown).not.toContain('UNKNOWN');
        expect(withUnknown).not.toContain('RESTAURANT');
        if (code !== 'CANCELLATION_CORRECTED') {
          expectAmount420(withUnknown, lang);
        }
        if (lang === 'el') {
          expect(withUnknown).toContain('άγνωστο');
        } else {
          expect(withUnknown).toContain('not recorded');
        }
      }
    },
  );

  it.each(['en', 'el'] as const)(
    'renders PARTNER_CHARGE_WAIVED and PARTNER_CHARGE_PUT_BACK cleanly in %s for all four chargeReason values',
    async lang => {
      await i18n.changeLanguage(lang);
      setAppLocale(lang);
      const reasons =
        lang === 'en'
          ? serverEn.server.enum.partnerChargeReason
          : serverEl.server.enum.partnerChargeReason;

      for (const code of chargeCodes) {
        for (const chargeReason of chargeReasons) {
          const rendered = renderServerText(`server.event.${code}`, {
            chargeReason,
            amount: 420,
            currency: 'EUR',
            chargeId: 'chg-99',
            note: 'Agreed with restaurant',
          });
          expectCleanRender(rendered);
          expect(reasons[chargeReason]?.trim().length).toBeGreaterThan(0);
          expect(rendered).toContain(reasons[chargeReason]);
          expectAmount420(rendered, lang);
          expect(rendered).toContain('chg-99');
          expect(rendered).toContain('Agreed with restaurant');
          expect(rendered).not.toContain(chargeReason);
        }
      }
    },
  );

  it.each([
    'CORRECTION_NOT_CANCELLED',
    'CORRECTION_OF_REMOVAL',
    'CORRECTION_CHANGED',
    'CORRECTION_TOO_LATE',
    'CHARGE_ON_BILL',
    'CHARGE_ALREADY_WAIVED',
    'CHARGE_NOT_WAIVED',
    'CHARGE_PUT_BACK_TOO_LATE',
    'CHARGE_FOLLOWS_CANCELLATION',
    'CHARGES_WAIVED',
  ] as const)(
    'renders refusal %s through refusalText in English and Greek',
    async code => {
      await i18n.changeLanguage('en');
      setAppLocale('en');
      const enSentence = refusalText({ code, message: 'RAW_FALLBACK' });
      expect(enSentence).toBe(serverEn.server.error[code]);
      expect(enSentence).not.toBe('RAW_FALLBACK');

      await i18n.changeLanguage('el');
      setAppLocale('el');
      const elSentence = refusalText({ code, message: 'RAW_FALLBACK' });
      expect(elSentence).toBe(serverEl.server.error[code]);
      expect(elSentence).toMatch(/[\u0370-\u03ff]/);
    },
  );
});
