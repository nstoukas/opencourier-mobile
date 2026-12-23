import React from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import * as safeArea from 'react-native-safe-area-context';
import { act, render, fireEvent, within } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { JobSheet } from './JobSheet';
import { space } from '@app/styles/theme';

describe('JobSheet (spec 0021)', () => {
  it('renders modal content when visible is true', () => {
    const onClose = jest.fn();
    const { getByTestId, getByText } = render(
      <JobSheet
        visible={true}
        title="Test Sheet"
        onClose={onClose}
        testID="job-sheet">
        <Text>Sheet Child Content</Text>
      </JobSheet>,
    );

    expect(getByTestId('job-sheet')).toBeTruthy();
    expect(getByText('Test Sheet')).toBeTruthy();
    expect(getByText('Sheet Child Content')).toBeTruthy();
  });

  it('calls onClose when close button or backdrop is pressed', () => {
    const onClose = jest.fn();
    const { getAllByLabelText } = render(
      <JobSheet
        visible={true}
        title="Test Sheet"
        onClose={onClose}
        testID="job-sheet">
        <Text>Content</Text>
      </JobSheet>,
    );

    const closeElements = getAllByLabelText(i18n.t('translations:close'));
    expect(closeElements.length).toBeGreaterThanOrEqual(2);

    // Press backdrop
    fireEvent.press(closeElements[0]);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Press close button
    fireEvent.press(closeElements[1]);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  describe('Row 217: live window height cap (spec 0086, AC-13: 88% of window height)', () => {
    const initialWindow = Dimensions.get('window');
    const initialScreen = Dimensions.get('screen');

    afterEach(() => {
      act(() => {
        Dimensions.set({ window: initialWindow, screen: initialScreen });
      });
    });

    const setWindowSize = (width: number, height: number) => {
      const next = { width, height, scale: 2, fontScale: 1 };
      act(() => {
        Dimensions.set({ window: next, screen: next });
      });
    };

    it("updates the sheet's maxHeight to 88% of window height when the window resizes", () => {
      // Start sideways.
      setWindowSize(844, 390);

      const { getByTestId, UNSAFE_getByType, unmount } = render(
        <JobSheet
          visible={true}
          title="Order items"
          onClose={jest.fn()}
          testID="job-sheet">
          <Text>Items list</Text>
        </JobSheet>,
      );

      const scrollMaxHeight = () =>
        StyleSheet.flatten(getByTestId('job-sheet').props.style).maxHeight;
      // The list gives way, so the title and its cross stay.
      const scroll = StyleSheet.flatten(
        UNSAFE_getByType(ScrollView).props.style,
      );
      expect([scroll.flexGrow, scroll.flexShrink]).toEqual([0, 1]);

      expect(scrollMaxHeight()).toBeCloseTo(390 * 0.88);

      // Rotate upright.
      setWindowSize(390, 844);
      expect(scrollMaxHeight()).toBeCloseTo(844 * 0.88);

      // Shorter window.
      setWindowSize(390, 500);
      expect(scrollMaxHeight()).toBeCloseTo(500 * 0.88);

      unmount();
    });
  });

  describe('Spec 0087: the ended job sheets', () => {
    const show = (props: Partial<React.ComponentProps<typeof JobSheet>>) => {
      const onClose = jest.fn();
      const utils = render(
        <JobSheet
          visible
          title="Sheet"
          onClose={onClose}
          testID="job-sheet"
          {...props}>
          <Text>Words</Text>
        </JobSheet>,
      );
      // Android's back button reaches the sheet as the Modal's `onRequestClose`.
      const back = () =>
        act(() => {
          utils.UNSAFE_getByType('Modal' as any).props.onRequestClose?.();
        });
      return { ...utils, onClose, back };
    };

    it("Android's back is the cross by default", () => {
      const { onClose, back } = show({});
      back();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('onBack takes Android back from the cross', () => {
      const onBack = jest.fn();
      const { onClose, back, getByLabelText } = show({
        onBack,
        closeLabel: 'Later',
      });
      back();
      expect(onBack).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      fireEvent.press(getByLabelText('Later'));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onBack).toHaveBeenCalledTimes(1);
    });

    it('closeDisabled turns off the cross and both kinds of back', () => {
      const onBack = jest.fn();
      const { onClose, back, getByLabelText, UNSAFE_getByType } = show({
        closeDisabled: true,
        closeLabel: 'Later',
        onBack,
      });
      fireEvent.press(getByLabelText('Later'));
      back();
      expect(onClose).not.toHaveBeenCalled();
      expect(onBack).not.toHaveBeenCalled();
      // Asked of the button itself: Testing Library already ignores a press on anything that only
      // says it is disabled, so the press above cannot tell the two apart.
      expect(UNSAFE_getByType(TouchableOpacity).props.disabled).toBe(true);
      expect(getByLabelText('Later').props.accessibilityState).toMatchObject({
        disabled: true,
      });
    });

    it('closesOutside false: nothing outside is a button (critical)', () => {
      const { queryAllByRole, getByLabelText } = show({
        closesOutside: false,
        closeLabel: 'Later',
      });
      expect(queryAllByRole('button')).toEqual([getByLabelText('Later')]);
    });

    it('draws the footer outside the scrolling part, and lifts above the keyboard', () => {
      const { getByText, UNSAFE_getByType } = show({
        footer: <Text>Fixed</Text>,
      });
      expect(getByText('Fixed')).toBeTruthy();
      expect(
        within(UNSAFE_getByType(ScrollView)).queryByText('Fixed'),
      ).toBeNull();
      expect(UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe(
        'padding',
      );
    });

    it.each([true, false])(
      'keeps the sheet below the status bar (closesOutside %s)',
      closesOutside => {
        // The safe area mock: every inset is what this says.
        const insets = jest
          .spyOn(safeArea, 'useSafeAreaInsets')
          .mockReturnValue({ top: 47, bottom: 0, left: 0, right: 0 });
        const { UNSAFE_root } = show({ closesOutside });
        expect(
          UNSAFE_root.findAll(
            node =>
              typeof node.type === 'string' &&
              StyleSheet.flatten(node.props.style)?.minHeight === 47,
          ),
        ).toHaveLength(1);
        insets.mockRestore();
      },
    );

    it('drops the phone bottom strip while the keyboard is up, and takes it back (AC-10)', () => {
      const keyboard: Record<string, () => void> = {};
      jest
        .spyOn(Keyboard, 'addListener')
        .mockImplementation((event, handler) => {
          keyboard[event] = handler as () => void;
          return { remove: jest.fn() } as any;
        });
      jest
        .spyOn(safeArea, 'useSafeAreaInsets')
        .mockReturnValue({ top: 47, bottom: 34, left: 0, right: 0 });
      const { getByTestId } = show({});
      const padding = () =>
        StyleSheet.flatten(getByTestId('job-sheet').props.style).paddingBottom;

      expect(padding()).toBe(34 + space['4']);
      act(() => keyboard.keyboardDidShow());
      expect(padding()).toBe(space['4']);
      act(() => keyboard.keyboardDidHide());
      expect(padding()).toBe(34 + space['4']);
      jest.restoreAllMocks();
    });
  });
});
