import * as dialog from '@app/services/dialog';
import { Linking } from 'react-native';
import { renderHook, act } from '@testing-library/react-native';
import { MapLinkingOptions } from '@app/types/types';
import { RoutePoint } from '@app/types/route';
import { mapProbeUrl, mapRouteUrl } from '@app/utilities/mapLinks';
import * as mapPreferences from '@app/services/mapPreferences';
import { installedNavigationApps, useNavigateTo } from './useNavigateTo';
import i18n from '@app/localization/i18n';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('useNavigateTo (spec 0018, AC-12)', () => {
  const destPoint: RoutePoint = { latitude: 39.3622, longitude: 22.9425 };
  let openURLSpy: jest.SpyInstance;
  let canOpenURLSpy: jest.SpyInstance;
  let alertSpy: jest.Mock;
  let getNavigationAppSpy: jest.SpyInstance;
  let setNavigationAppSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    openURLSpy = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    canOpenURLSpy = jest
      .spyOn(Linking, 'canOpenURL')
      .mockResolvedValue(true as any);
    alertSpy = jest.fn();
    jest
      .spyOn(dialog, 'showDialog')
      .mockImplementation(shown =>
        shown.buttons
          ? alertSpy(shown.title, shown.body, shown.buttons)
          : alertSpy(shown.title, shown.body),
      );
    getNavigationAppSpy = jest.spyOn(mapPreferences, 'getNavigationApp');
    setNavigationAppSpy = jest
      .spyOn(mapPreferences, 'setNavigationApp')
      .mockResolvedValue();
  });

  afterEach(() => {
    openURLSpy.mockRestore();
    canOpenURLSpy.mockRestore();
    jest.mocked(dialog.showDialog).mockRestore();
    getNavigationAppSpy.mockRestore();
    setNavigationAppSpy.mockRestore();
  });

  describe('installedNavigationApps', () => {
    it('returns only apps whose probe URLs can be opened', async () => {
      canOpenURLSpy.mockImplementation((url: string) => {
        return Promise.resolve(url === mapProbeUrl(MapLinkingOptions.google));
      });

      const installed = await installedNavigationApps();
      expect(installed).toEqual([MapLinkingOptions.google]);
    });

    it('counts an app whose probe rejects as not installed, and still asks about the rest (row 336)', async () => {
      // Google is asked first, so this also shows the list goes on after a failure.
      canOpenURLSpy.mockImplementation((url: string) =>
        url === mapProbeUrl(MapLinkingOptions.google)
          ? Promise.reject(new Error('probe failed'))
          : Promise.resolve(url === mapProbeUrl(MapLinkingOptions.waze)),
      );

      await expect(installedNavigationApps()).resolves.toEqual([
        MapLinkingOptions.waze,
      ]);
    });

    it('returns an empty list, not a rejection, when every probe rejects (row 336)', async () => {
      canOpenURLSpy.mockRejectedValue(new Error('probe failed'));

      await expect(installedNavigationApps()).resolves.toEqual([]);
      expect(canOpenURLSpy).toHaveBeenCalled();
    });
  });

  describe('useNavigateTo hook', () => {
    it('opens saved app straight away with mapRouteUrl and asks nothing when saved app is installed', async () => {
      getNavigationAppSpy.mockResolvedValue(MapLinkingOptions.google);
      canOpenURLSpy.mockResolvedValue(true);

      const { result } = renderHook(() => useNavigateTo());

      await act(async () => {
        await result.current(destPoint);
      });

      expect(Linking.openURL).toHaveBeenCalledWith(
        mapRouteUrl(MapLinkingOptions.google, destPoint),
      );
      expect(alertSpy).not.toHaveBeenCalled();
      expect(setNavigationAppSpy).not.toHaveBeenCalled();
    });

    it('asks, in the dialog, among installed apps only and saves pick when no app is saved', async () => {
      getNavigationAppSpy.mockResolvedValue(null);
      // Only Google and Waze installed
      canOpenURLSpy.mockImplementation((url: string) => {
        return Promise.resolve(
          url === mapProbeUrl(MapLinkingOptions.google) ||
            url === mapProbeUrl(MapLinkingOptions.waze),
        );
      });

      const { result } = renderHook(() => useNavigateTo());

      await act(async () => {
        await result.current(destPoint);
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      const [title, , buttons] = alertSpy.mock.calls[0];
      expect(title).toBe(i18n.t('translations:navigation_app_title'));

      // One button per installed app, the way out last
      expect(buttons.map((button: dialog.DialogButton) => button.text)).toEqual(
        [
          i18n.t(`translations:${MapLinkingOptions.google}`),
          i18n.t(`translations:${MapLinkingOptions.waze}`),
          i18n.t('translations:cancel'),
        ],
      );

      expect(buttons[2].tone).toBe('cancel');
      expect(buttons[2].onPress).toBeUndefined();

      // Rider picks Waze (index 1)
      await act(async () => {
        buttons[1].onPress();
      });

      expect(setNavigationAppSpy).toHaveBeenCalledWith(MapLinkingOptions.waze);
      expect(Linking.openURL).toHaveBeenCalledWith(
        mapRouteUrl(MapLinkingOptions.waze, destPoint),
      );
    });

    it('asks, in the dialog, among installed apps and saves pick when saved app is no longer installed', async () => {
      // Saved Waze, but Waze probe returns false, Google returns true
      getNavigationAppSpy.mockResolvedValue(MapLinkingOptions.waze);
      canOpenURLSpy.mockImplementation((url: string) => {
        return Promise.resolve(url === mapProbeUrl(MapLinkingOptions.google));
      });

      const { result } = renderHook(() => useNavigateTo());

      await act(async () => {
        await result.current(destPoint);
      });

      // The dialog was opened instead of opening Waze
      expect(alertSpy).toHaveBeenCalledTimes(1);
      const [title, , buttons] = alertSpy.mock.calls[0];
      expect(title).toBe(i18n.t('translations:navigation_app_title'));

      expect(buttons.map((button: dialog.DialogButton) => button.text)).toEqual(
        [
          i18n.t(`translations:${MapLinkingOptions.google}`),
          i18n.t('translations:cancel'),
        ],
      );

      // Rider picks Google (index 0)
      await act(async () => {
        buttons[0].onPress();
      });

      expect(setNavigationAppSpy).toHaveBeenCalledWith(
        MapLinkingOptions.google,
      );
      expect(Linking.openURL).toHaveBeenCalledWith(
        mapRouteUrl(MapLinkingOptions.google, destPoint),
      );
    });

    it('shows an alert and does nothing else when no navigation apps are installed', async () => {
      getNavigationAppSpy.mockResolvedValue(null);
      canOpenURLSpy.mockResolvedValue(false);

      const { result } = renderHook(() => useNavigateTo());

      await act(async () => {
        await result.current(destPoint);
      });

      expect(alertSpy).toHaveBeenCalledWith(
        i18n.t('translations:navigation_app_none'),
        // Spec 0089: the box also says what to install.
        'Install Google Maps or Waze.',
      );
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(Linking.openURL).not.toHaveBeenCalled();
    });

    it.each([
      ['no app is saved', null],
      ['the saved app cannot be asked about either', MapLinkingOptions.waze],
    ])(
      'says there is no navigation app when every probe rejects and %s (row 336)',
      async (_name, saved) => {
        getNavigationAppSpy.mockResolvedValue(saved);
        canOpenURLSpy.mockRejectedValue(new Error('probe failed'));

        const { result } = renderHook(() => useNavigateTo());

        await act(async () => {
          await expect(result.current(destPoint)).resolves.toBeUndefined();
        });

        expect(alertSpy.mock.calls).toEqual([
          [
            i18n.t('translations:navigation_app_none'),
            i18n.t('translations:navigation_app_none_line'),
          ],
        ]);
        expect(Linking.openURL).not.toHaveBeenCalled();
        expect(setNavigationAppSpy).not.toHaveBeenCalled();
      },
    );

    it("asks among the other installed apps when the saved app's probe rejects (row 336)", async () => {
      getNavigationAppSpy.mockResolvedValue(MapLinkingOptions.waze);
      canOpenURLSpy.mockImplementation((url: string) =>
        url === mapProbeUrl(MapLinkingOptions.waze)
          ? Promise.reject(new Error('probe failed'))
          : Promise.resolve(url === mapProbeUrl(MapLinkingOptions.google)),
      );

      const { result } = renderHook(() => useNavigateTo());

      await act(async () => {
        await expect(result.current(destPoint)).resolves.toBeUndefined();
      });

      expect(alertSpy).toHaveBeenCalledTimes(1);
      const [title, , buttons] = alertSpy.mock.calls[0];
      expect(title).toBe(i18n.t('translations:navigation_app_title'));
      expect(buttons.map((button: dialog.DialogButton) => button.text)).toEqual(
        [
          i18n.t(`translations:${MapLinkingOptions.google}`),
          i18n.t('translations:cancel'),
        ],
      );
      // Nothing is opened or saved until the rider picks.
      expect(Linking.openURL).not.toHaveBeenCalled();
      expect(setNavigationAppSpy).not.toHaveBeenCalled();
    });
  });
});
