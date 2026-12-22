import { Linking, Platform } from 'react-native';

// Android's own screen for the location switch. A screen the phone does not have falls back to
// this app's page in the phone's settings.
export const openLocationSettings = (): void => {
  const fallback = () =>
    Linking.openSettings().catch(error =>
      console.log('Could not open the settings', error),
    );
  if (Platform.OS !== 'android') {
    fallback();
    return;
  }
  Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(
    fallback,
  );
};
