import React from 'react';
import {
  Dimensions,
  ScrollView as RNScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { ScrollView as RNGHScrollView } from 'react-native-gesture-handler';
import { act, render, fireEvent } from '@testing-library/react-native';
import '@app/localization/i18n';
import { HomeCard, HomeCardMode } from './HomeCard';
import { Button, ButtonType } from '@app/components/Button/Button';
import i18n from '@app/localization/i18n';

// A phone with a strip of its own at the bottom.
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 34 }),
}));

describe('HomeCard (spec 0084 AC-7, AC-10; spec 0018 AC-8)', () => {
  const initialWindow = Dimensions.get('window');
  const initialScreen = Dimensions.get('screen');

  const setWindow = (width: number, height: number, fontScale = 1) => {
    const next = { width, height, scale: 2, fontScale };
    act(() => {
      Dimensions.set({ window: next, screen: next });
    });
  };

  const defaultProps = {
    isLoading: false,
    onGoOnline: jest.fn(),
    onLastCall: jest.fn(),
    onStayOnline: jest.fn(),
    onGoOffline: jest.fn(),
    roomHeight: 844,
    tabsShown: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    act(() => {
      Dimensions.set({ window: initialWindow, screen: initialScreen });
    });
  });

  describe('card modes (AC-7)', () => {
    it('renders Offline mode with title "You are offline", line, and "Slide to go online" swipe', () => {
      const { getByTestId, getByText } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Offline} />,
      );

      expect(getByTestId('home-card-offline')).toBeTruthy();
      expect(getByText('You are offline')).toBeTruthy();
      expect(
        getByText(i18n.t('translations:offline_no_new_offers')),
      ).toBeTruthy();
      expect(getByText('Slide to go online')).toBeTruthy();
    });

    it('renders Online mode with "Waiting for offers", yellow Last call and outline Go offline side by side on a 411 wide phone at fontScale 1.0', () => {
      setWindow(411, 844, 1);
      const { getByTestId, getByText, UNSAFE_getAllByType } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.Online} />,
      );

      expect(getByTestId('home-card-online')).toBeTruthy();
      expect(getByTestId('home-card-words')).toBeTruthy();
      expect(getByText('Waiting for offers')).toBeTruthy();

      const buttons = UNSAFE_getAllByType(Button);
      expect(buttons).toHaveLength(2);
      expect(buttons[0].props.type).toBe(ButtonType.yellow);
      expect(buttons[1].props.type).toBe(ButtonType.white);

      // Side by side when fontScale <= 1.3 and width / fontScale >= 400 (411 / 1.0 = 411).
      const rowStyle = StyleSheet.flatten(buttons[0].parent!.props.style);
      expect(rowStyle.flexDirection).toBe('row');

      fireEvent.press(getByText(i18n.t('translations:last_call_button')));
      expect(defaultProps.onLastCall).toHaveBeenCalledTimes(1);

      fireEvent.press(getByText(i18n.t('translations:go_offline')));
      expect(defaultProps.onGoOffline).toHaveBeenCalledTimes(1);
    });

    it.each([
      { width: 411, fontScale: 1.0, expected: 'row', label: 'side by side' },
      { width: 360, fontScale: 1.0, expected: 'column', label: 'stacked' },
      { width: 411, fontScale: 1.1, expected: 'column', label: 'stacked' },
      { width: 800, fontScale: 1.31, expected: 'column', label: 'stacked' },
      { width: 800, fontScale: 1.3, expected: 'row', label: 'side by side' },
    ])(
      'lays out Online buttons $label at width $width and fontScale $fontScale (fontScale > 1.3 or width / fontScale < 400 stacks)',
      ({ width, fontScale, expected }) => {
        setWindow(width, 844, fontScale);
        const { UNSAFE_getAllByType } = render(
          <HomeCard {...defaultProps} mode={HomeCardMode.Online} />,
        );

        const buttons = UNSAFE_getAllByType(Button);
        const containerStyle = StyleSheet.flatten(
          buttons[0].parent!.props.style,
        );
        expect(containerStyle.flexDirection).toBe(expected);
        const firstButtonStyle = StyleSheet.flatten(buttons[0].props.style);
        if (expected === 'row') {
          expect(firstButtonStyle?.flex).toBe(1);
        } else {
          expect(firstButtonStyle?.flex).toBeUndefined();
        }
      },
    );

    // Row 237 (item 14) + AC-7: under a dispatch stop, "Waiting for offers" is left out.
    it('leaves out "Waiting for offers" in Online mode when dispatchStopped is true, and shows it when false', () => {
      const { queryByTestId, queryByText, getByText, rerender } = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Online}
          dispatchStopped={true}
        />,
      );

      expect(queryByTestId('home-card-words')).toBeNull();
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
      expect(queryByTestId('home-card-words')).toBeTruthy();
      expect(getByText(i18n.t('translations:waiting_for_offers'))).toBeTruthy();
    });

    it('renders LastCall mode with title "Last Call", ending_soon line, black Stay online and outline Go offline', () => {
      const { getByTestId, getByText, UNSAFE_getAllByType } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.LastCall} />,
      );

      expect(getByTestId('home-card-last_call')).toBeTruthy();
      expect(getByText(i18n.t('translations:last_call'))).toBeTruthy();
      expect(getByText(i18n.t('translations:ending_soon'))).toBeTruthy();

      const buttons = UNSAFE_getAllByType(Button);
      expect(buttons).toHaveLength(2);
      expect(buttons[0].props.type).toBe(ButtonType.black);
      expect(buttons[1].props.type).toBe(ButtonType.white);

      fireEvent.press(getByText(i18n.t('translations:stay_online')));
      expect(defaultProps.onStayOnline).toHaveBeenCalledTimes(1);

      fireEvent.press(getByText(i18n.t('translations:go_offline')));
      expect(defaultProps.onGoOffline).toHaveBeenCalledTimes(1);
    });

    it('places idle words inside a ScrollView while buttons stay outside it (AC-10)', () => {
      const { getByTestId, UNSAFE_getByType } = render(
        <HomeCard {...defaultProps} mode={HomeCardMode.LastCall} />,
      );

      expect(getByTestId('home-card-words')).toBeTruthy();
      const wordsScroll = UNSAFE_getByType(RNGHScrollView);
      expect(wordsScroll.props.testID).toBe('home-card-words');
      // Buttons must NOT be nested inside the words ScrollView.
      const buttonsInsideScroll = wordsScroll.findAllByType(Button);
      expect(buttonsInsideScroll).toHaveLength(0);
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

  // Spec 0086 (AC-1): a job's panel is capped as an offer's is, replacing half the screen (spec 0018).
  describe("a job's panel (spec 0086, AC-1)", () => {
    const jobCard = (roomHeight = 844) => (
      <HomeCard
        {...defaultProps}
        roomHeight={roomHeight}
        mode={HomeCardMode.Job}
        footer={<Text testID="job-foot">Swipe</Text>}>
        <Text testID="job-details">Details</Text>
      </HomeCard>
    );

    it('takes at most 78% of the room above the tabs, live (spec 0088, AC-14)', () => {
      setWindow(360, 640);
      const screen = render(jobCard(640));
      const maxHeight = () =>
        StyleSheet.flatten(screen.getByTestId('home-card-job').props.style)
          .maxHeight;

      expect(maxHeight()).toBeCloseTo(640 * 0.78);
      screen.rerender(jobCard(360));
      expect(maxHeight()).toBeCloseTo(360 * 0.78);
    });

    it('lets the details give way first, never under 48, and keeps the footer outside what scrolls', () => {
      const screen = render(jobCard());
      const scroll = screen.UNSAFE_getByType(RNGHScrollView);
      const style = StyleSheet.flatten(scroll.props.style);
      expect(style.minHeight).toBe(48);
      expect(style.flexShrink).toBe(1);
      expect(style.flexGrow).toBe(0);
      expect(style.maxHeight).toBeUndefined();
      expect(scroll.findAllByProps({ testID: 'job-details' })).not.toHaveLength(
        0,
      );
      expect(scroll.findAllByProps({ testID: 'job-foot' })).toHaveLength(0);
      expect(screen.getByTestId('job-foot')).toBeTruthy();
    });
  });

  describe('an offer panel (spec 0085, AC-1, AC-9)', () => {
    const offerCard = (
      extra: Partial<React.ComponentProps<typeof HomeCard>> = {},
    ) => (
      <HomeCard
        {...defaultProps}
        mode={HomeCardMode.Offer}
        header={<Text testID="offer-top">Time and pay</Text>}
        footer={<Text testID="offer-foot">Answers</Text>}
        {...extra}>
        <Text testID="offer-details">Details</Text>
      </HomeCard>
    );

    it('keeps the header and the footer outside the part that scrolls', () => {
      const screen = render(offerCard());

      const scroll = screen.UNSAFE_getByType(RNGHScrollView);
      const inside = (testID: string) =>
        scroll.findAllByProps({ testID }).length > 0;
      expect(screen.getByTestId('offer-top')).toBeTruthy();
      expect(screen.getByTestId('offer-foot')).toBeTruthy();
      expect(inside('offer-details')).toBe(true);
      expect(inside('offer-top')).toBe(false);
      expect(inside('offer-foot')).toBe(false);
      const json = JSON.stringify(screen.toJSON());
      expect(json.indexOf('Time and pay')).toBeLessThan(
        json.indexOf('Details'),
      );
      expect(json.indexOf('Details')).toBeLessThan(json.indexOf('Answers'));
    });

    it('takes at most 78% of the room above the tabs, live (spec 0088, AC-14)', () => {
      setWindow(360, 640);
      const screen = render(offerCard({ roomHeight: 640 }));
      const maxHeight = () =>
        StyleSheet.flatten(screen.getByTestId('home-card-offer').props.style)
          .maxHeight;

      expect(maxHeight()).toBeCloseTo(640 * 0.78);

      screen.rerender(offerCard({ roomHeight: 360 }));
      expect(maxHeight()).toBeCloseTo(360 * 0.78);
    });

    it('lets the details give way first, never under 48', () => {
      const screen = render(offerCard());

      const style = StyleSheet.flatten(
        screen.UNSAFE_getByType(RNGHScrollView).props.style,
      );
      expect(style.minHeight).toBe(48);
      expect(style.flexShrink).toBe(1);
      expect(style.flexGrow).toBe(0);
      expect(style.maxHeight).toBeUndefined();
    });

    it('scrolls the details back to the top when scrollToTopKey changes', () => {
      const screen = render(offerCard({ scrollToTopKey: null }));
      const scrollTo = screen.UNSAFE_getByType(RNScrollView).instance
        .scrollTo as jest.Mock;
      scrollTo.mockClear();

      const failure = { title: 'first' };
      screen.rerender(offerCard({ scrollToTopKey: failure }));
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ y: 0 });

      screen.rerender(offerCard({ scrollToTopKey: failure }));
      expect(scrollTo).toHaveBeenCalledTimes(1);

      screen.rerender(offerCard({ scrollToTopKey: { title: 'second' } }));
      expect(scrollTo).toHaveBeenCalledTimes(2);

      screen.rerender(offerCard({ scrollToTopKey: null }));
      expect(scrollTo).toHaveBeenCalledTimes(2);
    });
  });

  describe('above the tabs (spec 0088, AC-14)', () => {
    const card = (extra: Partial<React.ComponentProps<typeof HomeCard>>) => (
      <HomeCard {...defaultProps} mode={HomeCardMode.Job} {...extra}>
        <Text>Details</Text>
      </HomeCard>
    );
    const styleOf = (screen: ReturnType<typeof render>, mode = 'job') =>
      StyleSheet.flatten(screen.getByTestId(`home-card-${mode}`).props.style);

    it('counts 78% of the room given, not of the window', () => {
      setWindow(360, 900);
      expect(styleOf(render(card({ roomHeight: 500 }))).maxHeight).toBeCloseTo(
        390,
      );
    });

    it.each([
      [0, 390],
      [100, 390],
      [110, 382],
      [200, 292],
    ])(
      'with the bar ending at %i of 500, is at most %i high',
      (barBottom, expected) => {
        const screen = render(card({ roomHeight: 500, barBottom }));
        expect(styleOf(screen).maxHeight).toBeCloseTo(expected);
        expect(styleOf(screen).maxHeight).toBeLessThanOrEqual(500 - barBottom);
      },
    );

    it('caps the words at a third of the room', () => {
      const screen = render(
        <HomeCard
          {...defaultProps}
          mode={HomeCardMode.Online}
          roomHeight={600}
        />,
      );
      expect(
        StyleSheet.flatten(screen.getByTestId('home-card-words').props.style)
          .maxHeight,
      ).toBe(200);
    });

    it("leaves the phone's strip to the tabs, and pads it itself when they are hidden", () => {
      const shown = render(card({ tabsShown: true }));
      expect(styleOf(shown).paddingBottom).toBe(12);
      shown.rerender(card({ tabsShown: false }));
      expect(styleOf(shown).paddingBottom).toBe(34 + 12);
    });
  });
});
