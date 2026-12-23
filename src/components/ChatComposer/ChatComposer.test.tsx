import React from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
// @ts-expect-error React Native ships no types for this file.
import * as dimensions from 'react-native/Libraries/Utilities/useWindowDimensions';
import { fireEvent, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { useKeyboardShown } from '@app/hooks/useKeyboardShown';
import { control, typeScale } from '@app/styles/theme';
import { ChatComposer } from './ChatComposer';

jest.mock('@app/hooks/useKeyboardShown', () => ({
  useKeyboardShown: jest.fn(),
}));

// Spec 0092 (AC-10 to AC-12): the ready answers, the order strip and the field.
describe('ChatComposer', () => {
  const onSend = jest.fn();
  const onDropOrder = jest.fn();
  let windowSpy: jest.SpyInstance;

  const phone = (fontScale: number, keyboard = false) => {
    windowSpy.mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale,
    });
    (useKeyboardShown as jest.Mock).mockReturnValue(keyboard);
  };
  const composer = (
    props: Partial<React.ComponentProps<typeof ChatComposer>> = {},
  ) => (
    <ChatComposer
      answers={['On my way', 'I am at the door']}
      order="#4821"
      onDropOrder={onDropOrder}
      onSend={onSend}
      {...props}
    />
  );
  const answers = () => screen.UNSAFE_queryByType(ScrollView);
  const style = (testID: string) =>
    StyleSheet.flatten(screen.getByTestId(testID).props.style);
  const send = () => screen.getByTestId('chat-send');

  beforeEach(() => {
    jest.clearAllMocks();
    onSend.mockReturnValue(true);
    windowSpy = jest.spyOn(dimensions, 'default');
    phone(1);
  });
  afterEach(() => windowSpy.mockRestore());

  describe('ready answers (AC-10)', () => {
    it('are buttons at least 48 high that wrap, with room for three rows and a part of the next, and then scroll', () => {
      render(composer());

      expect(answers()!.props.horizontal).toBe(false);
      expect(
        StyleSheet.flatten(answers()!.props.contentContainerStyle).flexWrap,
      ).toBe('wrap');
      // Three rows of 48 and half of the next, with the three gaps of 8 between them.
      expect(StyleSheet.flatten(answers()!.props.style).maxHeight).toBe(192);
      const button = style('chat-preset-On my way');
      expect(button.minHeight).toBe(control.xl);
      expect(control.xl).toBe(48);
      // A long one wraps inside its button, which is never wider than the row.
      expect(button.maxWidth).toBe('100%');
      expect(
        screen.getByText('I am at the door').props.numberOfLines,
      ).toBeUndefined();
    });

    it.each([
      ['the keyboard is up', 1, true],
      ['the letters are above 1.3', 1.4, false],
    ])('are one sideways row while %s', (_name, scale, keyboard) => {
      phone(scale, keyboard);
      render(composer());

      expect(answers()!.props.horizontal).toBe(true);
      expect(
        StyleSheet.flatten(answers()!.props.style).maxHeight,
      ).toBeUndefined();
      expect(screen.getByText('On my way')).toBeTruthy();
    });

    it('still wrap at letters of 1.3', () => {
      phone(1.3);
      render(composer());
      expect(answers()!.props.horizontal).toBe(false);
    });

    it('are not there with large letters and the keyboard', () => {
      phone(2, true);
      render(composer());

      expect(answers()).toBeNull();
      expect(screen.getByTestId('chat-input')).toBeTruthy();
      expect(screen.getByTestId('chat-order')).toBeTruthy();
    });

    it('send on one tap, and leave what was typed', () => {
      render(composer());
      fireEvent.changeText(screen.getByTestId('chat-input'), 'Draft');

      fireEvent.press(screen.getByText('On my way'));
      expect(onSend.mock.calls).toEqual([['On my way']]);
      expect(screen.getByTestId('chat-input').props.value).toBe('Draft');
    });
  });

  describe('the order strip (AC-11)', () => {
    it('names the order the next messages go with', () => {
      render(composer());
      expect(screen.getByText('About order #4821')).toBeTruthy();
    });

    it('shows the order alone above 1.3, and still says the whole to a screen reader', () => {
      phone(2);
      render(composer());

      expect(screen.getByText('#4821')).toBeTruthy();
      expect(screen.queryByText('About order #4821')).toBeNull();
      expect(screen.getByLabelText('About order #4821')).toBeTruthy();
    });

    it('has a cross that takes the order off', () => {
      render(composer());

      fireEvent.press(screen.getByLabelText('Not about this order'));
      expect(onDropOrder).toHaveBeenCalledTimes(1);
      expect(onSend).not.toHaveBeenCalled();
    });

    it('is not there with no order', () => {
      render(composer({ order: null }));
      expect(screen.queryByTestId('chat-order')).toBeNull();
    });
  });

  describe('writing (AC-12)', () => {
    const lines = () =>
      (style('chat-input').maxHeight as number) - 16; /* its padding */

    it('grows to four lines', () => {
      render(composer());

      expect(screen.getByTestId('chat-input').props.multiline).toBe(true);
      expect(lines()).toBeCloseTo(typeScale.body.lineHeight * 4);
    });

    it('grows to two lines when the letters are above 1.3', () => {
      phone(2);
      render(composer());
      expect(lines()).toBeCloseTo(typeScale.body.lineHeight * 2 * 2);
    });

    it('has the words inside as its name, and takes 1000 characters', () => {
      render(composer());

      const input = screen.getByLabelText('Write to dispatch');
      expect(input.props.placeholder).toBe('Write to dispatch');
      expect(input.props.maxLength).toBe(1000);
    });

    it('send is an icon named "Send", off while the field is empty', () => {
      render(composer());

      expect(screen.queryByText('Send')).toBeNull();
      expect(screen.getByLabelText('Send')).toBeTruthy();
      expect(send().props.accessibilityState.disabled).toBe(true);
      fireEvent.press(send());
      fireEvent.changeText(screen.getByTestId('chat-input'), '   ');
      expect(send().props.accessibilityState.disabled).toBe(true);
      fireEvent.press(send());
      expect(onSend).not.toHaveBeenCalled();
    });

    it('clears the field once the words are on their way', () => {
      render(composer());
      fireEvent.changeText(screen.getByTestId('chat-input'), 'Hello');

      fireEvent.press(send());
      expect(onSend).toHaveBeenCalledWith('Hello');
      expect(screen.getByTestId('chat-input').props.value).toBe('');
    });

    it('keeps the words when there was nothing to send', () => {
      onSend.mockReturnValue(false);
      render(composer());
      fireEvent.changeText(screen.getByTestId('chat-input'), 'Hello');

      fireEvent.press(send());
      expect(screen.getByTestId('chat-input').props.value).toBe('Hello');
    });
  });
  // Spec 0093 (AC-17).
  it('on Android a screen reader hears what is typed in the box; an iPhone the label only', () => {
    const originalOS = Platform.OS;
    const input = () => screen.getByTestId('chat-input');
    try {
      render(composer());
      fireEvent.changeText(input(), 'At the gate');
      expect(input().props.accessibilityLabel).toBe(
        i18n.t('translations:chat_placeholder'),
      );

      Platform.OS = 'android';
      fireEvent.changeText(input(), 'At the door');
      expect(input().props.accessibilityLabel).toBe(
        `${i18n.t('translations:chat_placeholder')}, At the door`,
      );
    } finally {
      Platform.OS = originalOS;
    }
  });
});
