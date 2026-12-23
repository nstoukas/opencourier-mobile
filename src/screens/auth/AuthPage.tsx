import React from 'react';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { AuthFailureBox } from '@app/components/AuthFailureBox/AuthFailureBox';
import { FormPage } from '@app/components/FormPage/FormPage';
import { pageStyles } from '@app/styles/page';
import { AuthFailure } from '@app/utilities/authErrors';

type Props = {
  // Both left out on Log in, which has no way back and its own title in the page.
  title?: string;
  onBack?: () => void;
  failure: AuthFailure | null;
  // Something else to say at the top when nothing failed.
  message?: React.ReactNode;
  // `ComponentProps<typeof FormPage>['button']` is the type of FormPage's own `button`.
  button: React.ComponentProps<typeof FormPage>['button'];
  children: React.ReactNode;
};

// The frame of the three logged out screens (specs 0039 and 0093). `FormPage` keeps the button above the keyboard.
export const AuthPage = ({
  title,
  onBack,
  failure,
  message,
  button,
  children,
}: Props) => (
  <ScreenSafeArea style={pageStyles.screen}>
    {title ? <ScreenHeader title={title} onBack={onBack} /> : null}
    <FormPage
      message={failure ? <AuthFailureBox failure={failure} /> : message}
      button={button}>
      {children}
    </FormPage>
  </ScreenSafeArea>
);
