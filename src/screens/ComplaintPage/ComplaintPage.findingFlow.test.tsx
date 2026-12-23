import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { client } from '@app/services/Client';
import { ComplaintPage } from './ComplaintPage';

jest.mock('@app/services/complaintNotice', () => ({
  clearComplaintNotice: jest.fn(),
}));

// Row 267 (spec 0075, AC-4 and AC-7) through the path the app uses: the real useComplaintsInView hook and the
// real complaintService (the page reads its complaint from the list, spec 0092), with only the HTTP client's GET answered as the backend's courier DTO would
// answer it. The finding must arrive as sent (no step picks fields by hand) and be worded on the page.

const courierDto = (over: Record<string, unknown>) => ({
  id: 'c-1',
  role: 'ABOUT_YOU',
  delivery: {
    id: 'del-1',
    pickupName: 'Pizza Bistro',
    createdAt: '2026-11-20T10:00:00.000Z',
  },
  filedBy: 'RESTAURANT',
  about: 'RIDER',
  category: 'LATE',
  text: 'Courier arrived 40 minutes late.',
  hasPhoto: false,
  status: 'DECIDED',
  createdAt: '2026-11-20T11:00:00.000Z',
  riderReply: 'Roadworks.',
  repliedAt: '2026-11-20T12:00:00.000Z',
  replyEnteredForRider: false,
  finding: 'UPHELD',
  outcome: 'Left the food at the wrong door twice.',
  decidedAt: '2026-11-21T16:00:00.000Z',
  withdrawnReason: null,
  withdrawnAt: null,
  ...over,
});

const navigation: any = {
  goBack: jest.fn(),
  addListener: jest.fn(() => jest.fn()),
};

describe('Complaint page through the real hook and service: the finding (row 267)', () => {
  let queryClient: QueryClient;
  let getSpy: jest.SpyInstance;

  const answerWith = (list: unknown[]) => {
    getSpy = jest.spyOn(client, 'get').mockResolvedValue({
      data: {
        error: null,
        result: {
          data: list,
          pagination: { currentPage: 1, nextPage: null },
        },
      },
    } as any);
  };

  const renderScreen = () => {
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <ComplaintPage
          navigation={navigation}
          route={{ params: { complaintId: 'c-1' } } as any}
        />
      </QueryClientProvider>,
    );
  };

  afterEach(async () => {
    cleanup();
    queryClient?.clear();
    getSpy?.mockRestore();
    await act(async () => {
      await i18n.changeLanguage('el');
    });
  });

  it.each([
    ['en', 'Upheld', 'Outcome'],
    ['el', 'Βάσιμη', 'Αποτέλεσμα'],
  ])(
    'in %s an upheld complaint about the rider reads its finding word with the note',
    async (lang, word, outcome) => {
      await act(async () => {
        await i18n.changeLanguage(lang);
      });
      answerWith([courierDto({})]);
      renderScreen();

      expect(await screen.findByText(word)).toBeTruthy();
      expect(
        screen.getByText('Left the food at the wrong door twice.'),
      ).toBeTruthy();
      expect(screen.getByText(outcome)).toBeTruthy();
      expect(getSpy).toHaveBeenCalledWith('complaints', {
        params: { page: 1, perPage: 20 },
      });
    },
  );

  it.each([
    ['en', 'No fault'],
    ['el', 'Χωρίς υπαιτιότητα'],
  ])(
    'in %s a no fault decision the rider filed, with no note, reads its finding word',
    async (lang, word) => {
      await act(async () => {
        await i18n.changeLanguage(lang);
      });
      answerWith([
        courierDto({
          role: 'FILED_BY_YOU',
          filedBy: 'RIDER',
          about: 'CUSTOMER',
          category: 'ABUSE_OR_THREAT',
          riderReply: null,
          repliedAt: null,
          finding: 'NO_FAULT',
          outcome: null,
        }),
      ]);
      renderScreen();

      expect(await screen.findByText(word)).toBeTruthy();
    },
  );
});
