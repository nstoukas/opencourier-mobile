import React from 'react';
import { cleanup, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { client } from '@app/services/Client';
import type { DispatchState } from '@app/hooks/useDispatchState';
import { DispatchStopBanner } from './DispatchStopBanner';

// Only the network is replaced: the banner reads `dispatch-state` through the real useDispatchState and words the
// stop through the real dispatchStopSentence, as Home does.
jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));

// Row 263: the admin's written words for a stop reach the rider on Home's banner, after the sentence in the
// rider's language, joined by a colon (review ruling). The backend sends them as `reasonText` and inside
// `messageParams` (which the banner reads).
describe("DispatchStopBanner shows a stop's written reason (row 263)", () => {
  let queryClient: QueryClient;
  let nowSpy: jest.SpyInstance;

  const answer = (state: DispatchState) =>
    (client.get as jest.Mock).mockResolvedValue({
      data: { error: false, result: state },
    });

  const renderBanner = () =>
    render(
      <QueryClientProvider client={queryClient}>
        {/* inFront false: no minute poll timer in a test. */}
        <DispatchStopBanner inFront={false} />
      </QueryClientProvider>,
    );

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
    // 10:00 UTC on 15 July is 13:00 in Athens.
    nowSpy = jest
      .spyOn(Date, 'now')
      .mockReturnValue(Date.parse('2026-07-15T10:00:00Z'));
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
  });

  afterEach(async () => {
    cleanup();
    queryClient.clear();
    nowSpy.mockRestore();
    await i18n.changeLanguage('en');
  });

  // As the backend's dispatch-state sends a stop on now with written words.
  const current = {
    reason: 'OTHER' as const,
    reasonText: 'Road closed at the port',
    startsAt: '2026-07-15T09:00:00Z',
    endsAt: '2026-07-15T14:00:00Z',
    message:
      'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
    messageCode: 'DISPATCH_STOPPED_RIDER',
    messageParams: {
      reason: 'OTHER',
      until: '2026-07-15T14:00:00Z',
      reasonText: 'Road closed at the port',
    },
  };

  it('a stop on now: the sentence then the written words, in English', async () => {
    answer({ current, next: null });
    renderBanner();

    expect(
      await screen.findByText(
        'Dispatch is stopped until 17:00 (other reasons): Road closed at the port',
      ),
    ).toBeTruthy();
    expect(client.get).toHaveBeenCalledWith('dispatch-state');
  });

  it('a stop on now: the Greek sentence then the written words as written, in Greek', async () => {
    await i18n.changeLanguage('el');
    answer({ current, next: null });
    renderBanner();

    expect(
      await screen.findByText(
        'Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι): Road closed at the port',
      ),
    ).toBeTruthy();
  });

  it('a stop that starts soon shows its written words too, in both languages', async () => {
    const next = {
      reason: 'HEAT' as const,
      reasonText: '41 degrees',
      startsAt: '2026-07-15T15:00:00Z',
      endsAt: '2026-07-15T18:00:00Z',
      message: 'Dispatch stops today 18:00 to 21:00 (heat): 41 degrees',
      messageCode: 'DISPATCH_STOPS_RIDER_SAME_DAY',
      messageParams: {
        reason: 'HEAT',
        startsAt: '2026-07-15T15:00:00Z',
        endsAt: '2026-07-15T18:00:00Z',
        reasonText: '41 degrees',
      },
    };
    answer({ current: null, next });
    renderBanner();
    expect(
      await screen.findByText(
        'Dispatch stops today 18:00 to 21:00 (heat): 41 degrees',
      ),
    ).toBeTruthy();

    cleanup();
    queryClient.clear();
    await i18n.changeLanguage('el');
    renderBanner();
    expect(
      await screen.findByText(
        'Οι διανομές σταματούν σήμερα 18:00 έως 21:00 (καύσωνας): 41 degrees',
      ),
    ).toBeTruthy();
  });

  it('a stop with no written words reads exactly as before, in both languages', async () => {
    answer({
      current: {
        ...current,
        reasonText: null,
        message: 'Dispatch is stopped until 17:00 (other reasons).',
        messageParams: { reason: 'OTHER', until: '2026-07-15T14:00:00Z' },
      },
      next: null,
    });
    renderBanner();
    expect(
      await screen.findByText(
        'Dispatch is stopped until 17:00 (other reasons).',
      ),
    ).toBeTruthy();

    cleanup();
    queryClient.clear();
    await i18n.changeLanguage('el');
    renderBanner();
    expect(
      await screen.findByText(
        'Οι διανομές έχουν σταματήσει έως τις 17:00 (άλλοι λόγοι).',
      ),
    ).toBeTruthy();
  });
});
