import React from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { space } from '@app/styles/theme';
import { FormPage } from './FormPage';

let mockKeyboardShown = false;
jest.mock('@app/hooks/useKeyboardShown', () => ({
  useKeyboardShown: () => mockKeyboardShown,
}));

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({
    width: 360,
    height: 720,
    scale: 2,
    fontScale: mockFontScale,
  }),
}));

// Spec 0089 (AC-5): the page of a form, with its main button at the bottom.
describe('FormPage', () => {
  const onPress = jest.fn();

  const page = (
    props: Partial<React.ComponentProps<typeof FormPage>['button']> = {},
    message?: React.ReactNode,
  ) => (
    <SafeAreaInsetsContext.Provider
      value={{ top: 24, bottom: 48, left: 0, right: 0 }}>
      <FormPage message={message} button={{ title: 'Save', onPress, ...props }}>
        <Text>Fields</Text>
      </FormPage>
    </SafeAreaInsetsContext.Provider>
  );
  const scrolled = () =>
    within(screen.UNSAFE_getByType(ScrollView)).queryByText('Save');
  const footerPadding = () =>
    StyleSheet.flatten(screen.getByTestId('form-footer').props.style)
      .paddingBottom;

  beforeEach(() => {
    jest.clearAllMocks();
    mockKeyboardShown = false;
    mockFontScale = 1;
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('the button stands under the scrolling part, clear of the phone strip', () => {
    render(page());

    expect(scrolled()).toBeNull();
    expect(
      within(screen.getByTestId('form-footer')).getByText('Save'),
    ).toBeTruthy();
    expect(footerPadding()).toBe(48 + space['3']);
    fireEvent.press(screen.getByText('Save'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not add the strip again while the keyboard is open', () => {
    mockKeyboardShown = true;
    render(page());

    expect(footerPadding()).toBe(space['3']);
  });

  it('with letters above 1.3 and the keyboard open, the button scrolls with the page', () => {
    mockKeyboardShown = true;
    mockFontScale = 1.5;
    render(page());

    expect(scrolled()).toBeTruthy();
    expect(screen.queryByTestId('form-footer')).toBeNull();
    expect(screen.getAllByText('Save')).toHaveLength(1);
  });

  it.each([
    ['large letters without the keyboard', false, 2],
    ['letters of exactly 1.3 with the keyboard', true, 1.3],
  ])('keeps the button fixed with %s', (_case, keyboard, fontScale) => {
    mockKeyboardShown = keyboard;
    mockFontScale = fontScale;
    render(page());

    expect(scrolled()).toBeNull();
    expect(screen.getByTestId('form-footer')).toBeTruthy();
  });

  it('off takes no tap', () => {
    render(page({ disabled: true }));

    fireEvent.press(screen.getByText('Save'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('busy shows a spinner, still says its name, and takes no tap', () => {
    render(page({ busy: true }));

    expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    expect(screen.queryByText('Save')).toBeNull();
    fireEvent.press(screen.getByLabelText('Save'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a message that appears is at the top and is scrolled to', () => {
    const scrollTo = jest
      .spyOn(ScrollView.prototype as any, 'scrollTo')
      .mockImplementation(() => {});
    const view = render(page());
    expect(scrollTo).not.toHaveBeenCalled();

    view.rerender(page({}, <Text>Could not save</Text>));

    expect(
      within(screen.UNSAFE_getByType(ScrollView)).getByText('Could not save'),
    ).toBeTruthy();
    expect(scrollTo).toHaveBeenCalledWith({ y: 0 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});
