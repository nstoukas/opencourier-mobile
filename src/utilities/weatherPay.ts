import { formatCurrencyFromCents } from '@app/utilities/currency';

type Translate = (key: string, options?: Record<string, unknown>) => string;

// Spec 0112 (AC-15): "Includes harsh weather €0.60", said below an offer's pay, which already includes it. '' when
// there is none; an older server sends nothing, which reads the same.
export const weatherPayLine = (
  cents: number | null | undefined,
  currencyCode: string | undefined,
  t: Translate,
): string =>
  cents && cents > 0
    ? t('translations:offer_harsh_weather', {
        amount: formatCurrencyFromCents(cents, currencyCode),
      })
    : '';
