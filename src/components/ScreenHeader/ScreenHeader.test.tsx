import React from 'react';
import { StyleSheet, View } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import '@app/localization/i18n';
import { color, control, typeScale } from '@app/styles/theme';
import { ScreenHeader } from './ScreenHeader';

// Spec 0089 (AC-1): the top of every screen but the map.
describe('ScreenHeader', () => {
  const header = () => screen.getByRole('header');

  it('with Back: an arrow that says "Back" in a 48 by 48 area, and goes back', () => {
    const onBack = jest.fn();
    render(<ScreenHeader title="Language" onBack={onBack} />);

    const back = screen.getByLabelText('Back');
    expect(back.props.accessibilityRole).toBe('button');
    const area = StyleSheet.flatten(back.props.style);
    expect([area.width, area.height]).toEqual([control.xl, control.xl]);
    expect(control.xl).toBe(48);
    fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('without Back (a tab): the title alone', () => {
    render(<ScreenHeader title="Settings" />);

    expect(screen.queryByTestId('screen-back')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(header().props.children).toBe('Settings');
  });

  it('is a header in h3, on a bar at least 56 high with a line under it, and a long title wraps', () => {
    const { toJSON } = render(<ScreenHeader title="A very long title" />);

    const title = StyleSheet.flatten(header().props.style);
    expect(title.fontSize).toBe(typeScale.h3.fontSize);
    expect(title.color).toBe(color.foreground);
    expect(header().props.numberOfLines).toBeUndefined();
    const bar = StyleSheet.flatten((toJSON() as any).props.style);
    expect(bar.minHeight).toBe(56);
    expect(bar.borderBottomWidth).toBe(1);
    expect(bar.borderBottomColor).toBe(color.border);
  });

  // Spec 0092: Chat puts its call button there.
  it('draws what it is given at its end, after the title', () => {
    render(<ScreenHeader title="Dispatch" end={<View testID="at-end" />} />);

    const parts = (screen.toJSON() as any).children;
    expect(parts.map((part: any) => part.props.testID)).toEqual([
      undefined,
      'at-end',
    ]);
  });
});
