import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CalendarCheckIcon } from 'phosphor-react-native/src/icons/CalendarCheck';
import { ChatCircleIcon } from 'phosphor-react-native/src/icons/ChatCircle';
import { MapPinIcon } from 'phosphor-react-native/src/icons/MapPin';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { SignOutIcon } from 'phosphor-react-native/src/icons/SignOut';
import { UserCircleIcon } from 'phosphor-react-native/src/icons/UserCircle';
import {
  ScreenSafeArea,
  TAB_EDGES,
} from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { MainScreens } from '@app/navigation/main/types';
import { TabScreenProp, TabScreens } from '@app/navigation/tabs/types';
import { MoreRow } from '@app/screens/More/MoreRow';
import { useChatUnseen } from '@app/hooks/useChat';
import { useJobContact } from '@app/hooks/useJobContact';
import { useLocationPermission } from '@app/hooks/useLocationPermission';
import { useLogout } from '@app/hooks/useLogout';
import useUser from '@app/hooks/useUser';
import { color, space, typeScale } from '@app/styles/theme';

type Props = TabScreenProp<TabScreens.More>;

// Spec 0088 (AC-7 to AC-10): everything that has no tab of its own.
export const More = ({ navigation }: Props) => {
  const { t } = useTranslation();
  // Logout clears the user while this screen is still drawn, for a moment before the login screen
  // replaces it, so there may be none (row 116).
  const { user } = useUser();
  const chatUnseen = useChatUnseen();
  // The last co-op switch the app read (Home keeps it fresh); this screen never polls.
  const { data: jobContact } = useJobContact(false);
  const { requestLocationPermission, locationPermission } =
    useLocationPermission();
  const logout = useLogout();

  // The switch only shows whether the app may use the location; it never starts a watch (row 67).
  const changeLocation = () => {
    if (locationPermission) {
      // An app cannot take back its own permission: the phone's settings for this app do, and the
      // switch stays on until the rider has done it there.
      Linking.openSettings().catch(() => undefined);
    } else {
      requestLocationPermission();
    }
  };

  return (
    <View style={styles.container}>
      <ScreenSafeArea edges={TAB_EDGES} style={styles.safe}>
        <Text style={styles.title} accessibilityRole="header">
          {t('translations:tab_more')}
        </Text>
        <ScrollView>
          <MoreRow
            icon={ChatCircleIcon}
            title={t('translations:chat')}
            unread={chatUnseen ? t('translations:chat_unread') : undefined}
            // No delivery tag: that is only for a chat opened from a job (spec 0034, AC-12).
            onPress={() => navigation.navigate(MainScreens.Chat)}
            testID="more-chat"
          />
          {jobContact?.shiftsEnabled === true ? (
            <MoreRow
              icon={CalendarCheckIcon}
              title={t('translations:shifts')}
              onPress={() => navigation.navigate(MainScreens.Shifts)}
              testID="more-shifts"
            />
          ) : null}
          {/* Never a dot or a count here: the push and the page say when one needs a reply (spec 0052). */}
          <MoreRow
            icon={ScalesIcon}
            title={t('translations:complaints')}
            onPress={() => navigation.navigate(MainScreens.Complaints)}
            testID="more-complaints"
          />
          <MoreRow
            icon={UserCircleIcon}
            title={t('translations:account')}
            line={
              user ? `${user.firstName} ${user.lastName}`.trim() : undefined
            }
            onPress={() => navigation.navigate(MainScreens.Account)}
            testID="more-account"
          />
          <MoreRow
            icon={MapPinIcon}
            title={t('translations:location_permission')}
            line={t(
              locationPermission
                ? 'translations:location_permission_hint'
                : 'translations:location_permission_off',
            )}
            switchedOn={locationPermission}
            onPress={changeLocation}
            testID="more-location"
          />
          <MoreRow
            icon={SignOutIcon}
            title={t('translations:log_out')}
            onPress={logout}
            destructive
            testID="more-logout"
          />
        </ScrollView>
      </ScreenSafeArea>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.background,
  },
  safe: {
    flex: 1,
  },
  title: {
    ...typeScale.h1,
    color: color.foreground,
    paddingHorizontal: space['4'],
    paddingBottom: space['4'],
  },
});
