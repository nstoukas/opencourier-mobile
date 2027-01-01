import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import notifee from '@notifee/react-native';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import i18n from '@app/localization/i18n';
import { setAppLocale } from '@app/utilities/locale';
import { OfferAlertScreen } from './OfferAlertScreen';
import {
  displayedOfferAlerts,
  offerAlertLineList,
  payText,
} from '@app/services/offerPush/offerAlert';
import { answerOffer } from '@app/services/offerPush/answerOffer';
import {
  closeAlertScreen,
  openAppFromAlert,
} from '@app/services/offerPush/phone';
import {
  OfferAlertData,
  toNotificationData,
} from '@app/services/offerPush/offerMessage';
import { NewOrderCell } from '@app/components/NewOrderCell/NewOrderCell';
import { OfferTimer } from '@app/components/OfferPanel/OfferTimer';
import { Button, ButtonType } from '@app/components/Button/Button';
import { color } from '@app/styles/theme';
import { Order } from '@app/types/types';
import { OfferTrip } from '@app/utilities/offerTrip';
import { offerPayOf } from '@app/utilities/offerPay';

// The alert's lines are the real ones (row 100): what the screen shows is
// what the card shows, so they are not mocked.
jest.mock('@app/services/offerPush/offerAlert', () => ({
  displayedOfferAlerts: jest.fn(),
  offerAlertLines: jest.requireActual('@app/services/offerPush/offerAlert')
    .offerAlertLines,
  // A jest.fn around the real list, so one test can hand the screen its own
  // list and check the screen draws exactly that (row 100 review).
  offerAlertLineList: jest.fn(
    jest.requireActual('@app/services/offerPush/offerAlert').offerAlertLineList,
  ),
  payText: jest.fn(() => '€6.50'),
}));

jest.mock('@app/services/offerPush/answerOffer', () => ({
  answerOffer: jest.fn(() => Promise.resolve('sent')),
}));

let mockReopenListener: ((notificationId: string | null) => void) | null = null;

jest.mock('@app/services/offerPush/phone', () => ({
  closeAlertScreen: jest.fn(),
  openAppFromAlert: jest.fn(),
  onAlertScreenReopened: jest.fn(cb => {
    mockReopenListener = cb;
    return () => {
      mockReopenListener = null;
    };
  }),
}));

describe('OfferAlertScreen (spec 0003, AC-4, AC-5, Decision 58.14, Commit 50f9d9c)', () => {
  const validOfferData = {
    kind: 'offer-alert',
    deliveryId: 'del-screen-1',
    offeredAt: '2026-10-26T10:00:00.000Z',
    deadlineAt: String(Date.now() + 30000),
    payTotal: '650',
    currencyCode: 'EUR',
    restaurantName: 'Pizza Roma',
    dropoffArea: 'Iasonos',
    toPickupMetres: '1834',
    toDropoffMetres: '1012',
    minutes: '6',
    insistent: '',
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([]);
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('renders offer from initial notification without loading wait', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    // Check that pay and summary are rendered
    const texts = root.findAllByType('Text' as any).map(t => t.props.children);
    expect(texts).toContain('€6.50');
    expect(texts).toContain('Pizza Roma to Iasonos');
    expect(texts).toContain('Accept');
    expect(texts).toContain('Decline');

    tree.unmount();
  });

  it('finds offer from displayed alerts and skips Android group summary notification (commit 50f9d9c)', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue(null);

    // Android adds a group summary notification on the same channel with no offer data
    // Placed last so it is the newest item; without the null filter, findOffer would pick it
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData, // Real offer
      },
      {
        notificationId: 'group-summary-notif',
        data: undefined, // Group summary has no offer data, newest/last
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    const texts = root.findAllByType('Text' as any).map(t => t.props.children);
    // Finds the real offer and displays its details rather than showing "ended"
    expect(texts).toContain('€6.50');
    expect(texts).toContain('Pizza Roma to Iasonos');

    tree.unmount();
  });

  it('reopens to show that alert offer and enables buttons again, or shows ended if not displayed (AC-4)', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValueOnce({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });

    const secondOfferData = {
      ...validOfferData,
      deliveryId: 'del-screen-2',
      restaurantName: 'Burger Queen',
      dropoffArea: 'Ermou',
      payTotal: '850',
    };

    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      { notificationId: 'del-screen-1', data: validOfferData },
      { notificationId: 'del-screen-2', data: secondOfferData },
    ]);

    (payText as jest.Mock).mockImplementation((data: any) =>
      data?.deliveryId === 'del-screen-2' ? '€8.50' : '€6.50',
    );

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    // Initially shows first offer
    let texts = tree.root
      .findAllByType('Text' as any)
      .map(t => t.props.children);
    expect(texts).toContain('€6.50');

    // Reopen event arrives with notification id for offer 2
    await act(async () => {
      mockReopenListener?.('del-screen-2');
      await Promise.resolve();
    });

    // Screen now shows that alert's offer (offer 2, not offer 1)
    texts = tree.root.findAllByType('Text' as any).map(t => t.props.children);
    expect(texts).toContain('€8.50');
    expect(texts).toContain('Burger Queen to Ermou');
    expect(texts).not.toContain('€6.50');

    // Buttons work again for offer 2
    const acceptBtn = tree.root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node
          .findAllByType('Text' as any)
          .some(t => t.props?.children === 'Accept'),
    )[0];
    await act(async () => {
      acceptBtn.props.onPress();
      await Promise.resolve();
    });

    expect(answerOffer).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryId: 'del-screen-2' }),
      'accept',
    );

    // With an id whose alert is no longer displayed, it shows "This offer has ended"
    await act(async () => {
      mockReopenListener?.('del-screen-missing');
      await Promise.resolve();
    });

    texts = tree.root.findAllByType('Text' as any).map(t => t.props.children);
    expect(texts).toContain('This offer has ended');

    tree.unmount();
  });

  it('does not switch to "This offer has ended" on 1s tick while an answer is in flight even if alert is no longer displayed', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData,
      },
    ]);

    let resolveAnswer!: (outcome: any) => void;
    (answerOffer as jest.Mock).mockReturnValue(
      new Promise(resolve => {
        resolveAnswer = resolve;
      }),
    );

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    // Alert was displayed, but once tapped, answerOffer cancels the alert immediately
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([]);

    const acceptBtn = tree.root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node
          .findAllByType('Text' as any)
          .some(t => t.props?.children === 'Accept'),
    )[0];

    // Tap accept; answer is in flight (sending is true)
    act(() => {
      acceptBtn.props.onPress();
    });

    // Advance 1s tick
    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    // Screen does not switch to "This offer has ended" because sending is in flight
    let texts = tree.root
      .findAllByType('Text' as any)
      .map(t => t.props.children);
    expect(texts).not.toContain('This offer has ended');
    expect(texts).toContain('€6.50');

    // Once sending finishes, alert screen closes
    await act(async () => {
      resolveAnswer('sent');
      await Promise.resolve();
    });
    expect(closeAlertScreen).toHaveBeenCalledTimes(1);

    tree.unmount();
  });

  it('tapping Accept sends answerOffer accept and closes the alert screen', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    const acceptBtn = root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node
          .findAllByType('Text' as any)
          .some(t => t.props?.children === 'Accept'),
    )[0];
    expect(acceptBtn).toBeDefined();

    await act(async () => {
      acceptBtn.props.onPress();
      await Promise.resolve();
    });

    expect(answerOffer).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryId: 'del-screen-1' }),
      'accept',
    );
    expect(closeAlertScreen).toHaveBeenCalledTimes(1);

    tree.unmount();
  });

  it('tapping Decline sends answerOffer decline and closes the alert screen', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    const declineBtn = root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node
          .findAllByType('Text' as any)
          .some(t => t.props?.children === 'Decline'),
    )[0];
    expect(declineBtn).toBeDefined();

    await act(async () => {
      declineBtn.props.onPress();
      await Promise.resolve();
    });

    expect(answerOffer).toHaveBeenCalledWith(
      expect.objectContaining({ deliveryId: 'del-screen-1' }),
      'decline',
    );
    expect(closeAlertScreen).toHaveBeenCalledTimes(1);

    tree.unmount();
  });

  it('tapping "Open the app" calls openAppFromAlert', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-1',
        data: validOfferData,
      },
    });
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-1',
        data: validOfferData,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    const openAppBtn = root.findAll(
      node =>
        typeof node.props?.onPress === 'function' &&
        node
          .findAllByType('Text' as any)
          .some(t => t.props?.children === 'Open the app'),
    )[0];
    expect(openAppBtn).toBeDefined();

    await act(async () => {
      openAppBtn.props.onPress();
      await Promise.resolve();
    });

    expect(openAppFromAlert).toHaveBeenCalledTimes(1);

    tree.unmount();
  });

  it('shows "This offer has ended" when offer is not found', async () => {
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue(null);
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    const root = tree.root;
    const texts = root.findAllByType('Text' as any).map(t => t.props.children);
    expect(texts).toContain('This offer has ended');

    tree.unmount();
  });

  it('shows offer A when stale initial notification is for offer B whose alert is no longer displayed (commit 690f047)', async () => {
    const offerA = {
      ...validOfferData,
      deliveryId: 'del-screen-A',
      restaurantName: 'Pizza Roma',
      payTotal: '650',
    };
    const offerB = {
      ...validOfferData,
      deliveryId: 'del-screen-B',
      restaurantName: 'Burger Queen',
      dropoffArea: 'Ermou',
      payTotal: '850',
    };

    (payText as jest.Mock).mockImplementation((data: any) =>
      data?.deliveryId === 'del-screen-B' ? '€8.50' : '€6.50',
    );

    // Initial notification points to B (stale, alert no longer displayed)
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-B',
        data: offerB,
      },
    });

    // Alert for offer A is currently displayed
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-A',
        data: offerA,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    // Screen shows offer A, not B, and never "This offer has ended"
    let texts = tree.root
      .findAllByType('Text' as any)
      .map(t => t.props.children);
    expect(texts).toContain('€6.50');
    expect(texts).toContain('Pizza Roma to Iasonos');
    expect(texts).not.toContain('€8.50');
    expect(texts).not.toContain('This offer has ended');

    // Advance 1s tick
    await act(async () => {
      jest.advanceTimersByTime(1000);
      await Promise.resolve();
    });

    // Still shows offer A after the 1s tick
    texts = tree.root.findAllByType('Text' as any).map(t => t.props.children);
    expect(texts).toContain('€6.50');
    expect(texts).toContain('Pizza Roma to Iasonos');
    expect(texts).not.toContain('This offer has ended');

    tree.unmount();
  });

  it('prefers initial notification offer A when both A and B alerts are displayed and B is newest (commit 690f047)', async () => {
    const offerA = {
      ...validOfferData,
      deliveryId: 'del-screen-A',
      restaurantName: 'Pizza Roma',
      payTotal: '650',
    };
    const offerB = {
      ...validOfferData,
      deliveryId: 'del-screen-B',
      restaurantName: 'Burger Queen',
      dropoffArea: 'Ermou',
      payTotal: '850',
    };

    (payText as jest.Mock).mockImplementation((data: any) =>
      data?.deliveryId === 'del-screen-B' ? '€8.50' : '€6.50',
    );

    // Initial notification is for offer A (the tapped one)
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-A',
        data: offerA,
      },
    });

    // Both A and B are displayed, with B being newest (last)
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([
      {
        notificationId: 'del-screen-A',
        data: offerA,
      },
      {
        notificationId: 'del-screen-B',
        data: offerB,
      },
    ]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    // Screen shows A (the tapped one), winning over newest B
    const texts = tree.root
      .findAllByType('Text' as any)
      .map(t => t.props.children);
    expect(texts).toContain('€6.50');
    expect(texts).toContain('Pizza Roma to Iasonos');
    expect(texts).not.toContain('€8.50');
    expect(texts).not.toContain('Burger Queen to Ermou');

    tree.unmount();
  });

  it('shows "This offer has ended" when initial notification is for offer B but nothing is displayed (commit 690f047)', async () => {
    const offerB = {
      ...validOfferData,
      deliveryId: 'del-screen-B',
      restaurantName: 'Burger Queen',
      dropoffArea: 'Ermou',
      payTotal: '850',
    };

    (payText as jest.Mock).mockImplementation((data: any) =>
      data?.deliveryId === 'del-screen-B' ? '€8.50' : '€6.50',
    );

    // Initial notification has stale offer B
    (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
      notification: {
        id: 'del-screen-B',
        data: offerB,
      },
    });

    // Nothing displayed
    (displayedOfferAlerts as jest.Mock).mockResolvedValue([]);

    let tree!: renderer.ReactTestRenderer;
    await act(async () => {
      tree = renderer.create(<OfferAlertScreen />);
      await Promise.resolve();
    });

    // Screen shows "This offer has ended" and not offer B
    const texts = tree.root
      .findAllByType('Text' as any)
      .map(t => t.props.children);
    expect(texts).toContain('This offer has ended');
    expect(texts).not.toContain('€8.50');
    expect(texts).not.toContain('Accept');

    tree.unmount();
  });

  describe('the new look (spec 0085, AC-12)', () => {
    const show = async (data: Record<string, string> = validOfferData) => {
      (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
        notification: { id: data.deliveryId, data },
      });
      (displayedOfferAlerts as jest.Mock).mockResolvedValue([
        { notificationId: data.deliveryId, data },
      ]);
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<OfferAlertScreen />);
        await Promise.resolve();
      });
      return tree;
    };
    const textsOf = (tree: renderer.ReactTestRenderer) =>
      tree.root
        .findAllByType('Text' as any)
        .map(node => String(node.props.children));
    const barShare = (tree: renderer.ReactTestRenderer) => {
      const bar = tree.root.findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.testID === 'offer-timer-bar',
      )[0]!;
      // The bar slides across its measured track width (row 435), so give the track a width first.
      let track = bar.parent!;
      while (typeof track.props?.onLayout !== 'function') {
        track = track.parent!;
      }
      act(() => {
        track.props.onLayout({ nativeEvent: { layout: { width: 200, height: 8 } } });
      });
      const flat = StyleSheet.flatten(bar.props.style);
      expect(flat.width).toBe(200);
      const translateX = (flat.transform as Array<{ translateX: number }>)[0]!
        .translateX;
      return ((200 + translateX) / 200) * 100;
    };
    const buttons = (tree: renderer.ReactTestRenderer) =>
      tree.root.findAllByType(Button);
    const wait = async (millis: number) => {
      await act(async () => {
        jest.advanceTimersByTime(millis);
        await Promise.resolve();
      });
    };
    const dataFor = (deliveryId: string, millisLeft: number) => ({
      ...validOfferData,
      deliveryId,
      deadlineAt: String(Date.now() + millisLeft),
    });

    it('is a light screen with tap buttons 64 high: green, red, outline', async () => {
      const tree = await show(dataFor('del-screen-1', 30000));

      expect(
        StyleSheet.flatten(tree.root.findByType(ScreenSafeArea).props.style)
          .backgroundColor,
      ).toBe(color.background);
      expect(buttons(tree).map(button => button.props.type)).toEqual([
        ButtonType.green,
        ButtonType.red,
        ButtonType.white,
      ]);
      for (const button of buttons(tree).slice(0, 2)) {
        expect(StyleSheet.flatten(button.props.style).minHeight).toBe(64);
        expect(typeof button.props.onPress).toBe('function');
      }
      tree.unmount();
    });

    it('shows the time and a bar that starts full, from what is left when first drawn', async () => {
      const tree = await show(dataFor('del-screen-1', 30000));

      expect(textsOf(tree)).toContain('Ends in 30 s');
      expect(barShare(tree)).toBe(100);
      await wait(10000);
      expect(textsOf(tree)).toContain('Ends in 20 s');
      // A redraw (here: the answer going out) does not move the end.
      (answerOffer as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
      await act(async () => {
        buttons(tree)[0]!.props.onPress();
      });
      await wait(1000);
      expect(textsOf(tree)).toContain('Ends in 19 s');
      tree.unmount();
    });

    it('starts the time and bar again for the next offer on the same screen', async () => {
      const tree = await show(dataFor('del-screen-1', 30000));
      await wait(10000);
      const next = dataFor('del-screen-2', 45000);
      (displayedOfferAlerts as jest.Mock).mockResolvedValue([
        { notificationId: 'del-screen-2', data: next },
      ]);

      await act(async () => {
        mockReopenListener?.('del-screen-2');
        await Promise.resolve();
      });

      expect(textsOf(tree)).toContain('Ends in 45 s');
      expect(barShare(tree)).toBe(100);
      tree.unmount();
    });

    it('disables Accept and Decline while the answer is on its way', async () => {
      (answerOffer as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
      const tree = await show(dataFor('del-screen-1', 30000));

      await act(async () => {
        buttons(tree)[0]!.props.onPress();
      });

      expect(buttons(tree)[0]!.props.disabled).toBe(true);
      expect(buttons(tree)[1]!.props.disabled).toBe(true);
      tree.unmount();
    });

    it('with no deadline says it waits for an answer, with no bar', async () => {
      const tree = await show({ ...validOfferData, deadlineAt: '' });

      expect(textsOf(tree)).toContain('Waiting for your answer');
      expect(tree.root.findAllByType(OfferTimer)).toHaveLength(0);
      tree.unmount();
    });

    it('stays at 0 and answers nothing by itself', async () => {
      const tree = await show(dataFor('del-screen-1', 2000));

      await wait(10000);

      expect(textsOf(tree)).toContain('Ends in 0 s');
      expect(answerOffer).not.toHaveBeenCalled();
      tree.unmount();
    });
  });

  // Row 100 (decision 100.2, spec 0019 AC-3): the full screen alert shows the
  // card's total, then the card's lines in the card's order, and nothing else
  // about the offer.
  describe('says what the offer card says (row 100)', () => {
    const DISTANCES = '1.8 km to the restaurant · 1.0 km to the customer';
    const MINUTES = 'About 6 min';
    const PLACE = 'Pizza Roma to Iasonos';

    const offer: OfferAlertData = {
      deliveryId: 'del-card-1',
      offeredAt: '2026-10-26T10:00:00.000Z',
      msLeftAtSend: null,
      payTotal: 650,
      currencyCode: 'EUR',
      restaurantName: 'Pizza Roma',
      dropoffArea: 'Iasonos',
      trip: { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
      insistent: false,
    };

    beforeEach(() => {
      // The real total, as the card formats it.
      (payText as jest.Mock).mockImplementation(
        jest.requireActual('@app/services/offerPush/offerAlert').payText,
      );
    });

    // Every Text on the alert screen, top to bottom.
    const screenTexts = async (
      data: Record<string, string>,
    ): Promise<string[]> => {
      (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
        notification: { id: data.deliveryId, data },
      });
      (displayedOfferAlerts as jest.Mock).mockResolvedValue([
        { notificationId: data.deliveryId, data },
      ]);
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<OfferAlertScreen />);
        await Promise.resolve();
      });
      const texts = tree.root
        .findAllByType('Text' as any)
        .map(node => node.props.children)
        .filter((child): child is string => typeof child === 'string');
      tree.unmount();
      return texts;
    };

    it('shows the total, then the distances, the minutes and the place, in that order', async () => {
      const texts = await screenTexts(toNotificationData(offer, null));

      expect(texts.slice(0, 5)).toEqual([
        'New offer',
        '€6.50',
        DISTANCES,
        MINUTES,
        PLACE,
      ]);
      // Then the time line; the offer's facts stop there.
      expect(texts[5]).toBe('Waiting for your answer');
    });

    it('draws exactly the lines offerAlertLineList gives, in its order (the one source)', async () => {
      const realLineList = jest.requireActual(
        '@app/services/offerPush/offerAlert',
      ).offerAlertLineList;
      // A list no other code could produce: if the screen drew the lines from
      // anywhere else, or reordered them, these would not appear as given.
      (offerAlertLineList as jest.Mock).mockImplementation(() => [
        'Third written first',
        'First written second',
      ]);
      try {
        const texts = await screenTexts(toNotificationData(offer, null));

        expect(offerAlertLineList).toHaveBeenCalled();
        expect(texts.slice(0, 5)).toEqual([
          'New offer',
          '€6.50',
          'Third written first',
          'First written second',
          'Waiting for your answer',
        ]);
        expect(texts).not.toContain(DISTANCES);
        expect(texts).not.toContain(PLACE);
      } finally {
        (offerAlertLineList as jest.Mock).mockImplementation(realLineList);
      }
    });

    it('draws the real offerAlertLineList of the offer, line for line', async () => {
      const texts = await screenTexts(toNotificationData(offer, null));
      const lines = jest
        .requireActual('@app/services/offerPush/offerAlert')
        .offerAlertLineList(offer);

      expect(lines).toHaveLength(3);
      expect(texts.slice(2, 2 + lines.length)).toEqual(lines);
      expect(texts[2 + lines.length]).toBe('Waiting for your answer');
    });

    it('keeps the harsh weather supplement FIRST right under the pay on the full-screen alert, with no plus sign', async () => {
      const texts = await screenTexts(
        toNotificationData({ ...offer, payWeather: 60 }, null),
      );

      expect(texts.slice(0, 6)).toEqual([
        'New offer',
        '€6.50',
        'Includes harsh weather €0.60',
        DISTANCES,
        MINUTES,
        PLACE,
      ]);
      expect(texts[2]).not.toContain('+');
      expect(texts[6]).toBe('Waiting for your answer');
    });

    it('shows the harsh weather supplement in Greek with no plus sign on the full-screen alert, and omits it without a supplement', async () => {
      await i18n.changeLanguage('el');
      setAppLocale('el');
      try {
        const textsWithWeather = await screenTexts(
          toNotificationData({ ...offer, payWeather: 60 }, null),
        );
        expect(textsWithWeather[2]).toMatch(
          /^Περιλαμβάνει κακοκαιρία 0,60\s€$/,
        );
        expect(textsWithWeather[2]).not.toContain('+');

        const textsWithoutWeather = await screenTexts(
          toNotificationData({ ...offer, payWeather: 0 }, null),
        );
        expect(
          textsWithoutWeather.some(line => line.includes('κακοκαιρία')),
        ).toBe(false);
      } finally {
        await i18n.changeLanguage('en');
        setAppLocale('en');
      }
    });

    it('with routing down shows the total and the place only, like the card', async () => {
      const texts = await screenTexts(
        toNotificationData(
          {
            ...offer,
            trip: {
              toPickupMetres: null,
              toDropoffMetres: null,
              minutes: null,
            },
          },
          null,
        ),
      );

      expect(texts.slice(0, 4)).toEqual([
        'New offer',
        '€6.50',
        PLACE,
        'Waiting for your answer',
      ]);
      expect(texts.some(text => /km/.test(text))).toBe(false);
      expect(texts.some(text => /About/.test(text))).toBe(false);
    });

    it('with one leg unknown shows only the known leg, and no minutes line when minutes is null', async () => {
      const texts = await screenTexts(
        toNotificationData(
          {
            ...offer,
            trip: {
              toPickupMetres: 1834,
              toDropoffMetres: null,
              minutes: null,
            },
          },
          null,
        ),
      );

      expect(texts.slice(0, 5)).toEqual([
        'New offer',
        '€6.50',
        '1.8 km to the restaurant',
        PLACE,
        'Waiting for your answer',
      ]);
    });

    it("never shows €/km, items, the customer's name, street, house number, or the quote's km (spec 0083, AC-9)", async () => {
      const texts = await screenTexts({
        ...toNotificationData(offer, null),
        // Things the card/alert never shows, even if they reached the alert's data.
        distanceKm: '3.7',
        customerName: 'Secret Customer',
        orderItems: '2x Souvlaki',
        items: '2x Souvlaki',
        customerNotes: 'Door code 1234',
        street: 'Κωνσταντά',
        dropoffStreet: 'Κωνσταντά 112',
        houseNumber: '112',
      });

      const all = texts.join('\n');
      expect(all).not.toMatch(/\/\s*km/);
      expect(all).not.toContain('3.7');
      expect(all).not.toContain('Secret Customer');
      expect(all).not.toContain('Souvlaki');
      expect(all).not.toContain('Door code');
      expect(all).not.toContain('Κωνσταντά');
      expect(all).not.toContain('112');
      // Still shows area only.
      expect(all).toContain('Pizza Roma to Iasonos');
      // The total is the only money on the screen.
      expect(texts.filter(text => text.includes('€'))).toEqual(['€6.50']);
    });

    it("with routing down never falls back to the quote's km", async () => {
      const texts = await screenTexts({
        ...toNotificationData(
          {
            ...offer,
            trip: {
              toPickupMetres: null,
              toDropoffMetres: null,
              minutes: null,
            },
          },
          null,
        ),
        distanceKm: '3.7',
      });

      expect(texts.slice(0, 4)).toEqual([
        'New offer',
        '€6.50',
        PLACE,
        'Waiting for your answer',
      ]);
      expect(texts.some(text => /km/.test(text))).toBe(false);
    });

    // The card for the same trip: its pay and minutes in the fixed top
    // (`offerPayOf`) and its two distances in the details (NewOrderCell).
    const cardTexts = (trip: OfferTrip) => {
      const order = {
        id: 'order-card-1',
        currencyCode: 'EUR',
        totalCompensation: 650,
        pickupBusinessName: 'Pizza Roma',
        dropoffArea: 'Iasonos',
        offerTrip: trip,
      } as unknown as Order;
      let tree!: renderer.ReactTestRenderer;
      act(() => {
        tree = renderer.create(<NewOrderCell order={order} />);
      });
      const distances = [
        'offer-trip-restaurant',
        'offer-trip-customer',
      ].flatMap(testID =>
        tree.root
          .findAllByType('Text' as any)
          .filter(node => node.props.testID === testID)
          .map(node => node.props.children as string),
      );
      act(() => tree.unmount());
      const top = offerPayOf(order, undefined, [], (key, options) =>
        String(i18n.t(key, options)),
      );
      // The alert says the distances on one line, then the minutes.
      const lines = [distances.join(' · '), top.beside ?? ''].filter(Boolean);
      return { total: top.pay, lines };
    };

    it.each<[string, OfferTrip]>([
      [
        'all known',
        { toPickupMetres: 1834, toDropoffMetres: 1012, minutes: 6 },
      ],
      [
        'halves that round up',
        { toPickupMetres: 1450, toDropoffMetres: 1850, minutes: 12 },
      ],
      ['short legs', { toPickupMetres: 49, toDropoffMetres: 50, minutes: 1 }],
      [
        'routing down',
        { toPickupMetres: null, toDropoffMetres: null, minutes: null },
      ],
      [
        'the restaurant leg only',
        { toPickupMetres: 1450, toDropoffMetres: null, minutes: null },
      ],
      [
        'the customer leg and minutes',
        { toPickupMetres: null, toDropoffMetres: 2850, minutes: 9 },
      ],
    ])(
      'uses the same words as the card for the same trip: %s',
      async (_name, trip) => {
        const card = cardTexts(trip);
        // The card really drew its lines (one per known group), so the
        // comparison below is not two empty lists.
        expect(card.lines).toHaveLength(
          (trip.toPickupMetres !== null || trip.toDropoffMetres !== null
            ? 1
            : 0) + (trip.minutes !== null ? 1 : 0),
        );
        expect(card.total).toBe('€6.50');
        const texts = await screenTexts(
          toNotificationData({ ...offer, trip }, null),
        );

        // The total first, under "New offer", as on the card.
        expect(texts[1]).toBe(card.total);
        // Then exactly the card's trip lines, in the card's order, then the place.
        const placeAt = texts.indexOf(PLACE);
        expect(placeAt).toBeGreaterThan(0);
        expect(texts.slice(2, placeAt)).toEqual(card.lines);
      },
    );
  });

  // Row 287 (clause c, review finding 1): at font scale 2.0 in Greek on a 360 x 640 phone the offer's
  // facts may not fit. Only the facts scroll; Accept and Decline always stay on the screen, outside the
  // scrolling part, and the scroll bar stays drawn so a cut card never looks complete.
  // Jest does not lay anything out, so these pin the structure that keeps the answers visible.
  describe('large letters: the facts scroll, the answers never do (row 287)', () => {
    beforeEach(async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      (notifee.getInitialNotification as jest.Mock).mockResolvedValue({
        notification: { id: 'del-screen-1', data: validOfferData },
      });
      (displayedOfferAlerts as jest.Mock).mockResolvedValue([
        { notificationId: 'del-screen-1', data: validOfferData },
      ]);
    });

    afterEach(async () => {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    });

    const renderAlert = async () => {
      let tree!: renderer.ReactTestRenderer;
      await act(async () => {
        tree = renderer.create(<OfferAlertScreen />);
        await Promise.resolve();
      });
      return tree;
    };

    // The pressable whose Text says `label` (Accept, Decline, Open the app).
    const pressableWith = (
      root: renderer.ReactTestInstance,
      label: string,
    ): renderer.ReactTestInstance => {
      const found = root.findAll(
        node =>
          typeof node.props?.onPress === 'function' &&
          node
            .findAllByType('Text' as any)
            .some(text => text.props?.children === label),
      );
      expect(found.length).toBeGreaterThan(0);
      return found[0];
    };

    const isInside = (
      node: renderer.ReactTestInstance,
      container: renderer.ReactTestInstance,
    ): boolean => {
      for (let at = node.parent; at; at = at.parent) {
        if (at === container) {
          return true;
        }
      }
      return false;
    };

    it('puts the pay and the lines in a ScrollView, and the time left, Accept, Decline and Open the app outside it, in Greek', async () => {
      const tree = await renderAlert();
      expect(i18n.language).toBe('el');

      const scrolls = tree.root.findAllByType(ScrollView);
      expect(scrolls).toHaveLength(1);
      const card = scrolls[0];
      expect(card.props.testID).toBe('offer-alert-card');

      const textsOf = (node: renderer.ReactTestInstance) =>
        node
          .findAllByType('Text' as any)
          .map(text => String(text.props.children));
      const cardTexts = textsOf(card);
      expect(cardTexts.slice(0, 2)).toEqual([
        i18n.t('translations:offer_alert_new'),
        '€6.50',
      ]);
      // Every line the alert words for this offer is in the card.
      const lines: string[] = (offerAlertLineList as jest.Mock).mock.results.at(
        -1,
      )!.value;
      expect(lines.length).toBeGreaterThan(0);
      for (const line of lines) {
        expect(cardTexts).toContain(line);
      }
      // Outside the card: the time left, which never scrolls away, and the three buttons' words.
      const outside = textsOf(tree.root).filter(
        text => !cardTexts.includes(text),
      );
      expect(outside).toEqual([
        expect.stringMatching(/^Λήγει σε \d+ δευτ\.$/),
        i18n.t('translations:accept'),
        i18n.t('translations:decline'),
        i18n.t('translations:offer_alert_open_app'),
      ]);
      expect(cardTexts).toHaveLength(2 + lines.length);

      const accept = pressableWith(tree.root, i18n.t('translations:accept'));
      const decline = pressableWith(tree.root, i18n.t('translations:decline'));
      const openApp = pressableWith(
        tree.root,
        i18n.t('translations:offer_alert_open_app'),
      );
      expect(isInside(accept, card)).toBe(false);
      expect(isInside(decline, card)).toBe(false);
      expect(isInside(openApp, card)).toBe(false);

      act(() => tree.unmount());
    });

    it('lets the card give way to the answers: the card takes what is left, Accept and Decline keep their height', async () => {
      const tree = await renderAlert();
      const card = tree.root.findByType(ScrollView);
      const cardStyle = StyleSheet.flatten(card.props.style);
      // It takes the room the answers leave, so it is the one that gives way.
      expect(cardStyle.flex).toBe(1);

      for (const label of [
        i18n.t('translations:accept'),
        i18n.t('translations:decline'),
      ]) {
        const style = StyleSheet.flatten(
          pressableWith(tree.root, label).props.style,
        );
        expect(style.minHeight).toBe(64);
        // React Native's default flexShrink is 0: a button that may shrink could be squeezed away.
        expect(style.flexShrink ?? 0).toBe(0);
        expect(style.flex).toBeUndefined();
      }

      act(() => tree.unmount());
    });

    it('keeps the scroll bar drawn on the facts, so a cut card does not look complete (review finding 1)', async () => {
      const tree = await renderAlert();
      const card = tree.root.findByType(ScrollView);
      expect(card.props.persistentScrollbar).toBe(true);
      act(() => tree.unmount());
    });

    it('keeps the answers clear of the bottom system bar: the offer screen pads every edge', async () => {
      const tree = await renderAlert();
      // The edges the screen asks for itself: ScreenSafeArea's default leaves the bottom out on
      // Android (and Jest runs as iOS, where the default has it), so only an explicit list counts.
      const safeAreas = tree.root.findAllByType(ScreenSafeArea);
      expect(safeAreas).toHaveLength(1);
      const edges: string[] = safeAreas[0].props.edges;
      expect(edges).toEqual(
        expect.arrayContaining(['top', 'right', 'bottom', 'left']),
      );
      act(() => tree.unmount());
    });
  });
});
