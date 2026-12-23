import React from 'react';
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { KeyIcon } from 'phosphor-react-native/src/icons/Key';
import { color } from '@app/styles/theme';
import { StatusBox } from './StatusBox';

// Spec 0089 (AC-6): the box grew a message's props, all off unless asked, so the job's boxes do not change.
describe('StatusBox as a message', () => {
  let say: jest.SpyInstance;

  beforeEach(() => {
    say = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const box = (props: Partial<React.ComponentProps<typeof StatusBox>> = {}) => (
    <StatusBox
      tone="green"
      icon={KeyIcon}
      title="Saved"
      line="The co-op can see it."
      testID="box"
      {...props}
    />
  );
  const style = (words: string) =>
    StyleSheet.flatten(screen.getByText(words).props.style);

  it.each(['ios', 'android'] as const)(
    'by default is not read out and has dark words (%s)',
    os => {
      jest.replaceProperty(Platform, 'OS', os);
      render(box());

      expect(
        screen.getByTestId('box').props.accessibilityLiveRegion,
      ).toBeUndefined();
      expect(say).not.toHaveBeenCalled();
      expect(style('Saved').color).toBe(color.foreground);
      expect(style('The co-op can see it.').color).toBe(color.foreground);
    },
  );

  it('yellow has the warning background and edge', () => {
    render(box({ tone: 'yellow' }));

    const look = StyleSheet.flatten(screen.getByTestId('box').props.style);
    expect(look.backgroundColor).toBe(color['warning-soft']);
    expect(look.borderColor).toBe(color.warning);
  });

  it('red words: title and line are red', () => {
    render(box({ tone: 'red', redWords: true }));

    expect(style('Saved').color).toBe(color.destructive);
    expect(style('The co-op can see it.').color).toBe(color.destructive);
  });

  it('announce on Android is a polite live region, not a second announcement', () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    render(box({ announce: true }));

    expect(screen.getByTestId('box').props.accessibilityLiveRegion).toBe(
      'polite',
    );
    expect(say).not.toHaveBeenCalled();
  });

  it('announce on iPhone says it, and says it again when the words change', () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const view = render(box({ announce: true }));

    expect(say).toHaveBeenCalledWith('Saved. The co-op can see it.');
    view.rerender(box({ announce: true, title: 'Removed', line: undefined }));
    expect(say).toHaveBeenLastCalledWith('Removed');
    expect(say).toHaveBeenCalledTimes(2);
  });
});
