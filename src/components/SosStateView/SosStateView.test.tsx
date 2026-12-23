import React from 'react';
import { AccessibilityInfo, ActivityIndicator, Platform } from 'react-native';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import { CheckCircleIcon } from 'phosphor-react-native/src/icons/CheckCircle';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { GpsSlashIcon } from 'phosphor-react-native/src/icons/GpsSlash';
import { ShieldCheckIcon } from 'phosphor-react-native/src/icons/ShieldCheck';
import { Icon } from '@app/components/Icon/Icon';
import i18n from '@app/localization/i18n';
import { SosState } from '@app/utilities/sosState';
import { SosStateView } from './SosStateView';

// Spec 0093 (AC-1): a large sign, one title, one line, in the spec's words.
describe('SosStateView (spec 0093, AC-1)', () => {
  const originalOS = Platform.OS;
  afterEach(async () => {
    cleanup();
    Platform.OS = originalOS;
    jest.restoreAllMocks();
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it.each<[SosState, boolean, unknown, string, string]>([
    [
      'closedByCoop',
      false,
      ShieldCheckIcon,
      'The co-op closed your SOS',
      'Your position is no longer shared.',
    ],
    [
      'noSignal',
      true,
      CloudSlashIcon,
      'No signal',
      'Your position is saved and will be sent.',
    ],
    [
      'noSignal',
      false,
      CloudSlashIcon,
      'No signal',
      'The alert is sent when signal returns.',
    ],
    ['alerting', false, null, 'Alerting the co-op…', 'Do not close the app.'],
    [
      'alertedNoLocation',
      false,
      GpsSlashIcon,
      'The co-op has been alerted',
      'Without precise location the co-op cannot see where you are.',
    ],
    [
      'alertedWaiting',
      true,
      CheckCircleIcon,
      'The co-op has been alerted',
      'Your position is saved and will be sent.',
    ],
    [
      'alertedFinding',
      false,
      CheckCircleIcon,
      'The co-op has been alerted',
      'Finding your position…',
    ],
    [
      'alerted',
      false,
      CheckCircleIcon,
      'The co-op has been alerted',
      'Your position is shared with the co-op.',
    ],
  ])('%s (points waiting: %s)', (state, pointsWaiting, sign, title, line) => {
    render(<SosStateView state={state} pointsWaiting={pointsWaiting} />);

    expect(screen.getByTestId(`sos-state-${state}`)).toBeTruthy();
    expect(screen.getByRole('header').props.children).toContain(title);
    expect(screen.getByText(line)).toBeTruthy();
    if (sign) {
      expect(screen.UNSAFE_getByType(Icon).props.icon).toBe(sign);
      expect(screen.UNSAFE_queryByType(ActivityIndicator)).toBeNull();
    } else {
      // Something is on its way: a spinner, no sign.
      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
      expect(screen.UNSAFE_queryByType(Icon)).toBeNull();
    }
    // Said again when it changes, on Android.
    expect(
      screen.getByTestId(`sos-state-${state}`).props.accessibilityLiveRegion,
    ).toBe('polite');
  });

  it('only the state "alerted" says the position is shared', () => {
    const states: SosState[] = [
      'closedByCoop',
      'noSignal',
      'alerting',
      'alertedNoLocation',
      'alertedWaiting',
      'alertedFinding',
    ];
    for (const state of states) {
      render(<SosStateView state={state} pointsWaiting />);
      expect(screen.queryByText(/is shared/)).toBeNull();
      cleanup();
    }
  });

  it('an iPhone is told the words', () => {
    Platform.OS = 'ios';
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});

    render(<SosStateView state="alerting" pointsWaiting={false} />);

    expect(announce).toHaveBeenCalledWith(
      'Alerting the co-op…. Do not close the app.',
    );
  });
});
