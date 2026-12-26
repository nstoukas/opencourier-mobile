import React from 'react';
import { cleanup, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import {
  EarningsCompensationLine,
  EarningsDeliveryDetail,
} from '@app/types/earnings';
import { PayLines } from './PayLines';

const makeDetail = (
  breakdownOver: Partial<EarningsDeliveryDetail['breakdown']> = {},
): EarningsDeliveryDetail => ({
  deliveryId: 'del-weather-1',
  currencyCode: 'EUR',
  pickupName: 'Volos Bakery',
  dropoffArea: 'Port',
  paidKm: 2,
  jobs: [
    {
      acceptedAt: '2026-12-26T13:00:00.000Z',
      endedAt: '2026-12-26T13:15:00.000Z',
      endLabel: null,
      minutes: 15,
      pickupWaitSeconds: 60,
    },
  ],
  breakdown: {
    baseFeeCents: 200,
    distanceFeeCents: 300,
    weatherFeeCents: 100,
    deliveryPayCents: 600,
    tipsCents: 0,
    compensations: [],
    totalCents: 600,
    ...breakdownOver,
  },
  timeline: [],
});

const cancellation = (
  over: Partial<EarningsCompensationLine> = {},
): EarningsCompensationLine => ({
  reason: 'CANCELLATION',
  amountCents: 600,
  waitMinutes: null,
  createdAt: '2026-12-26T13:15:00.000Z',
  addedLater: false,
  ...over,
});

// Spec 0112 (AC-16, AC-21): harsh weather supplement line in Earnings, and cancellation pay staying one line.
describe('PayLines harsh weather supplement (spec 0112, AC-16, AC-21)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage('en');
    setAppLocale('en');
  });

  it('shows Harsh weather as its own line matching the API figure, and the lines add up to the total', () => {
    render(<PayLines detail={makeDetail()} />);

    expect(screen.getByText('Base fee')).toBeTruthy();
    expect(screen.getByText('€2.00')).toBeTruthy();
    expect(screen.getByText('Distance fee, 2.0 km')).toBeTruthy();
    expect(screen.getByText('€3.00')).toBeTruthy();
    expect(screen.getByText('Harsh weather')).toBeTruthy();
    expect(screen.getByText('€1.00')).toBeTruthy();
    expect(screen.getByText('Total')).toBeTruthy();
    expect(screen.getByText('€6.00')).toBeTruthy();
  });

  it('formats the Harsh weather line and amounts in Greek money format', async () => {
    await i18n.changeLanguage('el');
    setAppLocale('el');

    render(<PayLines detail={makeDetail()} />);

    expect(screen.getByText('Κακοκαιρία')).toBeTruthy();
    expect(screen.getByText(/^1,00\s€$/)).toBeTruthy();
    expect(screen.getByText(/^6,00\s€$/)).toBeTruthy();
  });

  it.each([
    ['0', { weatherFeeCents: 0, deliveryPayCents: 500, totalCents: 500 }],
    ['null', { weatherFeeCents: null, deliveryPayCents: 500, totalCents: 500 }],
    [
      'missing (older server)',
      { weatherFeeCents: undefined, deliveryPayCents: 500, totalCents: 500 },
    ],
  ])(
    'shows no Harsh weather line when weatherFeeCents is %s',
    (_label, over) => {
      render(<PayLines detail={makeDetail(over)} />);

      expect(screen.getByText('Base fee')).toBeTruthy();
      expect(screen.getByText('Distance fee, 2.0 km')).toBeTruthy();
      expect(screen.queryByText('Harsh weather')).toBeNull();
      expect(screen.getByText('€5.00')).toBeTruthy();
    },
  );

  it('falls back to a single Delivery pay line with the right total when fee parts are null', () => {
    render(
      <PayLines
        detail={makeDetail({
          baseFeeCents: null,
          distanceFeeCents: null,
          weatherFeeCents: 100,
          deliveryPayCents: 600,
          totalCents: 600,
        })}
      />,
    );

    expect(screen.getByText('Delivery pay, 2.0 km')).toBeTruthy();
    expect(screen.queryByText('Harsh weather')).toBeNull();
    expect(screen.getAllByText('€6.00')).toHaveLength(2);
  });

  it('keeps cancellation pay as one line and says "includes harsh weather" when weatherCents > 0 and amountCents > 0', () => {
    render(
      <PayLines
        detail={makeDetail({
          baseFeeCents: null,
          distanceFeeCents: null,
          weatherFeeCents: null,
          deliveryPayCents: 0,
          compensations: [
            cancellation({ amountCents: 600, weatherCents: 100 }),
          ],
          totalCents: 600,
        })}
      />,
    );

    expect(
      screen.getByText('Cancelled job · includes harsh weather'),
    ).toBeTruthy();
    // Stays one line: no separate Harsh weather line.
    expect(screen.queryByText('Harsh weather')).toBeNull();
    // Amount on the cancellation line and Total both show €6.00.
    expect(screen.getAllByText('€6.00')).toHaveLength(2);
  });

  it('shows Greek cancellation pay wording with "περιλαμβάνει κακοκαιρία" and Greek money format', async () => {
    await i18n.changeLanguage('el');
    setAppLocale('el');

    render(
      <PayLines
        detail={makeDetail({
          baseFeeCents: null,
          distanceFeeCents: null,
          weatherFeeCents: null,
          deliveryPayCents: 0,
          compensations: [
            cancellation({ amountCents: 600, weatherCents: 100 }),
          ],
          totalCents: 600,
        })}
      />,
    );

    expect(
      screen.getByText('Ακυρωμένη παραγγελία · περιλαμβάνει κακοκαιρία'),
    ).toBeTruthy();
    expect(screen.getAllByText(/^6,00\s€$/)).toHaveLength(2);
  });

  it.each([
    ['weatherCents is 0', { amountCents: 500, weatherCents: 0 }],
    ['weatherCents is missing (older server)', { amountCents: 500 }],
    [
      'amountCents is 0 even when weatherCents is positive',
      { amountCents: 0, weatherCents: 100 },
    ],
  ])('omits "includes harsh weather" when %s', (_label, compOver) => {
    render(
      <PayLines
        detail={makeDetail({
          baseFeeCents: null,
          distanceFeeCents: null,
          weatherFeeCents: null,
          deliveryPayCents: 0,
          compensations: [cancellation(compOver)],
          totalCents: compOver.amountCents,
        })}
      />,
    );

    expect(screen.getByText('Cancelled job')).toBeTruthy();
    expect(screen.queryByText(/includes harsh weather/i)).toBeNull();
  });

  it('keeps settled cancellation pay (amountCents 0) without "includes harsh weather"', () => {
    render(
      <PayLines
        detail={makeDetail({
          compensations: [
            cancellation({
              amountCents: 0,
              settledAmountCents: 600,
              weatherCents: 100,
            }),
          ],
          totalCents: 600,
        })}
      />,
    );

    // The settled cancellation row and its €0.00 amount really render, without "includes harsh weather".
    expect(
      screen.getByText('Cancelled job · counted in the delivery'),
    ).toBeTruthy();
    expect(screen.getByText('€0.00')).toBeTruthy();
    expect(screen.queryByText(/includes harsh weather/i)).toBeNull();
    // The delivered job's own Harsh weather line and total still match the API figures.
    expect(screen.getByText('Harsh weather')).toBeTruthy();
    expect(screen.getByText('€1.00')).toBeTruthy();
    expect(screen.getByText('€6.00')).toBeTruthy();
  });

  describe('cancellation pay without harsh weather (row 419, spec 0112 AC-16, AC-21)', () => {
    it('shows "Cancelled job · without harsh weather" and keeps the amount and total unchanged', () => {
      render(
        <PayLines
          detail={makeDetail({
            baseFeeCents: null,
            distanceFeeCents: null,
            weatherFeeCents: null,
            deliveryPayCents: 0,
            compensations: [
              cancellation({
                amountCents: 500,
                weatherCents: 0,
                withoutWeather: true,
              }),
            ],
            totalCents: 500,
          })}
        />,
      );

      expect(
        screen.getByText('Cancelled job · without harsh weather'),
      ).toBeTruthy();
      expect(screen.queryByText(/includes harsh weather/i)).toBeNull();
      // Stays one line: no separate Harsh weather line.
      expect(screen.queryByText('Harsh weather')).toBeNull();
      // Amount on the cancellation line and Total both match the API €5.00.
      expect(screen.getAllByText('€5.00')).toHaveLength(2);
    });

    it('shows Greek "Ακυρωμένη παραγγελία · χωρίς κακοκαιρία" with Greek money format', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');

      render(
        <PayLines
          detail={makeDetail({
            baseFeeCents: null,
            distanceFeeCents: null,
            weatherFeeCents: null,
            deliveryPayCents: 0,
            compensations: [
              cancellation({
                amountCents: 500,
                withoutWeather: true,
              }),
            ],
            totalCents: 500,
          })}
        />,
      );

      expect(
        screen.getByText('Ακυρωμένη παραγγελία · χωρίς κακοκαιρία'),
      ).toBeTruthy();
      expect(screen.queryByText(/περιλαμβάνει κακοκαιρία/i)).toBeNull();
      expect(screen.getAllByText(/^5,00\s€$/)).toHaveLength(2);
    });

    it('shows "includes harsh weather" and NEVER both when weatherCents > 0 and withoutWeather is true', () => {
      render(
        <PayLines
          detail={makeDetail({
            baseFeeCents: null,
            distanceFeeCents: null,
            weatherFeeCents: null,
            deliveryPayCents: 0,
            compensations: [
              cancellation({
                amountCents: 600,
                weatherCents: 100,
                withoutWeather: true,
              }),
            ],
            totalCents: 600,
          })}
        />,
      );

      expect(
        screen.getByText('Cancelled job · includes harsh weather'),
      ).toBeTruthy();
      expect(screen.queryByText(/without harsh weather/i)).toBeNull();
      expect(screen.getAllByText('€6.00')).toHaveLength(2);
    });

    it.each([
      ['withoutWeather is missing (older server)', { amountCents: 500 }],
      [
        'withoutWeather is false',
        { amountCents: 500, weatherCents: 0, withoutWeather: false },
      ],
      [
        'nothing was paid (amountCents 0, withoutWeather false)',
        { amountCents: 0, weatherCents: 0, withoutWeather: false },
      ],
    ])(
      'reads as before without harsh weather words when %s',
      (_label, compOver) => {
        render(
          <PayLines
            detail={makeDetail({
              baseFeeCents: null,
              distanceFeeCents: null,
              weatherFeeCents: null,
              deliveryPayCents: 0,
              compensations: [cancellation(compOver)],
              totalCents: compOver.amountCents,
            })}
          />,
        );

        expect(screen.getByText('Cancelled job')).toBeTruthy();
        expect(screen.queryByText(/without harsh weather/i)).toBeNull();
        expect(screen.queryByText(/includes harsh weather/i)).toBeNull();
      },
    );

    it('keeps "without harsh weather" together with "added later" in English and Greek without changing amounts', async () => {
      const addedLaterDetail = makeDetail({
        baseFeeCents: null,
        distanceFeeCents: null,
        weatherFeeCents: null,
        deliveryPayCents: 0,
        compensations: [
          cancellation({
            amountCents: 500,
            weatherCents: 0,
            withoutWeather: true,
            addedLater: true,
            // Fixed timestamp so the test never depends on today's date.
            createdAt: '2026-12-26T13:15:00.000Z',
          }),
        ],
        totalCents: 500,
      });

      render(<PayLines detail={addedLaterDetail} />);
      expect(
        screen.getByText(
          'Cancelled job · without harsh weather, added later on 26 Dec',
        ),
      ).toBeTruthy();
      expect(screen.getAllByText('€5.00')).toHaveLength(2);

      cleanup();
      await i18n.changeLanguage('el');
      setAppLocale('el');

      render(<PayLines detail={addedLaterDetail} />);
      expect(
        screen.getByText(
          'Ακυρωμένη παραγγελία · χωρίς κακοκαιρία, προστέθηκε αργότερα (26 Δεκ)',
        ),
      ).toBeTruthy();
      expect(screen.getAllByText(/^5,00\s€$/)).toHaveLength(2);
    });
  });
});
