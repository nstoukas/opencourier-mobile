import React from 'react';
import { Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PhoneIcon } from 'phosphor-react-native/src/icons/Phone';
import { Button, ButtonType } from '@app/components/Button/Button';
import { useJobContact } from '@app/hooks/useJobContact';
import { telUrl } from '@app/utilities/jobContact';

// Opens the phone's own dialer with dispatch's number (row 72). Nothing when the co-op has set none.
export const CallDispatch = () => {
  const { t } = useTranslation();
  // false: no ten minute timer, these pages are open only briefly.
  const { data: contact } = useJobContact(false);
  const phone = contact?.dispatchPhoneNumber;
  return phone ? (
    <Button
      type={ButtonType.white}
      icon={PhoneIcon}
      iconPosition="left"
      title={t('translations:call_dispatch')}
      onPress={() => Linking.openURL(telUrl(phone)).catch(() => undefined)}
    />
  ) : null;
};
