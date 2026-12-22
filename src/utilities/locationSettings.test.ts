import { Linking, Platform } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { openLocationSettings } from './locationSettings';

// Rules preserved from deleted LocationOffBanner.test.tsx (row 156, spec 0084 AC-18).
describe('openLocationSettings (row 156, spec 0084 AC-18)', () => {
  const originalPlatform = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    Platform.OS = 'android';
  });

  afterEach(() => {
    Platform.OS = originalPlatform;
    jest.restoreAllMocks();
  });

  it('on Android calls Linking.sendIntent with LOCATION_SOURCE_SETTINGS', () => {
    Platform.OS = 'android';
    const sendIntentSpy = jest
      .spyOn(Linking, 'sendIntent')
      .mockResolvedValue(undefined as any);
    const openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined as any);

    openLocationSettings();

    expect(sendIntentSpy).toHaveBeenCalledWith(
      'android.settings.LOCATION_SOURCE_SETTINGS',
    );
    expect(openSettingsSpy).not.toHaveBeenCalled();
  });

  it('on Android falls back to Linking.openSettings when sendIntent rejects', async () => {
    Platform.OS = 'android';
    const sendIntentSpy = jest
      .spyOn(Linking, 'sendIntent')
      .mockRejectedValue(new Error('Activity not found'));
    const openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined as any);

    openLocationSettings();

    expect(sendIntentSpy).toHaveBeenCalledWith(
      'android.settings.LOCATION_SOURCE_SETTINGS',
    );
    await waitFor(() => {
      expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    });
  });

  it('on iOS opens app settings directly without calling sendIntent', () => {
    Platform.OS = 'ios';
    const sendIntentSpy = jest.spyOn(Linking, 'sendIntent');
    const openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined as any);

    openLocationSettings();

    expect(sendIntentSpy).not.toHaveBeenCalled();
    expect(openSettingsSpy).toHaveBeenCalledTimes(1);
  });

  it('logs an error and does not throw when fallback openSettings rejects', async () => {
    Platform.OS = 'android';
    const consoleLogSpy = jest
      .spyOn(console, 'log')
      .mockImplementation(() => {});
    jest
      .spyOn(Linking, 'sendIntent')
      .mockRejectedValue(new Error('sendIntent failed'));
    const openSettingsError = new Error('openSettings failed');
    jest.spyOn(Linking, 'openSettings').mockRejectedValue(openSettingsError);

    openLocationSettings();

    await waitFor(() => {
      expect(consoleLogSpy).toHaveBeenCalledWith(
        'Could not open the settings',
        openSettingsError,
      );
    });
  });
});
