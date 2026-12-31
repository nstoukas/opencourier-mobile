import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { AuthScreen, AuthScreenProp } from '@app/navigation/auth/types';
import { CoopSign } from '@app/components/CoopSign/CoopSign';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { TextField } from '@app/components/TextField/TextField';
import { services } from '@app/services/service';
import { markJustLoggedIn } from '@app/services/afterLogin';
import useUser from '@app/hooks/useUser';
import { useReportReady } from '@app/hooks/useReportReady';
import { hasUsableAddress } from '@app/utilities/config';
import { authFailureOf } from '@app/utilities/authErrors';
import { sendLanguageToServer } from '@app/localization/languageApi';
import { color, control, space, typeScale } from '@app/styles/theme';
import { AuthPage } from '../AuthPage';

type Props = AuthScreenProp<AuthScreen.Login>;

// The first screen a logged out rider sees (row 17, spec 0039, AC-1, AC-5; spec 0093, AC-8). No instance
// step: the server is fixed by the build.
export const Login = ({ navigation }: Props) => {
  const { t } = useTranslation();
  useReportReady();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const { data, error, mutate, isPending } = useMutation({
    mutationFn: services.userService.login,
    onSuccess: () => {
      markJustLoggedIn();
      // The server words this rider's emails in the phone's language (spec 0054, decision 47.34).
      sendLanguageToServer();
    },
  });

  // Once logged in, loading the user makes the router swap to the main app.
  const loggedIn = data !== undefined;
  const { userError } = useUser(loggedIn);

  // A new try clears `error` and `data` by itself, and the box with them.
  const failure = error
    ? authFailureOf(error, 'login')
    : loggedIn && userError
    ? authFailureOf(userError, 'load')
    : null;
  const busy = isPending || (loggedIn && !userError);
  // AC-4: a release build without the co-op's https address sends nothing.
  const canSubmit =
    hasUsableAddress && !busy && email.trim() !== '' && password !== '';
  const submit = () => mutate({ email, password });

  return (
    <AuthPage
      failure={failure}
      message={
        hasUsableAddress ? null : (
          <StatusBox
            tone="red"
            redWords
            icon={XCircleIcon}
            title={t('translations:build_without_address')}
          />
        )
      }
      button={{
        title: t('translations:log_in'),
        onPress: submit,
        disabled: !canSubmit,
        busy,
      }}>
      <View>
        <CoopSign />
        <Text style={styles.title} accessibilityRole="header">
          {t('translations:login_title')}
        </Text>
        <Text style={styles.coop}>{t('translations:coop_name')}</Text>
      </View>
      <TextField
        value={email}
        label={t('translations:email')}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        editable={hasUsableAddress}
      />
      <TextField
        value={password}
        label={t('translations:password')}
        onChangeText={setPassword}
        secureTextEntry
        autoCorrect={false}
        autoComplete="password"
        textContentType="password"
        editable={hasUsableAddress}
        onSubmitEditing={() => canSubmit && submit()}
      />
      <View>
        <TextLink
          text={t('translations:forgot_password')}
          disabled={!hasUsableAddress}
          onPress={() =>
            navigation.navigate(AuthScreen.ForgotPassword, {
              email: email.trim(),
            })
          }
        />
        {/* Spec 0078 (AC-25): the riders' privacy notice, readable before signing in. */}
        <TextLink
          text={t('translations:privacy_notice')}
          onPress={() => navigation.navigate(AuthScreen.PrivacyNotice)}
        />
      </View>
    </AuthPage>
  );
};

const TextLink = ({
  text,
  onPress,
  disabled = false,
}: {
  text: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <Pressable
    style={styles.link}
    disabled={disabled}
    onPress={onPress}
    accessibilityRole="link">
    <Text style={[styles.linkText, disabled && styles.linkOff]}>{text}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  title: {
    ...typeScale.h1,
    color: color.foreground,
    marginTop: space['4'],
  },
  coop: {
    ...typeScale.body,
    color: color['muted-foreground'],
  },
  link: {
    minHeight: control.xl,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  linkText: {
    ...typeScale.h4,
    color: color.foreground,
    textDecorationLine: 'underline',
  },
  linkOff: {
    color: color['muted-foreground'],
    textDecorationLine: 'none',
  },
});
