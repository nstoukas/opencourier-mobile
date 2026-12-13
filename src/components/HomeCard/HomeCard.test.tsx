import React from 'react';
import { Dimensions, StyleSheet, Text } from 'react-native';
import { ScrollView as RNGHScrollView } from 'react-native-gesture-handler';
import { act, render, fireEvent } from '@testing-library/react-native';
import '@app/localization/i18n';
import { HomeCard, HomeCardMode } from './HomeCard';
import i18n from '@app/localization/i18n';

describe('HomeCard (spec 0018, AC-8)', () => {
  const defaultProps = {
    isLoading: false,
    onGoOnline: jest.fn(),
    onLastCall: jest.fn(),
    onStayOnline: jest.fn(),
    onGoOffline: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('card modes', () => {
    it('renders Offline mode with Go Online swipe', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Offline} />,
      );

      expect(getByTestId('home-card-offline')).toBeTruthy();
      expect(getByText(i18n.t('translations:go_online'))).toBeTruthy();
    });

    it('renders Online mode with "Waiting for offers", Last call button, and Go offline button', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Online} />,
      );

      expect(getByTestId('home-card-online')).toBeTruthy();
      expect(getByTestId('home-card-waiting')).toBeTruthy();
      expect(getByText(i18n.t('translations:waiting_for_offers'))).toBeTruthy();

      const lastCallBtn = getByText(i18n.t('translations:last_call_button'));
      const goOfflineBtn = getByText(i18n.t('translations:go_offline'));

      fireEvent.press(lastCallBtn);
      expect(defaultProps.onLastCall).toHaveBeenCalledTimes(1);

      fireEvent.press(goOfflineBtn);
      expect(defaultProps.onGoOffline).toHaveBeenCalledTimes(1);
    });

    // Row 237 (item 14): under a dispatch stop banner, "Waiting for offers" is hidden.
    it('hides home-card-waiting in Online mode when dispatchStopped is true, and shows it when false (row 237, item 14)', () => {
      const { queryByTestId, queryByText, getByText, rerender } = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Online}
          dispatchStopped={true}
        />,
      );

      expect(queryByTestId('home-card-waiting')).toBeNull();
      expect(queryByText(i18n.t('translations:waiting_for_offers'))).toBeNull();
      // The action buttons still stay available.
      expect(getByText(i18n.t('translations:last_call_button'))).toBeTruthy();
      expect(getByText(i18n.t('translations:go_offline'))).toBeTruthy();

      rerender(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Online}
          dispatchStopped={false}
        />,
      );
      expect(queryByTestId('home-card-waiting')).toBeTruthy();
      expect(getByText(i18n.t('translations:waiting_for_offers'))).toBeTruthy();
    });

    it('renders LastCall mode with explanation sentence, Stay online button, and Go offline button', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.LastCall} />,
      );

      expect(getByTestId('home-card-last_call')).toBeTruthy();
      expect(getByTestId('home-card-last-call')).toBeTruthy();
      expect(
        getByText(i18n.t('translations:last_call_explained')),
      ).toBeTruthy();

      const stayOnlineBtn = getByText(i18n.t('translations:stay_online'));
      const goOfflineBtn = getByText(i18n.t('translations:go_offline'));

      fireEvent.press(stayOnlineBtn);
      expect(defaultProps.onStayOnline).toHaveBeenCalledTimes(1);

      fireEvent.press(goOfflineBtn);
      expect(defaultProps.onGoOffline).toHaveBeenCalledTimes(1);
    });

    it('renders Offer mode with children in scroll view', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Offer}>
          <Text>Offer Cell Content</Text>
        </HomeCard>,
      );

      expect(getByTestId('home-card-offer')).toBeTruthy();
      expect(getByText('Offer Cell Content')).toBeTruthy();
    });

    it('renders Job mode with children in scroll view', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Job}>
          <Text>Job Cell Content</Text>
        </HomeCard>,
      );

      expect(getByTestId('home-card-job')).toBeTruthy();
      expect(getByText('Job Cell Content')).toBeTruthy();
    });

    it('renders its scroll from react-native-gesture-handler (review fix)', () => {
      const { UNSAFE_getByType } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Job}>
          <Text>Job Cell Content</Text>
        </HomeCard>,
      );

      const ghScroll = UNSAFE_getByType(RNGHScrollView);
      expect(ghScroll).toBeTruthy();
    });

    it('renders footer prop outside the ScrollView so the swipe is pinned (spec 0021, AC-9)', () => {
      const { UNSAFE_getByType, getByTestId } = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Job}
          footer={<Text testID="pinned-job-footer">Pinned Footer</Text>}>
          <Text>Job Cell Content</Text>
        </HomeCard>,
      );

      expect(getByTestId('pinned-job-footer')).toBeTruthy();

      const ghScroll = UNSAFE_getByType(RNGHScrollView);
      const insideScroll = ghScroll.findAllByProps({
        testID: 'pinned-job-footer',
      });
      expect(insideScroll).toHaveLength(0);
    });
  });

  describe('pager (1 of N)', () => {
    it('renders pager when count > 1 and handles previous and next presses', () => {
      const onPreviousMock = jest.fn();
      const onNextMock = jest.fn();

      const { getByTestId, getByText } = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Job}
          pager={{
            index: 0,
            count: 2,
            onPrevious: onPreviousMock,
            onNext: onNextMock,
          }}>
          <Text>Job 1</Text>
        </HomeCard>,
      );

      expect(getByTestId('home-card-pager')).toBeTruthy();
      expect(
        getByText(
          i18n.t('translations:card_position', { position: 1, count: 2 }),
        ),
      ).toBeTruthy();

      fireEvent.press(getByTestId('home-card-previous'));
      expect(onPreviousMock).toHaveBeenCalledTimes(1);

      fireEvent.press(getByTestId('home-card-next'));
      expect(onNextMock).toHaveBeenCalledTimes(1);
    });

    it('does not render pager when count <= 1', () => {
      const { queryByTestId } = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Job}
          pager={{
            index: 0,
            count: 1,
            onPrevious: jest.fn(),
            onNext: jest.fn(),
          }}>
          <Text>Job 1</Text>
        </HomeCard>,
      );

      expect(queryByTestId('home-card-pager')).toBeNull();
      expect(queryByTestId('home-card-previous')).toBeNull();
      expect(queryByTestId('home-card-next')).toBeNull();
    });
  });

  describe('Row 217: live window height cap (half the window height)', () => {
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

    it.each([HomeCardMode.Offer, HomeCardMode.Job])(
      'updates ScrollView maxHeight to half the window height on live resize in %s mode',
      mode => {
        // Start sideways (height 390 -> maxHeight 195).
        setWindowSize(844, 390);

        const { UNSAFE_getByType, unmount } = render(
          <HomeCard {...defaultProps} mode={mode}>
            <Text>Card Content</Text>
          </HomeCard>,
        );

        const scrollMaxHeight = () =>
          StyleSheet.flatten(UNSAFE_getByType(RNGHScrollView).props.style)
            .maxHeight;

        expect(scrollMaxHeight()).toBeCloseTo(390 / 2);

        // Rotate upright (height 844 -> maxHeight 422).
        setWindowSize(390, 844);
        expect(scrollMaxHeight()).toBeCloseTo(844 / 2);

        // Resize to a shorter split-screen window (height 500 -> maxHeight 250).
        setWindowSize(390, 500);
        expect(scrollMaxHeight()).toBeCloseTo(250);

        unmount();
      },
    );
  });
});
