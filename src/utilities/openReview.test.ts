import { PagedList, ReviewRequest } from '@app/types/types';
import {
  OPEN_REVIEW_MAX_PAGES,
  findOpenReview,
  openReviewFor,
} from './openReview';

// Helper to build a valid ReviewRequest while keeping each test focused on the fields it varies.
const makeRequest = (
  overrides: Partial<ReviewRequest> = {},
): ReviewRequest => ({
  id: 'rev-1',
  topic: 'PAY',
  note: 'Wait pay looks short',
  status: 'OPEN',
  createdAt: '2026-12-10T10:00:00.000Z',
  dueAt: '2026-12-24T10:00:00.000Z',
  overdue: false,
  outcome: null,
  answer: null,
  answeredAt: null,
  withdrawnAt: null,
  correctionCents: null,
  correctionCurrency: null,
  delivery: {
    id: 'del-1',
    pickupName: 'Souvlaki Bar',
    createdAt: '2026-12-10T09:00:00.000Z',
  },
  ...overrides,
});

const makePage = (
  data: ReviewRequest[],
  currentPage: number,
  nextPage: number | null,
): PagedList<ReviewRequest> => ({
  data,
  pagination: { currentPage, nextPage, totalItems: data.length },
});

describe('openReview utilities (scope row 229)', () => {
  describe('openReviewFor', () => {
    it('returns the OPEN review request that belongs to the given delivery', () => {
      const target = makeRequest({
        id: 'rev-target',
        status: 'OPEN',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });

      expect(openReviewFor([target], 'del-target')).toEqual(target);
    });

    it('returns null for an empty list', () => {
      expect(openReviewFor([], 'del-target')).toBeNull();
    });

    it('ignores OPEN requests for another delivery and general requests (delivery: null)', () => {
      const otherDelivery = makeRequest({
        id: 'rev-other',
        status: 'OPEN',
        delivery: {
          id: 'del-other',
          pickupName: 'Other Shop',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const generalRequest = makeRequest({
        id: 'rev-general',
        status: 'OPEN',
        delivery: null,
      });

      expect(
        openReviewFor([otherDelivery, generalRequest], 'del-target'),
      ).toBeNull();
    });

    it('ignores ANSWERED and WITHDRAWN requests for this delivery', () => {
      const answered = makeRequest({
        id: 'rev-answered',
        status: 'ANSWERED',
        answeredAt: '2026-12-11T10:00:00.000Z',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });
      const withdrawn = makeRequest({
        id: 'rev-withdrawn',
        status: 'WITHDRAWN',
        withdrawnAt: '2026-12-11T11:00:00.000Z',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });

      expect(openReviewFor([answered, withdrawn], 'del-target')).toBeNull();
    });

    it('picks the OPEN request for this delivery when non-matching and closed requests come first', () => {
      const withdrawnSameDelivery = makeRequest({
        id: 'rev-old-withdrawn',
        status: 'WITHDRAWN',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });
      const answeredSameDelivery = makeRequest({
        id: 'rev-old-answered',
        status: 'ANSWERED',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });
      const generalOpen = makeRequest({
        id: 'rev-general',
        status: 'OPEN',
        delivery: null,
      });
      const otherDeliveryOpen = makeRequest({
        id: 'rev-other',
        status: 'OPEN',
        delivery: {
          id: 'del-other',
          pickupName: 'Other Shop',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const openForTarget = makeRequest({
        id: 'rev-open-target',
        status: 'OPEN',
        delivery: {
          id: 'del-target',
          pickupName: 'Gyro House',
          createdAt: '2026-12-10T09:00:00.000Z',
        },
      });

      const found = openReviewFor(
        [
          withdrawnSameDelivery,
          answeredSameDelivery,
          generalOpen,
          otherDeliveryOpen,
          openForTarget,
        ],
        'del-target',
      );

      expect(found).toEqual(openForTarget);
    });
  });

  describe('findOpenReview', () => {
    it('caps pagination at 5 pages', () => {
      expect(OPEN_REVIEW_MAX_PAGES).toBe(5);
    });

    it('returns a match on page 1 without fetching later pages even when nextPage exists', async () => {
      const match = makeRequest({ id: 'rev-page-1' });
      const getPage = jest.fn().mockResolvedValueOnce(makePage([match], 1, 2));

      const result = await findOpenReview('del-1', getPage);

      expect(result).toEqual(match);
      expect(getPage).toHaveBeenCalledTimes(1);
      expect(getPage).toHaveBeenCalledWith(1);
    });

    it('reads pages in order until a match turns up on a later page and stops there', async () => {
      const unrelated = makeRequest({
        id: 'rev-other',
        delivery: {
          id: 'del-other',
          pickupName: 'Other',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const withdrawnSame = makeRequest({
        id: 'rev-withdrawn',
        status: 'WITHDRAWN',
        delivery: {
          id: 'del-target',
          pickupName: 'Target',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const matchOnPage3 = makeRequest({
        id: 'rev-page-3',
        status: 'OPEN',
        delivery: {
          id: 'del-target',
          pickupName: 'Target',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });

      const getPage = jest
        .fn()
        .mockResolvedValueOnce(makePage([unrelated], 1, 2))
        .mockResolvedValueOnce(makePage([withdrawnSame], 2, 3))
        .mockResolvedValueOnce(makePage([matchOnPage3], 3, 4));

      const result = await findOpenReview('del-target', getPage);

      expect(result).toEqual(matchOnPage3);
      expect(getPage.mock.calls).toEqual([[1], [2], [3]]);
    });

    it('finds a match on the 5th page', async () => {
      const matchOnPage5 = makeRequest({
        id: 'rev-page-5',
        delivery: {
          id: 'del-target',
          pickupName: 'Target',
          createdAt: '2026-12-10T08:00:00.000Z',
        },
      });
      const getPage = jest.fn(async (page: number) =>
        page === 5
          ? makePage([matchOnPage5], 5, 6)
          : makePage([], page, page + 1),
      );

      const result = await findOpenReview('del-target', getPage);

      expect(result).toEqual(matchOnPage5);
      expect(getPage.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
    });

    it('stops early and returns null when nextPage is null', async () => {
      const getPage = jest
        .fn()
        .mockResolvedValueOnce(makePage([], 1, 2))
        .mockResolvedValueOnce(makePage([], 2, null));

      const result = await findOpenReview('del-target', getPage);

      expect(result).toBeNull();
      expect(getPage.mock.calls).toEqual([[1], [2]]);
    });

    it('stops after 5 pages and never asks for a 6th page even when nextPage is 6', async () => {
      const getPage = jest.fn(async (page: number) =>
        makePage(
          [
            makeRequest({
              id: `rev-p${page}`,
              delivery: {
                id: `del-other-${page}`,
                pickupName: 'Other',
                createdAt: '2026-12-10T08:00:00.000Z',
              },
            }),
          ],
          page,
          page + 1,
        ),
      );

      const result = await findOpenReview('del-missing', getPage);

      expect(result).toBeNull();
      expect(getPage).toHaveBeenCalledTimes(OPEN_REVIEW_MAX_PAGES);
      expect(getPage.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
      expect(getPage).not.toHaveBeenCalledWith(6);
    });

    it('propagates errors when reading a page fails', async () => {
      const networkError = new Error('Network down');
      const getPage = jest
        .fn()
        .mockResolvedValueOnce(makePage([], 1, 2))
        .mockRejectedValueOnce(networkError);

      await expect(findOpenReview('del-target', getPage)).rejects.toThrow(
        'Network down',
      );
      expect(getPage.mock.calls).toEqual([[1], [2]]);
    });
  });
});
