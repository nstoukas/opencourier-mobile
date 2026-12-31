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
      expect(isAddressUsable('http://10.0.2.2:3000/api/courier/v1', true)).toBe(
        true,
      );
      expect(
        isAddressUsable('https://coop.example.com/api/courier/v1', true),
      ).toBe(true);
      expect(isAddressUsable('', true)).toBe(false);
    });

    it('requires https in release mode (__DEV__ false) and refuses http://localhost', () => {
      expect(
        isAddressUsable('http://coop.example.com/api/courier/v1', false),
      ).toBe(false);
      expect(
        isAddressUsable('http://localhost:3000/api/courier/v1', false),
      ).toBe(false);
      expect(isAddressUsable('http://localhost/api/courier/v1', false)).toBe(
        false,
      );
      expect(
        isAddressUsable('https://coop.example.com/api/courier/v1', false),
      ).toBe(true);
      expect(isAddressUsable('', false)).toBe(false);
    });
  });

  // Scope row 433: the measuring build can reach only the dev backend on this phone
  // (http://localhost, with or without a port) so it can never be used by a rider.
  describe('measuring build address rules (scope row 433)', () => {
    it.each([
      'http://localhost/api/courier/v1',
      'http://localhost:3000/api/courier/v1',
      'http://localhost:8080/api/courier/v1',
      'HTTP://LOCALHOST:3000/api/courier/v1',
    ])('accepts %s in the measuring build', url => {
      expect(isAddressUsable(url, false, true)).toBe(true);
      expect(isAddressUsable(url, true, true)).toBe(true);
    });

    it.each([
      ['co-op https address', 'https://coop.example.com/api/courier/v1'],
      ['co-op https root', 'https://coop.example.com'],
      ['remote http address', 'http://coop.example.com/api/courier/v1'],
      ['emulator host IP', 'http://10.0.2.2:3000/api/courier/v1'],
      ['LAN IP', 'http://192.168.1.5:3000/api/courier/v1'],
      ['loopback IP', 'http://127.0.0.1:3000/api/courier/v1'],
      ['empty string', ''],
      ['subdomain look-alike (root)', 'http://localhost.evil.com/'],
      [
        'subdomain look-alike (API path)',
        'http://localhost.evil.com/api/courier/v1',
      ],
      ['port suffix look-alike (root)', 'http://localhost:3000.evil.com/'],
      [
        'port suffix look-alike (API path)',
        'http://localhost:3000.evil.com/api/courier/v1',
      ],
      ['userinfo look-alike (root)', 'http://localhost@evil.com/'],
      [
        'userinfo look-alike (API path)',
        'http://localhost@evil.com/api/courier/v1',
      ],
      ['non-numeric port', 'http://localhost:abc/api/courier/v1'],
      ['https localhost (no path)', 'https://localhost'],
      ['https localhost (API path)', 'https://localhost/api/courier/v1'],
      ['https localhost with port', 'https://localhost:3000/api/courier/v1'],
    ])('refuses %s (%s) in the measuring build', (_label, url) => {
      expect(isAddressUsable(url, false, true)).toBe(false);
      // Even if __DEV__ were true, a measuring build must still refuse non-localhost addresses.
      expect(isAddressUsable(url, true, true)).toBe(false);
    });
  });

  // hasUsableAddress is computed once when config.ts is loaded.
  // In this workspace .env pins API_URL to http://localhost:3000/api/courier/v1 (inlined by
  // react-native-dotenv at compile time), so loading config.ts with __DEV__ = false directly
  // tests whether NativeModules.Measure.isMeasureBuild switches it from refused to accepted.
  describe('hasUsableAddress computed at module load (scope row 433)', () => {
    const loadHasUsableAddress = (
      isDev: boolean,
      measureModule: Record<string, unknown> | undefined,
    ): { hasUsableAddress: boolean; apiUrl: string } => {
      const originalDev = (global as any).__DEV__;
      let result!: { hasUsableAddress: boolean; apiUrl: string };
      try {
        (global as any).__DEV__ = isDev;
        // isolateModules loads a fresh copy of config.ts so top-level constants are recomputed.
        jest.isolateModules(() => {
          const { NativeModules } = require('react-native');
          const originalMeasure = NativeModules.Measure;
          try {
            NativeModules.Measure = measureModule;
            const freshConfig = require('./config');
            result = {
              hasUsableAddress: freshConfig.hasUsableAddress,
              apiUrl: freshConfig.apiUrl,
            };
          } finally {
            NativeModules.Measure = originalMeasure;
          }
        });
      } finally {
        (global as any).__DEV__ = originalDev;
      }
      return result;
    };

    it('accepts the local dev address when __DEV__ is false and Measure.isMeasureBuild is strictly true', () => {
      const loaded = loadHasUsableAddress(false, { isMeasureBuild: true });
      expect(loaded.apiUrl).toMatch(/^http:\/\/localhost(:\d+)?\//i);
      expect(loaded.hasUsableAddress).toBe(true);
    });

    it.each<[string, Record<string, unknown> | undefined]>([
      ['NativeModules.Measure is missing (iPhone)', undefined],
      ['isMeasureBuild is false', { isMeasureBuild: false }],
      ['isMeasureBuild is undefined', { isMeasureBuild: undefined }],
      ['isMeasureBuild is the string "true"', { isMeasureBuild: 'true' }],
      ['isMeasureBuild is the number 1', { isMeasureBuild: 1 }],
    ])(
      'treats the build as an ordinary release build when %s',
      (_label, measureModule) => {
        const loaded = loadHasUsableAddress(false, measureModule);
        expect(loaded.apiUrl).toMatch(/^http:\/\/localhost(:\d+)?\//i);
        expect(loaded.hasUsableAddress).toBe(false);
      },
    );

    it('still accepts the local dev address in a dev build (__DEV__ true) with no Measure module', () => {
      const loaded = loadHasUsableAddress(true, undefined);
      expect(loaded.hasUsableAddress).toBe(true);
    });
  });
});
