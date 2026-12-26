import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { weatherPayLine } from './weatherPay';

// Spec 0112 (AC-15, AC-21, row 419): "Includes harsh weather €0.60" (no plus sign) in each language's money format, or '' when none.
describe('weatherPayLine (spec 0112, AC-15, AC-21)', () => {
  const t = (key: string, options?: Record<string, unknown>): string =>
    i18n.t(key, options) as string;

  beforeEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  afterEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  it('formats the supplement line in English with English money format and no plus sign', () => {
    const sixty = weatherPayLine(60, 'EUR', t);
    const hundred = weatherPayLine(100, 'EUR', t);
    expect(sixty).toBe('Includes harsh weather €0.60');
    expect(hundred).toBe('Includes harsh weather €1.00');
    expect(sixty).not.toContain('+');
    expect(hundred).not.toContain('+');
  });

  it('formats the supplement line in Greek with Greek money format and no plus sign', async () => {
    await i18n.changeLanguage('el');
    setAppLocale('el');

    // Greek Intl currency uses a comma and trailing euro sign separated by a space/NBSP.
    const sixty = weatherPayLine(60, 'EUR', t);
    const hundred = weatherPayLine(100, 'EUR', t);
    expect(sixty).toMatch(/^Περιλαμβάνει κακοκαιρία 0,60\s€$/);
    expect(hundred).toMatch(/^Περιλαμβάνει κακοκαιρία 1,00\s€$/);
    expect(sixty).not.toContain('+');
    expect(hundred).not.toContain('+');
  });

  it('falls back to EUR when currencyCode is missing and respects other currencies', () => {
    expect(weatherPayLine(60, undefined, t)).toBe(
      'Includes harsh weather €0.60',
    );
    expect(weatherPayLine(60, 'USD', t)).toBe('Includes harsh weather US$0.60');
  });

  it.each([0, -50, null, undefined, Number.NaN])(
    'returns empty string when cents is %p',
    cents => {
      expect(weatherPayLine(cents, 'EUR', t)).toBe('');
    },
  );
});
