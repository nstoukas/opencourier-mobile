import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { color } from '@app/styles/theme';
import { ChoiceButtons } from './ChoiceButtons';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({
    width: 360,
    height: 720,
    scale: 2,
    fontScale: mockFontScale,
  }),
}));

// Spec 0091 (AC-11), spec 0082 (AC-7).
describe('ChoiceButtons', () => {
  const onChoose = jest.fn();
  const element = (chosen: string | null, disabled = false) => (
    <ChoiceButtons
      question="Box 2"
      choices={[
        { value: 'S', title: 'Small', testID: 's' },
        { value: 'L', title: 'Large', testID: 'l' },
      ]}
      chosen={chosen}
      onChoose={onChoose}
      disabled={disabled}
    />
  );
  const styleOf = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style);
  beforeEach(() => {
    jest.clearAllMocks();
    mockFontScale = 1;
  });

  it.each([
    [1, 'row'],
    [1.3, 'row'],
    [1.31, 'column'],
    [2, 'column'],
  ])('at letters of %s they stand in a %s', (fontScale, expected) => {
    mockFontScale = fontScale;
    render(element(null));

    const holder = screen.UNSAFE_root.findAll(
      node =>
        (node.type as unknown) === 'View' &&
        node.findAll(
          child => child.props.testID === 's' || child.props.testID === 'l',
        ).length > 0 &&
        StyleSheet.flatten(node.props.style)?.gap !== undefined,
    );
    // The innermost such View is the one around the two buttons.
    const around = holder[holder.length - 1];
    expect(
      StyleSheet.flatten(around.props.style).flexDirection ?? 'column',
    ).toBe(expected);
    // Side by side they share the width.
    expect(styleOf('s').flex).toBe(expected === 'row' ? 1 : undefined);
  });

  it('draws the chosen one dark, the others with the 2 px input edge', () => {
    render(element('L'));

    expect(styleOf('l').backgroundColor).toBe(color.primary);
    expect(styleOf('s').backgroundColor).toBe(color.background);
    expect(styleOf('s').borderWidth).toBe(2);
    expect(styleOf('s').borderColor).toBe(color.input);
    expect(
      StyleSheet.flatten(screen.getByText('Large').props.style).color,
    ).toBe(color['primary-foreground']);
  });

  it('is a group of radio buttons named by the question; disabled takes no tap', () => {
    const view = render(element('S'));
    expect(screen.getByLabelText('Box 2').props.accessibilityRole).toBe(
      'radiogroup',
    );
    expect(screen.getByTestId('s').props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByTestId('l'));
    view.rerender(element('S', true));
    fireEvent.press(screen.getByTestId('l'));

    expect(onChoose.mock.calls).toEqual([['L']]);
  });
});
