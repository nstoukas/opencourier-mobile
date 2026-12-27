import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { DialogHost } from '@app/components/DialogHost/DialogHost';
import { Router } from '@app/navigation/router';
import { NavigationContainer } from '@react-navigation/native';
import UserContext from '@app/context/userContext';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import SocketProvider from '@app/services/socket';
import { queryClient } from '@app/services/queryClient';
import { persistOptions } from '@app/services/queryPersistence';
import { navigationRef } from '@app/navigation/navigationRef';
import { installSessionRefresh } from '@app/services/session';
import { client } from '@app/services/Client';
import { runUpgradeGate } from '@app/services/upgradeGate';
import {
  getLoginRecoveries,
  subscribeLoginUnanswered,
} from '@app/services/sessionStore';
// The saved language, read once at start (spec 0054, AC-1).
import { languageReady } from '@app/localization/i18n';
// Sets the locale every date, time and amount uses (row 66), switched with the language (spec 0054).
import '@app/utilities/locale';

// Renew an expired login, or log the rider out with a message (row 66).
installSessionRefresh(client);

if (__DEV__) {
  require('./ReactotronConfig');
}

const App = () => {
  const [locationPermission, setLocationPermission] = useState<boolean>(false);
  const [userLatitude, setUserLatitude] = useState<number | null>(null);
  const [userLongitude, setUserLongitude] = useState<number | null>(null);
  // Row 17 (spec 0039, AC-3): nothing is restored or drawn until the check for
  // a login saved against another server has finished. Spec 0054 (AC-1): nor
  // until the saved language is read, so the first screen is already in it.
  const [upgradeChecked, setUpgradeChecked] = useState(false);
  const loginRecoveries = useSyncExternalStore(
    subscribeLoginUnanswered,
    getLoginRecoveries,
  );

  useEffect(() => {
    // `Promise.all` waits for both; `allSettled` would too, but neither ever rejects here.
    Promise.all([
      runUpgradeGate(),
      languageReady.catch(() => undefined),
    ]).finally(() => setUpgradeChecked(true));
  }, []);

  if (!upgradeChecked) {
    return null;
  }

  return (
    <UserContext.Provider
      value={{
        locationPermission,
        setLocationPermission,
        userLatitude,
        setUserLatitude,
        userLongitude,
        setUserLongitude,
      }}>
      {/* Every screen is light, the grey map too, so the phone's own clock and battery are dark. */}
      <StatusBar barStyle="dark-content" />
      {/* Like QueryClientProvider, and it also keeps the rider's deliveries
          and earnings on the phone for 24 h, readable with no signal (spec 0009). */}
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={persistOptions}>
        {/* Android gives no swipe (Go online, Picked up, Delivered) to anything outside this wrapper, and
            says nothing about it. The old side menu used to bring its own (spec 0088). */}
        <GestureHandlerRootView style={styles.fill}>
          {/* The ref lets code outside the screens ask which screen is in front
            (the offer alert's foreground rule, row 58). */}
          <NavigationContainer ref={navigationRef}>
            {/* Wraps the screens so the home screen can read the connection status. */}
            {/* A new key makes React throw these away and start them again. The live connection, the phone's place on the
                push list and the rest start once, when the app opens. When the phone gave no answer for the login then and
                does after "Try again", they must start as after any other opening (spec 0118, AC-16). */}
            <SocketProvider key={loginRecoveries}>
              <Router />
            </SocketProvider>
          </NavigationContainer>
        </GestureHandlerRootView>
        {/* The app's own question box (spec 0086), over whatever screen is in front. */}
        <DialogHost />
      </PersistQueryClientProvider>
    </UserContext.Provider>
  );
};

const styles = StyleSheet.create({ fill: { flex: 1 } });

export default App;
