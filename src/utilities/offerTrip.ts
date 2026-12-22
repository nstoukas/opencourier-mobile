import { kmNumber } from '@app/utilities/locale';

// Spec 0019: the ride an offer means, as the backend sends it (display only:
// pay always comes from the stored quote).
export type OfferTrip = {
  toPickupMetres: number | null;
  toDropoffMetres: number | null;
  minutes: number | null;
};

// Metres as the rider reads them: 1234 m is "1,2" in Greek, "1.2" in English (one decimal).
export const kmText = (metres: number): string => kmNumber(metres / 1000);

type Translate = (key: string, options?: Record<string, unknown>) => string;

// The card's two lines (AC-3): "1.2 km to the restaurant · 2.9 km to the
// customer" and "About 9 min". A part whose figure is unknown is left out; a
// line with nothing in it is ''. The offer's card says the two distances on a line each (spec 0085).
export const offerTripLines = (
  trip: OfferTrip | undefined,
  t: Translate,
): {
  distances: string;
  minutes: string;
  toRestaurant: string;
  toCustomer: string;
} => {
  const toRestaurant =
    trip?.toPickupMetres != null
      ? t('translations:offer_km_to_restaurant', {
          km: kmText(trip.toPickupMetres),
        })
      : '';
  const toCustomer =
    trip?.toDropoffMetres != null
      ? t('translations:offer_km_to_customer', {
          km: kmText(trip.toDropoffMetres),
        })
      : '';
  return {
    toRestaurant,
    toCustomer,
    // `filter(Boolean)` drops an empty one, so no lone dot is left.
    distances: [toRestaurant, toCustomer].filter(Boolean).join(' · '),
    minutes:
      trip?.minutes != null
        ? t('translations:offer_about_minutes', { minutes: trip.minutes })
        : '',
  };
};
