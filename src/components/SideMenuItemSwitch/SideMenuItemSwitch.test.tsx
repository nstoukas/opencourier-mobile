import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { render, fireEvent, cleanup } from '@testing-library/react-native';
import { SideMenuItemSwitch } from './SideMenuItemSwitch';
import { SideMenuItem } from '@app/types/types';
import { control } from '@app/styles/theme';
import i18n from '@app/localization/i18n';

describe('SideMenuItemSwitch (spec 0007, AC-5)', () => {
  it('has minHeight 48 (control.xl) on the row style', () => {
    const { UNSAFE_getByType } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={() => {}}
        item={SideMenuItem.Location}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    const flatStyle = StyleSheet.flatten(row.props.style);
    expect(flatStyle.minHeight).toBe(control.xl);
    expect(flatStyle.minHeight).toBe(48);
  });

  it('pressing the row (not the Switch) calls onValueChange with true when isOn is false', () => {
    const onValueChange = jest.fn();
    const { UNSAFE_getByType } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={onValueChange}
        item={SideMenuItem.Location}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(true);
  });

  it('pressing the row (not the Switch) calls onValueChange with false when isOn is true', () => {
    const onValueChange = jest.fn();
    const { UNSAFE_getByType } = render(
      <SideMenuItemSwitch
        isOn={true}
        onValueChange={onValueChange}
        item={SideMenuItem.Location}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });
});

describe('SideMenuItemSwitch location label and hint (row 233)', () => {
  // Always restore English after each test so Greek cases never leak into other tests.
  beforeEach(async () => {
    await i18n.changeLanguage('en');
  });

  afterEach(async () => {
    // Unmount first so changing language does not trigger a state update on a mounted hook.
    cleanup();
    await i18n.changeLanguage('en');
  });

  it('shows "Location permission" and the SOS-inclusive hint in English, with no "real time" wording', () => {
    const { getByText, queryByText } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={() => {}}
        item={SideMenuItem.Location}
      />,
    );

    expect(getByText('Location permission')).toBeTruthy();
    expect(getByText('For dispatch, delivery and SOS')).toBeTruthy();
    expect(queryByText(/real[- ]?time/i)).toBeNull();
    expect(queryByText('Used only to dispatch and deliver')).toBeNull();
  });

  it('shows "Άδεια τοποθεσίας" and the Greek hint with "προτάσεις" and "SOS"', async () => {
    await i18n.changeLanguage('el');

    const { getByText, queryByText } = render(
      <SideMenuItemSwitch
        isOn={true}
        onValueChange={() => {}}
        item={SideMenuItem.Location}
      />,
    );

    expect(getByText('Άδεια τοποθεσίας')).toBeTruthy();
    expect(getByText('Για προτάσεις, παράδοση και SOS')).toBeTruthy();
    expect(queryByText(/πραγματικό χρόνο/i)).toBeNull();
    expect(queryByText('Μόνο για ανάθεση και παράδοση')).toBeNull();
  });

  it('renders the hint on a separate line below the label for the location switch', () => {
    const { UNSAFE_getAllByType } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={() => {}}
        item={SideMenuItem.Location}
      />,
    );

    const textLines = UNSAFE_getAllByType(Text).map(
      node => node.props.children,
    );
    expect(textLines).toEqual([
      'Location permission',
      'For dispatch, delivery and SOS',
    ]);
  });

  it('shows no hint line on any non-location switch row in English or Greek', async () => {
    const otherItems = Object.values(SideMenuItem).filter(
      item => item !== SideMenuItem.Location,
    );

    for (const item of otherItems) {
      const { queryByText, UNSAFE_getAllByType, unmount } = render(
        <SideMenuItemSwitch
          isOn={false}
          onValueChange={() => {}}
          item={item}
        />,
      );

      expect(queryByText('For dispatch, delivery and SOS')).toBeNull();
      // Only the label Text should render; no second hint line.
      expect(UNSAFE_getAllByType(Text)).toHaveLength(1);
      unmount();
    }

    await i18n.changeLanguage('el');
    const { queryByText, UNSAFE_getAllByType } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={() => {}}
        item={SideMenuItem.Settings}
      />,
    );
    expect(queryByText('Για προτάσεις, παράδοση και SOS')).toBeNull();
    expect(UNSAFE_getAllByType(Text)).toHaveLength(1);
  });

  it('still flips the switch when pressing the label or the hint text inside the row', () => {
    const onTurnOn = jest.fn();
    const { getByText: getByTextOff, unmount } = render(
      <SideMenuItemSwitch
        isOn={false}
        onValueChange={onTurnOn}
        item={SideMenuItem.Location}
      />,
    );
    fireEvent.press(getByTextOff('Location permission'));
    expect(onTurnOn).toHaveBeenCalledTimes(1);
    expect(onTurnOn).toHaveBeenCalledWith(true);
    unmount();

    const onTurnOff = jest.fn();
    const { getByText: getByTextOn } = render(
      <SideMenuItemSwitch
        isOn={true}
        onValueChange={onTurnOff}
        item={SideMenuItem.Location}
      />,
    );
    fireEvent.press(getByTextOn('For dispatch, delivery and SOS'));
    expect(onTurnOff).toHaveBeenCalledTimes(1);
    expect(onTurnOff).toHaveBeenCalledWith(false);
  });
});
