import React from 'react';
import { Dimensions, StyleSheet, TouchableOpacity, View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { PaymentTabs } from './PaymentTabs';
import { tabWidthsFor } from './PaymentTabs.styles';
import { PaymentTabItem } from '@app/types/types';
import '@app/localization/i18n';

describe('PaymentTabs (Row 66, Clause 6, Row 217)', () => {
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

  it('renders tabs with React keys and does not log key warning', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <PaymentTabs
        selectedTab={PaymentTabItem.Bank}
        onTabSelected={jest.fn()}
      />,
    );

    const keyWarnings = errorSpy.mock.calls.filter(call =>
      call.some(
        arg => typeof arg === 'string' && arg.includes('unique "key" prop'),
      ),
    );
    expect(keyWarnings).toHaveLength(0);

    errorSpy.mockRestore();
  });

  describe('Row 217: live payment tab widths', () => {
    it('tabWidthsFor subtracts 32 px horizontal spacing and splits evenly across two tabs', () => {
      expect(tabWidthsFor(390)).toEqual({ tabs: 358, tab: 179 });
      expect(tabWidthsFor(844)).toEqual({ tabs: 812, tab: 406 });
      expect(tabWidthsFor(320)).toEqual({ tabs: 288, tab: 144 });
    });

    it('updates the tabs row, each tab, and the active indicator width when the window resizes', () => {
      // Start sideways (844 wide -> tabs 812, each tab and indicator 406).
      setWindowSize(844, 390);

      const { UNSAFE_getAllByType, rerender, unmount } = render(
        <PaymentTabs
          selectedTab={PaymentTabItem.Bank}
          onTabSelected={jest.fn()}
        />,
      );

      const assertWidths = (windowWidth: number, selectedIndex: number) => {
        const expected = tabWidthsFor(windowWidth);
        const tabs = UNSAFE_getAllByType(TouchableOpacity);
        expect(tabs).toHaveLength(2);

        // Each TouchableOpacity sits inside the inner TabItem component,
        // whose parent is the `styles.tabs` row View.
        let tabsRow = tabs[0].parent;
        while (tabsRow && tabsRow.type !== View) {
          tabsRow = tabsRow.parent;
        }
        expect(tabsRow).toBeTruthy();
        expect(StyleSheet.flatten(tabsRow!.props.style).width).toBeCloseTo(
          expected.tabs,
        );

        // Each tab has width = expected.tab.
        for (const tab of tabs) {
          expect(StyleSheet.flatten(tab.props.style).width).toBeCloseTo(
            expected.tab,
          );
        }

        // Only the selected tab renders the indicator bar (height 4), with width = expected.tab.
        const selectedViews = tabs[selectedIndex].findAllByType(View);
        const indicators = selectedViews.filter(
          v => StyleSheet.flatten(v.props.style)?.height === 4,
        );
        expect(indicators).toHaveLength(1);
        expect(StyleSheet.flatten(indicators[0].props.style).width).toBeCloseTo(
          expected.tab,
        );
      };

      assertWidths(844, 0);

      // Rotate upright (390 wide -> tabs 358, each tab and indicator 179).
      setWindowSize(390, 844);
      assertWidths(390, 0);

      // Switch selected tab on the resized window -> second tab's indicator also gets 179.
      rerender(
        <PaymentTabs
          selectedTab={PaymentTabItem.DirectDebit}
          onTabSelected={jest.fn()}
        />,
      );
      assertWidths(390, 1);

      unmount();
    });
  });
});
