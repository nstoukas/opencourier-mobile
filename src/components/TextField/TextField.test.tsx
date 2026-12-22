import React from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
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
      <TextField placeholder="Email" value="" onChangeText={jest.fn()} />,
    );

    const boxStyle = getInputBoxStyle(UNSAFE_getAllByType);
    expect(boxStyle.borderColor).toBe(INPUT_COLOR);
    expect(boxStyle.borderWidth).toBe(2);
  });

  it('still uses input (#8f8d88) when unfocused and filled without an error', () => {
    const { UNSAFE_getAllByType } = render(
      <TextField
        placeholder="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );

    const boxStyle = getInputBoxStyle(UNSAFE_getAllByType);
    expect(boxStyle.borderColor).toBe(INPUT_COLOR);
  });

  it('uses ring (#393938) while focused, whether empty or filled', () => {
    const { UNSAFE_getByType, UNSAFE_getAllByType, rerender } = render(
      <TextField placeholder="Email" value="" onChangeText={jest.fn()} />,
    );

    fireEvent(UNSAFE_getByType(TextInput), 'focus');
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);

    rerender(
      <TextField
        placeholder="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);
  });

  it('uses destructive (#c8453e) when unfocused with an error, whether empty or filled', () => {
    const { UNSAFE_getAllByType, getByText, rerender } = render(
      <TextField
        placeholder="Email"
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
        placeholder="Email"
        value="bad-email"
        error="Enter a valid email"
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
  });

  it('switches from destructive to ring while focused, and returns to destructive on blur', () => {
    const onBlur = jest.fn();
    const { UNSAFE_getByType, UNSAFE_getAllByType, queryByText } = render(
      <TextField
        placeholder="Email"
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
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);
    expect(queryByText('Invalid')).toBeNull();

    fireEvent(UNSAFE_getByType(TextInput), 'blur', {});
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );
  });

  it('returns to input (#8f8d88) after blur when filled and without an error', () => {
    const { UNSAFE_getByType, UNSAFE_getAllByType } = render(
      <TextField
        placeholder="Email"
        value="rider@coop.gr"
        onChangeText={jest.fn()}
      />,
    );

    fireEvent(UNSAFE_getByType(TextInput), 'focus');
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(RING_COLOR);

    fireEvent(UNSAFE_getByType(TextInput), 'blur', {});
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(INPUT_COLOR);
  });

  it('treats an empty-string error prop as an error (destructive) and undefined as no error (input)', () => {
    const { UNSAFE_getAllByType, rerender } = render(
      <TextField
        placeholder="Code"
        value=""
        error=""
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(
      DESTRUCTIVE_COLOR,
    );

    rerender(
      <TextField
        placeholder="Code"
        value=""
        error={undefined}
        onChangeText={jest.fn()}
      />,
    );
    expect(getInputBoxStyle(UNSAFE_getAllByType).borderColor).toBe(INPUT_COLOR);
  });

  it('toggles password visibility when secureTextEntry is enabled', () => {
    const { UNSAFE_getByType } = render(
      <TextField
        placeholder="Password"
        value="secret"
        secureTextEntry
        onChangeText={jest.fn()}
      />,
    );

    expect(UNSAFE_getByType(TextInput).props.secureTextEntry).toBe(true);
    fireEvent.press(UNSAFE_getByType(TouchableOpacity));
    expect(UNSAFE_getByType(TextInput).props.secureTextEntry).toBe(false);
  });
});
