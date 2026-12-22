import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { BackNavButton, BackButtonType } from './BackNavButton';

// Expected token values from design-system-new/opencourier/tokens.json (spec 0082, AC-7).
const INPUT_COLOR = '#8f8d88';
const CONTROL_BORDER_WIDTH = 2;

describe('BackNavButton (spec 0082, AC-7)', () => {
  it('renders the default white outline button with a 2 px input-coloured edge', () => {
    const { UNSAFE_getByType } = render(<BackNavButton onPress={jest.fn()} />);

    const button = UNSAFE_getByType(TouchableOpacity);
    const flatStyle = StyleSheet.flatten(button.props.style);

    expect(flatStyle.borderWidth).toBe(CONTROL_BORDER_WIDTH);
    expect(flatStyle.borderColor).toBe(INPUT_COLOR);
  });

  it('renders an explicit white BackNavButton with a 2 px input-coloured edge', () => {
    const { UNSAFE_getByType } = render(
      <BackNavButton type={BackButtonType.white} onPress={jest.fn()} />,
    );

    const button = UNSAFE_getByType(TouchableOpacity);
    const flatStyle = StyleSheet.flatten(button.props.style);

    expect(flatStyle.borderWidth).toBe(CONTROL_BORDER_WIDTH);
    expect(flatStyle.borderColor).toBe(INPUT_COLOR);
  });

  it('calls onPress when tapped', () => {
    const onPress = jest.fn();
    const { UNSAFE_getByType } = render(<BackNavButton onPress={onPress} />);

    fireEvent.press(UNSAFE_getByType(TouchableOpacity));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('keeps the solid black variant distinct from the white outline button', () => {
    const { UNSAFE_getByType } = render(
      <BackNavButton type={BackButtonType.black} onPress={jest.fn()} />,
    );

    const button = UNSAFE_getByType(TouchableOpacity);
    const flatStyle = StyleSheet.flatten(button.props.style);

    expect(flatStyle.backgroundColor).toBe('#393938');
    expect(flatStyle.borderColor).toBe('#ffffff');
    expect(flatStyle.borderWidth).toBe(1);
  });
});
