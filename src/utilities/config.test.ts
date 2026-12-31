import path from 'path';
import vm from 'vm';
import { transformFileSync } from '@babel/core';
import {
  toApiUrl,
  toSocketUrl,
  toBackendRoot,
  isAddressUsable,
} from './config';

// babel.config.js runs `module:react-native-dotenv`, which replaces `import { ... } from '@env'`
// with literal values from the git-ignored `.env` at build time and deletes the import statement.
// Because `@env` is gone before Jest runs, `jest.doMock('@env', ...)` cannot change what `config.ts`
// reads. Compiling `config.ts` once here without that plugin keeps `require('@env')` intact so each
// test injects its own address and never depends on `.env` on disk.
const compiledConfigCode = (() => {
  const configPath = path.resolve(__dirname, 'config.ts');
  const result = transformFileSync(configPath, {
    filename: configPath,
    configFile: false,
    babelrc: false,
    presets: ['module:@react-native/babel-preset'],
  });
  if (!result?.code) {
    throw new Error('Could not compile config.ts for isolated module tests');
  }
  return result.code;
})();

interface LoadedConfig {
  apiUrl: string;
  socketUrl: string;
  backendRoot: string;
  hasUsableAddress: boolean;
}

// Runs the real config.ts module body with a test-supplied `@env`, `__DEV__`, and `NativeModules.Measure`.
const loadConfig = (options: {
  envApiUrl: string | undefined;
  isDev: boolean;
  measureModule?: Record<string, unknown>;
}): LoadedConfig => {
  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
  const fakeRequire = (id: string) => {
    if (id === '@env') {
      return {
        API_URL: options.envApiUrl,
        AUTH0_DOMAIN: 'test-domain',
        AUTH0_CLIENT_ID: 'test-client',
      };
    }
    if (id === 'react-native') {
      return { NativeModules: { Measure: options.measureModule } };
    }
    throw new Error(`Unexpected import in config.ts: ${id}`);
  };

  vm.runInNewContext(compiledConfigCode, {
    exports: moduleObj.exports,
    require: fakeRequire,
    module: moduleObj,
    __DEV__: options.isDev,
  });

  return moduleObj.exports as unknown as LoadedConfig;
};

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

  describe('exported apiUrl and socketUrl (from @env, independent of .env on disk)', () => {
    it('strips trailing slashes from @env API_URL and wires Client baseURL to apiUrl', () => {
      // Port 4567 is not in .env, proving this test reads its own address rather than .env.
      const loaded = loadConfig({
        envApiUrl: 'http://localhost:4567/api/courier/v1/',
        isDev: true,
      });

      expect(loaded.apiUrl).toBe('http://localhost:4567/api/courier/v1');
      expect(loaded.apiUrl.endsWith('/')).toBe(false);
      expect(loaded.backendRoot).toBe('http://localhost:4567');

      let clientBaseUrl: string | undefined;
      jest.isolateModules(() => {
        jest.doMock('@app/utilities/config', () => loaded);
        const { client: freshClient } = require('@app/services/Client');
        clientBaseUrl = freshClient.defaults.baseURL;
      });
      expect(clientBaseUrl).toBe('http://localhost:4567/api/courier/v1');
    });

    it('derives ws/wss socketUrl from the @env API_URL origin without /api/', () => {
      const local = loadConfig({
        envApiUrl: 'http://localhost:4567/api/courier/v1/',
        isDev: true,
      });
      expect(local.socketUrl).toBe('ws://localhost:4567');
      expect(local.socketUrl).not.toContain('/api/');

      const coop = loadConfig({
        envApiUrl: 'https://coop.example.com/api/courier/v1/',
        isDev: false,
      });
      expect(coop.socketUrl).toBe('wss://coop.example.com');
      expect(coop.socketUrl).not.toContain('/api/');
    });

    it('exports empty addresses and marks hasUsableAddress false when @env API_URL is missing', () => {
      const missingInDev = loadConfig({ envApiUrl: undefined, isDev: true });
      expect(missingInDev.apiUrl).toBe('');
      expect(missingInDev.socketUrl).toBe('');
      expect(missingInDev.hasUsableAddress).toBe(false);

      const missingInRelease = loadConfig({
        envApiUrl: undefined,
        isDev: false,
      });
      expect(missingInRelease.hasUsableAddress).toBe(false);

      const missingInMeasure = loadConfig({
        envApiUrl: undefined,
        isDev: false,
        measureModule: { isMeasureBuild: true },
      });
      expect(missingInMeasure.hasUsableAddress).toBe(false);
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
  // Each test supplies its own address (port 4567 is never in .env) so the suite passes on a
  // fresh clone with no .env as well as on a release machine whose .env points to https.
  describe('hasUsableAddress computed at module load (scope row 433)', () => {
    const LOCAL_TEST_URL = 'http://localhost:4567/api/courier/v1';
    const COOP_TEST_URL = 'https://coop.example.com/api/courier/v1';

    it('accepts http://localhost when __DEV__ is false and Measure.isMeasureBuild is strictly true', () => {
      const loaded = loadConfig({
        envApiUrl: LOCAL_TEST_URL,
        isDev: false,
        measureModule: { isMeasureBuild: true },
      });
      expect(loaded.apiUrl).toBe(LOCAL_TEST_URL);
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
        const loaded = loadConfig({
          envApiUrl: LOCAL_TEST_URL,
          isDev: false,
          measureModule,
        });
        expect(loaded.apiUrl).toBe(LOCAL_TEST_URL);
        expect(loaded.hasUsableAddress).toBe(false);
      },
    );

    it('refuses a real co-op https address in a measuring build, while accepting it in an ordinary release build', () => {
      const measureBuild = loadConfig({
        envApiUrl: COOP_TEST_URL,
        isDev: false,
        measureModule: { isMeasureBuild: true },
      });
      expect(measureBuild.apiUrl).toBe(COOP_TEST_URL);
      expect(measureBuild.hasUsableAddress).toBe(false);

      const releaseBuild = loadConfig({
        envApiUrl: COOP_TEST_URL,
        isDev: false,
        measureModule: { isMeasureBuild: false },
      });
      expect(releaseBuild.apiUrl).toBe(COOP_TEST_URL);
      expect(releaseBuild.hasUsableAddress).toBe(true);

      const iphoneReleaseBuild = loadConfig({
        envApiUrl: COOP_TEST_URL,
        isDev: false,
        measureModule: undefined,
      });
      expect(iphoneReleaseBuild.hasUsableAddress).toBe(true);
    });

    it('still accepts http://localhost in a dev build (__DEV__ true) with no Measure module', () => {
      const loaded = loadConfig({
        envApiUrl: LOCAL_TEST_URL,
        isDev: true,
        measureModule: undefined,
      });
      expect(loaded.apiUrl).toBe(LOCAL_TEST_URL);
      expect(loaded.hasUsableAddress).toBe(true);
    });
  });
});
