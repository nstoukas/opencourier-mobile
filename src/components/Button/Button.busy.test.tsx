import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { Button } from './Button';

// Spec 0090 (AC-11): "busy" is said only by a button that is working.
describe('Button: busy', () => {
  const state = () => screen.getByRole('button').props.accessibilityState;

  it('says busy while it is loading', () => {
    render(<Button title="Go" onPress={jest.fn()} isLoading />);

    expect(state().busy).toBe(true);
  });

  it.each([undefined, false])(
    'carries no busy state otherwise (isLoading %s)',
    isLoading => {
      render(<Button title="Go" onPress={jest.fn()} isLoading={isLoading} />);

      expect(state()?.busy).toBeUndefined();
    },
  );
});
