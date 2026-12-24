import React, { useEffect, useState } from 'react';
import { AppState, Linking, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StackActions } from '@react-navigation/native';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { BellRingingIcon } from 'phosphor-react-native/src/icons/BellRinging';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { FormPage } from '@app/components/FormPage/FormPage';
import { PermissionBlock } from '@app/components/PermissionBlock/PermissionBlock';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import {
  isApproximateLocationOnly,
  isLocationGranted,
  isNotificationsGranted,
  requestNotifications,
} from '@app/utilities/permissions';
import { openFixFor } from '@app/services/ringCheck';
import { pageStyles } from '@app/styles/page';

type Props = MainScreenProp<MainScreens.Permissions>;

// Shown once, right after a login or a reset by email, when location or
// notifications is not yet allowed (row 17, spec 0039, AC-15). Says why each is
// needed, asks only when the rider taps Allow, and Continue always works: the
// app never blocks a rider here. Going Online is where location is required.
export const Permissions = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const { requestLocationPermission } = useLocationPermission();
  // null while the phone is being read (and on iOS, where it can't be read
  // without asking: both cards then show).
  const [location, setLocation] = useState<boolean | null>(null);
  const [notifications, setNotifications] = useState<boolean | null>(null);
  // Location allowed only as "Approximate": the card asks for Precise (decision 17.22).
  const [approximate, setApproximate] = useState(false);
  // Android asks no more ("don't ask again"): the card says how, and its button opens the settings (row 381).
  const [locationBlocked, setLocationBlocked] = useState(false);
  const [notificationsBlocked, setNotificationsBlocked] = useState(false);
  const [checked, setChecked] = useState(false);

  // Replaces this screen, so Back from Home never returns here.
  const goHome = () =>
    navigation.dispatch(StackActions.replace(MainScreens.Tabs));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loc, notif] = await Promise.all([
        isLocationGranted(),
        isNotificationsGranted(),
      ]);
      if (cancelled) {
        return;
      }
      if (loc === true && notif === true) {
        // Both already allowed: nothing to ask, straight to Home.
        goHome();
        return;
      }
      setLocation(loc);
      setNotifications(notif);
      setApproximate(await isApproximateLocationOnly());
      setChecked(true);
    })();
    return () => {
      cancelled = true;
    };
    // Runs once, when the screen first opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from the phone's settings (where Allow sends a blocked permission),
  // read the answers again so the cards show what the rider chose there.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async state => {
      if (state !== 'active') {
        return;
      }
      const [loc, notif] = await Promise.all([
        isLocationGranted(),
        isNotificationsGranted(),
      ]);
      // null (iOS) keeps what the last Allow answered.
      if (loc !== null) {
        setLocation(loc);
      }
      setApproximate(await isApproximateLocationOnly());
      if (notif !== null) {
        setNotifications(notif);
      }
    });
    return () => subscription.remove();
  }, []);

  if (!checked) {
    // Blank for the moment it takes to read the phone's answers.
    return <ScreenSafeArea style={pageStyles.screen} />;
  }

  const allowLocation = async () => {
    setLocation(
      await requestLocationPermission({
        onBlocked: () => setLocationBlocked(true),
      }),
    );
    setApproximate(await isApproximateLocationOnly());
  };
  const allowNotifications = async () => {
    const answer = await requestNotifications();
    setNotifications(answer === 'granted');
    setNotificationsBlocked(answer === 'blocked');
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader title={t('translations:permissions_title')} />
      <FormPage button={{ title: t('translations:continue'), onPress: goHome }}>
        <Text style={pageStyles.body}>
          {t('translations:permissions_body')}
        </Text>
        <PermissionBlock
          icon={MapPinIcon}
          title={t('translations:permission_location_title')}
          why={t('translations:permission_location_why')}
          fix={
            approximate
              ? t('translations:location_precise_needed')
              : locationBlocked
              ? t('translations:permission_location_blocked')
              : undefined
          }
          granted={location === true}
          onAllow={allowLocation}
          onSettings={
            locationBlocked
              ? () => Linking.openSettings().catch(() => undefined)
              : undefined
          }
          testID="permission-location"
        />
        <PermissionBlock
          icon={BellRingingIcon}
          title={t('translations:permission_notifications_title')}
          why={t('translations:permission_notifications_why')}
          fix={
            notificationsBlocked
              ? t('translations:permission_notifications_blocked')
              : undefined
          }
          granted={notifications === true}
          onAllow={allowNotifications}
          onSettings={
            notificationsBlocked
              ? () => openFixFor('notifications_off')
              : undefined
          }
          testID="permission-notifications"
        />
      </FormPage>
    </ScreenSafeArea>
  );
};
