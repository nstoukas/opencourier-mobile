import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import i18n from 'i18next';
import { typeScale } from '@app/styles/theme';
import { RingCheck } from './RingCheck';
import * as useRingCheckModule from '@app/hooks/useRingCheck';
import * as ringCheckService from '@app/services/ringCheck';
import * as makerSettings from '@app/services/makerSettings';

describe('RingCheck screen (row 84, decision 84.4, 84.5)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders checking summary when items is null', () => {
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: null,
      recheck: jest.fn(),
    });

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    expect(
      screen.getByText(i18n.t('translations:ring_check_checking')),
    ).toBeTruthy();
  });

  it('renders all good summary when all checks are healthy', () => {
    const mockItems: ringCheckService.RingCheckItem[] = [
      { id: 'notifications', problem: null },
      { id: 'offer_alerts', problem: null },
      { id: 'full_screen', problem: null },
      { id: 'sound', problem: null },
      { id: 'battery', problem: null },
    ];
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: mockItems,
      recheck: jest.fn(),
    });

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    expect(
      screen.getByText(i18n.t('translations:ring_check_all_good')),
    ).toBeTruthy();

    // Check OK text is displayed
    const okLabels = screen.getAllByText(i18n.t('translations:ring_check_ok'));
    expect(okLabels.length).toBe(5);
  });

  it('renders needs fixing summary and displays problem text with Open Settings button', () => {
    const mockItems: ringCheckService.RingCheckItem[] = [
      { id: 'notifications', problem: 'notifications_off' },
      { id: 'sound', problem: 'phone_silent' },
    ];
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: mockItems,
      recheck: jest.fn(),
    });
    const openFixSpy = jest
      .spyOn(ringCheckService, 'openFixFor')
      .mockResolvedValue();

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    expect(
      screen.getByText(i18n.t('translations:ring_check_needs_fixing')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:ring_problem_notifications_off')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:ring_problem_phone_silent')),
    ).toBeTruthy();

    const openSettingsButtons = screen.getAllByText(
      i18n.t('translations:open_settings'),
    );
    expect(openSettingsButtons.length).toBe(2);

    // Pressing first button opens fix for notifications_off
    fireEvent.press(openSettingsButtons[0]);
    expect(openFixSpy).toHaveBeenCalledWith('notifications_off');

    // Pressing second button opens fix for phone_silent
    fireEvent.press(openSettingsButtons[1]);
    expect(openFixSpy).toHaveBeenCalledWith('phone_silent');
  });

  it('presses every problem button across all check categories and asserts each opens its own setting', () => {
    const allProblemItems: ringCheckService.RingCheckItem[] = [
      { id: 'notifications', problem: 'notifications_off' },
      { id: 'offer_alerts', problem: 'offer_alerts_off' },
      { id: 'full_screen', problem: 'full_screen_off' },
      { id: 'sound', problem: 'phone_silent' },
      { id: 'battery', problem: 'battery_optimised' },
    ];
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: allProblemItems,
      recheck: jest.fn(),
    });
    const openFixSpy = jest
      .spyOn(ringCheckService, 'openFixFor')
      .mockResolvedValue();

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    const openSettingsButtons = screen.getAllByText(
      i18n.t('translations:open_settings'),
    );
    expect(openSettingsButtons.length).toBe(5);

    // Press each problem's button and assert each opens its own setting
    allProblemItems.forEach((item, index) => {
      fireEvent.press(openSettingsButtons[index]);
      expect(openFixSpy).toHaveBeenNthCalledWith(index + 1, item.problem);
    });
  });

  it('tapping check again calls recheck', () => {
    const recheckMock = jest.fn();
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: [],
      recheck: recheckMock,
    });

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByText(i18n.t('translations:ring_check_again')));
    expect(recheckMock).toHaveBeenCalledTimes(1);
  });

  it('tapping back button goes back', () => {
    jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
      items: [],
      recheck: jest.fn(),
    });

    render(<RingCheck navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  // Row 237 (item 2), spec 0089 (AC-1): h3 title size, and Greek «Ήχος» gets U+200A.
  describe('title size and leading accent room (row 237, items 2 and 7)', () => {
    afterEach(async () => {
      cleanup();
      if (i18n.language !== 'en') {
        await act(async () => {
          await i18n.changeLanguage('en');
        });
      }
    });

    it('uses h3 size on the screen title and adds no hair space in English', () => {
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: [{ id: 'sound', problem: null }],
        recheck: jest.fn(),
      });

      render(<RingCheck navigation={mockNavigation} route={{} as any} />);

      const title = screen.getByText(i18n.t('translations:ring_check_short'));
      expect(StyleSheet.flatten(title.props.style).fontSize).toBe(
        typeScale.h3.fontSize,
      );
      const soundLabel = screen.getByText('Sound', { normalizer: s => s });
      expect(soundLabel.props.children.charCodeAt(0)).not.toBe(0x200a);
    });

    it('in Greek, prepends U+200A to the «Ήχος» row name and the «Έλεγχος…» line', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: [{ id: 'sound', problem: null }],
        recheck: jest.fn(),
      });
      const loadedView = render(
        <RingCheck navigation={mockNavigation} route={{} as any} />,
      );
      const soundCardTitle = loadedView.getByText('\u200AΉχος', {
        normalizer: s => s,
      });
      expect(soundCardTitle.props.children.charCodeAt(0)).toBe(0x200a);
      loadedView.unmount();

      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: null,
        recheck: jest.fn(),
      });
      const checkingView = render(
        <RingCheck navigation={mockNavigation} route={{} as any} />,
      );
      const summary = checkingView.getByText(
        `\u200A${i18n.t('translations:ring_check_checking')}`,
        { normalizer: s => s },
      );
      expect(summary.props.children.charCodeAt(0)).toBe(0x200a);
    });
  });

  describe('maker battery settings row (Row 437)', () => {
    const allFineItems: ringCheckService.RingCheckItem[] = [
      { id: 'notifications', problem: null },
      { id: 'offer_alerts', problem: null },
      { id: 'full_screen', problem: null },
      { id: 'sound', problem: null },
      { id: 'battery', problem: null },
    ];

    const setAndroidMaker = (manufacturer: string) => {
      jest.replaceProperty(Platform, 'OS', 'android');
      jest.spyOn(Platform, 'constants', 'get').mockReturnValue({
        Manufacturer: manufacturer,
      } as typeof Platform.constants);
    };

    it('on Xiaomi with all five fine, shows ring_check_all_we_can, the maker row and its button, and five OK', () => {
      setAndroidMaker('Xiaomi');
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: allFineItems,
        recheck: jest.fn(),
      });
      const openMakerSpy = jest
        .spyOn(makerSettings, 'openMakerPage')
        .mockImplementation(() => {});

      render(<RingCheck navigation={mockNavigation} route={{} as any} />);

      expect(
        screen.getByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_good')),
      ).toBeNull();
      expect(screen.getByTestId('ring-check-maker')).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:ring_check_maker')),
      ).toBeTruthy();
      expect(
        screen.getByText(i18n.t('translations:ring_check_maker_line')),
      ).toBeTruthy();
      expect(
        screen.getAllByText(i18n.t('translations:ring_check_ok')).length,
      ).toBe(5);

      const button = screen.getByText(i18n.t('translations:open_settings'));
      fireEvent.press(button);
      expect(openMakerSpy).toHaveBeenCalledTimes(1);
    });

    it('on a Google phone with all fine, shows ring_check_all_good, no maker row and no Open settings button', () => {
      setAndroidMaker('Google');
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: allFineItems,
        recheck: jest.fn(),
      });

      render(<RingCheck navigation={mockNavigation} route={{} as any} />);

      expect(
        screen.getByText(i18n.t('translations:ring_check_all_good')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeNull();
      expect(screen.queryByTestId('ring-check-maker')).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:open_settings')),
      ).toBeNull();
      expect(
        screen.getAllByText(i18n.t('translations:ring_check_ok')).length,
      ).toBe(5);
    });

    it('on Xiaomi with a problem, shows ring_check_needs_fixing and still shows the maker row', () => {
      setAndroidMaker('Xiaomi');
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: [
          { id: 'notifications', problem: 'notifications_off' },
          { id: 'offer_alerts', problem: null },
          { id: 'full_screen', problem: null },
          { id: 'sound', problem: null },
          { id: 'battery', problem: null },
        ],
        recheck: jest.fn(),
      });

      render(<RingCheck navigation={mockNavigation} route={{} as any} />);

      expect(
        screen.getByText(i18n.t('translations:ring_check_needs_fixing')),
      ).toBeTruthy();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_good')),
      ).toBeNull();
      expect(screen.getByTestId('ring-check-maker')).toBeTruthy();
      expect(
        screen.getAllByText(i18n.t('translations:open_settings')).length,
      ).toBe(2);
    });

    it('on Xiaomi while items is null, shows only Checking and no maker row', () => {
      setAndroidMaker('Xiaomi');
      jest.spyOn(useRingCheckModule, 'useRingCheck').mockReturnValue({
        items: null,
        recheck: jest.fn(),
      });

      render(<RingCheck navigation={mockNavigation} route={{} as any} />);

      expect(
        screen.getByText(i18n.t('translations:ring_check_checking')),
      ).toBeTruthy();
      expect(screen.queryByTestId('ring-check-maker')).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:open_settings')),
      ).toBeNull();
      expect(
        screen.queryByText(i18n.t('translations:ring_check_all_we_can')),
      ).toBeNull();
    });
  });
});
