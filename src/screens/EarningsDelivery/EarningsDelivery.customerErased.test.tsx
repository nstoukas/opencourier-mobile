import React from 'react';
import { render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { EarningsDeliveryDetail } from '@app/types/earnings';

jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsDelivery: jest.fn(),
}));
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewOf: jest.fn(() => ({ data: null, isLoading: false })),
  useWithdrawReviewRequest: jest.fn(() => ({
    confirmWithdraw: jest.fn(),
    isPending: false,
  })),
}));

// Spec 0078 (AC-5): a past delivery whose customer was erased: the page keeps the neighbourhood and says
// under it that the customer's details are gone. Pay, km and the record stay.
describe('EarningsDelivery, the customer was erased (spec 0078, AC-5)', () => {
  const detail: EarningsDeliveryDetail = {
    deliveryId: 'del-1',
    currencyCode: 'EUR',
    pickupName: 'Souvlaki Bar',
    dropoffArea: 'Νέα Ιωνία',
    paidKm: 2.5,
    jobs: [
      {
        acceptedAt: '2026-11-20T12:00:00.000Z',
        endedAt: '2026-11-20T12:20:00.000Z',
        endLabel: null,
        minutes: 20,
        pickupWaitSeconds: null,
      },
    ],
    breakdown: {
      baseFeeCents: 200,
      distanceFeeCents: 150,
      deliveryPayCents: 350,
      tipsCents: 0,
      compensations: [],
      totalCents: 350,
    },
    timeline: [
      {
        type: 'DROPPED_OFF',
        at: '2026-11-20T12:20:00.000Z',
        who: 'YOU',
        anotherRider: false,
      },
    ],
  };

  const erasedAt = '2026-12-01T02:00:00.000Z';

  const show = (data: EarningsDeliveryDetail) => {
    (useEarningsDelivery as jest.Mock).mockReturnValue({
      data,
      isLoading: false,
      isError: false,
      isRefetching: false,
      failureCount: 0,
      refetch: jest.fn(),
    });
    render(
      <EarningsDelivery
        {...({
          navigation: { goBack: jest.fn(), navigate: jest.fn() },
          route: { params: { deliveryId: 'del-1' } },
        } as any)}
      />,
    );
  };

  // Every text of the page in the order it is drawn, with Intl's special spaces made plain.
  const pageTexts = (): string[] =>
    screen
      .getAllByText(/.*/s)
      .map(node => [node.props.children].flat().join(''))
      .map(text => text.replace(/[  ]/g, ' '));

  const speak = async (language: 'en' | 'el') => {
    await i18n.changeLanguage(language);
    setAppLocale(language);
  };

  beforeEach(() => speak('en'));
  afterEach(async () => {
    screen.unmount();
    await speak('en');
  });

  it.each([
    ['en', 'Customer details erased', 'Pay', 'Νέα Ιωνία'],
    ['el', 'Τα στοιχεία του πελάτη διαγράφηκαν', 'Αμοιβή', 'Νέα Ιωνία'],
  ] as const)(
    'in %s the neighbourhood stays, and the line stands under the top, above the pay',
    async (language, erased, payTitle, area) => {
      await speak(language);
      show({ ...detail, customerErasedAt: erasedAt });

      const texts = pageTexts();
      const places = texts.findIndex(text => text.endsWith(`→ ${area}`));
      expect(places).toBeGreaterThan(-1);
      expect(texts.indexOf(erased)).toBeGreaterThan(places);
      expect(texts.indexOf(erased)).toBeLessThan(texts.indexOf(payTitle));
      expect(texts.filter(text => text === erased)).toHaveLength(1);
      expect(screen.getByTestId('earnings-customer-erased')).toBeTruthy();
    },
  );

  it('pay and the ways to ask about it are untouched: only the line is added', () => {
    show({ ...detail, customerErasedAt: null });
    const before = pageTexts();
    screen.unmount();

    show({ ...detail, customerErasedAt: erasedAt });
    const after = pageTexts();

    expect(after.filter(text => text !== 'Customer details erased')).toEqual(
      before,
    );
    expect(after).toContain('€3.50');
    expect(after).toContain(i18n.t('translations:review_ask'));
    expect(after).toContain(i18n.t('translations:complaint_file'));
  });

  it('with no area on record it shows a dash and the line, never "null" or "undefined"', () => {
    show({ ...detail, dropoffArea: null, customerErasedAt: erasedAt });

    const texts = pageTexts();
    expect(texts.some(text => text.endsWith('→ —'))).toBe(true);
    expect(texts).toContain('Customer details erased');
    expect(texts.join('\n')).not.toMatch(/undefined|null/);
  });

  // null: the customer is still held. Absent: an older server, or an answer saved on the phone before.
  it.each([
    ['customerErasedAt null', { customerErasedAt: null }],
    ['no customerErasedAt (older server)', {}],
  ])('a delivery with %s has no such line', (_name, field) => {
    show({ ...detail, ...field });

    expect(pageTexts().some(text => text.endsWith('→ Νέα Ιωνία'))).toBe(true);
    expect(screen.queryByTestId('earnings-customer-erased')).toBeNull();
  });
});
