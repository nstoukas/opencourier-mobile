import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormPage } from '@app/components/FormPage/FormPage';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { showDialog } from '@app/services/dialog';
import { useStillOpen } from '@app/hooks/useStillOpen';
import { pageStyles } from '@app/styles/page';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { TextField } from '@app/components/TextField/TextField';
import { Button, ButtonType } from '@app/components/Button/Button';
import {
  type EmergencyContact as Contact,
  fetchEmergencyContact,
  saveEmergencyContact,
} from '@app/services/account/accountApi';
import { normalizeEmergencyContactPhone } from '@app/utilities/emergencyContactPhone';
import { refusalText, renderServerText } from '@app/localization/serverText';

// Row 227: the server's code for a phone that is not an international number, worded in
// src/localization/server/*.ts (copies of the backend's).
const NOT_INTERNATIONAL = 'EMERGENCY_PHONE_NOT_INTERNATIONAL';

const NOBODY: Contact = { name: null, phone: null };

// What the last save came to: the box at the top of the page.
type Outcome = 'saved' | 'removed' | { failed: string };

type Props = MainScreenProp<MainScreens.EmergencyContact>;

const TONE = { saved: 'green', removed: 'yellow', failed: 'red' } as const;

// Another person's name and number: the phone's autofill neither fills nor keeps them.
const NO_AUTOFILL = {
  autoComplete: 'off',
  importantForAutofill: 'no',
} as const;

const wordsOf = (outcome: Outcome, t: TFunction) =>
  typeof outcome === 'string'
    ? {
        title: t(`translations:emergency_contact_${outcome}`),
        line: t(`translations:emergency_contact_${outcome}_line`),
      }
    : {
        title: t('translations:emergency_contact_failed'),
        line: outcome.failed,
      };

const OutcomeBox = ({ outcome }: { outcome: Outcome }) => {
  const { t } = useTranslation();
  const kind = typeof outcome === 'string' ? outcome : 'failed';
  return (
    <StatusBox
      tone={TONE[kind]}
      redWords={kind === 'failed'}
      icon={kind === 'failed' ? XCircleIcon : CheckCircleIcon}
      {...wordsOf(outcome, t)}
      announce
      testID={`emergency-contact-${kind}`}
    />
  );
};

// Spec 0051 (cross check 12): the rider's emergency contact is kept on the server, so the co-op can see it
// on the rider's page and when they send an SOS. The old screen saved nothing at all (its Save did
// nothing), so there is no value on any phone to carry over. A name and a phone, both optional.
export const EmergencyContact = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  // What the server holds. Null until it has loaded, and Save is off until then, so a failed load can never
  // save blanks over it.
  const [stored, setStored] = useState<Contact | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Row 227: why the phone was refused, on the phone or by the server; cleared as the rider types.
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);
  const stillOpen = useStillOpen();

  // On the page, or in a dialog when the rider went back before the answer came.
  const tell = (result: Outcome) => {
    if (stillOpen()) {
      setOutcome(result);
    } else {
      const { title, line } = wordsOf(result, t);
      showDialog({ title, body: line });
    }
  };

  const load = () => {
    setLoadFailed(false);
    fetchEmergencyContact()
      .then(contact => {
        setStored(contact);
        setName(contact.name ?? '');
        setPhone(contact.phone ?? '');
        // Row 227 review: a number stored before the rule (an old "123") is flagged as soon as it loads,
        // not only when the rider presses Save.
        if (normalizeEmergencyContactPhone(contact.phone ?? '') === null) {
          setPhoneError(renderServerText(`server.error.${NOT_INTERNATIONAL}`));
        }
      })
      .catch(() => setLoadFailed(true));
  };
  useEffect(load, []);

  const typed: Contact = {
    name: name.trim() || null,
    phone: phone.trim() || null,
  };
  const changed =
    stored !== null &&
    (typed.name !== stored.name || typed.phone !== stored.phone);

  const send = async (contact: Contact) => {
    setOutcome(null);
    // Row 227: the server's own rule, checked first so the rider sees why at once; nothing is sent.
    // It gives the number as the server keeps it, and '' for none: only dashes are no number.
    const kept = normalizeEmergencyContactPhone(contact.phone ?? '');
    if (kept === null) {
      setPhoneError(renderServerText(`server.error.${NOT_INTERNATIONAL}`));
      return;
    }
    setPhoneError(undefined);
    setBusy(true);
    try {
      await saveEmergencyContact(contact);
      setStored({ name: contact.name, phone: kept || null });
      if (contact === NOBODY) {
        setName('');
        setPhone('');
      } else {
        // As it is kept now, unless the rider typed on meanwhile.
        setPhone(shown =>
          shown.trim() === (contact.phone ?? '') ? kept : shown,
        );
      }
      // No number left is said plainly: the co-op now has nobody to call (row 227).
      const removed = !kept && (!!stored?.phone || !contact.name);
      tell(removed ? 'removed' : 'saved');
    } catch (failure) {
      // A 400 carries the server's coded refusal, in the rider's language when the app knows the code.
      const result =
        axios.isAxiosError(failure) && failure.response?.status === 400
          ? failure.response.data?.result
          : undefined;
      const refusal = Array.isArray(result) ? result[0] : undefined;
      const words = refusalText(refusal);
      if (words && refusal?.code === NOT_INTERNATIONAL && stillOpen()) {
        setPhoneError(words);
      } else {
        tell({ failed: words ?? t('translations:try_again_line') });
      }
    } finally {
      setBusy(false);
    }
  };

  const askToRemove = () =>
    showDialog({
      title: t('translations:emergency_contact_remove_title'),
      body: t('translations:emergency_contact_remove_body'),
      buttons: [
        {
          text: t('translations:emergency_contact_remove'),
          tone: 'destructive',
          onPress: () => send(NOBODY),
        },
        { text: t('translations:cancel'), tone: 'cancel' },
      ],
    });

  const editName = (text: string) => {
    setName(text);
    setOutcome(null);
  };
  const editPhone = (text: string) => {
    setPhone(text);
    setPhoneError(undefined);
    setOutcome(null);
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:emergency_contact')}
        onBack={() => navigation.goBack()}
      />
      {stored === null ? (
        loadFailed ? (
          <EmptyPage
            icon={CloudSlashIcon}
            title={t('translations:emergency_contact_load_failed')}
            button={{
              title: t('translations:removal_try_again'),
              onPress: load,
            }}
            testID="emergency-contact-load-failed"
          />
        ) : (
          <ActivityIndicator style={pageStyles.content} />
        )
      ) : (
        <FormPage
          message={outcome ? <OutcomeBox outcome={outcome} /> : null}
          button={{
            title: t('translations:save'),
            onPress: () => send(typed),
            disabled: !changed,
            busy,
          }}>
          <Text style={pageStyles.body}>
            {t('translations:emergency_contact_who')}
          </Text>
          <TextField
            label={t('translations:emergency_contact_name')}
            value={name}
            onChangeText={editName}
            {...NO_AUTOFILL}
            autoCapitalize="words"
            maxLength={120}
          />
          <TextField
            label={t('translations:emergency_contact_phone')}
            hint={t('translations:include_code')}
            error={phoneError}
            value={phone}
            onChangeText={editPhone}
            {...NO_AUTOFILL}
            keyboardType="phone-pad"
            maxLength={32}
          />
          {stored.name || stored.phone ? (
            <Button
              type={ButtonType.white}
              title={t('translations:emergency_contact_remove')}
              onPress={askToRemove}
              disabled={busy}
            />
          ) : null}
        </FormPage>
      )}
    </ScreenSafeArea>
  );
};
