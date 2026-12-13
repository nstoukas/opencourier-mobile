import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react-native';
import i18n from '@app/localization/i18n';
import { LicencesScreen, licenceNameAndVersion } from './Licences';

// Row 237 (item 6 & item 2): licence keys split at the last "@", preserving scoped "@" and digits
// inside package names; Greek "Έκδοση: ..." gets the leading hair space.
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

  describe('LicencesScreen rendering (items 6 and 2)', () => {
    it('shows "@notifee/react-native" with its "@" and English "Version: 7.9.0" with no hair space', () => {
      render(<LicencesScreen navigation={mockNavigation} route={{} as any} />);

      expect(screen.getByText('@notifee/react-native')).toBeTruthy();
      const versionNode = screen.getByText('Version: 7.9.0', {
        normalizer: s => s,
      });
      expect(versionNode.props.children).toBe('Version: 7.9.0');
      expect(versionNode.props.children.charCodeAt(0)).not.toBe(0x200a);
    });

    it('in Greek, prepends a hair space (U+200A) to "Έκδοση: 7.9.0" (item 2)', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });

      render(<LicencesScreen navigation={mockNavigation} route={{} as any} />);

      const versionNode = screen.getByText('\u200AΈκδοση: 7.9.0', {
        normalizer: s => s,
      });
      expect(versionNode.props.children).toBe('\u200AΈκδοση: 7.9.0');
      expect(versionNode.props.children.charCodeAt(0)).toBe(0x200a);
    });
  });
});
