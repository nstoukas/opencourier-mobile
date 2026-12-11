import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { HomeTopSlot } from './HomeTopSlot';
import { ProfileBadge } from '@app/components/ProfileBadge/ProfileBadge';
import { UserStatus } from '@app/types/types';
import { color } from '@app/styles/theme';

describe('HomeTopSlot (spec 0018, AC-14, row 134 Clauses 2 & 3)', () => {
  it('renders the profile badge, connection dot, and child banners in order', () => {
    const onMenuMock = jest.fn();

    const { getByTestId, getByText, UNSAFE_getByType } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={onMenuMock}>
        <View testID="mock-banner">
          <Text>Dispatch Stop Banner</Text>
        </View>
      </HomeTopSlot>,
    );

    expect(getByTestId('home-top-slot')).toBeTruthy();
    expect(getByText('Online', { includeHiddenElements: true })).toBeTruthy();
    expect(getByTestId('connection-dot')).toBeTruthy();
    expect(getByTestId('mock-banner')).toBeTruthy();
    expect(getByText('Dispatch Stop Banner')).toBeTruthy();

    // Tapping the status word under the frame opens menu (Clause 2)
    fireEvent.press(getByText('Online', { includeHiddenElements: true }));
    expect(onMenuMock).toHaveBeenCalledTimes(1);

    // Tapping the avatar badge also opens menu
    fireEvent.press(UNSAFE_getByType(ProfileBadge));
    expect(onMenuMock).toHaveBeenCalledTimes(2);
  });

  it('renders sosAction slot at the top row when provided (spec 0022, AC-1)', () => {
    const { getByTestId } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={jest.fn()}
        sosAction={<View testID="test-sos-action" />}>
        <View testID="child-banner" />
      </HomeTopSlot>,
    );

    expect(getByTestId('test-sos-action')).toBeTruthy();
    expect(getByTestId('child-banner')).toBeTruthy();
  });

  it('StatusWord sits under the badge frame (BADGE_WIDTH 80) and tapping it calls onMenu (Clause 2)', () => {
    const onMenuMock = jest.fn();
    const { getByTestId, getByText } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={onMenuMock}
      />,
    );

    const statusWord = getByTestId('status-word', {
      includeHiddenElements: true,
    });
    expect(statusWord).toBeTruthy();

    // Tapping status word triggers onMenu
    fireEvent.press(getByText('Online', { includeHiddenElements: true }));
    expect(onMenuMock).toHaveBeenCalledTimes(1);
  });

  it('renders Last call word in ink (warning-foreground) on yellow tag under the frame (Clause 2)', () => {
    const { getByTestId, getByText } = render(
      <HomeTopSlot
        userStatus={UserStatus.LastCall}
        connectionStatus="connected"
        onMenu={jest.fn()}
      />,
    );

    expect(
      getByTestId('status-word', { includeHiddenElements: true }),
    ).toBeTruthy();
    const text = getByText('Last Call', { includeHiddenElements: true });
    const flatStyle = StyleSheet.flatten(text.props.style);
    expect(flatStyle.color).toBe(color['warning-foreground']);
  });

  it('renders middle slot (hours pill) between badge frame and sosAction in top row (Clause 3)', () => {
    const { getByTestId } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={jest.fn()}
        middle={<View testID="test-middle-pill" />}
        sosAction={<View testID="test-sos-action" />}
      />,
    );

    const middlePill = getByTestId('test-middle-pill');
    expect(middlePill).toBeTruthy();

    // Parent container of middle slot has flex: 1 and minWidth: 0 so it never pushes SOS off
    let current: any = middlePill;
    let foundStyle: any = null;
    while (current && current.parent) {
      current = current.parent;
      const flattened = current.props?.style
        ? StyleSheet.flatten(current.props.style)
        : null;
      if (flattened && flattened.flex === 1) {
        foundStyle = flattened;
        break;
      }
    }
    expect(foundStyle).not.toBeNull();
    expect(foundStyle.flex).toBe(1);
    expect(foundStyle.minWidth).toBe(0);
  });

  // Pinned tests for row 134 review finding:
  // "The menu button has no name for a screen reader on Home"

  it('pins (a): avatar badge button role and its "Menu, Online" / "Menu, Last Call" / "Menu, Offline" label', () => {
    const statuses = [
      { status: UserStatus.Online, label: 'Menu, Online' },
      { status: UserStatus.LastCall, label: 'Menu, Last Call' },
      { status: UserStatus.Offline, label: 'Menu, Offline' },
    ];

    for (const { status, label } of statuses) {
      const { getByRole, getByLabelText } = render(
        <HomeTopSlot
          userStatus={status}
          connectionStatus="connected"
          onMenu={jest.fn()}
        />,
      );
      const button = getByRole('button');
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe(label);
      expect(getByLabelText(label)).toBeTruthy();
    }
  });

  it('pins (b): status word under the frame is hidden from screen readers (no-hide-descendants) yet still visible and tappable', () => {
    const onMenuMock = jest.fn();
    const { queryByText, queryByTestId, getByText, getByTestId, UNSAFE_getByType } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={onMenuMock}
      />,
    );

    // Screen readers should not find the status word (it is hidden by no-hide-descendants)
    expect(queryByText('Online')).toBeNull();
    expect(queryByTestId('status-word')).toBeNull();

    // The Pressable under the badge frame has accessible={false} and importantForAccessibility="no-hide-descendants"
    const pressable = UNSAFE_getByType(Pressable);
    expect(pressable.props.accessible).toBe(false);
    expect(pressable.props.importantForAccessibility).toBe('no-hide-descendants');

    // Yet it is still visible in the component tree
    const statusWord = getByTestId('status-word', { includeHiddenElements: true });
    expect(statusWord).toBeTruthy();
    const statusText = getByText('Online', { includeHiddenElements: true });
    expect(statusText).toBeTruthy();

    // And tapping the status word still calls onMenu
    fireEvent.press(statusText);
    expect(onMenuMock).toHaveBeenCalledTimes(1);
  });

  it('translates avatar button accessibilityLabel in Greek on HomeTopSlot', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });
    try {
      const { getByRole, getByLabelText, unmount } = render(
        <HomeTopSlot
          userStatus={UserStatus.Online}
          connectionStatus="connected"
          onMenu={jest.fn()}
        />,
      );
      const button = getByRole('button');
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe('Μενού, Σε σύνδεση');
      expect(getByLabelText('Μενού, Σε σύνδεση')).toBeTruthy();
      unmount();
    } finally {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('calls onHeight with the container layout height when onLayout fires (row 215)', () => {
    const onHeightMock = jest.fn();
    const { getByTestId } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={jest.fn()}
        onHeight={onHeightMock}
      />,
    );

    const slot = getByTestId('home-top-slot');
    // React Native fires layout with nativeEvent.layout.height after measuring the slot
    fireEvent(slot, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 118 } },
    });
    expect(onHeightMock).toHaveBeenCalledTimes(1);
    expect(onHeightMock).toHaveBeenCalledWith(118);

    // When a banner appears and grows the slot, the new height is reported too
    fireEvent(slot, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 184 } },
    });
    expect(onHeightMock).toHaveBeenCalledTimes(2);
    expect(onHeightMock).toHaveBeenLastCalledWith(184);
  });

  it('does not throw on layout when onHeight is omitted (row 215)', () => {
    const { getByTestId } = render(
      <HomeTopSlot
        userStatus={UserStatus.Online}
        connectionStatus="connected"
        onMenu={jest.fn()}
      />,
    );

    expect(() => {
      fireEvent(getByTestId('home-top-slot'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 412, height: 118 } },
      });
    }).not.toThrow();
  });
});
