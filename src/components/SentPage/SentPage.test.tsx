import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SentPage } from './SentPage';

// Spec 0091 (AC-6): a check, what was sent, and one button that goes back.
describe('SentPage', () => {
  it('shows the check, the words, what it is given, and the button', () => {
    const onPress = jest.fn();
    render(
      <SentPage
        words={{ title: 'Report sent', line: 'Dispatch sees it.' }}
        button={{ title: 'Back', onPress }}>
        <Text>Second thing</Text>
      </SentPage>,
    );

    expect(
      screen.getByTestId('phosphor-react-native-check-circle-regular'),
    ).toBeTruthy();
    expect(screen.getByRole('header').props.children).toBe('Report sent');
    expect(screen.getByText('Dispatch sees it.')).toBeTruthy();
    expect(screen.getByText('Second thing')).toBeTruthy();
    fireEvent.press(screen.getByText('Back'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
