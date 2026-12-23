import React from 'react';
import { StyleSheet, Switch } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { Icon } from '@app/components/Icon/Icon';
import { color } from '@app/styles/theme';
import { SettingRow } from './SettingRow';

// Spec 0089 (AC-2): one row, as a link, a switch or a red action.
describe('SettingRow', () => {
  const show = (props: Partial<React.ComponentProps<typeof SettingRow>>) => {
    const onPress = jest.fn();
    const view = render(
      <SettingRow
        icon={KeyIcon}
        title="Title"
        onPress={onPress}
        testID="row"
        {...props}
      />,
    );
    return { view, onPress };
  };
  const row = () => screen.getByTestId('row');
  const arrows = (view: ReturnType<typeof render>) =>
    view
      .UNSAFE_getAllByType(Icon)
      .filter(icon => icon.props.icon === CaretRightIcon);

  it('a link: a button with an arrow, saying title and line, at least 56 high', () => {
    const { view, onPress } = show({ line: 'Second line' });

    expect(row().props.accessibilityRole).toBe('button');
    expect(row().props.accessibilityLabel).toBe('Title, Second line');
    expect(StyleSheet.flatten(row().props.style).minHeight).toBe(56);
    expect(arrows(view)).toHaveLength(1);
    expect(view.UNSAFE_queryByType(Switch)).toBeNull();
    fireEvent.press(row());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a switch: the whole row is the switch, with no arrow', () => {
    const { view, onPress } = show({ switchedOn: true });

    expect(row().props.accessibilityRole).toBe('switch');
    expect(row().props.accessibilityState).toEqual({
      checked: true,
      disabled: false,
    });
    expect(view.UNSAFE_getByType(Switch).props.value).toBe(true);
    expect(arrows(view)).toHaveLength(0);
    fireEvent.press(row());
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a red action: red words and no arrow', () => {
    const { view } = show({ destructive: true });

    expect(
      StyleSheet.flatten(screen.getByText('Title').props.style).color,
    ).toBe(color.destructive);
    expect(arrows(view)).toHaveLength(0);
  });

  it('disabled: takes no tap and says so to a screen reader', () => {
    const { onPress } = show({ disabled: true });

    expect(row().props.accessibilityState).toEqual({ disabled: true });
    fireEvent.press(row());
    expect(onPress).not.toHaveBeenCalled();
  });
});
