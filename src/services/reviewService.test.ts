import reviewService, {
  ReviewService,
  SendReviewInput,
  REVIEW_PAGE_SIZE,
  REVIEW_MAX_PAGE_SIZE,
} from './reviewService';
import type { UClient } from './Client';
import {
  HowItWorks,
  PagedList,
  ReviewRequest,
  SettingChangeLine,
} from '@app/types/types';

describe('reviewService (spec 0038, AC-1, AC-8, AC-11, AC-13)', () => {
  let mockClient: jest.Mocked<UClient>;
  let service: ReviewService;

  beforeEach(() => {
    mockClient = {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      patch: jest.fn(),
    } as unknown as jest.Mocked<UClient>;

    service = reviewService(mockClient);
  });

  describe('sendReviewRequest (AC-1)', () => {
    it('calls POST review-requests with topic and note and returns result', async () => {
      const input: SendReviewInput = {
        topic: 'PAY',
        note: 'The wait time was not included in my pay.',
        deliveryId: 'del-123',
      };
      const mockResult: ReviewRequest = {
        id: 'rev-1',
        topic: 'PAY',
        note: input.note,
        status: 'OPEN',
        createdAt: '2026-11-19T10:00:00Z',
        dueAt: '2026-12-03T10:00:00Z',
        overdue: false,
        outcome: null,
        answer: null,
        answeredAt: null,
        withdrawnAt: null,
        correctionCents: null,
        correctionCurrency: null,
        delivery: {
          id: 'del-123',
          pickupName: 'Pizza Bistro',
          createdAt: '2026-11-19T09:00:00Z',
        },
      };

      mockClient.post.mockResolvedValueOnce({
        data: { result: mockResult },
      } as any);

      const result = await service.sendReviewRequest(input);

      expect(mockClient.post).toHaveBeenCalledWith('review-requests', input);
      expect(result).toEqual(mockResult);
    });

    it('sends general request without deliveryId', async () => {
      const input: SendReviewInput = {
        topic: 'OFFER',
        note: 'General question about order allocation.',
      };

      mockClient.post.mockResolvedValueOnce({
        data: { result: { id: 'rev-2', ...input, status: 'OPEN' } },
      } as any);

      const result = await service.sendReviewRequest(input);

      expect(mockClient.post).toHaveBeenCalledWith('review-requests', input);
      expect(result.id).toBe('rev-2');
    });
  });

  describe('getReviewRequests (AC-8)', () => {
    it('calls GET review-requests with page and perPage 20', async () => {
      const pagedResult: PagedList<ReviewRequest> = {
        data: [],
        pagination: { currentPage: 1, nextPage: 2, totalItems: 25 },
      };

      mockClient.get.mockResolvedValueOnce({
        data: { result: pagedResult },
      } as any);

      const result = await service.getReviewRequests(1);

      expect(mockClient.get).toHaveBeenCalledWith('review-requests', {
        params: { page: 1, perPage: REVIEW_PAGE_SIZE },
      });
      expect(result).toEqual(pagedResult);
    });

    // Row 229: the job page asks for the server's max page size (100) when looking up an open review.
    it('passes a custom perPage (100 / REVIEW_MAX_PAGE_SIZE) to GET review-requests', async () => {
      expect(REVIEW_MAX_PAGE_SIZE).toBe(100);
      const pagedResult: PagedList<ReviewRequest> = {
        data: [],
        pagination: { currentPage: 2, nextPage: null, totalItems: 0 },
      };

      mockClient.get.mockResolvedValueOnce({
        data: { result: pagedResult },
      } as any);

      const result = await service.getReviewRequests(2, REVIEW_MAX_PAGE_SIZE);

      expect(mockClient.get).toHaveBeenCalledWith('review-requests', {
        params: { page: 2, perPage: 100 },
      });
      expect(result).toEqual(pagedResult);
    });

    it('rejects when GET review-requests fails', async () => {
      mockClient.get.mockRejectedValueOnce(new Error('Network Error'));

      await expect(
        service.getReviewRequests(1, REVIEW_MAX_PAGE_SIZE),
      ).rejects.toThrow('Network Error');
    });
  });

  describe('withdrawReviewRequest (AC-8)', () => {
    it('calls POST review-requests/:id/withdraw and returns result', async () => {
      const withdrawn: ReviewRequest = {
        id: 'rev-1',
        topic: 'OTHER',
        note: 'Never mind',
        status: 'WITHDRAWN',
        createdAt: '2026-11-19T10:00:00Z',
        dueAt: '2026-12-03T10:00:00Z',
        overdue: false,
        outcome: null,
        answer: null,
        answeredAt: null,
        withdrawnAt: '2026-11-19T11:00:00Z',
        correctionCents: null,
        correctionCurrency: null,
        delivery: null,
      };

      mockClient.post.mockResolvedValueOnce({
        data: { result: withdrawn },
      } as any);

      const result = await service.withdrawReviewRequest('rev-1');

      expect(mockClient.post).toHaveBeenCalledWith(
        'review-requests/rev-1/withdraw',
      );
      expect(result).toEqual(withdrawn);
    });
  });

  describe('getHowItWorks (AC-11)', () => {
    it('calls GET how-it-works and returns the live explanation sentences', async () => {
      const howItWorksData: HowItWorks = {
        offers: [
          'Each order is offered to the nearest free rider who is Online.',
        ],
        pay: ['Base fee is €2.00 plus €0.50 per km.'],
        personDecides: [
          'Removals and account changes are decided by a person.',
        ],
        appRecords: ['A position only while Online or on a job.'],
        reviewAnswerDays: 14,
      };

      mockClient.get.mockResolvedValueOnce({
        data: { result: howItWorksData },
      } as any);

      const result = await service.getHowItWorks();

      // Row 137: no language given, no `lang` sent (the server then words the page in English).
      expect(mockClient.get).toHaveBeenCalledTimes(1);
      const [path, config] = mockClient.get.mock.calls[0];
      expect(path).toBe('how-it-works');
      expect(config?.params).toBeUndefined();
      expect(result).toEqual(howItWorksData);
    });

    // Row 137: the page is worded by the server, so the app says which language it is showing.
    it.each(['el', 'en'] as const)(
      'sends the app language as params { lang: "%s" } when one is given',
      async language => {
        const page = { offers: ['x'] } as unknown as HowItWorks;
        mockClient.get.mockResolvedValueOnce({ data: { result: page } } as any);

        const result = await service.getHowItWorks(language);

        expect(mockClient.get).toHaveBeenCalledTimes(1);
        expect(mockClient.get).toHaveBeenCalledWith('how-it-works', {
          params: { lang: language },
        });
        expect(result).toEqual(page);
      },
    );
  });

  describe('getSettingChanges (AC-13)', () => {
    it('calls GET setting-changes with page and perPage 20', async () => {
      const changesList: PagedList<SettingChangeLine> = {
        data: [
          {
            at: '2026-11-18T15:00:00Z',
            label: 'Base fee',
            oldText: '€1.80',
            newText: '€2.00',
          },
        ],
        pagination: { currentPage: 1, nextPage: null, totalItems: 1 },
      };

      mockClient.get.mockResolvedValueOnce({
        data: { result: changesList },
      } as any);

      const result = await service.getSettingChanges(1);

      expect(mockClient.get).toHaveBeenCalledWith('setting-changes', {
        params: { page: 1, perPage: REVIEW_PAGE_SIZE },
      });
      // Row 137: no language given, no `lang` key at all.
      expect(mockClient.get.mock.calls[0][1]?.params).not.toHaveProperty(
        'lang',
      );
      expect(result).toEqual(changesList);
    });

    // Row 137: "What changed" in the app's language, like the page above it.
    it.each(['el', 'en'] as const)(
      'sends { page, perPage, lang: "%s" } when a language is given',
      async language => {
        const changesList: PagedList<SettingChangeLine> = {
          data: [],
          pagination: { currentPage: 3, nextPage: null, totalItems: 0 },
        };
        mockClient.get.mockResolvedValueOnce({
          data: { result: changesList },
        } as any);

        const result = await service.getSettingChanges(3, language);

        expect(mockClient.get).toHaveBeenCalledTimes(1);
        expect(mockClient.get).toHaveBeenCalledWith('setting-changes', {
          params: { page: 3, perPage: REVIEW_PAGE_SIZE, lang: language },
        });
        expect(result).toEqual(changesList);
      },
    );
  });
});
