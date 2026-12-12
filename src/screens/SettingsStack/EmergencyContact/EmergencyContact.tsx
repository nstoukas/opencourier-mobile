import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { styles } from './EmergencyContact.styles';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { TextField } from '@app/components/TextField/TextField';
import { Button, ButtonType } from '@app/components/Button/Button';
import { Icon } from '@app/components/Icon/Icon';
import { InfoIcon } from 'phosphor-react-native/src/icons/Info';
import { FloppyDiskBackIcon } from 'phosphor-react-native/src/icons/FloppyDiskBack';
import {
  fetchEmergencyContact,
  saveEmergencyContact,
} from '@app/services/account/accountApi';
import { normalizeEmergencyContactPhone } from '@app/utilities/emergencyContactPhone';
import { refusalText, renderServerText } from '@app/localization/serverText';

// Row 227: the server's code for a phone that is not an international number, worded in
// src/localization/server/*.ts (copies of the backend's).
const NOT_INTERNATIONAL = 'EMERGENCY_PHONE_NOT_INTERNATIONAL';

type Props = MainScreenProp<MainScreens.EmergencyContact>;

// Spec 0051 (cross check 12): the rider's emergency contact is kept on the server, so the co-op can see it
// on the rider's page and when they send an SOS. The old screen saved nothing at all (its Save did
// nothing), so there is no value on any phone to carry over. A name and a phone, both optional.
export const EmergencyContact = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // The phone the server holds, so a save that empties it can say the co-op now has no number.
  const [storedPhone, setStoredPhone] = useState<string | null>(null);
  // Row 227: why the phone was refused, on the phone or by the server; cleared as the rider types.
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // Review fix: Save stays off until the stored contact has loaded, so a failed load can never save blanks
  // over it.
  const [loaded, setLoaded] = useState<'loading' | 'ok' | 'failed'>('loading');

  const load = () => {
    setLoaded('loading');
    fetchEmergencyContact()
      .then(contact => {
        setName(contact.name ?? '');
        setPhone(contact.phone ?? '');
        setStoredPhone(contact.phone ?? null);
        // Row 227 review: a number stored before the rule (an old "123") is flagged as soon as it loads,
        // not only when the rider presses Save.
        if (normalizeEmergencyContactPhone(contact.phone ?? '') === null) {
          setPhoneError(renderServerText(`server.error.${NOT_INTERNATIONAL}`));
        }
        setLoaded('ok');
      })
      .catch(() => setLoaded('failed'));
  };
  useEffect(load, []);

  const save = async () => {
    // Row 227: the server's own rule, checked first so the rider sees why at once; nothing is sent.
    const checked = normalizeEmergencyContactPhone(phone);
    if (checked === null) {
      setPhoneError(renderServerText(`server.error.${NOT_INTERNATIONAL}`));
      return;
    }
    setPhoneError(undefined);
    setBusy(true);
    try {
      await saveEmergencyContact({
        name: name.trim() || null,
        phone: phone.trim() || null,
      });
      // Emptying a stored number is said plainly: the co-op now has nobody to call (row 227).
      Alert.alert(
        storedPhone && checked === ''
          ? t('translations:emergency_contact_removed')
          : t('translations:emergency_contact_saved'),
      );
      navigation.goBack();
    } catch (failure) {
      // A 400 carries the server's coded refusal, in the rider's language when the app knows the code.
      const result =
        axios.isAxiosError(failure) && failure.response?.status === 400
          ? failure.response.data?.result
          : undefined;
      const refusal = Array.isArray(result) ? result[0] : undefined;
      const words = refusalText(refusal);
      if (words && refusal?.code === NOT_INTERNATIONAL) {
        setPhoneError(words);
      } else {
        Alert.alert(words ?? t('translations:emergency_contact_failed'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScreenSafeArea style={styles.safe}>
        <View style={styles.navHeader}>
          <BackNavButton onPress={() => navigation.goBack()} />
          <Text style={styles.title}>
            {t('translations:emergency_contact')}
          </Text>
        </View>
        {/* Android 15 draws edge to edge, so padding is needed on Android too (row 114). */}
        <KeyboardAvoidingView style={styles.safe} behavior="padding">
          <ScrollView contentContainerStyle={styles.scroll}>
            <TextField
              value={name}
              placeholder={t('translations:emergency_contact_name')}
              onChangeText={setName}
              maxLength={120}
              style={styles.textField}
            />
            <TextField
              value={phone}
              placeholder={t('translations:emergency_contact_phone')}
              onChangeText={text => {
                setPhone(text);
                setPhoneError(undefined);
              }}
              keyboardType="phone-pad"
              maxLength={32}
              style={[styles.textField, { marginBottom: 2 }]}
            />
            <View style={styles.containerHorizontal}>
              <Icon icon={InfoIcon} weight="fill" size={14} />
              <Text style={styles.textInfo}>
                {t('translations:include_code')}
              </Text>
            </View>
            {phoneError ? (
              <Text
                style={styles.error}
                accessibilityRole="alert"
                // Row 227 review: Android's TalkBack reads a line out when it appears only if it is a live region.
                accessibilityLiveRegion="polite"
                testID="emergency-contact-phone-error">
                {phoneError}
              </Text>
            ) : null}
            {loaded === 'failed' ? (
              <Text
                style={styles.error}
                accessibilityRole="alert"
                onPress={load}>
                {t('translations:emergency_contact_load_failed')}
              </Text>
            ) : null}
            <Button
              type={ButtonType.green}
              title={t('translations:save')}
              onPress={save}
              disabled={busy || loaded !== 'ok'}
              icon={FloppyDiskBackIcon}
              iconWeight="fill"
            />
          </ScrollView>
        </KeyboardAvoidingView>
      </ScreenSafeArea>
    </View>
  );
};
