import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Button } from './Button';

// Spec 0090 (AC-11): "busy" is said only by a button that is working. Row 383: React Native on Android keeps a state
// that is taken away, so the button always says true or false, and always has a label.
describe('Button: busy', () => {
  const state = () => screen.getByRole('button').props.accessibilityState;

  it('says busy while it is loading', () => {
    render(<Button title="Go" onPress={jest.fn()} isLoading />);

    expect(state().busy).toBe(true);
  });

  it.each([undefined, false])(
    'says it is not busy otherwise (isLoading %s)',
    isLoading => {
      render(<Button title="Go" onPress={jest.fn()} isLoading={isLoading} />);

      expect(state().busy).toBe(false);
    },
  );
  it('row 383: a button that worked and works again says so, with its label all along', () => {
    const button = (isLoading: boolean, label?: string) => (
      <Button
        title="Go"
        accessibilityLabel={label}
        onPress={jest.fn()}
        isLoading={isLoading}
      />
    );
    const view = render(button(false));
    const read = () => {
      const { accessibilityState, accessibilityLabel } =
        screen.getByRole('button').props;
      return [accessibilityState.busy, accessibilityLabel];
    };

    expect(read()).toEqual([false, 'Go']);
    view.rerender(button(true));
    expect(read()).toEqual([true, 'Go']);
    view.rerender(button(false));
    expect(read()).toEqual([false, 'Go']);
    view.rerender(button(false, 'Go, Location'));
    expect(read()).toEqual([false, 'Go, Location']);
  });
});
