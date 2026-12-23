import React from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { TextField } from './TextField';

// Expected token values from design-system-new/opencourier/tokens.json (spec 0082).
const RING_COLOR = '#393938';
const DESTRUCTIVE_COLOR = '#c8453e';
const INPUT_COLOR = '#8f8d88';

describe('TextField edge colours (spec 0082, row 306)', () => {
  // Finds the bordered box wrapping the TextInput (the View whose flattened style sets borderWidth).
  const getInputBoxStyle = (
    UNSAFE_getAllByType: ReturnType<typeof render>['UNSAFE_getAllByType'],
  ) => {
    const borderedView = UNSAFE_getAllByType(View).find(view => {
      const flat = StyleSheet.flatten(view.props.style);
      return flat && flat.borderWidth !== undefined;
    });
    expect(borderedView).toBeDefined();
    return StyleSheet.flatten(borderedView!.props.style);
  };

  it('uses input (#8f8d88) when unfocused, empty, and without an error', () => {
    const { UNSAFE_getAllByType } = render(
      <TextField label="Email" value="" onChangeText={jest.fn()} />,
    );

    const boxStyle = getInputBoxStyle(UNSAFE_getAllByType);
    expect(boxStyle.borderColor).toBe(INPUT_COLOR);
    expect(boxStyle.borderWidth).toBe(1);
  });

  it('still uses input (#8f8d88) when unfocused and filled without an error', () => {
    const { UNSAFE_getAllByType } = render(
      <TextField
        label="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );

    const boxStyle = getInputBoxStyle(UNSAFE_getAllByType);
    expect(boxStyle.borderColor).toBe(INPUT_COLOR);
  });

  it('uses ring (#393938) while focused, whether empty or filled', () => {
    const { UNSAFE_getByType, UNSAFE_getAllByType, rerender } = render(
      <TextField label="Email" value="" onChangeText={jest.fn()} />,
    );

    fireEvent(UNSAFE_getByType(TextInput), 'focus');
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);

    rerender(
      <TextField
        label="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);
  });

  it('uses destructive (#c8453e) when unfocused with an error, whether empty or filled', () => {
    const { UNSAFE_getAllByType, getByText, rerender } = render(
      <TextField
        label="Email"
        value=""
        error="Enter a valid email"
        onChangeText={jest.fn()}
      />,
    );

    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
    expect(getByText('Enter a valid email')).toBeTruthy();

    rerender(
      <TextField
        label="Email"
        value="bad-email"
        error="Enter a valid email"
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
  });

  it('stays destructive while focused, with the error still in view (spec 0089, AC-4)', () => {
    const onBlur = jest.fn();
    const { UNSAFE_getByType, UNSAFE_getAllByType, queryByText } = render(
      <TextField
        label="Email"
        value="bad"
        error="Invalid"
        onBlur={onBlur}
        onChangeText={jest.fn()}
      />,
    );

    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );

    fireEvent(UNSAFE_getByType(TextInput), 'focus');
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
    expect(queryByText('Invalid')).toBeTruthy();

    fireEvent(UNSAFE_getByType(TextInput), 'blur', {});
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
  });

  it('returns to input (#8f8d88) after blur when filled and without an error', () => {
    const { UNSAFE_getByType, UNSAFE_getAllByType } = render(
      <TextField
        label="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );

    fireEvent(UNSAFE_getByType(TextInput), 'focus');
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);

    fireEvent(UNSAFE_getByType(TextInput), 'blur', {});
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(INPUT_COLOR);
  });

  it('draws no error edge when error is undefined', () => {
    const { UNSAFE_getAllByType } = render(
      <TextField
        label="Code"
        value=""
        error={undefined}
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(INPUT_COLOR);
  });

  it('toggles password visibility when secureTextEntry is enabled', () => {
    const { UNSAFE_getByType, getByLabelText } = render(
      <TextField
        label="Password"
        value="secret"
        secureTextEntry
        onChangeText={jest.fn()}
      />,
    );

    expect(UNSAFE_getByType(TextInput).props.secureTextEntry).toBe(true);
    fireEvent.press(getByLabelText('Show password'));
    expect(UNSAFE_getByType(TextInput).props.secureTextEntry).toBe(false);
  });
});

describe('TextField label, hint and error (spec 0089, AC-4)', () => {
  const field = (
    props: Partial<React.ComponentProps<typeof TextField>> = {},
  ) => <TextField label="Phone" value="" onChangeText={jest.fn()} {...props} />;
  const input = () => screen.UNSAFE_getByType(TextInput);

  it('the label stands above the box, with no words inside it', () => {
    render(field({ value: '69' }));

    expect(
      screen.getByText('Phone', { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(input().props.placeholder).toBeUndefined();
  });

  it('a screen reader hears the label on the box, and not the drawn one again', () => {
    render(field());

    expect(input().props.accessibilityLabel).toBe('Phone');
    const drawn = screen.getByText('Phone', { includeHiddenElements: true });
    expect(drawn.props.accessibilityElementsHidden).toBe(true);
    expect(drawn.props.importantForAccessibility).toBe('no');
  });

  it('shows the hint under the box and says it', () => {
    render(field({ hint: 'With the country code' }));

    expect(screen.getByText('With the country code')).toBeTruthy();
    expect(input().props.accessibilityLabel).toBe(
      'Phone, With the country code',
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('an error stands in place of the hint, is read out, and stays while typing', () => {
    render(field({ hint: 'With the country code', error: 'Not a number' }));

    fireEvent(input(), 'focus');

    const line = screen.getByRole('alert');
    expect(line.props.children).toBe('Not a number');
    expect(line.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.queryByText('With the country code')).toBeNull();
    expect(input().props.accessibilityLabel).toBe('Phone, Not a number');
  });

  it("a caller's own accessibilityLabel wins", () => {
    render(field({ accessibilityLabel: 'Mine', error: 'Bad' }));

    expect(input().props.accessibilityLabel).toBe('Mine');
  });

  it("keeps the caller's autoCapitalize, and none when not given", () => {
    const view = render(field());
    expect(input().props.autoCapitalize).toBe('none');

    view.rerender(field({ autoCapitalize: 'words' }));
    expect(input().props.autoCapitalize).toBe('words');
  });

  it('hides a password and shows it, and hides it again', () => {
    render(field({ secureTextEntry: true }));
    expect(input().props.secureTextEntry).toBe(true);

    fireEvent.press(screen.getByLabelText('Show password'));
    expect(input().props.secureTextEntry).toBe(false);

    fireEvent.press(screen.getByLabelText('Hide password'));
    expect(input().props.secureTextEntry).toBe(true);
  });

  it('passes focus and blur on to the caller, and the ref to the input', () => {
    const onFocus = jest.fn();
    const onBlur = jest.fn();
    const ref = React.createRef<TextInput>();
    render(
      <TextField ref={ref} label="Phone" onFocus={onFocus} onBlur={onBlur} />,
    );

    fireEvent(input(), 'focus', {});
    fireEvent(input(), 'blur', {});

    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(ref.current).toBeTruthy();
  });
});

// Spec 0093 (AC-17): TalkBack says only a box's label, so the label carries what is typed.
describe('TextField: what a screen reader hears (spec 0093, AC-17)', () => {
  const originalOS = Platform.OS;
  afterEach(() => {
    cleanup();
    Platform.OS = originalOS;
  });
  const heard = (props: Partial<React.ComponentProps<typeof TextField>>) => {
    render(
      <TextField
        label="Email"
        value="a@b.gr"
        onChangeText={jest.fn()}
        {...props}
      />,
    );
    const label = screen.UNSAFE_getByType(TextInput).props.accessibilityLabel;
    cleanup();
    return label;
  };

  it('on Android: label, typed text, then the error or else the hint', () => {
    Platform.OS = 'android';
    expect(heard({})).toBe('Email, a@b.gr');
    expect(heard({ hint: 'Your login' })).toBe('Email, a@b.gr, Your login');
    expect(heard({ hint: 'Your login', error: 'Wrong' })).toBe(
      'Email, a@b.gr, Wrong',
    );
    expect(heard({ value: '' })).toBe('Email');
  });

  it('on an iPhone never adds the typed text, which it reads by itself', () => {
    expect(heard({ hint: 'Your login' })).toBe('Email, Your login');
  });

  it('never says a password, not even while it is shown', () => {
    Platform.OS = 'android';
    render(
      <TextField
        label="Password"
        value="secret123"
        onChangeText={jest.fn()}
        secureTextEntry
      />,
    );
    const label = () =>
      screen.UNSAFE_getByType(TextInput).props.accessibilityLabel;
    expect(label()).toBe('Password');

    fireEvent.press(screen.getByLabelText(i18n.t('translations:show')));

    expect(screen.UNSAFE_getByType(TextInput).props.secureTextEntry).toBe(
      false,
    );
    expect(label()).toBe('Password');
  });
});
