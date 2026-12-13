import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { render, fireEvent, act, cleanup } from '@testing-library/react-native';
import { SettingsCell, SettingsCellType } from './SettingsCell';
import { control } from '@app/styles/theme';
import i18n from '@app/localization/i18n';

describe('SettingsCell with switch (spec 0007, AC-5)', () => {
  it('has minHeight 48 (control.xl) on the switch row style', () => {
    const { UNSAFE_getByType } = render(
      <SettingsCell
        cellType={SettingsCellType.switch}
        title="auto_accept"
        switchValue={false}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    const flatStyle = StyleSheet.flatten(row.props.style);
    expect(flatStyle.minHeight).toBe(control.xl);
    expect(flatStyle.minHeight).toBe(48);
  });

  it('pressing the row calls onSwitchValueChange with true when switchValue is false', () => {
    const onSwitchValueChange = jest.fn();
    const { UNSAFE_getByType } = render(
      <SettingsCell
        cellType={SettingsCellType.switch}
        title="auto_accept"
        switchValue={false}
        onSwitchValueChange={onSwitchValueChange}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    fireEvent.press(row);
    expect(onSwitchValueChange).toHaveBeenCalledTimes(1);
    expect(onSwitchValueChange).toHaveBeenCalledWith(true);
  });

  it('pressing the row calls onSwitchValueChange with false when switchValue is true', () => {
    const onSwitchValueChange = jest.fn();
    const { UNSAFE_getByType } = render(
      <SettingsCell
        cellType={SettingsCellType.switch}
        title="auto_accept"
        switchValue={true}
        onSwitchValueChange={onSwitchValueChange}
      />,
    );
    const row = UNSAFE_getByType(TouchableOpacity);
    fireEvent.press(row);
    expect(onSwitchValueChange).toHaveBeenCalledTimes(1);
    expect(onSwitchValueChange).toHaveBeenCalledWith(false);
  });
});

// Row 237 (item 2 & Offer sound title ruling): SettingsCell wraps title and subtitle with
// withRoomForAccent for both plain and switch rows; Greek offer_sound is «Ήχος προτάσεων».
describe('SettingsCell leading accent and Greek Offer sound title (row 237)', () => {
  afterEach(async () => {
    cleanup();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('in Greek, plain row prepends U+200A to accented title («Ήχος προτάσεων») and accented subtitle', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    const { getByText } = render(
      <SettingsCell
        cellType={SettingsCellType.plain}
        title="offer_sound"
        subtitle="ring_check_checking"
      />,
    );

    const titleNode = getByText('\u200AΉχος προτάσεων', { normalizer: s => s });
    expect(titleNode.props.children).toBe('\u200AΉχος προτάσεων');
    expect(titleNode.props.children.charCodeAt(0)).toBe(0x200a);

    const expectedSubtitle = `\u200A${i18n.t(
      'translations:ring_check_checking',
    )}`;
    const subtitleNode = getByText(expectedSubtitle, { normalizer: s => s });
    expect(subtitleNode.props.children.charCodeAt(0)).toBe(0x200a);
  });

  it('in Greek, switch row prepends U+200A to accented title and subtitle', async () => {
    await act(async () => {
      await i18n.changeLanguage('el');
    });

    const { getByText } = render(
      <SettingsCell
        cellType={SettingsCellType.switch}
        title="offer_sound"
        subtitle="ring_check_checking"
        switchValue={false}
      />,
    );

    const titleNode = getByText('\u200AΉχος προτάσεων', { normalizer: s => s });
    expect(titleNode.props.children.charCodeAt(0)).toBe(0x200a);
    const expectedSubtitle = `\u200A${i18n.t(
      'translations:ring_check_checking',
    )}`;
    const subtitleNode = getByText(expectedSubtitle, { normalizer: s => s });
    expect(subtitleNode.props.children.charCodeAt(0)).toBe(0x200a);
  });

  it('in English, adds no hair space and keeps "Offer sound and volume"', () => {
    const { getByText } = render(
      <SettingsCell
        cellType={SettingsCellType.plain}
        title="offer_sound"
        subtitle="ring_check_checking"
      />,
    );

    const titleNode = getByText('Offer sound and volume', {
      normalizer: s => s,
    });
    expect(titleNode.props.children).toBe('Offer sound and volume');
    expect(titleNode.props.children.charCodeAt(0)).not.toBe(0x200a);
  });
});
