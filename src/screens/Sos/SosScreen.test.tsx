import React from 'react';
import { Linking, ScrollView } from 'react-native';
// @ts-expect-error React Native ships no types for this file.
import * as dimensions from 'react-native/Libraries/Utilities/useWindowDimensions';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import '@app/localization/i18n';
import { Button, ButtonType } from '@app/components/Button/Button';
import {
  DIALOG_GUARD_MS,
  DialogHost,
} from '@app/components/DialogHost/DialogHost';
import { clearDialogs } from '@app/services/dialog';
import { setLatestFix } from '@app/services/latestFix';
import { setLocationOff } from '@app/services/locationOff';
import {
  getSosClosedByCoop,
  setSosClosedByCoop,
} from '@app/services/sosClosed';
import { dialEmergency } from '@app/services/sosDialer';
import * as sosSenderModule from '@app/services/sosSender';
import {
  addSosPoint,
  clearSos,
  endSos,
  loadSosRecord,
  markSosStarted,
  resetSosStoreForTests,
  startSos,
} from '@app/services/sosStore';
import * as locationSettings from '@app/utilities/locationSettings';
import { FRESH_FIX_MS, SosScreen } from './SosScreen';

const mockGoBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockNav = { goBack: mockGoBack, canGoBack: mockCanGoBack };

jest.mock('@react-navigation/native', () => {
  const actual = jest.requireActual('@react-navigation/native');
  return { ...actual, useNavigation: () => mockNav };
});

let mockLocationPermission = true;
const mockRequestLocation = jest.fn();
jest.mock('@app/hooks/useLocationPermission', () => ({
  useLocationPermission: () => ({
    locationPermission: mockLocationPermission,
    requestLocationPermission: mockRequestLocation,
  }),
}));

jest.mock('@app/hooks/useUser', () => () => ({
  user: { id: 'rider-1', name: 'Rider One' },
}));

// Specs 0022 (AC-3, AC-6) and 0093 (AC-1 to AC-6).
describe('SosScreen (spec 0093)', () => {
  let openURL: jest.SpyInstance;
  let outcome: jest.SpyInstance;
  let windowSpy: jest.SpyInstance;
  let openSettings: jest.SpyInstance;

  const letters = (fontScale: number) =>
    windowSpy.mockReturnValue({
      width: 360,
      height: 640,
      scale: 2,
      fontScale,
    });
  const tick = (ms = DIALOG_GUARD_MS) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
    });
  const hold = () => startSos('rider-1', { clientId: 'c1', heldAt: 1000 });
  const alerted = async () => {
    await hold();
    await markSosStarted('rider-1', 'c1', 'inc-1');
  };
  const fix = () =>
    setLatestFix({
      latitude: 39.36,
      longitude: 22.94,
      accuracyMetres: 5,
      at: Date.now(),
    });
  const point = () =>
    addSosPoint('rider-1', {
      latitude: 39.36,
      longitude: 22.94,
      takenAt: 1500,
    });
  const draw = () =>
    render(
      <>
        <SosScreen />
        <DialogHost />
      </>,
    );
  const state = (name: string) => screen.queryByTestId(`sos-state-${name}`);
  // The screen's own buttons, top to bottom.
  const titles = () =>
    screen.UNSAFE_getAllByType(Button).map(b => b.props.title);
  const inPage = () =>
    within(screen.UNSAFE_getAllByType(ScrollView)[0])
      .UNSAFE_queryAllByType(Button)
      .map(b => b.props.title);

  beforeEach(async () => {
    jest.useFakeTimers();
    resetSosStoreForTests();
    sosSenderModule.resetSosSenderForTests();
    await AsyncStorage.clear();
    jest.clearAllMocks();
    clearDialogs();
    setSosClosedByCoop(false);
    setLocationOff(false);
    setLatestFix(null);
    mockLocationPermission = true;
    mockCanGoBack.mockReturnValue(true);
    openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    openSettings = jest
      .spyOn(locationSettings, 'openLocationSettings')
      .mockImplementation(() => {});
    outcome = jest
      .spyOn(sosSenderModule, 'getLastSosOutcome')
      .mockReturnValue('idle');
    windowSpy = jest.spyOn(dimensions, 'default');
    letters(1);
    // Forgets a dialer failure left by an earlier test.
    dialEmergency();
    openURL.mockClear();
  });

  afterEach(async () => {
    cleanup();
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    clearDialogs();
    setSosClosedByCoop(false);
    setLocationOff(false);
    setLatestFix(null);
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  describe('header (AC-1)', () => {
    it('has "SOS" and Back, and Back leaves the screen with the SOS still active', async () => {
      await hold();
      draw();

      expect(screen.getByText('SOS')).toBeTruthy();
      fireEvent.press(screen.getByTestId('screen-back'));

      expect(mockGoBack).toHaveBeenCalledTimes(1);
      expect((await loadSosRecord('rider-1'))?.end).toBeUndefined();
    });
  });

  describe('what is happening (AC-1)', () => {
    it('alerting, then alerted and finding, then shared once the phone has found its position', async () => {
      await hold();
      draw();
      expect(state('alerting')).toBeTruthy();

      await act(async () => {
        await markSosStarted('rider-1', 'c1', 'inc-1');
      });
      expect(state('alertedFinding')).toBeTruthy();
      expect(screen.queryByText(/is shared/)).toBeNull();

      act(() => fix());
      expect(state('alerted')).toBeTruthy();
      expect(
        screen.getByText('Your position is shared with the co-op.'),
      ).toBeTruthy();
    });

    it('no signal before the start arrived: the yellow 112 box, with no position kept and with one', async () => {
      outcome.mockReturnValue('noSignal');
      await hold();
      draw();

      expect(state('noSignal')).toBeTruthy();
      expect(
        screen.getByText('The alert is sent when signal returns.'),
      ).toBeTruthy();
      expect(screen.getByText('112 works without internet too')).toBeTruthy();

      await act(async () => {
        await point();
      });
      expect(
        screen.getByText('Your position is saved and will be sent.'),
      ).toBeTruthy();
    });

    it.each(['noSignal', 'retry'] as const)(
      'alerted with positions waiting and the last send "%s": saved, not shared, no 112 box',
      async last => {
        outcome.mockReturnValue(last);
        await alerted();
        await point();
        fix();
        draw();

        expect(state('alertedWaiting')).toBeTruthy();
        expect(screen.queryByText(/is shared/)).toBeNull();
        expect(screen.queryByText('112 works without internet too')).toBeNull();
      },
    );
  });

  describe('the position must be fresh (AC-1, state 6)', () => {
    const FINDING = 'Finding your position…';
    const pass = (ms: number) =>
      act(async () => {
        jest.advanceTimersByTime(ms);
      });

    it('turns to "Finding your position" when the last one grows old, with nothing else redrawing', async () => {
      expect(FRESH_FIX_MS).toBe(60_000);
      await alerted();
      act(() => fix());
      draw();
      expect(state('alerted')).toBeTruthy();

      await pass(59_000);
      expect(state('alerted')).toBeTruthy();

      await pass(6_000);
      expect(state('alertedFinding')).toBeTruthy();
      expect(screen.getByText(FINDING)).toBeTruthy();
      expect(screen.queryByText(/is shared/)).toBeNull();

      // The next position read brings it back.
      await act(async () => fix());
      expect(state('alerted')).toBeTruthy();
    });

    it('a position already old when the screen opens is not "shared"', async () => {
      await alerted();
      act(() => fix());
      await pass(FRESH_FIX_MS + 1);
      draw();

      expect(state('alertedFinding')).toBeTruthy();
    });
  });

  describe('no location (AC-2)', () => {
    const NO_LOCATION =
      'Without precise location the co-op cannot see where you are.';
    const turnOn = () => screen.queryByText('Turn on location');

    it('without the precise permission: says so once, never "shared", and asks for the permission or the settings', async () => {
      mockLocationPermission = false;
      await alerted();
      fix();
      draw();

      expect(state('alertedNoLocation')).toBeTruthy();
      expect(screen.getAllByText(NO_LOCATION)).toHaveLength(1);
      expect(screen.queryByText(/is shared/)).toBeNull();

      fireEvent.press(turnOn()!);
      expect(mockRequestLocation).toHaveBeenCalledWith({
        openSettingsIfBlocked: true,
      });
      expect(openSettings).not.toHaveBeenCalled();
    });

    it('with the phone\'s location switch off: never "shared", and the button opens the phone\'s location page', async () => {
      await alerted();
      fix();
      setLocationOff(true);
      draw();

      expect(state('alertedNoLocation')).toBeTruthy();
      expect(screen.queryByText(/is shared/)).toBeNull();

      fireEvent.press(turnOn()!);
      expect(openSettings).toHaveBeenCalledTimes(1);
      expect(mockRequestLocation).not.toHaveBeenCalled();
    });

    it.each(['idle', 'noSignal'] as const)(
      'before the start arrived (%s) the line and the button stand under that state',
      async last => {
        outcome.mockReturnValue(last);
        mockLocationPermission = false;
        await hold();
        draw();

        expect(state(last === 'idle' ? 'alerting' : 'noSignal')).toBeTruthy();
        expect(screen.getByText(NO_LOCATION)).toBeTruthy();
        expect(turnOn()).toBeTruthy();
      },
    );

    it('with location on there is no button', async () => {
      await alerted();
      draw();

      expect(turnOn()).toBeNull();
      expect(screen.queryByText(NO_LOCATION)).toBeNull();
    });
  });

  describe('buttons (AC-3)', () => {
    it("are Call 112 (red), I'm safe, False alarm (outline), in that order, at the bottom", async () => {
      await alerted();
      draw();

      expect(titles()).toEqual(['Call 112', "I'm safe", 'False alarm']);
      const types = screen.UNSAFE_getAllByType(Button).map(b => b.props.type);
      expect(types).toEqual([
        ButtonType.red,
        ButtonType.white,
        ButtonType.white,
      ]);
      expect(inPage()).toEqual([]);
    });

    it('with large letters only Call 112 is pinned and the others end the page', async () => {
      letters(2);
      await alerted();
      draw();

      expect(titles()).toEqual(["I'm safe", 'False alarm', 'Call 112']);
      expect(inPage()).toEqual(["I'm safe", 'False alarm']);
    });

    it('Call 112 opens the dialer, and a screen reader hears that it must tap call', async () => {
      await alerted();
      draw();

      fireEvent.press(
        screen.getByLabelText(
          'Call 112. Opens the dialer with 112 typed. Tap call.',
        ),
      );
      expect(openURL).toHaveBeenCalledWith('tel:112');
      // Heard only, not drawn (spec, options considered).
      expect(screen.queryByText(/Tap call/)).toBeNull();
    });
  });

  describe('ending asks first (AC-4)', () => {
    it.each([
      ["I'm safe", "You're safe?", 'safe'],
      ['False alarm', 'False alarm?', 'falseAlarm'],
    ])(
      "%s asks in the app's dialog; Cancel changes nothing; Yes ends it and leaves",
      async (button, question, kind) => {
        await alerted();
        draw();

        fireEvent.press(screen.getByText(button));
        const dialog = () => within(screen.getByTestId('dialog'));
        expect(dialog().getByRole('header').props.children).toContain(question);
        expect(
          dialog().getByText('Your position stops being shared.'),
        ).toBeTruthy();

        await tick();
        fireEvent.press(dialog().getByText('Cancel'));
        await tick();
        expect(screen.queryByTestId('dialog')).toBeNull();
        expect((await loadSosRecord('rider-1'))?.end).toBeUndefined();
        expect(mockGoBack).not.toHaveBeenCalled();

        fireEvent.press(screen.getByText(button));
        await tick();
        await act(async () => {
          fireEvent.press(dialog().getByText('Yes, end SOS'));
        });
        await tick();
        expect((await loadSosRecord('rider-1'))?.end?.kind).toBe(kind);
        expect(mockGoBack).toHaveBeenCalledTimes(1);
      },
    );
  });

  describe('the dialer did not open (AC-5)', () => {
    it('the failure of the first try, before the screen was drawn, is on it; the state stays; it goes at the next try', async () => {
      openURL.mockRejectedValueOnce(new Error('no dialer'));
      await act(async () => {
        dialEmergency();
      });
      await alerted();
      fix();
      draw();

      expect(screen.getByTestId('sos-dialer-failed')).toBeTruthy();
      expect(screen.getByText('The dialer did not open')).toBeTruthy();
      expect(screen.getByText('Call 112 from your phone.')).toBeTruthy();
      expect(state('alerted')).toBeTruthy();
      expect(screen.queryByTestId('dialog')).toBeNull();

      await act(async () => {
        fireEvent.press(screen.getByText('Call 112'));
      });
      expect(screen.queryByTestId('sos-dialer-failed')).toBeNull();
    });
  });

  describe('closed by the co-op (AC-6)', () => {
    const closeByCoop = () =>
      act(async () => {
        setSosClosedByCoop(true);
        await clearSos('rider-1', 'c1');
      });

    it('stays on the screen, says so with OK and Call 112, and forgets it when left', async () => {
      mockLocationPermission = false;
      await alerted();
      const view = draw();

      await closeByCoop();

      expect(mockGoBack).not.toHaveBeenCalled();
      expect(state('closedByCoop')).toBeTruthy();
      expect(
        screen.getByText('Your position is no longer shared.'),
      ).toBeTruthy();
      expect(titles()).toEqual(['Call 112', 'OK']);
      expect(screen.queryByText('Turn on location')).toBeNull();
      expect(screen.queryByTestId('dialog')).toBeNull();
      expect(getSosClosedByCoop()).toBe(true);

      fireEvent.press(screen.getByText('OK'));
      expect(mockGoBack).toHaveBeenCalledTimes(1);

      view.unmount();
      expect(getSosClosedByCoop()).toBe(false);
    });

    it('left before the news was drawn there: the mark stays, for the dialog to say', async () => {
      await alerted();
      const view = draw();
      // The sender has marked it; the SOS has not yet gone from the store.
      act(() => setSosClosedByCoop(true));
      expect(state('closedByCoop')).toBeNull();

      view.unmount();

      expect(getSosClosedByCoop()).toBe(true);
    });

    it('with large letters Call 112 stays pinned and OK ends the page', async () => {
      letters(2);
      await alerted();
      draw();
      await closeByCoop();

      expect(titles()).toEqual(['OK', 'Call 112']);
      expect(inPage()).toEqual(['OK']);
    });

    it('an SOS held after one the co-op closed is shown as its own, never as closed', async () => {
      await alerted();
      draw();
      // The mark is left over while a new SOS is shared.
      act(() => setSosClosedByCoop(true));

      expect(state('closedByCoop')).toBeNull();
      expect(state('alertedFinding')).toBeTruthy();
    });
  });

  describe('closing by itself', () => {
    it('does not leave on the first draw, before the storage was read', () => {
      draw();
      expect(mockGoBack).not.toHaveBeenCalled();
    });

    it("the rider's own end closes the screen once", async () => {
      await alerted();
      draw();
      expect(mockGoBack).not.toHaveBeenCalled();

      await act(async () => {
        await endSos('rider-1', { kind: 'safe', tappedAt: 2000 });
      });
      expect(mockGoBack).toHaveBeenCalledTimes(1);
    });
  });

  it('a new position still updates the fresh position line with Home hidden and the app in the background (row 435)', async () => {
    const { AppState } = require('react-native');
    const prevState = AppState.currentState;
    AppState.currentState = 'background';
    try {
      await alerted();
      // Home is not mounted (hidden), and AppState is background.
      draw();
      expect(state('alertedFinding')).toBeTruthy();

      act(() => {
        fix();
      });

      expect(state('alerted')).toBeTruthy();
      expect(state('alertedFinding')).toBeNull();
    } finally {
      AppState.currentState = prevState;
    }
  });
});
