import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import i18n from 'i18next';
import { typeScale } from '@app/styles/theme';
import { Account } from './Account';
import { MainScreens } from '@app/navigation/main/types';

let mockUser: any;
jest.mock('@app/hooks/useUser', () => () => ({ user: mockUser }));

let mockNewAnswer = false;
jest.mock('@app/hooks/useReviewRequests', () => ({
  useHasNewReviewAnswer: () => mockNewAnswer,
}));

describe('Account screen (row 84, decision 84.7, spec 0089 AC-16)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockUser = {
      id: 'rider-1',
      firstName: 'Eleni',
      lastName: 'Rider',
      phoneNumber: '+306900000001',
      email: 'eleni@coop.gr',
    };
    mockNewAnswer = false;
  });

  it('renders title, back button, and the six account rows in order, Signed in phones right after Change password (spec 0117, AC-1)', () => {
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
    expect(
      screen
        .getAllByTestId(/^account-/)
        .map(row => row.props.testID)
        .filter((id, i, all) => all.indexOf(id) === i),
    ).toEqual([
      'account-change_password',
      'account-signed_in_phones',
      'account-account_changes',
      'account-how_title',
      'account-privacy_notice',
      'account-licenses',
    ]);
  });

  it('shows the name, phone and login email of the user on the phone', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(screen.getByText('Eleni Rider')).toBeTruthy();
    expect(screen.getByText('+306900000001')).toBeTruthy();
    expect(screen.getByText('eleni@coop.gr')).toBeTruthy();
  });

  it('leaves out a missing detail, label and all', () => {
    mockUser = { ...mockUser, phoneNumber: undefined };

    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(
      screen.queryByText(i18n.t('translations:account_field_phoneNumber')),
    ).toBeNull();
    expect(screen.getByText('eleni@coop.gr')).toBeTruthy();
    expect(screen.queryByText(/undefined|null/)).toBeNull();
  });

  it('with no user yet draws the rows and no name', () => {
    mockUser = undefined;

    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(screen.queryByText('Eleni Rider')).toBeNull();
    expect(screen.getByTestId('account-licenses')).toBeTruthy();
  });

  it('How offers and pay work opens its page, with no mark when there is no new answer', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(screen.queryByTestId('account-how_title-dot')).toBeNull();
    fireEvent.press(screen.getByTestId('account-how_title'));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.HowItWorks,
    );
  });

  it('marks How offers and pay work, and only it, when a review answer is new', () => {
    mockNewAnswer = true;

    render(<Account navigation={mockNavigation} route={{} as any} />);

    expect(screen.getByTestId('account-how_title-dot')).toBeTruthy();
    expect(screen.queryAllByTestId(/-dot$/)).toHaveLength(1);
    expect(
      screen.getByTestId('account-how_title').props.accessibilityLabel,
    ).toBe(
      `${i18n.t('translations:how_title')}, ${i18n.t(
        'translations:review_new_answer',
      )}`,
    );
  });

  it('navigates back when back button pressed', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('navigates to ChangePassword screen on press', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:change_password')));
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.ChangePassword,
    );
  });

  // Spec 0117 (AC-1): the row's words are the spec's, and it opens the screen.
  it('the "Signed in phones" row opens its screen, and nothing else', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText('Signed in phones'));

    expect(mockNavigation.navigate).toHaveBeenCalledTimes(1);
    expect(mockNavigation.navigate).toHaveBeenCalledWith(
      MainScreens.SignedInPhones,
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

  // Spec 0089 (AC-1): every screen's title is h3.
  it('uses the h3 type size on its screen title (row 237, item 7)', () => {
    render(<Account navigation={mockNavigation} route={{} as any} />);
    const title = screen.getByText(i18n.t('translations:account'));
    expect(StyleSheet.flatten(title.props.style).fontSize).toBe(
      typeScale.h3.fontSize,
    );
  });
});
