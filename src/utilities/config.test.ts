import {
  toApiUrl,
  toSocketUrl,
  toBackendRoot,
  isAddressUsable,
  apiUrl,
  socketUrl,
} from './config';
import { client } from '@app/services/Client';

describe('Config and Client URL configuration (spec 0039, AC-1, AC-4)', () => {
  // Spec 0078 (AC-25): the public privacy page lives at the backend root, not under /api/courier/v1.
  describe('toBackendRoot', () => {
    it('removes /api/courier/v1 so the public page address is right', () => {
      const root = toBackendRoot('https://coop.example.com/api/courier/v1');
      expect(root).toBe('https://coop.example.com');
      expect(`${root}/privacy/riders?lang=el`).toBe(
        'https://coop.example.com/privacy/riders?lang=el',
      );
    });

    it('keeps a port and a path prefix in front of the API path', () => {
      expect(toBackendRoot('http://localhost:3000/api/courier/v1')).toBe(
        'http://localhost:3000',
      );
      expect(toBackendRoot('https://example.com/coop/api/courier/v1')).toBe(
        'https://example.com/coop',
      );
    });

    it('leaves an address without the API path as it is', () => {
      expect(toBackendRoot('https://coop.example.com')).toBe(
        'https://coop.example.com',
      );
    });
  });

  describe('toApiUrl', () => {
    it('removes trailing slashes from the API address', () => {
      expect(toApiUrl('https://coop.example.com/api/courier/v1/')).toBe(
        'https://coop.example.com/api/courier/v1',
      );
      expect(toApiUrl('https://coop.example.com/api/courier/v1///')).toBe(
        'https://coop.example.com/api/courier/v1',
      );
      expect(toApiUrl('  https://coop.example.com/api/courier/v1/  ')).toBe(
        'https://coop.example.com/api/courier/v1',
      );
    });

    it('returns empty string when input is not a string', () => {
      expect(toApiUrl(undefined)).toBe('');
      expect(toApiUrl(null)).toBe('');
      expect(toApiUrl(123)).toBe('');
    });
  });

  describe('toSocketUrl', () => {
    it('turns http origin into ws and https origin into wss', () => {
      expect(toSocketUrl('http://localhost:3000/api/courier/v1')).toBe(
        'ws://localhost:3000',
      );
      expect(toSocketUrl('https://coop.example.com/api/courier/v1/')).toBe(
        'wss://coop.example.com',
      );
      expect(toSocketUrl('https://coop.example.com:8443/api/courier/v1')).toBe(
        'wss://coop.example.com:8443',
      );
    });

    it('returns empty string for invalid address', () => {
      expect(toSocketUrl('')).toBe('');
      expect(toSocketUrl('not-a-valid-url')).toBe('');
    });
  });

  describe('exported apiUrl and socketUrl', () => {
    it('apiUrl has no trailing slash and matches Client baseURL', () => {
      expect(apiUrl).toBeDefined();
      expect(apiUrl.endsWith('/')).toBe(false);
      expect(client.defaults.baseURL).toBe(apiUrl);
    });

    it('socketUrl is the origin of apiUrl with ws or wss', () => {
      expect(socketUrl).toBeDefined();
      expect(/^wss?:\/\//.test(socketUrl)).toBe(true);
      expect(socketUrl).not.toContain('/api/');
    });
  });

  describe('isAddressUsable (AC-4)', () => {
    it('allows http in development mode (__DEV__ true)', () => {
      expect(
        isAddressUsable('http://localhost:3000/api/courier/v1', true),
      ).toBe(true);
      expect(
        isAddressUsable('https://coop.example.com/api/courier/v1', true),
      ).toBe(true);
      expect(isAddressUsable('', true)).toBe(false);
    });

    it('requires https in release mode (__DEV__ false)', () => {
      expect(
        isAddressUsable('http://coop.example.com/api/courier/v1', false),
      ).toBe(false);
      expect(
        isAddressUsable('https://coop.example.com/api/courier/v1', false),
      ).toBe(true);
      expect(isAddressUsable('', false)).toBe(false);
    });
  });
});
