import React from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  Text,
} from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { EmptyPage } from './EmptyPage';

// Spec 0089 (AC-7): a page with one thing to say.
describe('EmptyPage', () => {
  it('shows a title, a line and its button, and the button works', () => {
    const onPress = jest.fn();
    render(
      <EmptyPage
        icon={KeyIcon}
        title="Did not load"
        line="One line"
        button={{ title: 'Try again', onPress }}
      />,
    );

    expect(screen.getByRole('header').props.children).toBe('Did not load');
    expect(screen.getByText('One line')).toBeTruthy();
    fireEvent.press(screen.getByText('Try again'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('with no line and no button draws the title only', () => {
    render(<EmptyPage icon={KeyIcon} title="Nothing here" />);

    expect(screen.getByText('Nothing here')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is read out on iPhone, title and line', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const say = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});

    const view = render(
      <EmptyPage icon={KeyIcon} title="Did not load" line="One line" />,
    );
    expect(say).toHaveBeenCalledWith('Did not load. One line');

    view.rerender(<EmptyPage icon={KeyIcon} title="Nothing here" />);
    expect(say).toHaveBeenLastCalledWith('Nothing here');
    jest.restoreAllMocks();
  });

  // Spec 0091: a second button under the first.
  it('draws what it is given under its button', () => {
    render(
      <EmptyPage
        icon={KeyIcon}
        title="Did not load"
        button={{ title: 'Try again', onPress: jest.fn() }}>
        <Text>Call dispatch</Text>
      </EmptyPage>,
    );

    expect(screen.getByText('Try again')).toBeTruthy();
    expect(screen.getByText('Call dispatch')).toBeTruthy();
  });

  // Spec 0092 review: no second read while the first is on its way.
});
