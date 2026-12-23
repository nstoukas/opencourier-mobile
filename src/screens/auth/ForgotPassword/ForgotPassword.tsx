import React, { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useMutation } from '@tanstack/react-query';
import { AuthScreen, AuthScreenProp } from '@app/navigation/auth/types';
import { TextField } from '@app/components/TextField/TextField';
import { services } from '@app/services/service';
import { pageStyles } from '@app/styles/page';
import { authFailureOf } from '@app/utilities/authErrors';
import { validateEmail } from '@app/utilities/text';
import { AuthPage } from '../AuthPage';

type Props = AuthScreenProp<AuthScreen.ForgotPassword>;

// Asks for a reset code by email (row 17, spec 0039, AC-6; spec 0093, AC-11). The server answers
// the same for every email, so any success moves on to Enter code.
export const ForgotPassword = ({ navigation, route }: Props) => {
  const { t } = useTranslation();
  const [email, setEmail] = useState(route.params.email);
  const trimmed = email.trim();

  const { error, mutate, isPending } = useMutation({
    mutationFn: services.userService.forgotPassword,
    onSuccess: () =>
      navigation.navigate(AuthScreen.EnterCode, { email: trimmed }),
  });

  const canSend = validateEmail(trimmed) && !isPending;
  const send = () => mutate(trimmed);

  return (
    <AuthPage
      title={t('translations:forgot_title')}
      onBack={() => navigation.goBack()}
      // 503 (mail off) and 429 stay on this screen with their sentence.
      failure={error ? authFailureOf(error, 'forgot') : null}
      button={{
        title: t('translations:send_code'),
        onPress: send,
        disabled: !canSend,
        busy: isPending,
      }}>
      <Text style={pageStyles.body}>{t('translations:forgot_body')}</Text>
      <TextField
        value={email}
        label={t('translations:email')}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        onSubmitEditing={() => canSend && send()}
      />
    </AuthPage>
  );
};
