import React from 'react';
import { Linking } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import * as dialogs from '@app/services/dialog';
import {
  LicencesScreen,
  licenceNameAndVersion,
  licencePageUrl,
} from './Licences';

// Row 237 (item 6 & item 2): licence keys split at the last "@", preserving scoped "@" and digits
// inside package names.
describe('Licences (row 237, items 6 and 2)', () => {
  const mockNavigation: any = { goBack: jest.fn(), navigate: jest.fn() };

  afterEach(async () => {
    cleanup();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  describe('licenceNameAndVersion (item 6)', () => {
    it('splits a scoped package at the last "@" keeping the leading "@"', () => {
      expect(licenceNameAndVersion('@notifee/react-native@7.9.0')).toEqual({
        name: '@notifee/react-native',
        version: '7.9.0',
      });
    });

    it('keeps digits inside a package name such as base64-js@1.5.1', () => {
      expect(licenceNameAndVersion('base64-js@1.5.1')).toEqual({
        name: 'base64-js',
        version: '1.5.1',
      });
    });

    it('keeps a scoped name whole with an empty version when there is no version "@"', () => {
      expect(licenceNameAndVersion('@scope/name')).toEqual({
        name: '@scope/name',
        version: '',
      });
    });

    it('handles an unscoped name with no version and a prerelease version', () => {
      expect(licenceNameAndVersion('plain-pkg')).toEqual({
        name: 'plain-pkg',
        version: '',
      });
      expect(licenceNameAndVersion('@org/pkg@1.2.3-beta.1')).toEqual({
        name: '@org/pkg',
        version: '1.2.3-beta.1',
      });
    });
  });

  describe('LicencesScreen rendering (items 6 and 2, spec 0089 AC-20)', () => {
    it('shows "@notifee/react-native" with its "@", over its version and licence', () => {
      render(<LicencesScreen navigation={mockNavigation} route={{} as any} />);

      expect(screen.getByText('@notifee/react-native')).toBeTruthy();
      expect(screen.getByText(/^7\.9\.0 · .+/)).toBeTruthy();
    });

    // Row 380: Android answers no to canOpenURL for every web page.
    it("opens the project's page on a tap, without asking canOpenURL", async () => {
      const can = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
      const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
      render(<LicencesScreen navigation={mockNavigation} route={{} as any} />);

      await act(async () => {
        fireEvent.press(screen.getByText('@notifee/react-native'));
      });

      expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https?:/));
      expect(can).not.toHaveBeenCalled();
    });

    it('turns a "github:" short form into an https address', () => {
      expect(licencePageUrl('github:owner/name')).toBe(
        'https://github.com/owner/name',
      );
      expect(licencePageUrl('https://example.org/x')).toBe(
        'https://example.org/x',
      );
    });

    it('shows the address when the page does not open', async () => {
      const open = jest
        .spyOn(Linking, 'openURL')
        .mockRejectedValue(new Error('No browser'));
      const dialog = jest.spyOn(dialogs, 'showDialog');
      render(<LicencesScreen navigation={mockNavigation} route={{} as any} />);

      await act(async () => {
        fireEvent.press(screen.getByText('@notifee/react-native'));
      });

      expect(dialog).toHaveBeenCalledWith({
        title: 'The page did not open',
        body: open.mock.calls[0][0],
      });
    });
  });
});
