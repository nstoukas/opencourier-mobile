import * as dialog from '@app/services/dialog';
import React from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  Pressable,
  StyleSheet,
} from 'react-native';
import { act, cleanup, fireEvent, render } from '@testing-library/react-native';
import { CalendarBlankIcon } from 'phosphor-react-native/src/icons/CalendarBlank';
import { CaretRightIcon } from 'phosphor-react-native/src/icons/CaretRight';
import { CellSignalFullIcon } from 'phosphor-react-native/src/icons/CellSignalFull';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { GpsSlashIcon } from 'phosphor-react-native/src/icons/GpsSlash';
import { PathIcon } from 'phosphor-react-native/src/icons/Path';
import { ProhibitIcon } from 'phosphor-react-native/src/icons/Prohibit';
import { SirenIcon } from 'phosphor-react-native/src/icons/Siren';
import { WarningOctagonIcon } from 'phosphor-react-native/src/icons/WarningOctagon';
import { XCircleIcon } from 'phosphor-react-native/src/icons/XCircle';
import { XIcon } from 'phosphor-react-native/src/icons/X';
import i18n from '@app/localization/i18n';
import { Icon } from '@app/components/Icon/Icon';
import { HomeNotice } from '@app/utilities/homeNotices';
import { MapNotice, NOTICE_LOOKS } from './MapNotice';
import { WifiSlashIcon } from 'phosphor-react-native/src/icons/WifiSlash';
import { MapNotices } from './MapNotices';

const makeNotice = (
  kind: HomeNotice['kind'],
  overrides: Partial<HomeNotice> = {},
): HomeNotice => ({
  id: overrides.id ?? kind,
  kind,
  tone: 'yellow',
  icon: WarningOctagonIcon,
  title: `Title ${kind}`,
  line: `Line ${kind}`,
  ...overrides,
});

// Spec 0084 (AC-12, AC-13, AC-14, AC-20).
describe('MapNotice and MapNotices (spec 0084 AC-12, AC-13, AC-14, AC-20)', () => {
  const initialWindow = Dimensions.get('window');
  const initialScreen = Dimensions.get('screen');

  const setWindow = (width: number, height: number, fontScale = 1) => {
    const next = { width, height, scale: 2, fontScale };
    act(() => {
      Dimensions.set({ window: next, screen: next });
    });
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
    // Standard phone dimensions (height >= 700, fontScale <= 1.3 -> limit 2).
    setWindow(390, 844, 1);
  });

  afterEach(async () => {
    cleanup();
    act(() => {
      Dimensions.set({ window: initialWindow, screen: initialScreen });
    });
    await i18n.changeLanguage('en');
    jest.restoreAllMocks();
  });

  describe('MapNotice (AC-12, AC-14)', () => {
    it('is at least 48 high, truncates the second line to 1 row, and shows an arrow for onOpen or a cross for onDismiss or neither (AC-12)', () => {
      const onOpen = jest.fn();
      const onDismiss = jest.fn();

      // Arrow notice (onOpen, no onDismiss)
      const openView = render(
        <MapNotice
          notice={makeNotice('location-off', {
            tone: 'red',
            icon: GpsSlashIcon,
            title: 'Location is off',
            line: 'Tap to turn it on',
            onOpen,
          })}
        />,
      );
      const cardStyle = StyleSheet.flatten(
        openView.getByTestId('notice-location-off').props.style,
      );
      expect(cardStyle.minHeight).toBeGreaterThanOrEqual(48);
      expect(openView.getByText('Tap to turn it on').props.numberOfLines).toBe(
        1,
      );
      const openIcons = openView.UNSAFE_getAllByType(Icon);
      expect(openIcons.some(i => i.props.icon === CaretRightIcon)).toBe(true);
      expect(openIcons.some(i => i.props.icon === XIcon)).toBe(false);
      fireEvent.press(openView.getByTestId('notice-location-off-body'));
      expect(onOpen).toHaveBeenCalledTimes(1);
      openView.unmount();

      // Plain notice (neither onOpen nor onDismiss)
      const plainView = render(
        <MapNotice
          notice={makeNotice('weak-signal', {
            tone: 'yellow',
            icon: CellSignalFullIcon,
            title: 'Weak GPS signal',
            line: 'You may be 80 m off',
          })}
        />,
      );
      const plainIcons = plainView.UNSAFE_getAllByType(Icon);
      expect(plainIcons.some(i => i.props.icon === CaretRightIcon)).toBe(false);
      expect(plainIcons.some(i => i.props.icon === XIcon)).toBe(false);
      expect(plainView.queryByTestId('notice-weak-signal-dismiss')).toBeNull();
      plainView.unmount();

      // Dismissible notice (cross only)
      const dismissView = render(
        <MapNotice
          notice={makeNotice('shift', {
            tone: 'blue',
            icon: CalendarBlankIcon,
            title: 'Free, no shift',
            line: undefined,
            onDismiss,
          })}
        />,
      );
      const dismissIcons = dismissView.UNSAFE_getAllByType(Icon);
      expect(dismissIcons.some(i => i.props.icon === XIcon)).toBe(true);
      expect(dismissIcons.some(i => i.props.icon === CaretRightIcon)).toBe(
        false,
      );
      fireEvent.press(dismissView.getByTestId('notice-shift-dismiss'));
      expect(onDismiss).toHaveBeenCalledTimes(1);
      dismissView.unmount();
    });

    it('AC-14: tapping a refused step shows its full text in a dialog and does NOT dismiss it; only the cross dismisses', () => {
      const alertSpy = jest.fn();
      jest
        .spyOn(dialog, 'showDialog')
        .mockImplementation(shown =>
          shown.buttons
            ? alertSpy(shown.title, shown.body, shown.buttons)
            : alertSpy(shown.title, shown.body),
        );
      const onDismiss = jest.fn();

      const { getByTestId } = render(
        <MapNotice
          notice={makeNotice('step-refused', {
            tone: 'red',
            icon: WarningOctagonIcon,
            title: '“Picked up” was not accepted',
            line: 'Very Long Restaurant Name Volos. Call the co-op',
            tapToRead: true,
            onDismiss,
            isAlert: true,
          })}
        />,
      );

      // Alert role on the outer card (AC-20).
      expect(getByTestId('notice-step-refused').props.accessibilityRole).toBe(
        'alert',
      );

      // Tap on the body -> opens Alert.alert with whole text, does NOT dismiss.
      fireEvent.press(getByTestId('notice-step-refused-body'));
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledWith(
        '“Picked up” was not accepted',
        'Very Long Restaurant Name Volos. Call the co-op',
      );
      expect(onDismiss).not.toHaveBeenCalled();

      // Tap on the cross -> dismisses, does not open Alert again.
      fireEvent.press(getByTestId('notice-step-refused-dismiss'));
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(alertSpy).toHaveBeenCalledTimes(1);
    });

    it('AC-14: tapping a removal answer or dispatch stop opens the whole text in a dialog and never dismisses', () => {
      const alertSpy = jest.fn();
      jest
        .spyOn(dialog, 'showDialog')
        .mockImplementation(shown =>
          shown.buttons
            ? alertSpy(shown.title, shown.body, shown.buttons)
            : alertSpy(shown.title, shown.body),
        );
      const onDismiss = jest.fn();

      const { getByTestId } = render(
        <MapNotice
          notice={makeNotice('removal-answered', {
            tone: 'green',
            icon: CheckCircleIcon,
            title: 'Removal approved',
            line: 'Full admin note that might get cut off after one row',
            tapToRead: true,
            onDismiss,
          })}
        />,
      );

      fireEvent.press(getByTestId('notice-removal-answered-body'));
      expect(alertSpy).toHaveBeenCalledWith(
        'Removal approved',
        'Full admin note that might get cut off after one row',
      );
      expect(onDismiss).not.toHaveBeenCalled();

      fireEvent.press(getByTestId('notice-removal-answered-dismiss'));
      expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('renders a notice with no tap as a plain view (not disabled and no button role)', () => {
      // Plain notice: no onOpen, no tapToRead, no onDismiss.
      const plainView = render(
        <MapNotice
          notice={makeNotice('connection', {
            tone: 'yellow',
            icon: CloudSlashIcon,
            title: 'No connection',
            line: 'Trying again',
          })}
        />,
      );

      const plainBody = plainView.getByTestId('notice-connection-body');
      expect(plainBody.props.accessible).toBe(true);
      expect(plainBody.props.accessibilityRole).toBe('text');
      expect(plainBody.props.accessibilityRole).not.toBe('button');
      expect(plainBody.props.disabled).toBeUndefined();
      expect(plainBody.props.accessibilityState?.disabled).not.toBe(true);
      expect(plainBody.props.accessibilityLabel).toBe(
        'No connection. Trying again',
      );
      expect(plainView.UNSAFE_queryAllByType(Pressable)).toHaveLength(0);
      plainView.unmount();

      // Dismissible notice with no tap on its words (shift notice): body is still not a disabled button.
      const shiftView = render(
        <MapNotice
          notice={makeNotice('shift', {
            tone: 'blue',
            icon: CalendarBlankIcon,
            title: 'Free, no shift',
            line: undefined,
            onDismiss: jest.fn(),
          })}
        />,
      );

      const shiftBody = shiftView.getByTestId('notice-shift-body');
      expect(shiftBody.props.accessible).toBe(true);
      expect(shiftBody.props.accessibilityRole).toBe('text');
      expect(shiftBody.props.accessibilityRole).not.toBe('button');
      expect(shiftBody.props.disabled).toBeUndefined();
      expect(shiftBody.props.accessibilityState?.disabled).not.toBe(true);
      shiftView.unmount();

      // Tappable notice (with onOpen) DOES keep the button role.
      const tappableView = render(
        <MapNotice
          notice={makeNotice('location-off', {
            tone: 'red',
            icon: GpsSlashIcon,
            title: 'Location is off',
            line: 'Tap to turn it on',
            onOpen: jest.fn(),
          })}
        />,
      );

      const tappableBody = tappableView.getByTestId('notice-location-off-body');
      expect(tappableBody.props.accessibilityRole).toBe('button');
      tappableView.unmount();
    });
  });

  describe('MapNotices stack, "+N" button, and Less button (AC-13)', () => {
    const eightNotices: HomeNotice[] = [
      makeNotice('sos', { tone: 'sos', icon: SirenIcon, title: 'SOS active' }),
      makeNotice('step-refused', {
        tone: 'red',
        icon: WarningOctagonIcon,
        title: 'Step refused',
      }),
      makeNotice('job-cancelled', {
        tone: 'red',
        icon: XCircleIcon,
        title: 'Job cancelled',
      }),
      makeNotice('location-off', {
        tone: 'red',
        icon: GpsSlashIcon,
        title: 'Location is off',
      }),
      makeNotice('connection', {
        tone: 'yellow',
        icon: CloudSlashIcon,
        title: 'No connection',
      }),
      makeNotice('dispatch-stopped', {
        tone: 'yellow',
        icon: ProhibitIcon,
        title: 'Dispatch stopped',
      }),
      makeNotice('route', {
        tone: 'yellow',
        icon: PathIcon,
        title: 'Route not available',
      }),
      makeNotice('shift', {
        tone: 'blue',
        icon: CalendarBlankIcon,
        title: 'Free, no shift',
      }),
    ];

    it('Critical scenario (AC-13): eight notices show the first two then "+6" with most urgent hidden look/icon, opened shows all eight in order, and Less has its own accessibilityLabel', async () => {
      const StatefulHost = () => {
        const [open, setOpen] = React.useState(false);
        return (
          <MapNotices
            roomHeight={Dimensions.get('window').height}
            notices={eightNotices}
            offerId={null}
            inFront={true}
            panelHeight={160}
            barBottom={0}
            open={open}
            onOpenChange={setOpen}
          />
        );
      };

      const { getByTestId, queryByTestId, getByText } = render(
        <StatefulHost />,
      );

      // Closed: first two shown, remaining six hidden behind "+6".
      expect(getByTestId('notice-sos')).toBeTruthy();
      expect(getByTestId('notice-step-refused')).toBeTruthy();
      expect(queryByTestId('notice-job-cancelled')).toBeNull();
      expect(queryByTestId('notice-shift')).toBeNull();

      const moreBtn = getByTestId('notices-more');
      expect(getByText('+6')).toBeTruthy();
      expect(moreBtn.props.accessibilityLabel).toBe('6 more notices');
      // Colour and icon come from the 3rd (most urgent hidden) notice: job-cancelled (red, XCircleIcon).
      const moreStyle = StyleSheet.flatten(moreBtn.props.style);
      expect(moreStyle.backgroundColor).toBe(NOTICE_LOOKS.red.background);
      expect(moreBtn.findByType(Icon).props.icon).toBe(XCircleIcon);

      // Tap "+6" -> opens all eight in exact table order inside a ScrollView capped at height / 2.
      fireEvent.press(moreBtn);
      const list = getByTestId('notices-list');
      expect(StyleSheet.flatten(list.props.style).maxHeight).toBe(844 / 2);

      const renderedIds = eightNotices.map(n => `notice-${n.kind}`);
      const renderedInOrder = list
        .findAll(
          node =>
            typeof node.type === 'string' &&
            renderedIds.includes(node.props?.testID),
        )
        .map(node => node.props.testID);
      expect(renderedInOrder).toEqual(renderedIds);

      // Less button has its own explicit accessibilityLabel (never keeps "+6"'s old label).
      const lessBtn = getByTestId('notices-less');
      expect(lessBtn.props.accessibilityLabel).toBe('Less');
      expect(getByText('Less')).toBeTruthy();

      // Tap Less -> closes back to 2 + "+6".
      fireEvent.press(lessBtn);
      expect(queryByTestId('notices-list')).toBeNull();
      expect(getByTestId('notices-more')).toBeTruthy();
    });

    it('Critical scenario (AC-13): an offer with four notices leaves one shown and "+3"', () => {
      const fourNotices = eightNotices.slice(0, 4);
      const { getByTestId, queryByTestId, getByText } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={fourNotices}
          offerId="offer-1"
          inFront={true}
          panelHeight={400}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );

      expect(getByTestId('notice-sos')).toBeTruthy();
      expect(queryByTestId('notice-step-refused')).toBeNull();
      expect(getByText('+3')).toBeTruthy();
      expect(getByTestId('notices-more').props.accessibilityLabel).toBe(
        '3 more notices',
      );
    });

    it('limits closed notices to 1 when window height < 700 or fontScale > 1.3 (AC-13)', () => {
      const threeNotices = eightNotices.slice(0, 3);

      setWindow(390, 699, 1);
      const shortView = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={threeNotices}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(shortView.getByText('+2')).toBeTruthy();
      shortView.unmount();

      setWindow(390, 844, 1.35);
      const largeFontView = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={threeNotices}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(largeFontView.getByText('+2')).toBeTruthy();
      largeFontView.unmount();
    });

    it('never shows two notices of the same kind in the closed list (two refused steps leave room for location-off)', () => {
      const notices: HomeNotice[] = [
        makeNotice('step-refused', {
          id: 'step-refused-1',
          tone: 'red',
          title: 'First refused',
        }),
        makeNotice('step-refused', {
          id: 'step-refused-2',
          tone: 'red',
          title: 'Second refused',
        }),
        makeNotice('location-off', {
          id: 'location-off',
          tone: 'red',
          title: 'Location is off',
        }),
      ];

      const { getByText, queryByText, getByTestId } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={notices}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );

      expect(getByText('First refused')).toBeTruthy();
      expect(getByText('Location is off')).toBeTruthy();
      expect(queryByText('Second refused')).toBeNull();
      expect(getByText('+1')).toBeTruthy();
      expect(getByTestId('notices-more').props.accessibilityLabel).toBe(
        '1 more notice',
      );
    });

    it('closes the opened list automatically when an offer arrives or Home loses focus (AC-13)', () => {
      const onOpenChange = jest.fn();
      const { rerender } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={true}
          onOpenChange={onOpenChange}
        />,
      );

      onOpenChange.mockClear();
      // Offer arrives.
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId="offer-99"
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={true}
          onOpenChange={onOpenChange}
        />,
      );
      expect(onOpenChange).toHaveBeenCalledWith(false);

      onOpenChange.mockClear();
      // Home loses focus.
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId="offer-99"
          inFront={false}
          panelHeight={160}
          barBottom={0}
          open={true}
          onOpenChange={onOpenChange}
        />,
      );
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('caps the opened list maxHeight at the smaller of half the window and free room above the panel, floored at 48', () => {
      // Window 800 high -> half window is 400.
      setWindow(390, 800, 1);

      const { getByTestId, rerender } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId={null}
          inFront={true}
          panelHeight={150}
          barBottom={0}
          open={true}
          onOpenChange={jest.fn()}
        />,
      );

      // Fire onLayout on notices-list to report listTop = 80.
      fireEvent(getByTestId('notices-list'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 80, width: 374, height: 300 } },
      });

      // Plenty of room: 800 - 80 - 150 - 48 - 16 = 506 > 400 -> capped at half the window (400).
      expect(
        StyleSheet.flatten(getByTestId('notices-list').props.style).maxHeight,
      ).toBe(400);

      // Tall panel (e.g. offer card at 460): 800 - 80 - 460 - 48 - 16 = 196 < 400 -> 196.
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId={null}
          inFront={true}
          panelHeight={460}
          barBottom={0}
          open={true}
          onOpenChange={jest.fn()}
        />,
      );
      expect(
        StyleSheet.flatten(getByTestId('notices-list').props.style).maxHeight,
      ).toBe(196);

      // List starts lower (listTop = 120): 800 - 120 - 460 - 48 - 16 = 156.
      fireEvent(getByTestId('notices-list'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 120, width: 374, height: 156 } },
      });
      expect(
        StyleSheet.flatten(getByTestId('notices-list').props.style).maxHeight,
      ).toBe(156);

      // Very tall panel leaving negative free room (800 - 120 - 700 - 48 - 16 = -84): floored at 48.
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={eightNotices}
          offerId={null}
          inFront={true}
          panelHeight={700}
          barBottom={0}
          open={true}
          onOpenChange={jest.fn()}
        />,
      );
      expect(
        StyleSheet.flatten(getByTestId('notices-list').props.style).maxHeight,
      ).toBe(48);
    });
  });

  describe('Screen reader announcements (AC-20)', () => {
    it('announces each new notice once by id, does NOT re-announce when only a figure changes, and stays quiet while not inFront', () => {
      const announceSpy = jest.spyOn(
        AccessibilityInfo,
        'announceForAccessibility',
      );

      const weak80 = makeNotice('weak-signal', {
        id: 'weak-signal',
        title: 'Weak GPS signal',
        line: 'You may be 80 m off',
      });
      const weak60 = makeNotice('weak-signal', {
        id: 'weak-signal',
        title: 'Weak GPS signal',
        line: 'You may be 60 m off',
      });

      // While not inFront: does not announce.
      const { rerender } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[weak80]}
          offerId={null}
          inFront={false}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(announceSpy).not.toHaveBeenCalled();

      // Comes in front -> announces once.
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[weak80]}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(announceSpy).toHaveBeenCalledTimes(1);
      expect(announceSpy).toHaveBeenCalledWith(
        'Weak GPS signal. You may be 80 m off',
      );

      // Same notice id with updated figure (80 m -> 60 m): NOT announced again!
      announceSpy.mockClear();
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[weak60]}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(announceSpy).not.toHaveBeenCalled();

      // A second notice appears -> only the new notice is announced.
      const routeNotice = makeNotice('route', {
        id: 'route',
        title: 'Route not available',
        line: undefined,
      });
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[weak60, routeNotice]}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );
      expect(announceSpy).toHaveBeenCalledTimes(1);
      expect(announceSpy).toHaveBeenCalledWith('Route not available');
    });

    it('combines several newly appearing notices into ONE announceForAccessibility call, most urgent first (AC-20)', () => {
      const announceSpy = jest.spyOn(
        AccessibilityInfo,
        'announceForAccessibility',
      );

      const stopped = makeNotice('dispatch-stopped', {
        id: 'dispatch-stopped',
        tone: 'yellow',
        icon: ProhibitIcon,
        title: 'Dispatch stopped',
        line: 'Heat until 17:00',
        isAlert: true,
      });
      const weak = makeNotice('weak-signal', {
        id: 'weak-signal',
        tone: 'yellow',
        icon: CellSignalFullIcon,
        title: 'Weak GPS signal',
        line: 'You may be 80 m off',
      });
      const shift = makeNotice('shift', {
        id: 'shift',
        tone: 'blue',
        icon: CalendarBlankIcon,
        title: 'On shift until 23:00',
        line: undefined,
      });

      const { rerender } = render(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[stopped, weak, shift]}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );

      // All three new notices are read in a single call, most urgent first.
      expect(announceSpy).toHaveBeenCalledTimes(1);
      expect(announceSpy).toHaveBeenCalledWith(
        'Dispatch stopped. Heat until 17:00. Weak GPS signal. You may be 80 m off. On shift until 23:00',
      );

      // Two more notices appear together later -> one call with only the two new ones, most urgent first.
      announceSpy.mockClear();
      const sos = makeNotice('sos', {
        id: 'sos',
        tone: 'sos',
        icon: SirenIcon,
        title: 'SOS active',
        line: 'Location shared with co-op',
      });
      const route = makeNotice('route', {
        id: 'route',
        tone: 'yellow',
        icon: PathIcon,
        title: 'Route not available',
        line: undefined,
      });
      rerender(
        <MapNotices
          roomHeight={Dimensions.get('window').height}
          notices={[sos, stopped, weak, route, shift]}
          offerId={null}
          inFront={true}
          panelHeight={160}
          barBottom={0}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );

      expect(announceSpy).toHaveBeenCalledTimes(1);
      expect(announceSpy).toHaveBeenCalledWith(
        'SOS active. Location shared with co-op. Route not available',
      );
    });
  });

  // Spec 0088 (AC-14): the tabs take room from the list, not a notice from the closed stack.
  it('counts the notices by the window, and sizes the opened list by the room above the tabs', () => {
    setWindow(390, 720, 1);
    const notices = (['connection', 'route', 'shift'] as const).map(kind => ({
      id: kind,
      kind,
      tone: 'blue' as const,
      icon: WifiSlashIcon,
      title: kind,
    }));
    const stack = (open: boolean) => (
      <MapNotices
        notices={notices}
        offerId={null}
        inFront={true}
        roomHeight={600}
        panelHeight={100}
        barBottom={0}
        open={open}
        onOpenChange={jest.fn()}
      />
    );
    const view = render(stack(true));
    expect(
      StyleSheet.flatten(view.getByTestId('notices-list').props.style)
        .maxHeight,
    ).toBe(300);

    // 720 of window shows two; the 600 of room alone would show one.
    view.rerender(stack(false));
    expect(view.getByTestId('notice-connection')).toBeTruthy();
    expect(view.getByTestId('notice-route')).toBeTruthy();
    expect(view.queryByTestId('notice-shift')).toBeNull();
  });

  // Row 403: the room is what is left of Home after the panel and the bar.
  it.each([
    [276, 2],
    [277, 1],
  ])(
    'with the bar ending at %i, %i notices show before "+N"',
    (barBottom, count) => {
      setWindow(390, 844, 1);
      const notices = (['connection', 'route', 'shift'] as const).map(kind => ({
        id: kind,
        kind,
        tone: 'blue' as const,
        icon: WifiSlashIcon,
        title: kind,
      }));
      // 800 of Home, 300 of panel: 500 - barBottom is free.
      const view = render(
        <MapNotices
          notices={notices}
          offerId={null}
          inFront={true}
          roomHeight={800}
          barBottom={barBottom}
          panelHeight={300}
          open={false}
          onOpenChange={jest.fn()}
        />,
      );

      expect(
        view.queryAllByTestId(/^notice-(connection|route|shift)$/),
      ).toHaveLength(count);
      expect(view.getByText(`+${3 - count}`)).toBeTruthy();
    },
  );
});
