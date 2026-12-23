import React from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import i18n from 'i18next';
import { LanguageScreen } from './Language';
import * as appLanguage from '@app/localization/appLanguage';
import * as languageApi from '@app/localization/languageApi';
import { useEarningsDelivery, useEarningsMonth } from '@app/hooks/useEarnings';
import { client } from '@app/services/Client';
import { queryClient } from '@app/services/queryClient';
import { services } from '@app/services/service';
import { QueryKeys } from '@app/utilities/queryKeys';

describe('LanguageScreen (spec 0054 AC-1, decisions 47.34, 47.35, row 84)', () => {
  const mockNavigation: any = {
    goBack: jest.fn(),
    navigate: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('en');
  });

  it('renders title, back button, explanation, and available languages', () => {
    render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);

    expect(screen.getByText(i18n.t('translations:language'))).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:language_explained')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:language_name_el')),
    ).toBeTruthy();
    expect(
      screen.getByText(i18n.t('translations:language_name_en')),
    ).toBeTruthy();
  });

  it('navigates back when back button pressed', () => {
    render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);

    fireEvent.press(screen.getByTestId('screen-back'));
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
  });

  it('switching language calls chooseLanguage and putCourierLanguage', async () => {
    const chooseSpy = jest
      .spyOn(appLanguage, 'chooseLanguage')
      .mockResolvedValueOnce();
    const putSpy = jest
      .spyOn(languageApi, 'putCourierLanguage')
      .mockResolvedValueOnce();

    render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);

    // Current is English, tap Ελληνικά
    fireEvent.press(screen.getByText(i18n.t('translations:language_name_el')));

    await waitFor(() => {
      expect(chooseSpy).toHaveBeenCalledWith('el');
      expect(putSpy).toHaveBeenCalledWith('el');
    });
  });

  it('tapping currently selected language does nothing when notSent is false', async () => {
    const chooseSpy = jest.spyOn(appLanguage, 'chooseLanguage');
    const putSpy = jest.spyOn(languageApi, 'putCourierLanguage');

    render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);

    // Current is English, tap English
    fireEvent.press(screen.getByText(i18n.t('translations:language_name_en')));

    expect(chooseSpy).not.toHaveBeenCalled();
    expect(putSpy).not.toHaveBeenCalled();
  });

  it('shows language_not_sent when server update fails, and re-tapping retries sending', async () => {
    jest.spyOn(appLanguage, 'chooseLanguage').mockResolvedValue();
    const putSpy = jest
      .spyOn(languageApi, 'putCourierLanguage')
      .mockRejectedValueOnce(new Error('Server offline'))
      .mockResolvedValueOnce();

    render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);

    // Tap Ελληνικά -> choose succeeds, but putCourierLanguage fails
    fireEvent.press(screen.getByText(i18n.t('translations:language_name_el')));

    await waitFor(() => {
      expect(
        screen.getByText(i18n.t('translations:language_not_sent')),
      ).toBeTruthy();
    });

    // Language in component state is now 'el' (or switched in i18n).
    // Now tapping the selected language tries to send to server again!
    fireEvent.press(screen.getByText(i18n.t('translations:language_name_el')));

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText(i18n.t('translations:language_not_sent')),
      ).toBeNull();
    });
  });

  // Row 284: the server words the drop off area in the language saved on the rider's account. This stand in server
  // does the same, so the test reads what the rider reads.
  describe('the area the server worded follows the language (row 284)', () => {
    const AREA = { el: 'Άγιος Νικόλαος', en: 'Agios Nikolaos' };
    let savedOnServer: 'el' | 'en';
    let putSpy: jest.SpyInstance;

    // Stands for the screens under Settings: an offer, a job, an Earnings month and one delivery's detail, each
    // read the way its screen reads it.
    const WhatTheRiderHolds = () => {
      const offer = useQuery({
        queryKey: [QueryKeys.newOrders],
        queryFn: () => services.orderService.getNewOrders(),
      });
      const job = useQuery({
        queryKey: [QueryKeys.inProgressOrders],
        queryFn: () => services.orderService.getInProgressOrders(),
      });
      const month = useEarningsMonth('2026-12');
      const delivery = useEarningsDelivery('delivery-1');
      return (
        <>
          {[offer, job, month, delivery].map((query, index) => (
            <Text key={index}>{`area: ${query.data as unknown}`}</Text>
          ))}
        </>
      );
    };

    const renderBoth = () =>
      render(
        <QueryClientProvider client={queryClient}>
          <WhatTheRiderHolds />
          <LanguageScreen navigation={mockNavigation} route={{} as any} />
        </QueryClientProvider>,
      );

    beforeEach(() => {
      jest.restoreAllMocks();
      savedOnServer = 'en';
      const worded = async () => AREA[savedOnServer] as any;
      jest
        .spyOn(services.orderService, 'getNewOrders')
        .mockImplementation(worded);
      jest
        .spyOn(services.orderService, 'getInProgressOrders')
        .mockImplementation(worded);
      jest
        .spyOn(services.earningsService, 'getMonth')
        .mockImplementation(worded);
      jest
        .spyOn(services.earningsService, 'getDelivery')
        .mockImplementation(worded);
      putSpy = jest
        .spyOn(client, 'put')
        .mockImplementation(async (_path, body: any) => {
          savedOnServer = body.language;
          return {} as any;
        });
    });

    afterEach(() => {
      // Off the screen first, then the cache: a cleared cache under a live screen would ask again.
      screen.unmount();
      queryClient.clear();
      jest.restoreAllMocks();
    });

    it('shows the new language at once in all four, in both directions', async () => {
      renderBoth();
      expect(await screen.findAllByText(`area: ${AREA.en}`)).toHaveLength(4);

      fireEvent.press(
        screen.getByText(i18n.t('translations:language_name_el')),
      );
      expect(await screen.findAllByText(`area: ${AREA.el}`)).toHaveLength(4);

      fireEvent.press(
        screen.getByText(i18n.t('translations:language_name_en')),
      );
      expect(await screen.findAllByText(`area: ${AREA.en}`)).toHaveLength(4);
    });

    it('a failed send asks for nothing, says so, and a second tap sends and refreshes', async () => {
      putSpy.mockRejectedValueOnce(new Error('Server offline'));
      jest.spyOn(console, 'log').mockImplementation(() => {});
      renderBoth();
      expect(await screen.findAllByText(`area: ${AREA.en}`)).toHaveLength(4);

      fireEvent.press(
        screen.getByText(i18n.t('translations:language_name_el')),
      );
      // The app is in Greek by now, so its sentence is too.
      await waitFor(() =>
        expect(
          screen.getByText(
            i18n.t('translations:language_not_sent', { lng: 'el' }),
          ),
        ).toBeTruthy(),
      );
      await act(async () => {});
      expect(services.orderService.getNewOrders).toHaveBeenCalledTimes(1);
      expect(services.orderService.getInProgressOrders).toHaveBeenCalledTimes(
        1,
      );
      expect(services.earningsService.getMonth).toHaveBeenCalledTimes(1);
      expect(services.earningsService.getDelivery).toHaveBeenCalledTimes(1);

      fireEvent.press(
        screen.getByText(i18n.t('translations:language_name_el')),
      );
      expect(await screen.findAllByText(`area: ${AREA.el}`)).toHaveLength(4);
      expect(putSpy).toHaveBeenCalledTimes(2);
      expect(
        screen.queryByText(
          i18n.t('translations:language_not_sent', { lng: 'el' }),
        ),
      ).toBeNull();
    });
  });

  // Row 287 (clause b): at font scale 2.0 in Greek on a 360 x 640 phone, "English" fell below the edge
  // and nothing scrolled. The page's list scrolls, and its end stays clear of Android's bottom bar.
  describe('large letters: the list scrolls (row 287)', () => {
    beforeEach(async () => {
      jest.restoreAllMocks();
      await act(async () => {
        await i18n.changeLanguage('el');
      });
    });

    afterEach(async () => {
      cleanup();
      jest.restoreAllMocks();
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    });

    it('puts the explanation, both languages and the not sent line in a ScrollView, and English can be chosen from it', async () => {
      const chooseSpy = jest
        .spyOn(appLanguage, 'chooseLanguage')
        .mockResolvedValue();
      jest
        .spyOn(languageApi, 'putCourierLanguage')
        .mockRejectedValue(new Error('Server offline'));
      jest.spyOn(console, 'log').mockImplementation(() => {});

      render(<LanguageScreen navigation={mockNavigation} route={{} as any} />);
      expect(i18n.language).toBe('el');

      const scroll = screen.UNSAFE_getByType(ScrollView);
      const inside = within(scroll);
      expect(
        inside.getByText(i18n.t('translations:language_explained')),
      ).toBeTruthy();
      expect(
        inside.getByText(i18n.t('translations:language_name_el')),
      ).toBeTruthy();
      const english = inside.getByText(i18n.t('translations:language_name_en'));

      fireEvent.press(english);
      await waitFor(() => {
        expect(
          within(screen.UNSAFE_getByType(ScrollView)).getByText(
            i18n.t('translations:language_not_sent'),
          ),
        ).toBeTruthy();
      });
      expect(chooseSpy).toHaveBeenCalledWith('en');
    });

    it("keeps the list's end clear of Android's bottom bar", () => {
      // An iPhone's strip is already left by ScreenSafeArea (spec 0089, `usePageBottom`).
      jest.replaceProperty(Platform, 'OS', 'android');
      render(
        <SafeAreaInsetsContext.Provider
          value={{ top: 24, bottom: 48, left: 0, right: 0 }}>
          <LanguageScreen navigation={mockNavigation} route={{} as any} />
        </SafeAreaInsetsContext.Provider>,
      );

      const scroll = screen.UNSAFE_getByType(ScrollView);
      const content = StyleSheet.flatten(scroll.props.contentContainerStyle);
      expect(content.paddingBottom).toBe(48);
    });
  });
});
