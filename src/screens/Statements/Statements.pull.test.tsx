import React from 'react';
import { RefreshControl } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import '@app/localization/i18n';
import { Statements } from './Statements';
import { queryClient } from '@app/services/queryClient';
import {
  fetchStatementAmounts,
  fetchStatementMonths,
} from '@app/services/statements/statementsApi';

// Spec 0050, review ruling of 2026-11-21 (row 76), and spec 0090 (AC-12): pulling Monthly statements down
// reads the months again, also after they could not be loaded. The real screen sits on the app's own query
// cache, and only the request for the months is faked.

jest.mock('@app/services/statements/statementsApi', () => ({
  fetchStatementAmounts: jest.fn(),
  fetchStatementMonths: jest.fn(),
  openStatement: jest.fn(),
}));

const mockMonths = fetchStatementMonths as jest.Mock;
const mockAmounts = fetchStatementAmounts as jest.Mock;
const LOAD_FAILED = 'Your statements did not load';

describe('Statements: the pull reads the months again (spec 0050 review fix, spec 0090 AC-12)', () => {
  const navigation: any = { goBack: jest.fn(), navigate: jest.fn() };
  const defaults = queryClient.getDefaultOptions();

  // Lets the requests under way answer and the screen draw again.
  const settle = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(50);
    });

  const pull = () =>
    act(() => {
      screen.UNSAFE_getByType(RefreshControl).props.onRefresh();
    });

  const renderScreen = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <Statements navigation={navigation} {...({} as any)} />
      </QueryClientProvider>,
    );

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-20T12:00:00.000Z'));
    jest.clearAllMocks();
    mockAmounts.mockResolvedValue({});
    queryClient.clear();
    // One try per request, so a failure shows at once instead of after the retries.
    queryClient.setDefaultOptions({
      queries: { ...defaults.queries, retry: false },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    queryClient.setDefaultOptions(defaults);
    jest.useRealTimers();
  });

  it('after "Your statements did not load", a pull asks again and the months appear', async () => {
    mockMonths.mockRejectedValueOnce(new Error('Network Error'));
    mockMonths.mockResolvedValue(['2026-10', '2026-09']);

    renderScreen();
    await settle();

    expect(screen.getByText(LOAD_FAILED)).toBeTruthy();
    expect(mockMonths).toHaveBeenCalledTimes(1);

    pull();
    await settle();

    expect(mockMonths).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(LOAD_FAILED)).toBeNull();
    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
    expect(screen.getByTestId('statement-2026-09')).toBeTruthy();
  });

  it('Try again asks once more, like the pull', async () => {
    mockMonths.mockRejectedValueOnce(new Error('Network Error'));
    mockMonths.mockResolvedValue(['2026-10']);

    renderScreen();
    await settle();
    fireEvent.press(screen.getByText('Try again'));
    await settle();

    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
  });

  it('a pull that fails again keeps the same line, and the next pull asks once more', async () => {
    mockMonths.mockRejectedValue(new Error('Network Error'));

    renderScreen();
    await settle();
    pull();
    await settle();

    expect(mockMonths).toHaveBeenCalledTimes(2);
    expect(screen.getByText(LOAD_FAILED)).toBeTruthy();

    pull();
    await settle();

    expect(mockMonths).toHaveBeenCalledTimes(3);
  });

  it('a pull also picks up a month that has become available since the screen opened', async () => {
    mockMonths.mockResolvedValueOnce(['2026-09']);
    mockMonths.mockResolvedValue(['2026-10', '2026-09']);

    renderScreen();
    await settle();

    expect(screen.queryByTestId('statement-2026-10')).toBeNull();

    pull();
    await settle();

    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
  });

  it('a pull asks for the months and the amounts, and an amount that failed before appears (row 352)', async () => {
    mockMonths.mockResolvedValue(['2026-10']);
    mockAmounts.mockRejectedValueOnce(new Error('Network Error'));
    mockAmounts.mockResolvedValue({
      '2026-10': { amountCents: 84210, currencyCode: 'EUR' },
    });

    renderScreen();
    await settle();

    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
    expect(screen.queryByText(/€/)).toBeNull();

    pull();
    await settle();

    expect(mockMonths).toHaveBeenCalledTimes(2);
    expect(mockAmounts).toHaveBeenCalledTimes(2);
    expect(screen.getByText('€842.10')).toBeTruthy();
  });

  it('the spinner waits for the list only, not for slow amounts (row 352)', async () => {
    mockMonths.mockResolvedValue(['2026-10']);
    renderScreen();
    await settle();

    mockAmounts.mockReturnValue(new Promise(() => undefined));
    pull();
    await settle();

    expect(mockAmounts).toHaveBeenCalledTimes(2);
    expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(
      false,
    );
  });

  it('the spinner stops when the statement months fail to load again', async () => {
    mockMonths.mockRejectedValue(new Error('Network Error'));

    renderScreen();
    await settle();
    pull();

    expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(true);

    await settle();

    expect(screen.UNSAFE_getByType(RefreshControl).props.refreshing).toBe(
      false,
    );
  });
});
