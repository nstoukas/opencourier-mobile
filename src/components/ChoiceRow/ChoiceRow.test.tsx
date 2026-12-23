import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ChoiceRow } from './ChoiceRow';

// Spec 0089 (AC-3): one of a few choices; the whole row chooses at once.
describe('ChoiceRow', () => {
  it.each([true, false])(
    'is a radio button that says whether it is chosen (%s)',
    chosen => {
      render(
        <ChoiceRow
          title="Waze"
          chosen={chosen}
          onChoose={jest.fn()}
          testID="choice"
        />,
      );

      const row = screen.getByTestId('choice');
      expect(row.props.accessibilityRole).toBe('radio');
      expect(row.props.accessibilityState).toEqual({
        checked: chosen,
        disabled: false,
      });
      expect(row.props.accessibilityLabel).toBe('Waze');
      expect(StyleSheet.flatten(row.props.style).minHeight).toBe(56);
    },
  );

  // Spec 0091 (AC-2).
  it('has a second line, which a screen reader hears with the title', () => {
    render(
      <ChoiceRow
        title="Flat tyre"
        line="Paid"
        chosen={false}
        onChoose={jest.fn()}
        testID="choice"
      />,
    );

    expect(screen.getByText('Paid')).toBeTruthy();
    expect(screen.getByTestId('choice').props.accessibilityLabel).toBe(
      'Flat tyre, Paid',
    );
  });

  it('disabled says so and takes no tap', () => {
    const onChoose = jest.fn();
    render(
      <ChoiceRow
        title="Waze"
        chosen={false}
        onChoose={onChoose}
        disabled
        testID="choice"
      />,
    );

    fireEvent.press(screen.getByText('Waze'));
    expect(onChoose).not.toHaveBeenCalled();
    expect(screen.getByTestId('choice').props.accessibilityState.disabled).toBe(
      true,
    );
  });

  it('a tap on its words chooses it', () => {
    const onChoose = jest.fn();
    render(<ChoiceRow title="Waze" chosen={false} onChoose={onChoose} />);

    fireEvent.press(screen.getByText('Waze'));
    expect(onChoose).toHaveBeenCalledTimes(1);
  });
});
