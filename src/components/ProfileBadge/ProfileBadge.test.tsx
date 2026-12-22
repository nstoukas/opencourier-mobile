import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, cleanup, render } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { ProfileBadge } from './ProfileBadge';
import { UserStatus } from '@app/types/types';
import { color } from '@app/styles/theme';

// Spec 0084 (row 309): the avatar left Home and stays in the side menu with only its status dot;
// a screen reader hears the rider's status in words.
describe('ProfileBadge (side menu avatar with status dot, spec 0084)', () => {
  afterEach(async () => {
    cleanup();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it.each([
    [UserStatus.Online, 'Online', color.success],
    [UserStatus.LastCall, 'Last Call', color.warning],
    [UserStatus.Offline, 'Offline', color.destructive],
  ])(
    'renders the status dot in the right colour and sets accessibilityLabel="%s" for %s with no visible words',
    (status, expectedLabel, expectedColor) => {
      const { getByTestId, UNSAFE_queryByType } = render(
        <ProfileBadge userStatus={status} />,
      );

      const badge = getByTestId('profile-badge');
      expect(badge.props.accessible).toBe(true);
      expect(badge.props.accessibilityLabel).toBe(expectedLabel);

      const dot = getByTestId(`status-dot-${status}`);
      expect(StyleSheet.flatten(dot.props.style).backgroundColor).toBe(
        expectedColor,
      );

      // Avatar badge shows only the dot, no visible text words.
      expect(UNSAFE_queryByType(Text)).toBeNull();
    },
  );

  it('translates the status accessibilityLabel in Greek', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    const { getByTestId, rerender } = render(
      <ProfileBadge userStatus={UserStatus.Online} />,
    );
    expect(getByTestId('profile-badge').props.accessibilityLabel).toBe(
      'Σε σύνδεση',
    );

    rerender(<ProfileBadge userStatus={UserStatus.LastCall} />);
    expect(getByTestId('profile-badge').props.accessibilityLabel).toBe(
      'Τελευταία παραγγελία',
    );

    rerender(<ProfileBadge userStatus={UserStatus.Offline} />);
    expect(getByTestId('profile-badge').props.accessibilityLabel).toBe(
      'Εκτός σύνδεσης',
    );
  });

  it('renders safely without a dot or label when userStatus is undefined during logout (row 116)', () => {
    const { getByTestId, queryByTestId } = render(
      <ProfileBadge userStatus={undefined} />,
    );

    const badge = getByTestId('profile-badge');
    expect(badge.props.accessibilityLabel).toBeUndefined();
    expect(queryByTestId(/^status-dot-/)).toBeNull();
  });
});
