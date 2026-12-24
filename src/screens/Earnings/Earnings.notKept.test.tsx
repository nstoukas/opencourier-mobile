import React from 'react';
import { act, render, screen, within } from '@testing-library/react-native';
import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { Earnings } from './Earnings';
import { useEarningsMonths } from '@app/hooks/useEarnings';

// The screen is drawn alone, with no navigator around it.
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useIsFocused: () => true,
}));
jest.mock('@app/hooks/useEarnings', () => ({
  ...jest.requireActual('@app/hooks/useEarnings'),
  useEarningsMonth: jest.fn(() => ({ data: undefined, isLoading: false })),
  useEarningsMonths: jest.fn(),
}));
jest.mock('@app/hooks/useTimeWorked', () => ({
  useCoopTotals: jest.fn(() => ({ data: null, refetch: jest.fn() })),
}));
jest.mock('@app/hooks/useReviewRequests', () => ({
  useReviewRequests: jest.fn(() => ({ data: { pages: [] } })),
  useHasNewReviewAnswer: jest.fn(() => false),
}));
jest.mock('@app/services/reviewSeen', () => ({
  useReviewSeen: jest.fn(() => []),
}));

// Spec 0078 (AC-9): time worked refuses days older than the co-op keeps, with TIME_WORKED_NOT_KEPT. The
// Earnings screen shows that refusal in the server's words, in the rider's language, instead of its own
// "could not load". Any other refusal still reads as before.
describe('Earnings: days whose hours are no longer kept (spec 0078, AC-9)', () => {
  const navigation: any = {
    navigate: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };

  const NOT_KEPT = {
    en: 'The hours of these days are no longer kept. Choose later days.',
    el: 'Οι ώρες αυτών των ημερών δεν κρατιούνται πια. Διαλέξτε μεταγενέστερες ημέρες.',
  };

  const refusal = (code: string, message: string) =>
    new AxiosError('Bad Request', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 400,
      data: { error: true, result: [{ code, message, statusCode: 400 }] },
    } as any);

  const failWith = (error: unknown) =>
    (useEarningsMonths as jest.Mock).mockReturnValue([
      {
        data: undefined,
        isLoading: false,
        isError: true,
        error,
        failureReason: error,
        isRefetching: false,
        refetch: jest.fn(),
        dataUpdatedAt: 0,
      },
    ]);

  afterEach(async () => {
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('shows the server\'s TIME_WORKED_NOT_KEPT sentence in place of "could not load"', () => {
    failWith(refusal('TIME_WORKED_NOT_KEPT', NOT_KEPT.en));
    render(<Earnings navigation={navigation} {...({} as any)} />);

    const page = within(screen.getByTestId('earnings-could-not-load'));
    expect(page.getByText(NOT_KEPT.en)).toBeTruthy();
    expect(page.getByText('Try again')).toBeTruthy();
    expect(
      screen.queryByText(i18n.t('translations:earnings_could_not_load_days')),
    ).toBeNull();
  });

  it('in Greek shows it in Greek, even though the server sent its English sentence', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    failWith(refusal('TIME_WORKED_NOT_KEPT', NOT_KEPT.en));
    render(<Earnings navigation={navigation} {...({} as any)} />);

    expect(
      within(screen.getByTestId('earnings-could-not-load')).getByText(
        NOT_KEPT.el,
      ),
    ).toBeTruthy();
  });

  it('another refusal still reads "could not load" as before', () => {
    failWith(refusal('SOMETHING_ELSE', 'Something else went wrong.'));
    render(<Earnings navigation={navigation} {...({} as any)} />);

    expect(
      within(screen.getByTestId('earnings-could-not-load')).getByText(
        i18n.t('translations:earnings_could_not_load_days'),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(NOT_KEPT.en)).toBeNull();
  });
});
