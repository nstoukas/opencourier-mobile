import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { clearPrivacySeen } from './privacyNotice';
import { clearSavedQueries } from './queryPersistence';
import { clearRemovalNotices } from './removalNotice/removalNotice';
import { clearJobEditMarks } from './jobEdits/jobEditMarks';
import { clearJobEditedNotices } from './readyNotice/readyNotice';
import { clearJobFinishedNotices } from './jobFinished/jobFinished';
import { clearJobAcceptedNotices } from './jobAccepted/jobAccepted';
import { clearFoodOutcomeNotices } from './foodOutcomeNotice/foodOutcomeNotice';
import { clearSplitNotices } from './splitNotice/splitNotice';
import { clearDispatchStopNotices } from './dispatchStopNotice/dispatchStopNotice';
import { clearDismissedNotices } from './dismissedNotices';
import { clearSosNotices } from './sosSender';
import { Dialog, clearDialogs, showDialog } from './dialog';
import { clearDoneNotice } from './doneNotice';
import { clearOfferAnswerResult } from './offerAnswerResult';
import { clearChatSeen } from './chat/chatSeen';
import { clearChatNotice } from './chat/chatNotice';
import { clearChatOutgoing } from './chat/chatOutgoing';
import { clearReviewSeen } from './reviewSeen';
import { clearReviewNotice } from './reviewNotice';
import { clearComplaintNotice } from './complaintNotice';
import {
  clearSession,
  forgetLoginUnanswered,
  readAccessToken,
  readSession,
  writeSession,
} from './sessionStore';
import i18n from '@app/localization/i18n';
// `import type` brings in only the type, never the module itself, so this file
// does not build the shared HTTP client just by being imported (the offer
// alert's own client uses it too).
import type { UClient } from './Client';
import { QueryKeys } from '@app/utilities/queryKeys';
import { queryClient } from './queryClient';
import { cancelAllOfferAlerts } from './offerPush/offerAlert';
import { clearStatementFiles } from './statements/statementsApi';
import { clearPickedPhotoFiles } from './complaintPhotoFiles';
import { clearAddressNotesRulesSeen } from './addressNotesRules';
import { clearDeclineFailed } from './offerPush/answeredOffers';
import { StackActions } from '@react-navigation/native';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { SessionEndNotice, noticeForRefusal } from './account/sessionEndNotice';

// Keeps a rider's login alive (row 66). The backend answers 401 when the access
// token has expired; the app then asks for a new one with the refresh token it
// saved at login and sends the request again. When the backend refuses the
// refresh token too, the session is over: the app logs the rider out and says why.

// The requests the session itself is made of. A 401 from these means a wrong
// password or a refused refresh token, never an access token to renew. Nor is there anything to renew
// while logging out (spec 0117).
const SESSION_PATHS = ['auth/login', 'auth/refresh-tokens', 'auth/logout'];

// True for a request to one of those paths. The end of the path must match, so
// a later `auth/login-history` would not count as `auth/login`.
const isSessionPath = (url: string | undefined): boolean => {
  const path = (url ?? '').split('?')[0];
  return SESSION_PATHS.some(sessionPath => path.endsWith(sessionPath));
};

// The request's own settings, plus a mark so each request is retried once only.
type RetriableConfig = InternalAxiosRequestConfig & {
  sessionRetried?: boolean;
};

type RefreshResponse = {
  result: { session: { accessToken: string; refreshToken: string } };
};

let refreshing: Promise<string> | null = null;
let ending: Promise<void> | null = null;

// Spec 0117 (row 428 review): the rider chose to log out. From then on the server refuses this phone, and a request
// still on its way must not read as "You were signed out". True until the next login saves its tokens.
let leaving = false;
export const markLoggingOut = (): void => {
  leaving = true;
};

// Saves both tokens of a fresh session and puts the access token on every
// request from now on.
// Spec 0051 (row 108 review): a counter that goes up each time new tokens are saved, so the live
// connection reopens with them (a password change closes this phone's socket too).
let tokensSaved = 0;
const tokenListeners = new Set<() => void>();
export const getTokensSaved = (): number => tokensSaved;
export const subscribeTokensSaved = (listener: () => void): (() => void) => {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
};

// What the rider was told about the session that ended, until the next login (spec 0093, AC-13). `read`
// once they answered it.
let told: { why: boolean; read: boolean; dialog: Dialog } | null = null;

const endedWords = (
  notice: SessionEndNotice | null,
): { title: string; body: string } => {
  if (notice?.kind === 'deactivated') {
    return {
      title: i18n.t('translations:session_deactivated_title'),
      // The server's words name how to reach the co-op.
      body: notice.message ?? i18n.t('translations:session_deactivated_body'),
    };
  }
  if (notice?.kind === 'signedOut') {
    return {
      title: i18n.t('translations:session_signed_out_title'),
      body: i18n.t('translations:session_signed_out_body'),
    };
  }
  if (notice?.kind === 'unreadable') {
    return {
      title: i18n.t('translations:session_ended_title'),
      body: i18n.t('translations:session_unreadable_body'),
    };
  }
  const key = notice ? 'session_credentials' : 'session_ended';
  return {
    title: i18n.t(`translations:${key}_title`),
    body: i18n.t(`translations:${key}_body`),
  };
};

// Several requests can be refused one after the other, and only the first may know why. It is said once,
// and a reason that comes later is still said. Each refusal also clears the old dialogs, so one the rider
// has not answered yet is put back.
const tellSessionEnded = (notice: SessionEndNotice | null): void => {
  if (told && (told.why || !notice)) {
    if (!told.read) {
      showDialog(told.dialog);
    }
    return;
  }
  const markRead = () => {
    if (told) {
      told.read = true;
    }
  };
  told = {
    why: !!notice,
    read: false,
    dialog: {
      ...endedWords(notice),
      buttons: [
        { text: i18n.t('translations:session_notice_ok'), onPress: markRead },
      ],
      onDismiss: markRead,
    },
  };
  showDialog(told.dialog);
};

export const saveSession = async (
  accessToken: string,
  refreshToken: string,
  http: UClient,
): Promise<void> => {
  leaving = false;
  http.defaults.headers.common.Authorization = `Bearer ${accessToken}`;
  await writeSession(accessToken, refreshToken);
  tokensSaved += 1;
  told = null;
  tokenListeners.forEach(listener => listener());
};

// Spec 0051 (row 108 review): while the rider's own password change runs, the server already refuses the
// old token. A request refused in that moment waits for the change and retries with the new token,
// instead of ending the session.
let credentialChange: Promise<unknown> | null = null;
export const whileChangingCredentials = async <T>(
  work: Promise<T>,
): Promise<T> => {
  credentialChange = work;
  try {
    return await work;
  } finally {
    if (credentialChange === work) {
      credentialChange = null;
    }
  }
};

// Asks the backend for a new access token. Requests that fail together share
// one refresh, so the refresh token is spent once.
export const refreshSession = (http: UClient): Promise<string> => {
  if (!refreshing) {
    refreshing = (async () => {
      const session = await readSession();
      if (session.state === 'unreadable') {
        // Not a refusal (`isRefused`), so nothing is cleared: only the first screen may give up on a login the phone
        // can't unlock (spec 0118, AC-7).
        throw new Error('The saved login could not be unlocked');
      }
      const refreshToken =
        session.state === 'signedIn' ? session.refreshToken : null;
      if (!refreshToken) {
        throw new Error('No refresh token saved');
      }
      const base = (http.defaults.baseURL ?? '').replace(/\/$/, '');
      // A plain axios call, not `http`, so this request never comes back
      // through the interceptor below. Only the session is read from the
      // answer, nothing else the backend sends with it.
      const { data } = await axios.post<RefreshResponse>(
        `${base}/auth/refresh-tokens`,
        undefined,
        { headers: { 'x-refresh-token': refreshToken }, timeout: 10000 },
      );
      const { accessToken, refreshToken: nextRefreshToken } =
        data.result.session;
      // The rider logged out while this was on its way: its tokens must not log them in again.
      if (leaving) {
        throw new Error('Logged out while renewing the session');
      }
      await saveSession(accessToken, nextRefreshToken, http);
      return accessToken;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
};

// The backend answered and said no (the refresh token is expired, wrong or
// missing: any 4xx), as opposed to no answer at all (no signal, a timeout, a
// server error, or 408 and 429, which mean "try again later").
const isRefused = (error: unknown): boolean => {
  if (error instanceof Error && error.message === 'No refresh token saved') {
    return true;
  }
  const status = (error as AxiosError)?.response?.status;
  return (
    status !== undefined &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  );
};

// Forgets the logged in rider on this phone, with no request to any server:
// the login, the saved deliveries and every per rider note. Shared by a
// refused renewal (below) and the first start after an instance build (row 17,
// spec 0039, AC-3). The waiting job steps are not touched here.
// `keepFailedDeclines` leaves the marks of the offers whose alert Decline failed (spec 0118, AC-7, AC-8).
export const clearRiderDataOnPhone = async (
  http: UClient,
  { keepFailedDeclines = false }: { keepFailedDeclines?: boolean } = {},
): Promise<void> => {
  await clearSession();
  http.defaults.headers.common.Authorization = undefined;
  // Nothing may keep ringing on a phone nobody is logged in on.
  await cancelAllOfferAlerts().catch(() => undefined);
  // The emergency contact is another person's name and phone: dropped, not read again (spec 0089, AC-9).
  queryClient.removeQueries({ queryKey: [QueryKeys.emergencyContact] });
  // With no user the app shows its logged out screens again.
  queryClient.resetQueries();
  // No other rider may see these deliveries (spec 0009, AC-11). The rider's
  // waiting job steps stay: they are sent at their next login (AC-8).
  await clearSavedQueries();
  // Nor the last rider's removal answers (spec 0035).
  clearRemovalNotices();
  // Nor which jobs their restaurant changed, nor those notices (row 164).
  clearJobEditMarks();
  await clearJobEditedNotices();
  // Nor the notices that dispatch finished a job for them (spec 0055).
  await clearJobFinishedNotices();
  // Nor the notices that dispatch accepted an order for them (row 368).
  await clearJobAcceptedNotices();
  // Nor the notices that dispatch recorded what happened to their cancelled food (spec 0081).
  await clearFoodOutcomeNotices();
  clearSplitNotices();
  // Nor a dispatch stop notice sent to them (row 207).
  clearDispatchStopNotices();
  // Nor which of Home's notices they closed (spec 0084, AC-17).
  clearDismissedNotices();
  // Nor what their last answer to an offer ran into (spec 0085).
  clearOfferAnswerResult();
  clearDoneNotice();
  // Nor a question asked of them (spec 0086).
  clearDialogs();
  clearSosNotices();
  // Nor what they had seen of their chat (spec 0034), its notice in the shade, or the lines
  // they wrote that were never sent (review of 2026-11-18).
  await clearChatSeen();
  clearChatNotice();
  clearChatOutgoing();
  // Nor which review answers they had opened, nor the answer notice in the shade (spec 0038),
  // as logging out does.
  await clearReviewSeen().catch(() => undefined);
  clearReviewNotice();
  // Nor the notice of a complaint waiting for their reply (spec 0052), as logging out does.
  clearComplaintNotice();
  // Nor the statements they downloaded (spec 0050, row 76 review).
  await clearStatementFiles();
  // Nor the picker's copies of complaint photos (row 83 review), as logging out does.
  await clearPickedPhotoFiles();
  // Nor whether they had seen the address notes rules (spec 0053), as logging out does.
  await clearAddressNotesRulesSeen().catch(() => undefined);
  // Nor the offers whose alert Decline failed (row 131), as logging out does.
  if (!keepFailedDeclines) {
    await clearDeclineFailed().catch(() => undefined);
  }
  // Nor which privacy notice this phone showed them (spec 0078 review), as logging out does.
  await clearPrivacySeen().catch(() => undefined);
};

// Logs the rider out on this phone after the backend refused to renew the
// session, and tells them why. The server calls that logging out normally
// makes (going Offline, removing this phone from push) cannot work without a
// session; an offer left with this rider still ends at its deadline.
// Spec 0051 (AC-9): `notice` says why when the server named the reason (a deactivated account, or the
// password or login email changed).
export const endExpiredSession = (
  http: UClient,
  notice: SessionEndNotice | null = null,
): Promise<void> => {
  // Their own log out clears the phone, and there is nothing to tell them.
  if (leaving) {
    return Promise.resolve();
  }
  if (!ending) {
    ending = (async () => {
      // A clean up that fails half way must not leave the rider on the first screen with no word (spec 0118, AC-8).
      await clearRiderDataOnPhone(http, {
        // A login that couldn't be unlocked may have made that Decline fail. Auto accept must not take the offer once the
        // rider signs in again. Each mark names one offer, so it can't touch another rider's.
        keepFailedDeclines: notice?.kind === 'unreadable',
      }).catch(error =>
        console.log('Could not clear all the rider data', String(error)),
      );
      forgetLoginUnanswered();
      // Opening the app with an expired session leaves it on the splash screen,
      // which only looks for a token when it first appears: move on from it.
      if (
        navigationRef.isReady() &&
        navigationRef.getCurrentRoute()?.name === RootScreen.Loading
      ) {
        // Replaced, not pushed, so Back on Login does not return to the splash
        // screen (review of 2026-11-19). `StackActions.replace` builds that step
        // for a ref, which has no `replace` of its own.
        navigationRef.dispatch(StackActions.replace(RootScreen.Auth));
      }
      tellSessionEnded(notice);
    })().finally(() => {
      ending = null;
    });
  }
  return ending;
};

// What the client does with a failed request: renew and retry it once on a
// 401, end the session if renewing is refused, and pass every other error on.
export const onResponseError =
  (http: UClient) =>
  async (error: AxiosError): Promise<unknown> => {
    const config = error.config as RetriableConfig | undefined;
    if (
      error.response?.status !== 401 ||
      !config ||
      config.sessionRetried ||
      leaving ||
      isSessionPath(config.url) ||
      // Sent with no token: nobody was logged in, so there is nothing to renew.
      !config.headers?.Authorization
    ) {
      return Promise.reject(error);
    }
    config.sessionRetried = true;
    if (credentialChange) {
      await credentialChange.catch(() => undefined);
      const fresh = await readAccessToken();
      if (fresh && config.headers.Authorization !== `Bearer ${fresh}`) {
        config.headers.Authorization = `Bearer ${fresh}`;
        return http(config);
      }
    }
    try {
      const accessToken = await refreshSession(http);
      config.headers.Authorization = `Bearer ${accessToken}`;
      return http(config);
    } catch (refreshError) {
      if (isRefused(refreshError)) {
        await endExpiredSession(http, noticeForRefusal(refreshError));
      }
      return Promise.reject(error);
    }
  };

// Called once when the app starts (App.tsx).
export const installSessionRefresh = (http: UClient): number =>
  http.interceptors.response.use(response => response, onResponseError(http));
