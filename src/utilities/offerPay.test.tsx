// Spec 0085 (AC-4 to AC-6): the words of an offer's fixed top, and how they are drawn.
import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { OfferPay } from '@app/components/OfferPanel/OfferPay';
import { typeScale } from '@app/styles/theme';
import { Order, StackStop } from '@app/types/types';
import { offerPayOf } from './offerPay';

describe('offerPayOf and OfferPay (spec 0085, AC-4 to AC-6, AC-14)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  const t = (key: string, options?: Record<string, unknown>): string =>
    i18n.t(key, options) as string;
  const order = (id: string, extra: Partial<Order> = {}): Order =>
    ({ id, currencyCode: 'EUR', ...extra } as Order);

  const first = order('a', { totalCompensation: 338 });
  const second = order('b', { totalCompensation: 375 });
  const stops: StackStop[] = [
    { deliveryId: 'a', stop: 'PICKUP' },
    { deliveryId: 'b', stop: 'PICKUP' },
    { deliveryId: 'b', stop: 'DROPOFF' },
    { deliveryId: 'a', stop: 'DROPOFF' },
  ];

  it('a single offer: its pay, and the minutes beside it', () => {
    const offer = order('a', {
      totalCompensation: 550,
      offerTrip: { toPickupMetres: 1200, toDropoffMetres: 2900, minutes: 9 },
    });

    expect(offerPayOf(offer, undefined, [], t)).toEqual({
      weather: '',
      pay: '€5.50',
      beside: 'About 9 min',
    });
  });

  it('a single offer with unknown minutes has nothing beside the pay', () => {
    const offer = order('a', {
      totalCompensation: 550,
      offerTrip: {
        toPickupMetres: 1200,
        toDropoffMetres: null,
        minutes: null,
      },
    });

    expect(offerPayOf(offer, undefined, [], t).beside).toBeUndefined();
    expect(offerPayOf(order('a'), undefined, [], t).beside).toBeUndefined();
  });

  it('a pair: the sum of both, and each pay in the order of the stops', () => {
    // Asked for with the second order as the card's own: the stops still decide.
    const words = offerPayOf(second, first, stops, t);

    expect(words.pay).toBe('€7.13');
    expect(words.beside).toBe('€3.38 + €3.75');
    expect(words.besideLabel).toBe('Each paid in full: €3.38 and €3.75');
  });

  it('an add on: its own pay with a plus, and what it adds', () => {
    const offer = order('b', {
      addOn: true,
      totalCompensation: 325,
      extraKm: 2.1,
      extraMinutes: 7,
    });

    expect(offerPayOf(offer, first, stops, t)).toEqual({
      weather: '',
      title: 'One more order on the way',
      pay: '+€3.25',
      beside: '+2.1 km, +7 min',
    });
  });

  it.each([
    [{ extraKm: null, extraMinutes: 7 }],
    [{ extraKm: 2.1, extraMinutes: null }],
    [{}],
  ])('an add on leaves out what it adds when unknown (%p)', extra => {
    const offer = order('b', {
      addOn: true,
      totalCompensation: 325,
      ...extra,
    });

    const words = offerPayOf(offer, undefined, [], t);

    expect(words.pay).toBe('+€3.25');
    expect(words.beside).toBeUndefined();
  });

  it('draws the title, the pay and what is beside it, with the screen reader label', () => {
    const screen = render(
      <OfferPay
        title="One more order on the way"
        pay="€7.13"
        beside="€3.38 + €3.75"
        besideLabel="Each paid in full: €3.38 and €3.75"
      />,
    );

    expect(screen.getByText('One more order on the way')).toBeTruthy();
    expect(screen.getByTestId('offer-pay-amount').props.children).toBe('€7.13');
    const beside = screen.getByTestId('offer-pay-beside');
    expect(beside.props.children).toBe('€3.38 + €3.75');
    expect(beside.props.accessibilityLabel).toBe(
      'Each paid in full: €3.38 and €3.75',
    );
  });

  it('draws no empty line for a missing title or beside', () => {
    const screen = render(<OfferPay pay="€5.50" />);

    expect(screen.queryByTestId('offer-pay-beside')).toBeNull();
    expect(screen.toJSON()).not.toBeNull();
  });

  it('the pay is the large figure, wraps what is beside it, and stops growing at 1.6', () => {
    const screen = render(<OfferPay pay="€5.50" beside="About 9 min" />);

    const amount = screen.getByTestId('offer-pay-amount');
    const beside = screen.getByTestId('offer-pay-beside');
    expect(StyleSheet.flatten(amount.props.style).fontSize).toBe(
      typeScale.amount.fontSize,
    );
    expect(amount.props.maxFontSizeMultiplier).toBe(1.6);
    expect(beside.props.maxFontSizeMultiplier).toBe(1.6);
    expect(amount.props.numberOfLines).toBeUndefined();
    expect(beside.props.numberOfLines).toBeUndefined();
    expect(
      StyleSheet.flatten(amount.parent!.parent!.props.style),
    ).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
  });

  describe('harsh weather supplement line (spec 0112, AC-15, AC-21, row 419)', () => {
    it('single offer: shows the supplement under the pay with no plus sign and without changing the big pay', () => {
      const offer = order('a', {
        totalCompensation: 560,
        weatherFee: 60,
        offerTrip: { toPickupMetres: 1200, toDropoffMetres: 2900, minutes: 9 },
      });

      const words = offerPayOf(offer, undefined, [], t);
      expect(words).toEqual({
        pay: '€5.60',
        beside: 'About 9 min',
        weather: 'Includes harsh weather €0.60',
      });
      expect(words.weather).not.toContain('+');

      const screen = render(<OfferPay {...words} />);
      expect(screen.getByTestId('offer-pay-amount').props.children).toBe(
        '€5.60',
      );
      expect(screen.getByTestId('offer-pay-weather').props.children).toBe(
        'Includes harsh weather €0.60',
      );
    });

    it('pair offer: shows the SUM of both weatherFees with no plus sign and without changing the big pay', () => {
      const leg1 = order('a', { totalCompensation: 360, weatherFee: 60 });
      const leg2 = order('b', { totalCompensation: 420, weatherFee: 70 });

      const words = offerPayOf(leg2, leg1, stops, t);
      expect(words.pay).toBe('€7.80');
      expect(words.weather).toBe('Includes harsh weather €1.30');
      expect(words.weather).not.toContain('+');

      // One order priced while on, the other before it was switched on (weatherFee 0 or missing).
      const mixed = offerPayOf(
        order('b', { totalCompensation: 375 }),
        order('a', { totalCompensation: 360, weatherFee: 60 }),
        stops,
        t,
      );
      expect(mixed.pay).toBe('€7.35');
      expect(mixed.weather).toBe('Includes harsh weather €0.60');
    });

    it('add-on offer: shows ONLY its own weatherFee with no plus sign, never the current job weatherFee', () => {
      const currentJob = order('a', {
        totalCompensation: 600,
        weatherFee: 100,
      });
      const addOnWithWeather = order('b', {
        addOn: true,
        totalCompensation: 360,
        weatherFee: 60,
        extraKm: 1.5,
        extraMinutes: 5,
      });

      const words = offerPayOf(addOnWithWeather, currentJob, stops, t);
      expect(words.pay).toBe('+€3.60');
      expect(words.weather).toBe('Includes harsh weather €0.60');
      expect(words.weather).not.toContain('+');

      // Add-on itself has no supplement even though current job has one: no weather line.
      const addOnWithoutWeather = order('b', {
        addOn: true,
        totalCompensation: 300,
        weatherFee: 0,
      });
      expect(
        offerPayOf(addOnWithoutWeather, currentJob, stops, t).weather,
      ).toBe('');
    });

    it('shows no weather line for 0 or missing weatherFee (older server)', () => {
      const zero = offerPayOf(
        order('a', { totalCompensation: 500, weatherFee: 0 }),
        undefined,
        [],
        t,
      );
      const missing = offerPayOf(
        order('a', { totalCompensation: 500 }),
        undefined,
        [],
        t,
      );

      expect(zero.weather).toBe('');
      expect(missing.weather).toBe('');

      const screen = render(<OfferPay {...missing} />);
      expect(screen.queryByTestId('offer-pay-weather')).toBeNull();
    });

    it('formats single, pair (sum), and add-on harsh weather lines in Greek with no plus sign', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      // Single offer in Greek.
      const single = order('a', {
        totalCompensation: 560,
        weatherFee: 60,
      });
      const singleWords = offerPayOf(single, undefined, [], t);
      expect(singleWords.pay).toMatch(/^5,60\s€$/);
      expect(singleWords.weather).toMatch(/^Περιλαμβάνει κακοκαιρία 0,60\s€$/);
      expect(singleWords.weather).not.toContain('+');

      const screen = render(<OfferPay {...singleWords} />);
      expect(screen.getByTestId('offer-pay-weather').props.children).toMatch(
        /^Περιλαμβάνει κακοκαιρία 0,60\s€$/,
      );

      // Pair offer in Greek: sum of both supplements.
      const pairWords = offerPayOf(
        order('b', { totalCompensation: 420, weatherFee: 70 }),
        order('a', { totalCompensation: 360, weatherFee: 60 }),
        stops,
        t,
      );
      expect(pairWords.pay).toMatch(/^7,80\s€$/);
      expect(pairWords.weather).toMatch(/^Περιλαμβάνει κακοκαιρία 1,30\s€$/);
      expect(pairWords.weather).not.toContain('+');

      // Add-on offer in Greek: only its own supplement.
      const addOnWords = offerPayOf(
        order('b', { addOn: true, totalCompensation: 360, weatherFee: 60 }),
        order('a', { totalCompensation: 600, weatherFee: 100 }),
        stops,
        t,
      );
      expect(addOnWords.pay).toMatch(/^\+3,60\s€$/);
      expect(addOnWords.weather).toMatch(/^Περιλαμβάνει κακοκαιρία 0,60\s€$/);
      expect(addOnWords.weather).not.toContain('+');

      // No supplement in Greek: empty string.
      expect(
        offerPayOf(
          order('a', { totalCompensation: 500, weatherFee: 0 }),
          undefined,
          [],
          t,
        ).weather,
      ).toBe('');
    });
  });
});
