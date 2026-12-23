import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Linking, Platform, StyleSheet } from 'react-native';
import notifee from '@notifee/react-native';
import i18n from 'i18next';
import { color, typeScale } from '@app/styles/theme';
import { OfferSound } from './OfferSound';
import * as phone from '@app/services/offerPush/phone';
import * as offerAlert from '@app/services/offerPush/offerAlert';

describe('OfferSound screen (row 84, decision 84.3)', () => {
  const originalPlatform = Platform.OS;
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
  });

  afterEach(async () => {
    cleanup();
    (Platform as any).OS = originalPlatform;
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  it('renders title, explanation, and action buttons on Android', () => {
    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    expect(screen.getByText(i18n.t('translations:offer_sound'))).toBeTruthy();
    // Spec 0089 (AC-12): one line, naming both alerts that ring.
    expect(
      screen.getByText(
        i18n.t('translations:offer_sound_change_explained', {
          offers: i18n.t('translations:offer_alert_channel'),
          waiting: i18n.t('translations:offer_alert_channel_insistent'),
        }),
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:offer_sound_play')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:offer_sound_volume')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:offer_sound_change')),
    ).toBeTruthy();
  });

  it('navigates back when back button pressed', () => {
    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('plays offer sound when phone is not silenced', async () => {
    jest.spyOn(phone, 'getRingerState').mockResolvedValueOnce({
      ringerMode: 'normal',
      doNotDisturb: false,
    });
    const playSpy = jest
      .spyOn(phone, 'playOfferSound')
      .mockResolvedValueOnce('played');

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:offer_sound_play')));

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.queryByText(i18n.t('translations:offer_sound_silenced')),
    ).toBeNull();
    expect(screen.queryByText(/offer_sound_none/)).toBeNull();
  });

  it('shows silenced message and does not play when phone is on silent, vibrate, or DND', async () => {
    jest.spyOn(phone, 'getRingerState').mockResolvedValueOnce({
      ringerMode: 'silent',
      doNotDisturb: false,
    });
    const playSpy = jest.spyOn(phone, 'playOfferSound');

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:offer_sound_play')));

    await waitFor(() => {
      expect(
        screen.getByText(i18n.t('translations:offer_sound_silenced')),
      ).toBeTruthy();
    });
    expect(playSpy).not.toHaveBeenCalled();
  });

  it('shows no sound message when playOfferSound returns no_sound', async () => {
    jest.spyOn(phone, 'getRingerState').mockResolvedValueOnce({
      ringerMode: 'normal',
      doNotDisturb: false,
    });
    jest.spyOn(phone, 'playOfferSound').mockResolvedValueOnce('no_sound');

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:offer_sound_play')));

    await waitFor(() => {
      expect(
        screen.getByText(
          i18n.t('translations:offer_sound_none', {
            offers: i18n.t('translations:offer_alert_channel'),
          }),
        ),
      ).toBeTruthy();
    });
  });

  it('opens sound settings when volume button pressed on Android', () => {
    const soundSpy = jest
      .spyOn(phone, 'openSoundSettings')
      .mockImplementation();

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(
      screen.getByText(i18n.t('translations:offer_sound_volume')),
    );

    expect(soundSpy).toHaveBeenCalledTimes(1);
  });

  it('opens Linking settings when volume button pressed on iOS', () => {
    (Platform as any).OS = 'ios';
    const linkingSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValueOnce();

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(
      screen.getByText(i18n.t('translations:offer_sound_volume')),
    );

    expect(linkingSpy).toHaveBeenCalledTimes(1);
  });

  it('ensures offer channels and opens notification settings when change sound pressed', async () => {
    const ensureSpy = jest
      .spyOn(offerAlert, 'ensureOfferChannels')
      .mockResolvedValueOnce();

    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(
      screen.getByText(i18n.t('translations:offer_sound_change')),
    );

    await waitFor(() => {
      expect(ensureSpy).toHaveBeenCalledTimes(1);
      expect(notifee.openNotificationSettings).toHaveBeenCalledTimes(1);
    });
  });

  // Row 237 (item 2, Offer sound title ruling), spec 0089 (AC-1): h3 title size, Greek title «Ήχος προτάσεων»
  // with leading U+200A, English title unchanged with no hair space.
  it('uses h3 size on the title, shows «Ήχος προτάσεων» with U+200A in Greek, and keeps English unchanged (row 237)', async () => {
    const enView = render(
      <OfferSound navigation={mockNavigation} route={{} as any} />,
    );
    const enTitle = enView.getByText('Offer sound and volume', {
      normalizer: s => s,
    });
    expect(StyleSheet.flatten(enTitle.props.style).fontSize).toBe(
      typeScale.h3.fontSize,
    );
    expect(enTitle.props.children).toBe('Offer sound and volume');
    expect(enTitle.props.children.charCodeAt(0)).not.toBe(0x200a);
    enView.unmount();

    await act(async () => {
      await i18n.changeLanguage('el');
    });
    const elView = render(
      <OfferSound navigation={mockNavigation} route={{} as any} />,
    );
    const elTitle = elView.getByText('\u200AΉχος προτάσεων', {
      normalizer: s => s,
    });
    expect(elTitle.props.children).toBe('\u200AΉχος προτάσεων');
    expect(elTitle.props.children.charCodeAt(0)).toBe(0x200a);
    expect(elView.queryByText(/Ήχος και ένταση προτάσεων/)).toBeNull();
  });

  it('on iPhone there is only Volume (AC-12)', () => {
    (Platform as any).OS = 'ios';
    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.getByLabelText('Back')).toBeTruthy();
    expect(screen.getByText('Change the volume')).toBeTruthy();
    expect(screen.queryByText('Play the offer ring')).toBeNull();
    expect(screen.queryByText('Change the offer sound')).toBeNull();
    expect(screen.queryByText(/Two alerts ring/)).toBeNull();
  });

  it('on silent the message is yellow, above the buttons (AC-12)', async () => {
    jest.spyOn(phone, 'getRingerState').mockResolvedValueOnce({
      ringerMode: 'silent',
      doNotDisturb: false,
    });
    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText('Play the offer ring'));

    const box = await screen.findByTestId('offer-sound-silenced');
    expect(StyleSheet.flatten(box.props.style).backgroundColor).toBe(
      color['warning-soft'],
    );
    expect(box.props.accessibilityLiveRegion).toBe('polite');
  });

  it('with no sound chosen the message is red (AC-12)', async () => {
    jest.spyOn(phone, 'getRingerState').mockResolvedValueOnce({
      ringerMode: 'normal',
      doNotDisturb: false,
    });
    jest.spyOn(phone, 'playOfferSound').mockResolvedValueOnce('no_sound');
    render(<OfferSound navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText('Play the offer ring'));

    const box = await screen.findByTestId('offer-sound-none');
    expect(StyleSheet.flatten(box.props.style).backgroundColor).toBe(
      color['destructive-soft'],
    );
    expect(
      StyleSheet.flatten(screen.getByText('Offers will not ring').props.style)
        .color,
    ).toBe(color.destructive);
  });
});
