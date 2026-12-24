import React, { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import type { AxiosError } from 'axios';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { WarningCircleIcon } from 'phosphor-react-native/src/icons/WarningCircle';
import { AuthScreen, AuthScreenProp } from '@app/navigation/auth/types';
import { Button, ButtonType } from '@app/components/Button/Button';
import { CodeField } from '@app/components/CodeField/CodeField';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { TextField } from '@app/components/TextField/TextField';
import { services } from '@app/services/service';
import { markJustLoggedIn } from '@app/services/afterLogin';
import useUser from '@app/hooks/useUser';
import { AuthPage } from '../AuthPage';
import { sendLanguageToServer } from '@app/localization/languageApi';
import { pageStyles } from '@app/styles/page';
import { authFailureOf } from '@app/utilities/authErrors';

type Props = AuthScreenProp<AuthScreen.EnterCode>;

// How long before "Send a new code" works (AC-6): the server makes at most one
// code a minute per account, so an earlier ask would only be ignored.
const RESEND_WAIT_SECONDS = 60;

// The rules the server checks too (AC-10, AC-11). Checked here first, so a
// malformed code or password never costs one of the code's five tries.
export const isCodeComplete = (code: string): boolean => /^\d{6}$/.test(code);
export const isNewPasswordLongEnough = (password: string): boolean =>
  password.length >= 8 && password.length <= 72;

// The HTTP status of a failed request, or undefined when no answer came.
const statusOf = (error: unknown): number | undefined =>
  (error as AxiosError | null)?.response?.status;

const secondsLeft = (sentAt: number, now: number): number =>
  Math.max(0, RESEND_WAIT_SECONDS - Math.floor((now - sentAt) / 1000));

// Types the emailed code and a new password, then logs in (row 17, spec 0039,
// AC-6, AC-10, AC-11; spec 0093, AC-12). The reset signs every other phone out.
export const EnterCode = ({ navigation, route }: Props) => {
  const { email } = route.params;
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  // The countdown is worked out from when the last code was asked for, so it
  // stays right while the app is in the background.
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const wait = secondsLeft(sentAt, now);

  // The code of a try that got no answer. The server may have done it all the same, and then the code is spent.
  const [lostCode, setLostCode] = useState<string | null>(null);
  const reset = useMutation({
    mutationFn: services.userService.resetPassword,
    onError: (error, sent) => {
      // 502 and 504 come from a proxy in front of the server: the server's own answer was lost too.
      if ([undefined, 502, 504].includes(statusOf(error))) {
        setLostCode(sent.code);
      }
    },
    onSuccess: () => {
      markJustLoggedIn();
      // The server words this rider's emails in the phone's language (spec 0054, decision 47.34).
      sendLanguageToServer();
    },
  });
  // Once the new session is saved, loading the user opens the main app. From then on the code is spent,
  // so the button never sends it again: it waits for the user, and if that load fails (no signal), it
  // loads the user again instead (review of 2026-11-19).
  const resetDone = reset.data !== undefined;
  const { isUserError, refetchUser } = useUser(resetDone);

  const resend = useMutation({
    mutationFn: services.userService.forgotPassword,
    onSuccess: () => {
      setSentAt(Date.now());
      setNow(Date.now());
      setResent(true);
    },
  });

  const canSubmit =
    !resetDone &&
    isCodeComplete(code) &&
    isNewPasswordLongEnough(password) &&
    !reset.isPending;
  const submit = () => {
    // The box at the top is about the newest try only, whichever of the two buttons it was.
    resend.reset();
    setResent(false);
    reset.mutate({ email, code, password });
  };
  const sendAgain = () => {
    reset.reset();
    setResent(false);
    resend.mutate(email);
  };
  // Row 382: only this phone knows an earlier try was lost, so the server tells a stranger no more than before.
  const mayBeDone =
    statusOf(reset.error) === 400 && reset.variables?.code === lostCode;
  const failure = mayBeDone
    ? null
    : reset.error
    ? authFailureOf(reset.error, 'reset')
    : resend.error
    ? authFailureOf(resend.error, 'forgot')
    : null;
  const notLoaded = resetDone && isUserError;

  return (
    <AuthPage
      title={t('translations:enter_code_title')}
      onBack={() => navigation.goBack()}
      failure={failure}
      message={
        mayBeDone ? (
          <StatusBox
            tone="yellow"
            icon={WarningCircleIcon}
            title={t('translations:reset_maybe_title')}
            line={t('translations:reset_maybe_line')}
            announce
          />
        ) : notLoaded ? (
          <StatusBox
            tone="yellow"
            icon={WarningCircleIcon}
            title={t('translations:reset_done_title')}
            line={t('translations:reset_done_line')}
            announce
          />
        ) : resent ? (
          <StatusBox
            tone="green"
            icon={CheckCircleIcon}
            title={t('translations:code_sent_again')}
            announce
          />
        ) : null
      }
      button={
        notLoaded
          ? {
              title: t('translations:removal_try_again'),
              onPress: () => refetchUser(),
            }
          : {
              title: t('translations:set_password_and_log_in'),
              onPress: submit,
              disabled: !canSubmit,
              busy: reset.isPending || resetDone,
            }
      }>
      <Text style={pageStyles.body}>
        {t('translations:enter_code_body', { email })}
      </Text>
      <CodeField value={code} onChange={setCode} />
      <TextField
        value={password}
        label={t('translations:new_password')}
        hint={t('translations:new_password_hint')}
        onChangeText={setPassword}
        secureTextEntry
        maxLength={72}
        autoCorrect={false}
        autoComplete="password-new"
        textContentType="newPassword"
        onSubmitEditing={() => canSubmit && submit()}
      />
      <Button
        type={ButtonType.white}
        title={
          wait > 0
            ? t('translations:send_new_code_in', { seconds: wait })
            : t('translations:send_new_code')
        }
        onPress={sendAgain}
        disabled={wait > 0 || resend.isPending || resetDone}
      />
      <Text style={pageStyles.small}>{t('translations:code_no_mail')}</Text>
    </AuthPage>
  );
};
