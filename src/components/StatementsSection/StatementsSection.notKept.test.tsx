import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Share } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { client } from '@app/services/Client';
import { StatementsSection } from './StatementsSection';

// The real statementsApi runs here; only the server and the native download are stand ins, so these tests
// see what a rider sees and whether a file was ever asked for.
jest.mock('@app/services/Client', () => ({
  client: { get: jest.fn() },
}));
jest.mock('@app/utilities/config', () => ({
  apiUrl: 'https://coop.example/api/courier/v1',
}));

const mockGet = client.get as jest.Mock;
const blob = jest.mocked(ReactNativeBlobUtil);
const mockFetch = jest.fn();

const NOT_KEPT = {
  en: 'The hours of these days are no longer kept. Choose later days.',
  el: 'Οι ώρες αυτών των ημερών δεν κρατιούνται πια. Διαλέξτε μεταγενέστερες ημέρες.',
} as const;
const FAILED = 'The statement could not be opened. Try again.';

// Spec 0078 (AC-9), decision 46.62: Statements on the Earnings screen. A month the server no longer lists
// (the co-op no longer keeps its hours) is never downloaded; the app says so in the server's words and
// draws the list again without it.
describe('StatementsSection: a month no longer kept (spec 0078, AC-9, decision 46.62)', () => {
  let queryClient: QueryClient;
  let share: jest.SpyInstance;

  // The first list still has December 2021; the server's list today no longer does.
  const listsThenDrops = () => {
    mockGet
      .mockResolvedValueOnce({
        data: { error: null, result: { months: ['2026-10', '2021-12'] } },
      })
      .mockResolvedValue({
        data: { error: null, result: { months: ['2026-10'] } },
      });
  };

  const renderSection = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <StatementsSection />
      </QueryClientProvider>,
    );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    mockFetch.mockResolvedValue({
      info: () => ({ status: 200 }),
      path: () => '/cache/statement.pdf',
    });
    (blob.config as jest.Mock).mockReturnValue({ fetch: mockFetch });
    (blob.android.actionViewIntent as jest.Mock).mockResolvedValue(undefined);
    share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction' } as any);
  });

  afterEach(async () => {
    share.mockRestore();
    cleanup();
    queryClient.clear();
    if (i18n.language !== 'en') {
      await i18n.changeLanguage('en');
    }
    setAppLocale('en');
  });

  it('never downloads it, says the hours are no longer kept, and draws the list again without it', async () => {
    listsThenDrops();
    renderSection();

    fireEvent.press(await screen.findByTestId('statement-2021-12-pdf'));

    expect(await screen.findByText(NOT_KEPT.en)).toBeTruthy();
    expect(screen.queryByText(FAILED)).toBeNull();
    // Nothing was asked of the statement route.
    expect(blob.config).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
    // The list is drawn again from the server, without that month.
    await waitFor(() =>
      expect(screen.queryByTestId('statement-2021-12')).toBeNull(),
    );
    expect(screen.getByTestId('statement-2026-10')).toBeTruthy();
  });

  it('in Greek says «Οι ώρες αυτών των ημερών δεν κρατιούνται πια…»', async () => {
    setAppLocale('el');
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    listsThenDrops();
    renderSection();

    fireEvent.press(await screen.findByTestId('statement-2021-12-csv'));

    expect(await screen.findByText(NOT_KEPT.el)).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByTestId('statement-2021-12')).toBeNull(),
    );
  });

  // Review fix (ea9d76a): when the list asked for at the tap comes without months, that is a failure: the
  // ordinary failure line, never "the hours are no longer kept", and nothing is downloaded.
  it.each([
    ['result: null', { error: null, result: null }],
    ['result: {}', { error: null, result: {} }],
  ])(
    'an answer with no months (%s) shows the ordinary failure line, never "no longer kept"',
    async (_label, data) => {
      mockGet
        .mockResolvedValueOnce({
          data: { error: null, result: { months: ['2026-10', '2021-12'] } },
        })
        .mockResolvedValue({ data });
      renderSection();

      fireEvent.press(await screen.findByTestId('statement-2021-12-pdf'));

      expect(await screen.findByText(FAILED)).toBeTruthy();
      expect(screen.queryByText(NOT_KEPT.en)).toBeNull();
      expect(blob.config).not.toHaveBeenCalled();
      expect(mockFetch).not.toHaveBeenCalled();
    },
  );

  it('a month still kept downloads as before and shows no such line', async () => {
    listsThenDrops();
    renderSection();

    fireEvent.press(await screen.findByTestId('statement-2026-10-pdf'));

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    expect(mockFetch.mock.calls[0][1]).toContain(
      '/earnings/statements/2026-10',
    );
    expect(screen.queryByText(NOT_KEPT.en)).toBeNull();
    expect(screen.queryByText(FAILED)).toBeNull();
  });
});
