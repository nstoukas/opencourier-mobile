import React from 'react';
import { StyleSheet } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { color } from '@app/styles/theme';
import { EarningsDelivery } from './EarningsDelivery';
import { useEarningsDelivery } from '@app/hooks/useEarnings';
import { MainScreens } from '@app/navigation/main/types';
import { EarningsDeliveryDetail } from '@app/types/earnings';

// Spec 0090 (AC-13 to AC-20): one job in the new design.

jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsDelivery: jest.fn(),
}));
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewOf: () => ({ data: null, isLoading: false, refetch: jest.fn() }),
  useWithdrawReviewRequest: () => ({
    confirmWithdraw: jest.fn(),
    isPending: false,
  }),
}));

type Held = EarningsDeliveryDetail['jobs'][number];
// Tue 22 Dec 2026, 20:14 to 20:26 in Athens (UTC+2).
const held = (over: Partial<Held> = {}): Held => ({
  acceptedAt: '2026-12-22T18:14:00.000Z',
  endedAt: '2026-12-22T18:26:00.000Z',
  endLabel: null,
  minutes: 12,
  pickupWaitSeconds: 240,
  ...over,
});
const detail = (
  over: Partial<EarningsDeliveryDetail> = {},
): EarningsDeliveryDetail => ({
  deliveryId: 'cmx6u22gz000mnpz3m7tz8n38',
  currencyCode: 'EUR',
  pickupName: 'Kitchen',
  dropoffArea: 'Volos North',
  paidKm: 1.1,
  jobs: [held()],
  breakdown: {
    baseFeeCents: 200,
    distanceFeeCents: 110,
    deliveryPayCents: 310,
    tipsCents: 0,
    compensations: [],
    totalCents: 310,
  },
  timeline: [],
  ...over,
});

const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };
const refetch = jest.fn();
const state = (over: object) =>
  (useEarningsDelivery as jest.Mock).mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
    failureCount: 0,
    refetch,
    dataUpdatedAt: 0,
    ...over,
  });
const show = (data: EarningsDeliveryDetail = detail()) => {
  state({ data });
  return renderScreen();
};
const renderScreen = () =>
  render(
    <EarningsDelivery
      {...({
        navigation,
        route: { params: { deliveryId: 'cmx6u22gz000mnpz3m7tz8n38' } },
      } as any)}
    />,
  );
const payDay = () => screen.queryByTestId('earnings-pay-day');
const greek = async () => {
  await act(async () => {
    await i18n.changeLanguage('el');
  });
  setAppLocale('el');
};

beforeEach(() => {
  jest.clearAllMocks();
  refetch.mockResolvedValue(undefined);
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage('en');
  setAppLocale('en');
});

describe('AC-13: the top', () => {
  it('is titled with the order code, then the total, the places and when it was held', () => {
    show();

    expect(screen.getByRole('header', { name: 'Order #tz8n38' })).toBeTruthy();
    expect(screen.getByText('Kitchen → Volos North')).toBeTruthy();
    expect(screen.getByText('Tuesday 22 Dec, 20:14 to 20:26')).toBeTruthy();
    expect(
      screen.getByText('12 min · pickup wait 4 min · Delivered'),
    ).toBeTruthy();
    expect(payDay()).toBeNull();
  });

  it.each([
    ['being read', { isLoading: true }],
    ['not loaded', { isError: true, error: new Error('x') }],
  ])('the title stands while the job is %s', (_name, over) => {
    state(over);
    renderScreen();

    expect(screen.getByText('Order #tz8n38')).toBeTruthy();
  });

  it('an end on another day carries its day, and then says which day the pay counts on', () => {
    show(
      detail({
        jobs: [
          held({
            acceptedAt: '2026-12-22T21:50:00.000Z', // 23:50
            endedAt: '2026-12-22T22:10:00.000Z', // 00:10 on the 23rd
          }),
        ],
      }),
    );

    expect(
      screen.getByText('Tuesday 22 Dec, 23:50 to 23 Dec, 00:10'),
    ).toBeTruthy();
    expect(payDay()?.props.children).toBe(
      'Pay counts on the day you accepted it: 22 Dec',
    );
  });

  it('held twice: one line each, and the day the pay counts on', () => {
    show(
      detail({
        jobs: [
          held({ endLabel: 'HANDED_BACK', pickupWaitSeconds: null }),
          held({
            acceptedAt: '2026-12-22T19:00:00.000Z',
            endedAt: '2026-12-22T19:20:00.000Z',
          }),
        ],
      }),
    );

    expect(screen.getAllByTestId('earnings-held')).toHaveLength(2);
    expect(screen.getByText('12 min · Handed back')).toBeTruthy();
    expect(screen.getByText('Tuesday 22 Dec, 21:00 to 21:20')).toBeTruthy();
    expect(payDay()?.props.children).toBe(
      'Pay counts on the day you accepted it: 22 Dec',
    );
  });

  it('still held: only the start and "In progress", no minutes and no pay day', () => {
    show(
      detail({
        jobs: [
          held({ endLabel: 'HANDED_BACK' }),
          held({
            acceptedAt: '2026-12-22T19:00:00.000Z',
            endedAt: null,
            endLabel: 'IN_PROGRESS',
            pickupWaitSeconds: null,
          }),
        ],
      }),
    );

    expect(screen.getByText('Tuesday 22 Dec, 21:00')).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    // The one that ended keeps its minutes; the one still held has none.
    expect(screen.getAllByText(/\d min/)).toHaveLength(1);
    expect(payDay()).toBeNull();
  });

  it('is in Greek in Greek', async () => {
    await greek();
    show();

    expect(screen.getByText('Παραγγελία #tz8n38')).toBeTruthy();
    expect(screen.getByText(/^Τρίτη 22 Δεκ, 20:14 – 20:26$/)).toBeTruthy();
    expect(screen.getByText('Αμοιβή')).toBeTruthy();
    expect(screen.getByText('Τι έγινε')).toBeTruthy();
  });
});

describe('AC-15: Pay', () => {
  const lines = () => within(screen.getByTestId('earnings-breakdown'));
  const fees = (over: Partial<EarningsDeliveryDetail['breakdown']>) =>
    detail({ breakdown: { ...detail().breakdown, ...over } });

  it('base fee, distance fee with the km, and a bold total', () => {
    show();

    expect(lines().getByText('Pay')).toBeTruthy();
    expect(lines().getByText('Base fee')).toBeTruthy();
    expect(lines().getByText('Distance fee, 1.1 km')).toBeTruthy();
    expect(
      StyleSheet.flatten(lines().getByText('Total').props.style).fontWeight,
    ).toBe('700');
    for (const amount of ['€2.00', '€1.10', '€3.10']) {
      expect(
        StyleSheet.flatten(lines().getByText(amount).props.style).fontVariant,
      ).toEqual(['tabular-nums']);
    }
  });

  it.each([
    ['only the base fee is missing', { baseFeeCents: null }],
    ['only the distance fee is missing', { distanceFeeCents: null }],
  ])('when %s: one "Delivery pay, 1.1 km" line', (_name, over) => {
    show(fees(over));

    expect(lines().getByText('Delivery pay, 1.1 km')).toBeTruthy();
    expect(lines().queryByText(/Base fee|Distance fee/)).toBeNull();
  });

  it('draws the delivery pay line at 0 too, so the km is always there', () => {
    show(
      fees({
        baseFeeCents: null,
        distanceFeeCents: null,
        deliveryPayCents: 0,
        totalCents: 0,
      }),
    );

    expect(lines().getByText('Delivery pay, 1.1 km')).toBeTruthy();
    expect(lines().getAllByText('€0.00')).toHaveLength(2);
  });

  it('a tip is a line only when there is one', () => {
    show();
    expect(lines().queryByText('Tips')).toBeNull();
    cleanup();

    show(fees({ tipsCents: 50 }));
    expect(lines().getByText('Tips')).toBeTruthy();
    expect(lines().getByText('€0.50')).toBeTruthy();
  });
});

describe('AC-16: why you got this', () => {
  const card = () => screen.getByTestId('earnings-why-you');
  const dots = () =>
    card().findAll(
      node =>
        typeof node.type === 'string' &&
        StyleSheet.flatten(node.props.style)?.width === 6,
    ).length;

  it('several reasons are a list with a dot each, the weights of that offer among them', () => {
    show(
      detail({
        whyYou: {
          strategy: 'FAIRNESS',
          kind: 'OFFER',
          values: { roadSeconds: 480, waitingSeconds: 1320 },
          weights: { roadTime: 50, waiting: 20 },
          estimated: false,
        },
      }),
    );

    expect(dots()).toBe(3);
    expect(
      within(card()).getByText('The co-op weighs road time 50, waiting 20'),
    ).toBeTruthy();
  });

  it('one sentence alone has no dot', () => {
    show(detail({ whyYou: null }));

    expect(dots()).toBe(0);
  });
});

describe('AC-17: what happened', () => {
  const line = (type: string) => ({
    type,
    at: '2026-12-22T18:20:00.000Z',
    who: 'YOU' as const,
    anotherRider: false,
  });

  it('delivered is green, cancelled and failed red, the rest grey', () => {
    show(
      detail({
        timeline: [
          line('ACCEPTED'),
          line('DROPPED_OFF'),
          line('CANCELED'),
          line('FAILED'),
          line('SOMETHING_NEW'),
        ],
      }),
    );

    const dot = screen
      .getAllByTestId('earnings-timeline-line')
      .map(
        row =>
          StyleSheet.flatten(
            row.find(
              node =>
                typeof node.type === 'string' &&
                StyleSheet.flatten(node.props.style)?.width === 10 &&
                StyleSheet.flatten(node.props.style)?.height === 10,
            ).props.style,
          ).backgroundColor,
      );
    expect(dot).toEqual([
      color['muted-foreground'],
      color.success,
      color.destructive,
      color.destructive,
      color['muted-foreground'],
    ]);
  });
});

describe('AC-19: the complaint row', () => {
  it('says what it is about and passes on the delivery and its label', () => {
    show();

    expect(screen.getByText('Make a complaint')).toBeTruthy();
    expect(
      screen.getByText('About the restaurant or the customer'),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId('earnings-complaint'));
    expect(navigation.navigate).toHaveBeenCalledWith(
      MainScreens.FileComplaint,
      {
        deliveryId: 'cmx6u22gz000mnpz3m7tz8n38',
        deliveryLabel: 'Kitchen · #tz8n38',
      },
    );
  });
});

describe('AC-20: not there', () => {
  const error = (status?: number) =>
    new AxiosError(
      'x',
      'ERR',
      undefined,
      undefined,
      status ? ({ status } as any) : undefined,
    );
  const rows = () => [
    screen.queryByTestId('earnings-review-ask'),
    screen.queryByTestId('earnings-complaint'),
  ];

  it('grey blocks while loading', () => {
    state({ isLoading: true });
    renderScreen();

    expect(screen.getByLabelText('Loading')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(rows()).toEqual([null, null]);
  });

  it("not one of this rider's jobs: no button", () => {
    state({ isError: true, error: error(404) });
    renderScreen();

    expect(screen.getByTestId('earnings-job-not-found')).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(rows()).toEqual([null, null]);
  });

  it.each([
    ['no connection, never opened', undefined, 'No connection'],
    ['any other failure', 500, 'Could not load this job'],
  ])('%s: says so, and Try again reads again', async (_name, status, words) => {
    state({ isError: true, error: error(status) });
    renderScreen();

    expect(screen.getByText(words)).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Try again'));
    });
    expect(refetch).toHaveBeenCalled();
    expect(rows()).toEqual([null, null]);
  });

  it('older data: the yellow box says how old, above the job', () => {
    state({
      data: detail(),
      isError: true,
      error: error(),
      dataUpdatedAt: Date.now(),
    });
    renderScreen();

    const box = screen.getByTestId('earnings-as-of');
    expect(StyleSheet.flatten(box.props.style).borderColor).toBe(color.warning);
    expect(within(box).getByText(/^As of \d\d:\d\d$/)).toBeTruthy();
    expect(screen.getByText('Kitchen → Volos North')).toBeTruthy();
  });
});
