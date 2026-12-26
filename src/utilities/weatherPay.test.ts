import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { weatherPayLine } from './weatherPay';

// Spec 0112 (AC-15, AC-21): "Harsh weather +€0.60" in each language's money format, or '' when none.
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

  it('formats the supplement line in English with English money format', () => {
    expect(weatherPayLine(60, 'EUR', t)).toBe('Harsh weather +€0.60');
    expect(weatherPayLine(100, 'EUR', t)).toBe('Harsh weather +€1.00');
  });

  it('formats the supplement line in Greek with Greek money format', async () => {
    await i18n.changeLanguage('el');
    setAppLocale('el');

    // Greek Intl currency uses a comma and trailing euro sign separated by a space/NBSP.
    expect(weatherPayLine(60, 'EUR', t)).toMatch(/^Κακοκαιρία \+0,60\s€$/);
    expect(weatherPayLine(100, 'EUR', t)).toMatch(/^Κακοκαιρία \+1,00\s€$/);
  });

  it('falls back to EUR when currencyCode is missing and respects other currencies', () => {
    expect(weatherPayLine(60, undefined, t)).toBe('Harsh weather +€0.60');
    expect(weatherPayLine(60, 'USD', t)).toBe('Harsh weather +US$0.60');
  });

  it.each([0, -50, null, undefined, Number.NaN])(
    'returns empty string when cents is %p',
    cents => {
      expect(weatherPayLine(cents, 'EUR', t)).toBe('');
    },
  );
});
