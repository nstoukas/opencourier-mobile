import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import i18n from 'i18next';
import { typeScale } from '@app/styles/theme';
import { Account } from './Account';
import { MainScreens } from '@app/navigation/main/types';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';

describe('Account screen (row 84, decision 84.7)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders title, back button, and the four account rows', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(screen.getByText(i18n.t('translations:account'))).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:change_password')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:account_changes')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:privacy_notice')),
    ).toBeTruthy();
    expect(screen.getByText(i18n.t('translations:licenses'))).toBeTruthy();
  });

  it('navigates back when back button pressed', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.UNSAFE_getByType(BackNavButton));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('navigates to ChangePassword screen on press', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:change_password')));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.ChangePassword,
    );
  });

  it('navigates to AccountChanges screen on press', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:account_changes')));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.AccountChanges,
    );
  });

  // Spec 0078, AC-25: the privacy notice is always reachable from Account.
  it('navigates to the Privacy notice screen on press (AC-25)', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:privacy_notice')));
    expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.PrivacyNotice,
    );
  });

  it('navigates to Licences screen on press', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:licenses')));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(MainScreens.Licences);
  });

  // Row 237 (item 7): Account title matches the other screens at h1 size.
  it('uses the h1 type size on its screen title (row 237, item 7)', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);
    const title = screen.getByText(i18n.t('translations:account'));
    expect(StyleSheet.flatten(title.props.style).fontSize).toBe(
      typeScale.h1.fontSize,
    );
  });
});
