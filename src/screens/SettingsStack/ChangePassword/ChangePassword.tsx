import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import messaging from '@react-native-firebase/messaging';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormPage } from '@app/components/FormPage/FormPage';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { useStillOpen } from '@app/hooks/useStillOpen';
import { showDialog } from '@app/services/dialog';
import { pageStyles } from '@app/styles/page';
import { TextField } from '@app/components/TextField/TextField';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { changePassword } from '@app/services/account/accountApi';
import { refusalText } from '@app/localization/serverText';
import { errorCodeOf } from '@app/services/account/sessionEndNotice';

type Props = MainScreenProp<MainScreens.ChangePassword>;

// The backend's rule (spec 0013): 8 to 72 characters.
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

// This phone's push token, so it keeps its offer pushes; none on a phone without Firebase (a missing token
// only means the server removes this phone's device too, and the next start registers it again).
const thisPhonesPushToken = async (): Promise<string | undefined> => {
  try {
    return (await messaging().getToken()) || undefined;
  } catch {
    return undefined;
  }
};

// Spec 0051 (AC-8, cross check 13): the rider changes their own password after giving the current one.
// The server signs out their other phones and answers with fresh tokens for this one.
export const ChangePassword = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const lengthOk = next.length >= PASSWORD_MIN && next.length <= PASSWORD_MAX;
  // Each field says what is wrong once the rider has left it, not from the first letter.
  const [leftNext, setLeftNext] = useState(false);
  const [leftAgain, setLeftAgain] = useState(false);
  const mismatch =
    again.length > 0 &&
    again !== next &&
    (leftAgain || again.length >= Math.max(next.length, PASSWORD_MIN));
  const [done, setDone] = useState(false);
  const stillOpen = useStillOpen();
  const canSave = current.length > 0 && lengthOk && again === next && !busy;

  const save = async () => {
    if (!canSave) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await changePassword({
        currentPassword: current,
        newPassword: next,
        pushToken: await thisPhonesPushToken(),
      });
      if (stillOpen()) {
        setDone(true);
      } else {
        // The rider went back before the answer came.
        showDialog({
          title: t('translations:password_changed'),
          body: t('translations:password_changed_line'),
        });
      }
    } catch (failure) {
      // Why, in the rider's language (wrong current password, the same password, too many tries) when it sent one.
      const why =
        refusalText(errorCodeOf(failure)) ?? t('translations:try_again_line');
      if (stillOpen()) {
        setError(why);
      } else {
        showDialog({
          title: t('translations:password_change_failed'),
          body: why,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const goBack = () => navigation.goBack();
  const rules = t('translations:password_rules', {
    min: PASSWORD_MIN,
    max: PASSWORD_MAX,
  });

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:change_password')} onBack={goBack} />
      {done ? (
        <FormPage
          button={{
            title: t('translations:session_notice_ok'),
            onPress: goBack,
          }}>
          <EmptyPage
            icon={CheckCircleIcon}
            title={t('translations:password_changed')}
            line={t('translations:password_changed_line')}
            testID="password-changed"
          />
        </FormPage>
      ) : (
        <FormPage
          message={
            error ? (
              <StatusBox
                tone="red"
                redWords
                icon={XCircleIcon}
                title={t('translations:password_change_failed')}
                line={error}
                announce
                testID="change-password-error"
              />
            ) : null
          }
          button={{
            title: t('translations:change_password'),
            onPress: save,
            disabled: !canSave,
            busy,
          }}>
          <TextField
            label={t('translations:password_current')}
            value={current}
            onChangeText={setCurrent}
            secureTextEntry
            autoComplete="current-password"
          />
          <TextField
            label={t('translations:password_new')}
            hint={rules}
            error={leftNext && next.length > 0 && !lengthOk ? rules : undefined}
            value={next}
            onChangeText={setNext}
            onFocus={() => setLeftNext(false)}
            onBlur={() => setLeftNext(true)}
            secureTextEntry
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
          />
          <TextField
            label={t('translations:password_new_again')}
            error={mismatch ? t('translations:password_mismatch') : undefined}
            value={again}
            onChangeText={setAgain}
            onFocus={() => setLeftAgain(false)}
            onBlur={() => setLeftAgain(true)}
            secureTextEntry
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
          />
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};
