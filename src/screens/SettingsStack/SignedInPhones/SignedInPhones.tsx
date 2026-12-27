import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { DeviceMobileIcon } from 'phosphor-react-native/src/icons/DeviceMobile';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { FormPage } from '@app/components/FormPage/FormPage';
import { Icon } from '@app/components/Icon/Icon';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { Tag } from '@app/components/Tag/Tag';
import { useSignedInPhones } from '@app/hooks/useSignedInPhones';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { SignedInPhone } from '@app/services/account/accountApi';
import { pageStyles } from '@app/styles/page';
import { color, space, typeScale } from '@app/styles/theme';
import { coopDayOf } from '@app/utilities/dateLabels';
import { withRoomForAccent } from '@app/utilities/leadingAccent';
import { coopClock } from '@app/utilities/timeWorked';

type Props = MainScreenProp<MainScreens.SignedInPhones>;

const PhoneLine = ({ phone }: { phone: SignedInPhone }) => {
  const { t } = useTranslation();
  const at = Date.parse(phone.signedInAt);
  return (
    <View style={styles.line} accessible testID={`signed-in-phone-${phone.id}`}>
      <Icon icon={DeviceMobileIcon} size={24} />
      <View style={styles.words}>
        <Text style={styles.model}>
          {phone.phoneModel ?? t('translations:signed_in_phones_unknown')}
        </Text>
        <Text style={pageStyles.small}>
          {withRoomForAccent(
            t('translations:signed_in_phones_since', {
              when: `${coopDayOf(at)}, ${coopClock(at)}`,
            }),
          )}
        </Text>
        {phone.isThisPhone ? (
          <Tag text={t('translations:signed_in_phones_this')} tone="green" />
        ) : null}
      </View>
    </View>
  );
};

// Spec 0117: "Signed in phones", from Account. This phone first, then the others, as the server sorts them.
export const SignedInPhones = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const { query, others, busy, failed, askSignOutOthers } = useSignedInPhones();
  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:signed_in_phones')}
        onBack={() => navigation.goBack()}
      />
      <FormPage
        message={
          failed ? (
            <StatusBox
              tone="red"
              redWords
              icon={XCircleIcon}
              title={failed}
              announce
              testID="sign-out-others-error"
            />
          ) : null
        }
        button={
          others > 0
            ? {
                title: t('translations:signed_in_phones_sign_out'),
                onPress: askSignOutOthers,
                busy,
              }
            : undefined
        }>
        {query.data ? (
          <View>
            {query.data.logins.map(phone => (
              <PhoneLine key={phone.id} phone={phone} />
            ))}
          </View>
        ) : query.isError ? (
          <EmptyPage
            icon={CloudSlashIcon}
            title={t('translations:signed_in_phones_failed')}
            button={{
              title: t('translations:removal_try_again'),
              onPress: () => query.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator />
        )}
      </FormPage>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    gap: space['3'],
    paddingVertical: space['3'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  words: {
    flex: 1,
    gap: space['1'],
  },
  model: {
    ...typeScale.h4,
    color: color.foreground,
  },
});
