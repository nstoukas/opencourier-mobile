import React from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { control } from '@app/styles/theme';
import { useJobContact } from '@app/hooks/useJobContact';
import { telUrl } from '@app/utilities/jobContact';

// Opens the phone's own dialer with dispatch's number (row 72). Null when the co-op has set none.
const useCallDispatch = (): (() => void) | null => {
  // false: no ten minute timer, these pages are open only briefly.
  const { data: contact } = useJobContact(false);
  const phone = contact?.dispatchPhoneNumber;
  return phone
    ? () => {
        Linking.openURL(telUrl(phone)).catch(() => undefined);
      }
    : null;
};

export const CallDispatch = () => {
  const { t } = useTranslation();
  const call = useCallDispatch();
  return call ? (
    <Button
      type={ButtonType.white}
      icon={PhoneIcon}
      iconPosition="left"
      title={t('translations:call_dispatch')}
      onPress={call}
    />
  ) : null;
};

// The same as an icon, for the end of a ScreenHeader (spec 0092, AC-7).
export const CallDispatchIcon = () => {
  const { t } = useTranslation();
  const call = useCallDispatch();
  return call ? (
    <Pressable
      style={styles.icon}
      onPress={call}
      accessibilityRole="button"
      accessibilityLabel={t('translations:call_dispatch')}
      testID="call-dispatch">
      <Icon icon={PhoneIcon} />
    </Pressable>
  ) : null;
};

const styles = StyleSheet.create({
  icon: {
    width: control.xl,
    height: control.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
