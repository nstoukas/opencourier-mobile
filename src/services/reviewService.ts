import type { AppLanguage } from '@app/localization/appLanguage';
import {
  HowItWorks,
  PagedList,
  ReviewRequest,
  ReviewTopic,
  SettingChangeLine,
} from '@app/types/types';
import { UClient } from './Client';

export type SendReviewInput = {
  topic: ReviewTopic;
  note: string;
  // Left out for a general request.
  deliveryId?: string;
};

export interface ReviewService {
  sendReviewRequest: (input: SendReviewInput) => Promise<ReviewRequest>;
  getReviewRequests: (
    page: number,
    perPage?: number,
  ) => Promise<PagedList<ReviewRequest>>;
  withdrawReviewRequest: (id: string) => Promise<ReviewRequest>;
  getHowItWorks: (language?: AppLanguage) => Promise<HowItWorks>;
  getSettingChanges: (
    page: number,
    language?: AppLanguage,
  ) => Promise<PagedList<SettingChangeLine>>;
}

export const REVIEW_PAGE_SIZE = 20;
// The most the server sends on one page (its `perPage` limit). Row 229's job page asks for this many.
export const REVIEW_MAX_PAGE_SIZE = 100;

// Spec 0038: review requests, the explanation page and what changed. Every response is wrapped by
// the backend as { error, result }. The rider's note goes only to this route, never to a log.
const reviewService = (client: UClient): ReviewService => {
  const sendReviewRequest = async (
    input: SendReviewInput,
  ): Promise<ReviewRequest> => {
    const { data } = await client.post('review-requests', input);
    return data.result;
  };

  // `perPage` defaults to the list's own page size; the job page asks for bigger pages (row 229).
  const getReviewRequests = async (
    page: number,
    perPage: number = REVIEW_PAGE_SIZE,
  ): Promise<PagedList<ReviewRequest>> => {
    const { data } = await client.get('review-requests', {
      params: { page, perPage },
    });
    return data.result;
  };

  const withdrawReviewRequest = async (id: string): Promise<ReviewRequest> => {
    const { data } = await client.post(`review-requests/${id}/withdraw`);
    return data.result;
  };

  // Row 137: the server words the page in the app's language ("el" or "en"); left out, it reads English.
  const getHowItWorks = async (language?: AppLanguage): Promise<HowItWorks> => {
    const { data } = await client.get('how-it-works', {
      params: language ? { lang: language } : undefined,
    });
    return data.result;
  };

  // Row 137: the "What changed" lines in the app's language, like the page above them.
  const getSettingChanges = async (
    page: number,
    language?: AppLanguage,
  ): Promise<PagedList<SettingChangeLine>> => {
    const { data } = await client.get('setting-changes', {
      params: language
        ? { page, perPage: REVIEW_PAGE_SIZE, lang: language }
        : { page, perPage: REVIEW_PAGE_SIZE },
    });
    return data.result;
  };

  return {
    sendReviewRequest,
    getReviewRequests,
    withdrawReviewRequest,
    getHowItWorks,
    getSettingChanges,
  };
};

export default reviewService;
