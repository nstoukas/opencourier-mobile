import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ClockCounterClockwiseIcon } from 'phosphor-react-native/src/icons/ClockCounterClockwise';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { ListBulletsIcon } from 'phosphor-react-native/src/icons/ListBullets';
import { ScalesIcon } from 'phosphor-react-native/src/icons/Scales';
import { ShieldIcon } from 'phosphor-react-native/src/icons/Shield';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { SettingRow } from '@app/components/SettingRow/SettingRow';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { useHasNewReviewAnswer } from '@app/hooks/useReviewRequests';
import useUser from '@app/hooks/useUser';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';

type Props = MainScreenProp<MainScreens.Account>;

// Each row: its icon, its title's translation key, and the screen it opens.
const ROWS = [
  {
    icon: KeyIcon,
    title: 'change_password',
    screen: MainScreens.ChangePassword,
  },
  {
    icon: DeviceMobileIcon,
    title: 'signed_in_phones',
    screen: MainScreens.SignedInPhones,
  },
  {
    icon: ClockCounterClockwiseIcon,
    title: 'account_changes',
    screen: MainScreens.AccountChanges,
  },
  { icon: ScalesIcon, title: 'how_title', screen: MainScreens.HowItWorks },
  // Spec 0078 (AC-25): the riders' privacy notice is always here.
  {
    icon: ShieldIcon,
    title: 'privacy_notice',
    screen: MainScreens.PrivacyNotice,
  },
  { icon: ListBulletsIcon, title: 'licenses', screen: MainScreens.Licences },
] as const;

// Row 84: the rider's account, opened from More. Spec 0089 (AC-16): who they are on top, then what they can
// open. The co-op changes the details, not the rider, so they are only shown.
export const Account = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const { user } = useUser();
  const hasNewAnswer = useHasNewReviewAnswer();
  const bottom = usePageBottom();

  const details = [
    { label: 'account_field_phoneNumber', value: user?.phoneNumber },
    { label: 'account_field_email', value: user?.email },
  ];

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:account')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
        {user ? (
          <View style={styles.details}>
            <Text style={styles.name}>
              {`${user.firstName} ${user.lastName}`.trim()}
            </Text>
            {details.map(({ label, value }) =>
              value ? (
                // Wraps under its label when the letters are large.
                <View key={label} style={styles.detail} accessible>
                  <Text style={styles.label}>{t(`translations:${label}`)}</Text>
                  <Text style={styles.value}>{value}</Text>
                </View>
              ) : null,
            )}
          </View>
        ) : null}
        {ROWS.map(row => (
          <SettingRow
            key={row.title}
            icon={row.icon}
            title={t(`translations:${row.title}`)}
            unread={
              row.screen === MainScreens.HowItWorks && hasNewAnswer
                ? t('translations:review_new_answer')
                : undefined
            }
            onPress={() => navigation.navigate(row.screen)}
            testID={`account-${row.title}`}
          />
        ))}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  details: {
    gap: space['1'],
    padding: space['4'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  name: {
    ...typeScale.h2,
    color: color.foreground,
  },
  detail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space['4'],
  },
  label: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  value: {
    ...typeScale.body,
    color: color.foreground,
  },
});
