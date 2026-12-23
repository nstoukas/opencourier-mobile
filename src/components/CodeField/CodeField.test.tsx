import React, { useState } from 'react';
import { Platform, Text, TextInput } from 'react-native';
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import '@app/localization/i18n';
import { CodeField } from './CodeField';

// Spec 0093 (AC-12, AC-17): six boxes that are one field.
const Host = ({ onCode }: { onCode: (code: string) => void }) => {
  const [code, setCode] = useState('');
  return (
    <CodeField
      value={code}
      onChange={next => {
        onCode(next);
        setCode(next);
      }}
    />
  );
};

describe('CodeField (spec 0093, AC-12)', () => {
  const originalOS = Platform.OS;
  const onCode = jest.fn();
  const field = () => screen.getByTestId('code-input');
  const type = (text: string) => fireEvent.changeText(field(), text);
  const boxes = () =>
    screen
      .UNSAFE_getAllByType(Text)
      .filter(t => t.props.maxFontSizeMultiplier === 1.5)
      .map(t => t.props.children);

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    cleanup();
    Platform.OS = originalOS;
  });

  it('a code pasted as "407 188" keeps all six digits', () => {
    render(<Host onCode={onCode} />);
    type('407 188');

    expect(onCode).toHaveBeenLastCalledWith('407188');
    expect(field().props.value).toBe('407188');
    expect(boxes()).toEqual(['4', '0', '7', '1', '8', '8']);
    // A maxLength would cut the pasted text before the space is taken out.
    expect(field().props.maxLength).toBeUndefined();
  });

  it('words round a pasted code are left out, and nothing past six digits is kept', () => {
    render(<Host onCode={onCode} />);
    type('Your code is 407188. It works for 15 minutes');

    expect(onCode).toHaveBeenLastCalledWith('407188');
  });

  it('deleting and typing again gives the new digit, with the cursor after the last one', () => {
    render(<Host onCode={onCode} />);
    type('407188');
    type('40718');
    expect(boxes()).toEqual(['4', '0', '7', '1', '8', '']);
    expect(field().props.selection).toEqual({ start: 5, end: 5 });

    type('407189');
    expect(onCode).toHaveBeenLastCalledWith('407189');
    expect(boxes()).toEqual(['4', '0', '7', '1', '8', '9']);
    expect(field().props.selection).toEqual({ start: 6, end: 6 });
  });

  it('the phone can fill the code in', () => {
    render(<Host onCode={onCode} />);

    expect(field().props.autoComplete).toBe('one-time-code');
    expect(field().props.textContentType).toBe('oneTimeCode');
    expect(field().props.keyboardType).toBe('number-pad');
  });

  it('is one field with one label for a screen reader: the drawn boxes and words are hidden', () => {
    render(<Host onCode={onCode} />);
    type('407');

    expect(screen.UNSAFE_getAllByType(TextInput)).toHaveLength(1);
    expect(screen.getByLabelText('6 digit code')).toBeTruthy();
    // Nothing a screen reader can reach is a drawn digit or a second copy of the label.
    expect(screen.queryByText('4')).toBeNull();
    expect(screen.queryByText('6 digit code')).toBeNull();
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeTruthy();
    // TalkBack's own setting, which the queries above cannot tell from an iPhone's.
    expect(
      screen.UNSAFE_getByProps({
        importantForAccessibility: 'no-hide-descendants',
      }).props.accessibilityElementsHidden,
    ).toBe(true);
  });

  it('on Android says the typed digits one by one (AC-17); an iPhone says the label only', () => {
    render(<Host onCode={onCode} />);
    type('407');
    expect(field().props.accessibilityLabel).toBe('6 digit code');
    cleanup();

    Platform.OS = 'android';
    render(<Host onCode={onCode} />);
    type('407');
    expect(field().props.accessibilityLabel).toBe('6 digit code, 4 0 7');
  });
});
