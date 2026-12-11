import React from 'react';
import { Dimensions, ScrollView, StyleSheet, Text } from 'react-native';
import { act, render, fireEvent } from '@testing-library/react-native';
import '@app/localization/i18n';
import i18n from '@app/localization/i18n';
import { JobSheet } from './JobSheet';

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

  describe('Row 217: live window height cap (60% of window height)', () => {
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

    it('updates ScrollView maxHeight to 60% of window height when the window resizes', () => {
      // Start sideways (height 390 -> maxHeight 234).
      setWindowSize(844, 390);

      const { UNSAFE_getByType, unmount } = render(
        <JobSheet
          visible={true}
          title="Order items"
          onClose={jest.fn()}
          testID="job-sheet">
          <Text>Items list</Text>
        </JobSheet>,
      );

      const scrollMaxHeight = () =>
        StyleSheet.flatten(UNSAFE_getByType(ScrollView).props.style).maxHeight;

      expect(scrollMaxHeight()).toBeCloseTo(390 * 0.6);

      // Rotate upright (height 844 -> maxHeight 506.4).
      setWindowSize(390, 844);
      expect(scrollMaxHeight()).toBeCloseTo(844 * 0.6);

      // Shorter window (height 500 -> maxHeight 300).
      setWindowSize(390, 500);
      expect(scrollMaxHeight()).toBeCloseTo(500 * 0.6);

      unmount();
    });
  });
});
