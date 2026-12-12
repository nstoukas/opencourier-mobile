import { PagedList, ReviewRequest } from '@app/types/types';

// Row 229: the rider's open review request about one delivery, or null. The server keeps at most one
// open request per rider and delivery (a second is refused with a 409), so the first match is the one.
export const openReviewFor = (
  requests: ReviewRequest[],
  deliveryId: string,
): ReviewRequest | null =>
  requests.find(
    request => request.status === 'OPEN' && request.delivery?.id === deliveryId,
  ) ?? null;

// How many pages the job page reads at most, at the server's largest page size: 500 requests. A rider
// with more than that and an older open request sees "Ask for a review" again, and the server's 409
// still refuses the second one, so nothing is lost but the shortcut.
export const OPEN_REVIEW_MAX_PAGES = 5;

// Reads the rider's requests page by page, newest first, until the open one about this delivery turns
// up or there are no more pages. `getPage` is the service call, passed in so this stays a plain
// function a test can drive with any pages it likes.
export const findOpenReview = async (
  deliveryId: string,
  getPage: (page: number) => Promise<PagedList<ReviewRequest>>,
): Promise<ReviewRequest | null> => {
  for (let page = 1; page <= OPEN_REVIEW_MAX_PAGES; page++) {
    const result = await getPage(page);
    const open = openReviewFor(result.data, deliveryId);
    if (open) {
      return open;
    }
    if (!result.pagination?.nextPage) {
      return null;
    }
  }
  return null;
};
