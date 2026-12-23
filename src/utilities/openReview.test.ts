import { PagedList, ReviewRequest } from '@app/types/types';
import { findReviewOf } from './openReview';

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

// Spec 0090 (AC-18): the job page shows the newest request about the delivery that the rider did not
// withdraw, open or answered.
describe('openReview utilities (row 229, spec 0090)', () => {
  const find = (requests: ReviewRequest[]) =>
    findReviewOf('del-1', async () => makePage(requests, 1, null));

  const about = (id: string) => ({
    id,
    pickupName: 'Souvlaki Bar',
    createdAt: '2026-12-10T09:00:00.000Z',
  });

  describe('which request counts', () => {
    it('returns the open request about the delivery', async () => {
      const open = makeRequest({ id: 'rev-open' });
      await expect(find([open])).resolves.toEqual(open);
    });

    it('returns an answered one too', async () => {
      const answered = makeRequest({ id: 'rev-answered', status: 'ANSWERED' });
      await expect(find([answered])).resolves.toEqual(answered);
    });

    it('takes the newest, which the server sends first', async () => {
      const open = makeRequest({ id: 'rev-new-open' });
      const old = makeRequest({ id: 'rev-old', status: 'ANSWERED' });
      await expect(find([open, old])).resolves.toEqual(open);
    });

    it('passes over a withdrawn one, even a newer one', async () => {
      const withdrawn = makeRequest({ id: 'rev-w', status: 'WITHDRAWN' });
      const answered = makeRequest({ id: 'rev-a', status: 'ANSWERED' });
      await expect(find([withdrawn, answered])).resolves.toEqual(answered);
      await expect(find([withdrawn])).resolves.toBeNull();
    });

    it('passes over requests about another delivery and general ones', async () => {
      await expect(
        find([
          makeRequest({ id: 'rev-other', delivery: about('del-other') }),
          makeRequest({ id: 'rev-general', delivery: null }),
        ]),
      ).resolves.toBeNull();
    });

    it('returns null for an empty list', async () => {
      await expect(find([])).resolves.toBeNull();
    });
  });

  describe('findReviewOf: paging', () => {
    it('returns a match on page 1 without fetching later pages even when nextPage exists', async () => {
      const match = makeRequest({ id: 'rev-page-1' });
      const getPage = jest.fn().mockResolvedValueOnce(makePage([match], 1, 2));

      const result = await findReviewOf('del-1', getPage);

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

      const result = await findReviewOf('del-target', getPage);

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

      const result = await findReviewOf('del-target', getPage);

      expect(result).toEqual(matchOnPage5);
      expect(getPage.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
    });

    it('stops early and returns null when nextPage is null', async () => {
      const getPage = jest
        .fn()
        .mockResolvedValueOnce(makePage([], 1, 2))
        .mockResolvedValueOnce(makePage([], 2, null));

      const result = await findReviewOf('del-target', getPage);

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

      const result = await findReviewOf('del-missing', getPage);

      expect(result).toBeNull();
      expect(getPage).toHaveBeenCalledTimes(5);
      expect(getPage.mock.calls).toEqual([[1], [2], [3], [4], [5]]);
      expect(getPage).not.toHaveBeenCalledWith(6);
    });

    it('propagates errors when reading a page fails', async () => {
      const networkError = new Error('Network down');
      const getPage = jest
        .fn()
        .mockResolvedValueOnce(makePage([], 1, 2))
        .mockRejectedValueOnce(networkError);

      await expect(findReviewOf('del-target', getPage)).rejects.toThrow(
        'Network down',
      );
      expect(getPage.mock.calls).toEqual([[1], [2]]);
    });
  });
});
