import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StackActions, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckIcon } from 'phosphor-react-native/src/icons/Check';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import { Icon } from '@app/components/Icon/Icon';
import { StatusDot } from '@app/components/HomeBar/StatusDot';
import { RootScreen } from '@app/navigation/types';
import { UserStatus } from '@app/types/types';
import useUser from '@app/hooks/useUser';
import { canChangeStatus, useChangeStatus } from '@app/hooks/useChangeStatus';
import {
  borderWidth,
  color,
  control,
  radius,
  space,
  typeScale,
} from '@app/styles/theme';

const CHOICES = [UserStatus.Online, UserStatus.LastCall, UserStatus.Offline];

// Spec 0084 (AC-5): the status choices, opened from Home's bar in every state, so a rider with an
// order in hand can still set Last call, go Offline or come back Online (spec 0018, AC-10).
export const StatusSheetScreen = () => {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  const navigation = useNavigation();
  const { user } = useUser();
  const current = user?.status ?? UserStatus.Offline;
  // `replace` swaps this sheet for the confirm, so closing the confirm lands back on Home.
  const changeStatus = useChangeStatus(status =>
    navigation.dispatch(
      StackActions.replace(RootScreen.UserStatusModal, { status }),
    ),
  );
  const close = () => navigation.goBack();

  return (
    <View style={styles.screen}>
      {/* A tap on the dimmed map closes the sheet, as Android's Back does. */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={close}
        accessible={false}
        testID="status-sheet-outside"
      />
      <View
        style={[styles.sheet, { paddingBottom: bottom + space['4'] }]}
        accessibilityViewIsModal
        testID="status-sheet">
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {t('translations:status_sheet_title')}
          </Text>
          <TouchableOpacity
            style={styles.close}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel={t('translations:status_sheet_close')}
            testID="status-sheet-close">
            <Icon icon={XIcon} />
          </TouchableOpacity>
        </View>
        <ScrollView
          contentContainerStyle={styles.list}
          bounces={false}
          accessibilityRole="radiogroup">
          {CHOICES.filter(
            status => status === current || canChangeStatus(current, status),
          ).map(status => (
            <TouchableOpacity
              key={status}
              style={[styles.choice, status === current && styles.current]}
              onPress={() =>
                status === current ? close() : changeStatus(status)
              }
              accessibilityRole="radio"
              accessibilityState={{ checked: status === current }}
              testID={`status-choice-${status}`}>
              <StatusDot status={status} />
              <Text style={styles.choiceText}>
                {t(`translations:${status.toLowerCase()}`)}
              </Text>
              {status === current ? <Icon icon={CheckIcon} /> : null}
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: color.overlay,
  },
  sheet: {
    maxHeight: '78%',
    paddingHorizontal: space['4'],
    paddingTop: space['2'],
    borderTopLeftRadius: radius['2xl'],
    borderTopRightRadius: radius['2xl'],
    backgroundColor: color.popover,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...typeScale.h3,
    flexShrink: 1,
    color: color.foreground,
  },
  close: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: space['2'],
    paddingTop: space['2'],
  },
  choice: {
    minHeight: control.bar,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['2'],
    borderRadius: radius.xl,
    borderWidth: borderWidth.control,
    borderColor: color.input,
  },
  current: {
    borderColor: color.primary,
  },
  choiceText: {
    ...typeScale['button-lg'],
    flex: 1,
    color: color.foreground,
  },
});
