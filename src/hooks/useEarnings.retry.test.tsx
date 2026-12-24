// Row 370: a month whose read failed is asked for again every 30 s, only while Earnings is in front.
import React from 'react';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEarningsMonths } from './useEarnings';

const mockGetMonth = jest.fn();

jest.mock('@app/services/service', () => ({
  services: {
    earningsService: { getMonth: (month: string) => mockGetMonth(month) },
  },
}));

describe('useEarningsMonths asks again after a failed read (row 370)', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: 3, gcTime: Infinity } },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    jest.useRealTimers();
  });

  const pass = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  const show = (inFront: boolean) =>
    renderHook(
      (front: boolean) => useEarningsMonths(['2026-12'], front)[0].status,
      {
        initialProps: inFront,
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <QueryClientProvider client={queryClient}>
            {children}
          </QueryClientProvider>
        ),
      },
    );

  it('tries once more, then comes back every 30 s, and stops once it is read', async () => {
    mockGetMonth.mockRejectedValue(new Error('Network Error'));
    const view = show(true);
    await pass(10);
    expect(mockGetMonth).toHaveBeenCalledTimes(1);

    // The one more try, about a second later, and no third.
    await pass(1_500);
    expect(mockGetMonth).toHaveBeenCalledTimes(2);
    expect(view.result.current).toBe('error');
    await pass(28_000);
    expect(mockGetMonth).toHaveBeenCalledTimes(2);

    await pass(3_000);
    expect(mockGetMonth).toHaveBeenCalledTimes(4);
    expect(view.result.current).toBe('error');

    mockGetMonth.mockResolvedValue({ month: '2026-12' });
    await pass(31_000);
    expect(view.result.current).toBe('success');
    expect(mockGetMonth).toHaveBeenCalledTimes(5);

    await pass(120_000);
    expect(mockGetMonth).toHaveBeenCalledTimes(5);
  });

  it('does not ask again while Earnings is behind another screen, and does once it is back', async () => {
    mockGetMonth.mockRejectedValue(new Error('Network Error'));
    const view = show(false);
    await pass(120_000);
    expect(mockGetMonth).toHaveBeenCalledTimes(2);

    view.rerender(true);
    await pass(31_500);
    expect(mockGetMonth).toHaveBeenCalledTimes(4);

    view.rerender(false);
    await pass(120_000);
    expect(mockGetMonth).toHaveBeenCalledTimes(4);
  });
});
