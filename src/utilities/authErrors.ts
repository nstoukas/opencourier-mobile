import { AxiosError } from 'axios';
import i18n from '@app/localization/i18n';
import { errorCodeOf } from '@app/services/account/sessionEndNotice';

// What a logged out screen says after a failed request (spec 0039, AC-5, AC-6, AC-11; spec 0093, AC-9):
// a short title and a line, in plain words, never an HTTP code. `screen` picks what a status means there;
// 'load' is reading the rider, after a login or at launch.
export type AuthScreenKind = 'login' | 'forgot' | 'reset' | 'load';

export type AuthFailure = {
  // Yellow when nothing is wrong with what the rider typed: no signal.
  tone: 'red' | 'yellow';
  title: string;
  line: string;
};

export const authFailure = (
  key: string,
  tone: AuthFailure['tone'] = 'red',
): AuthFailure => ({
  tone,
  title: i18n.t(`translations:${key}`),
  line: i18n.t(`translations:${key}_line`),
});

export const authFailureOf = (
  error: unknown,
  screen: AuthScreenKind,
): AuthFailure => {
  // Spec 0051 (AC-2): the server's own words, which name how to reach the co-op.
  const { code, message } = errorCodeOf(error);
  if (code === 'ACCOUNT_DEACTIVATED') {
    return {
      tone: 'red',
      title: i18n.t('translations:session_deactivated_title'),
      line: message ?? i18n.t('translations:session_deactivated_body'),
    };
  }
  const status = (error as AxiosError | undefined)?.response?.status;
  if (status === undefined || (screen === 'load' && status === 401)) {
    // The request never got an answer: no signal, or the server is down. A 401 that comes this far while
    // reading the rider means the login could not be renewed for the same reason (a refusal logs out).
    return authFailure('auth_no_connection', 'yellow');
  }
  if (status === 429) {
    return authFailure('auth_too_many');
  }
  if (screen === 'login' && status === 403) {
    return authFailure('auth_wrong_login');
  }
  if (screen === 'forgot' && status === 503) {
    return authFailure('auth_reset_off');
  }
  // Every 400 on reset is about the code: the app checks the password's length itself before sending.
  if (screen === 'reset' && status === 400) {
    return authFailure('auth_wrong_code');
  }
  return authFailure('auth_other');
};
