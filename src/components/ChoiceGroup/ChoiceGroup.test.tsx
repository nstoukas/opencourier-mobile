import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ChoiceGroup } from './ChoiceGroup';

// Spec 0091 (AC-2): a question as a heading, then its choices.
describe('ChoiceGroup', () => {
  const choices = [
    { value: 'A', title: 'First', line: 'Paid', testID: 'a' },
    { value: 'B', title: 'Second', testID: 'b' },
  ];

  it('is a group of radio buttons named by the question', () => {
    render(
      <ChoiceGroup
        question="Why?"
        choices={choices}
        chosen="B"
        onChoose={jest.fn()}
      />,
    );

    expect(screen.getByRole('header').props.children).toBe('Why?');
    expect(screen.getByLabelText('Why?').props.accessibilityRole).toBe(
      'radiogroup',
    );
    expect(
      screen
        .getAllByRole('radio')
        .map(row => [
          row.props.accessibilityLabel,
          row.props.accessibilityState.checked,
        ]),
    ).toEqual([
      ['First, Paid', false],
      ['Second', true],
    ]);
  });

  it('gives back the value tapped, and nothing while disabled', () => {
    const onChoose = jest.fn();
    const group = (disabled: boolean) => (
      <ChoiceGroup
        question="Why?"
        choices={choices}
        chosen={null}
        onChoose={onChoose}
        disabled={disabled}
      />
    );
    const view = render(group(false));
    fireEvent.press(screen.getByTestId('a'));
    view.rerender(group(true));
    fireEvent.press(screen.getByTestId('b'));

    expect(onChoose.mock.calls).toEqual([['A']]);
  });
});
