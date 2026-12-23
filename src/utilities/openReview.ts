import { PagedList, ReviewRequest } from '@app/types/types';

// Row 229, spec 0090 (AC-18): the rider's newest review request about one delivery, unless they withdrew it. The server
// sends the newest first and keeps at most one open request per rider and delivery, so an open one always comes first.
export const reviewOf = (
  requests: ReviewRequest[],
  deliveryId: string,
): ReviewRequest | null =>
  requests.find(
    request =>
      request.status !== 'WITHDRAWN' && request.delivery?.id === deliveryId,
  ) ?? null;

// How many pages the job page reads at most, at the server's largest page size: 500 requests. A rider
// with more than that and an older open request sees "Ask for a review" again, and the server's 409
// still refuses the second one, so nothing is lost but the shortcut.
export const REVIEW_MAX_PAGES = 5;

// Reads the rider's requests page by page, newest first, until one about this delivery turns
// up or there are no more pages. `getPage` is the service call, passed in so this stays a plain
// function a test can drive with any pages it likes.
export const findReviewOf = async (
  deliveryId: string,
  getPage: (page: number) => Promise<PagedList<ReviewRequest>>,
): Promise<ReviewRequest | null> => {
  for (let page = 1; page <= REVIEW_MAX_PAGES; page++) {
    const result = await getPage(page);
    const review = reviewOf(result.data, deliveryId);
    if (review) {
      return review;
    }
    if (!result.pagination?.nextPage) {
      return null;
    }
  }
  return null;
};
