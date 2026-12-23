import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FoldedPart } from './FoldedPart';

// Spec 0089 (AC-19): a part folded until its title is tapped, and never hiding something new.
describe('FoldedPart', () => {
  const part = (
    props: { opensFor?: string; news?: string; note?: string } = {},
  ) => (
    <FoldedPart title="Requests" testID="part" {...props}>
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

  it('opensFor opens it from the start, and also when it arrives later', () => {
    const first = render(part({ opensFor: 'a1' }));
    expect(isOpen()).toBe(true);
    first.unmount();

    const view = render(part());
    expect(isOpen()).toBe(false);
    view.rerender(part({ opensFor: 'a1' }));
    expect(isOpen()).toBe(true);
    expect(head().props.accessibilityState).toEqual({ expanded: true });
  });

  it('folded by hand it stays folded for the same value, and opens again for a new one', () => {
    const view = render(part({ opensFor: 'a1' }));
    fireEvent.press(head());

    view.rerender(part({ opensFor: 'a1' }));
    expect(isOpen()).toBe(false);

    view.rerender(part({ opensFor: 'a1,a2' }));
    expect(isOpen()).toBe(true);
  });

  it('never folds by itself', () => {
    const view = render(part({ opensFor: 'a1' }));

    view.rerender(part());

    expect(isOpen()).toBe(true);
  });

  it('news is words on the folded title only, and opens nothing', () => {
    const view = render(part({ news: 'New answer' }));
    expect(isOpen()).toBe(false);
    expect(screen.getByText('New answer')).toBeTruthy();

    fireEvent.press(head());
    expect(screen.queryByText('New answer')).toBeNull();
    view.unmount();
  });

  it('a note stands on the title, folded or open', () => {
    render(part({ note: '18 Nov 2026' }));
    expect(screen.getByText('18 Nov 2026')).toBeTruthy();

    fireEvent.press(head());
    expect(screen.getByText('18 Nov 2026')).toBeTruthy();
  });
});
