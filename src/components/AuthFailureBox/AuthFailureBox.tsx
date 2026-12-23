import React from 'react';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { AuthFailure } from '@app/utilities/authErrors';

// Spec 0093 (AC-9): why the last try on a logged out screen failed, over what was typed.
export const AuthFailureBox = ({ failure }: { failure: AuthFailure }) => (
  <StatusBox
    tone={failure.tone}
    redWords={failure.tone === 'red'}
    icon={failure.tone === 'red' ? XCircleIcon : CloudSlashIcon}
    title={failure.title}
    line={failure.line}
    announce
    testID="auth-failure"
  />
);
