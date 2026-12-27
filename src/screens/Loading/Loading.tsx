import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StackActions } from '@react-navigation/native';
import { RootScreen, RootScreenProp } from '@app/navigation/types';
import { AuthFailureBox } from '@app/components/AuthFailureBox/AuthFailureBox';
import { Button, ButtonType } from '@app/components/Button/Button';
import { CoopSign } from '@app/components/CoopSign/CoopSign';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { pageStyles } from '@app/styles/page';
import { color, space } from '@app/styles/theme';
import { authFailure, authFailureOf } from '@app/utilities/authErrors';
import useUser from '@app/hooks/useUser';
import { client } from '@app/services/Client';
import { endExpiredSession } from '@app/services/session';
import { isLoginUnanswered, readSession } from '@app/services/sessionStore';

type Props = RootScreenProp<RootScreen.Loading>;

// The first thing the app draws. With a saved login it reads the rider, and the router then opens the app;
// without one it goes on to Log in (spec 0093, AC-7).
export const LoadingScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const [signedIn, setSignedIn] = useState(false);
  // The phone gave no answer when asked for the saved login (spec 0118, AC-16). Known already when the router comes back
  // here for it. React calls the function once, for the first value.
  const [noAnswer, setNoAnswer] = useState(isLoginUnanswered);

  const { userError, refetchUser } = useUser(signedIn);

  useEffect(() => {
    if (!noAnswer) {
      checkForLogin(false);
    }
  }, []);

  const checkForLogin = async (triedAgain: boolean) => {
    // The server address is fixed by the build (row 17, spec 0039), so a saved login is all that
    // is needed to go on.
    // Null: the phone's storage itself failed, so there is nothing to clear and nothing to go on with.
    const session = await readSession().catch(() => null);
    if (session?.state === 'signedIn') {
      setSignedIn(true);
    } else if (
      session?.state === 'unreadable' &&
      (session.broken || triedAgain)
    ) {
      // It can't be unlocked, now or ever. Forgets the rider on this phone, opens Log in and says so once (AC-8).
      await endExpiredSession(client, { kind: 'unreadable', message: null });
    } else if (session?.state !== 'none') {
      setNoAnswer(true);
    } else {
      // Replaced, not navigated to: the logo screen leaves the history, so Back on Login leaves the app
      // instead of landing on this screen with no way on (review of 2026-11-19). `StackActions.replace`
      // builds that step; this screen's navigation type has no `replace` of its own.
      navigation.dispatch(StackActions.replace(RootScreen.Auth));
    }
  };

  const tryAgain = () => {
    if (noAnswer) {
      setNoAnswer(false);
      checkForLogin(true);
    } else {
      refetchUser();
    }
  };

  // The phone's failure gets the general words. `authFailureOf` would say "no connection", which is not true here.
  const failure = noAnswer
    ? authFailure('auth_other')
    : userError
    ? authFailureOf(userError, 'load')
    : null;

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <View style={styles.page}>
        <CoopSign />
        {failure ? (
          <>
            <AuthFailureBox failure={failure} />
            <Button
              type={ButtonType.white}
              title={t('translations:removal_try_again')}
              onPress={tryAgain}
            />
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={color['muted-foreground']} />
            <Text style={pageStyles.note}>{t('translations:loading')}…</Text>
          </>
        )}
      </View>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['4'],
    padding: space['4'],
  },
});
