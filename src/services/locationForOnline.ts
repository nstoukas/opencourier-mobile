import { showDialog } from '@app/services/dialog';
import { Linking } from 'react-native';
import i18n from '@app/localization/i18n';
import {
  isApproximateLocationOnly,
  isLocationGranted,
} from '@app/utilities/permissions';

// Row 17 (spec 0039, AC-16): dispatch can only offer jobs to a rider whose
// position it has, so going Online needs location. Before, a rider without it
// sat Online and silently got nothing. The position is still used only to
// dispatch and deliver (value 5); nothing here records the answer.

// Explains why the rider is Offline, with a way to the phone's settings. With location allowed only as
// "Approximate", it asks for Precise instead of saying location is off (decision 17.22).
export const showLocationOffAlert = async (): Promise<void> => {
  const approximate = await isApproximateLocationOnly();
  showDialog({
    title: i18n.t('translations:location_off_title'),
    body: i18n.t(
      approximate
        ? 'translations:location_precise_needed'
        : 'translations:location_off_online',
    ),
    buttons: [
      {
        text: i18n.t('translations:open_settings'),
        onPress: () => {
          Linking.openSettings().catch(() => undefined);
        },
      },
      { text: i18n.t('translations:not_now'), tone: 'cancel' },
    ],
  });
};

// True when the rider may go Online. Asks for location if it is not allowed;
// refused, shows why and answers false (the rider stays Offline).
// `requestLocation` is useLocationPermission's request, so the app's own
// location flag updates too.
export const confirmLocationForOnline = async (
  requestLocation: () => Promise<boolean>,
): Promise<boolean> => {
  // Android can read the answer without asking. iOS answers at once, with no
  // prompt, when location is already allowed.
  if ((await isLocationGranted()) === true) {
    return true;
  }
  if (await requestLocation()) {
    return true;
  }
  await showLocationOffAlert();
  return false;
};
