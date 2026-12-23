import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FoldedPart } from './FoldedPart';

// Spec 0089 (AC-19): a part folded until its title is tapped, and never hiding something new.
describe('FoldedPart', () => {
  const part = (news?: string) => (
    <FoldedPart title="Requests" news={news} testID="part">
      <Text>Inside</Text>
    </FoldedPart>
  );
  const head = () => screen.getByTestId('part');
  const isOpen = () => !!screen.queryByText('Inside');

  it('starts folded, opens and folds with a tap, and says which', () => {
    render(part());

    expect(head().props.accessibilityRole).toBe('button');
    expect(head().props.accessibilityState).toEqual({ expanded: false });
    expect(isOpen()).toBe(false);

    fireEvent.press(head());
    expect(head().props.accessibilityState).toEqual({ expanded: true });
    expect(isOpen()).toBe(true);

    fireEvent.press(head());
    expect(isOpen()).toBe(false);
  });

  it('news opens it by itself, also when the news arrives later', () => {
    const view = render(part());
    expect(isOpen()).toBe(false);

    view.rerender(part('New answer'));

    expect(isOpen()).toBe(true);
    expect(head().props.accessibilityState).toEqual({ expanded: true });
    // Open, the words are inside: the title does not repeat them.
    expect(screen.queryByText('New answer')).toBeNull();
  });

  it('folded by hand it stays folded and keeps the news words on the title', () => {
    const view = render(part('New answer'));

    fireEvent.press(head());

    expect(isOpen()).toBe(false);
    expect(screen.getByText('New answer')).toBeTruthy();
    view.rerender(part('New answer'));
    expect(isOpen()).toBe(false);
  });
});
