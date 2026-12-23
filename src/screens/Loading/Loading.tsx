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
import { authFailureOf } from '@app/utilities/authErrors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useUser from '@app/hooks/useUser';

type Props = RootScreenProp<RootScreen.Loading>;

// The first thing the app draws. With a saved login it reads the rider, and the router then opens the app;
// without one it goes on to Log in (spec 0093, AC-7).
export const LoadingScreen = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const [token, setToken] = useState<string>();

  const { userError, refetchUser } = useUser(token !== undefined);

  useEffect(() => {
    checkForToken();
  }, []);

  const checkForToken = async () => {
    // The server address is fixed by the build (row 17, spec 0039), so a saved login is all that
    // is needed to go on.
    const savedToken = await AsyncStorage.getItem('token');
    if (savedToken) {
      setToken(savedToken);
    } else {
      // Replaced, not navigated to: the logo screen leaves the history, so Back on Login leaves the app
      // instead of landing on this screen with no way on (review of 2026-11-19). `StackActions.replace`
      // builds that step; this screen's navigation type has no `replace` of its own.
      navigation.dispatch(StackActions.replace(RootScreen.Auth));
    }
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <View style={styles.page}>
        <CoopSign />
        {userError ? (
          <>
            <AuthFailureBox failure={authFailureOf(userError, 'load')} />
            <Button
              type={ButtonType.white}
              title={t('translations:removal_try_again')}
              onPress={() => refetchUser()}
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
