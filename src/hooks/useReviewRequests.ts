import axios from 'axios';
import { useTranslation } from 'react-i18next';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { services } from '@app/services/service';
import {
  REVIEW_MAX_PAGE_SIZE,
  SendReviewInput,
} from '@app/services/reviewService';
import { useReviewSeen } from '@app/services/reviewSeen';
import { showDialog } from '@app/services/dialog';
import { ReviewRequest } from '@app/types/types';
import { coopDayAndClock } from '@app/utilities/dateLabels';
import { findReviewOf } from '@app/utilities/openReview';
import { QueryKeys } from '@app/utilities/queryKeys';
import { OutcomeWords } from './useFormOutcome';
import { serverMessage } from './useMoveDropoffPin';
import { currentLanguage } from '@app/localization/appLanguage';

// Spec 0038: the explanation page, the rider's review requests and what changed. None of these is
// saved to disk (`queryPersistence.ts` keeps only the keys it lists), so the page always shows the
// settings in effect when it opens (AC-11).

export const useHowItWorks = () =>
  useQuery({
    // The language is in the key, so switching it in Settings fetches the page again in that language (row 137).
    queryKey: [QueryKeys.howItWorks, currentLanguage()],
    queryFn: () => services.reviewService.getHowItWorks(currentLanguage()),
    // Fetched again each time the page opens: a representative may have changed a setting.
    staleTime: 0,
  });

// Pages of the rider's own requests, newest first (AC-8). `fetchNextPage` reads the next one.
export const useReviewRequests = () =>
  useInfiniteQuery({
    queryKey: [QueryKeys.reviewRequests],
    queryFn: ({ pageParam }) =>
      services.reviewService.getReviewRequests(pageParam),
    initialPageParam: 1,
    getNextPageParam: last => last.pagination?.nextPage ?? undefined,
  });

export const isNewAnswer = (
  request: ReviewRequest,
  seen: string[] | undefined,
): boolean =>
  request.status === 'ANSWERED' &&
  seen !== undefined &&
  !seen.includes(request.id);

// Spec 0038: an answered review request this phone has not shown yet. Earnings and Account mark it.
export const useHasNewReviewAnswer = (): boolean => {
  const { data } = useReviewRequests();
  const seen = useReviewSeen();
  return (data?.pages ?? []).some(page =>
    page.data.some(request => isNewAnswer(request, seen)),
  );
};

// Row 229: the rider's newest review request about this delivery that they did not withdraw, for the job page. Its
// key starts with the list's, so sending or withdrawing (both invalidate `reviewRequests`) reads it
// again. Never saved to disk, like the list: an open request may have been answered since.
export const useReviewOf = (deliveryId: string) =>
  useQuery({
    queryKey: [QueryKeys.reviewRequests, 'about', deliveryId],
    queryFn: () =>
      findReviewOf(deliveryId, page =>
        services.reviewService.getReviewRequests(page, REVIEW_MAX_PAGE_SIZE),
      ),
    staleTime: 0,
    // One retry, not React Query's three: the Ask button waits for this read, so a failing list must
    // give it back within seconds (review M1). Pulling the page down reads it again.
    retry: 1,
  });

// Pages of "What changed" (AC-13), newest first.
export const useSettingChanges = () =>
  useInfiniteQuery({
    queryKey: [QueryKeys.settingChanges, currentLanguage()],
    queryFn: ({ pageParam }) =>
      services.reviewService.getSettingChanges(pageParam, currentLanguage()),
    initialPageParam: 1,
    getNextPageParam: last => last.pagination?.nextPage ?? undefined,
  });

// AC-1, AC-2. Online only: a request is not queued for later. A 409 (a request about this delivery is
// already open) gets the app's own sentence, since the server's names the request by its id; any other
// refusal shows the server's sentence.
// The words go to the form, or to a dialog once the rider has left it (spec 0091, AC-5, AC-6).
export const useSendReviewRequest = (
  tellSent: (words: OutcomeWords) => void,
  tellFailure: (words: OutcomeWords) => void,
) => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: (input: SendReviewInput) =>
      services.reviewService.sendReviewRequest(input),
    // Say it went, and by when a person answers, so the rider does not send it again.
    onSuccess: sent => {
      tellSent({
        title: t('translations:review_sent_title'),
        line: sent?.dueAt
          ? t('translations:review_due', {
              when: coopDayAndClock(Date.parse(sent.dueAt)),
            })
          : undefined,
      });
    },
    onError: error => {
      // The message only: the whole error would print the rider's token, and the note.
      console.log(
        'Could not send the review request',
        (error as Error)?.message,
      );
      if (axios.isAxiosError(error) && error.response?.status === 409) {
        tellFailure({
          title: t('translations:review_already_open'),
          line: t('translations:review_send_already_open'),
          calm: true,
        });
        return;
      }
      const answered = axios.isAxiosError(error) && !!error.response;
      tellFailure({
        title: t('translations:review_send_failed_title'),
        line: answered
          ? serverMessage(error) ?? t('translations:review_send_failed')
          : t('translations:review_send_no_connection'),
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [QueryKeys.reviewRequests] });
    },
  });
};

// AC-8: the rider withdraws an open request, after a confirm.
export const useWithdrawReviewRequest = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: (id: string) =>
      services.reviewService.withdrawReviewRequest(id),
    onError: error => {
      console.log(
        'Could not withdraw the review request',
        (error as Error)?.message,
      );
      const answered = axios.isAxiosError(error) && !!error.response;
      showDialog({
        title: t('translations:review_withdraw_failed_title'),
        body: !answered
          ? t('translations:review_send_no_connection')
          : serverMessage(error) ?? t('translations:review_send_failed'),
      });
    },
    // Returning the promise makes React Query wait for the reread, so `isPending` (and the disabled
    // Withdraw button) lasts until the card has changed and a second tap cannot hit a closed request.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: [QueryKeys.reviewRequests] }),
  });

  const confirmWithdraw = (id: string) => {
    showDialog({
      title: t('translations:review_withdraw_title'),
      body: t('translations:review_withdraw_body'),
      buttons: [
        {
          text: t('translations:review_withdraw_confirm'),
          onPress: () => mutation.mutate(id),
        },
        { text: t('translations:review_withdraw_keep'), tone: 'cancel' },
      ],
    });
  };

  return { confirmWithdraw, isPending: mutation.isPending };
};
