import { Order, StackStop } from '@app/types/types';
import { formatCurrencyFromCents } from '@app/utilities/currency';
import { kmNumber } from '@app/utilities/locale';
import { offerTripLines } from '@app/utilities/offerTrip';
import { inStopOrder } from '@app/utilities/stack';
import { weatherPayLine } from '@app/utilities/weatherPay';

type Translate = (key: string, options?: Record<string, unknown>) => string;

type OfferPayWords = {
  title?: string;
  pay: string;
  beside?: string;
  besideLabel?: string;
  // Spec 0112 (AC-15): how much of the pay is for harsh weather; '' when none.
  weather?: string;
};

// Spec 0085 (AC-4 to AC-6): the words of an offer's fixed top. Display only: every amount is the offer's
// own `totalCompensation`; a pair's total is the sum of the two.
export const offerPayOf = (
  order: Order,
  partner: Order | undefined,
  stops: StackStop[],
  t: Translate,
): OfferPayWords => {
  const money = (cents: number | null | undefined) =>
    formatCurrencyFromCents(cents, order.currencyCode);
  const weatherOf = (cents: number) =>
    weatherPayLine(cents, order.currencyCode, t);

  if (order.addOn) {
    return {
      title: t('translations:add_on_offer_title'),
      pay: `+${money(order.totalCompensation)}`,
      weather: weatherOf(order.weatherFee ?? 0),
      beside:
        order.extraKm != null && order.extraMinutes != null
          ? t('translations:add_on_offer_adds', {
              km: kmNumber(order.extraKm),
              minutes: order.extraMinutes,
            })
          : undefined,
    };
  }
  if (partner) {
    const [first, second] = inStopOrder([order, partner], stops).map(one =>
      money(one.totalCompensation),
    );
    return {
      pay: money(
        (order.totalCompensation ?? 0) + (partner.totalCompensation ?? 0),
      ),
      weather: weatherOf((order.weatherFee ?? 0) + (partner.weatherFee ?? 0)),
      beside: `${first} + ${second}`,
      // Each order is paid in full, never shared (binding value 3).
      besideLabel: t('translations:stack_offer_each_paid', { first, second }),
    };
  }
  return {
    pay: money(order.totalCompensation),
    weather: weatherOf(order.weatherFee ?? 0),
    beside: offerTripLines(order.offerTrip, t).minutes || undefined,
  };
};
