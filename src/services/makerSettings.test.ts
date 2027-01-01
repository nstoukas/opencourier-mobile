import fs from 'fs';
import path from 'path';
import { Linking, NativeModules, Platform } from 'react-native';
import { makerPages, openMakerPage } from './makerSettings';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';

// Row 437: makers' own background battery limits cannot be read by the app.
// On Xiaomi, Samsung and similar phones the app offers a button that opens
// the maker's page (falling back to the app's own settings page).

const setPhone = (
  os: 'android' | 'ios',
  constants: Record<string, unknown> | undefined,
) => {
  jest.replaceProperty(Platform, 'OS', os);
  // `Platform.constants` is a getter, so the spy stands on the getter.
  jest
    .spyOn(Platform, 'constants', 'get')
    .mockReturnValue(constants as typeof Platform.constants);
};

describe('makerSettings (Row 437)', () => {
  const originalOfferAlert = NativeModules.OfferAlert;
  let openSettingsSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    openSettingsSpy = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    NativeModules.OfferAlert = originalOfferAlert;
    jest.restoreAllMocks();
  });

  describe('makerPages', () => {
    it.each(['Xiaomi', 'xiaomi', 'XIAOMI', 'samsung', ' HUAWEI ', '  Redmi\t'])(
      'returns non-empty package/page entries on Android for %j regardless of case and spaces',
      manufacturer => {
        setPhone('android', { Manufacturer: manufacturer });

        const pages = makerPages();

        expect(pages).not.toBeNull();
        expect(pages!.length).toBeGreaterThan(0);
        for (const entry of pages!) {
          expect(entry).toMatch(/^[^/\s]+\/[^/\s]+$/);
        }
      },
    );

    it.each(['POCO', 'Honor', 'OPPO', 'realme', 'OnePlus', 'vivo'])(
      'covers %s on Android too',
      manufacturer => {
        setPhone('android', { Manufacturer: manufacturer });
        const pages = makerPages();
        expect(pages).not.toBeNull();
        expect(pages!.length).toBeGreaterThan(0);
      },
    );

    it('returns null on Android for Google and other unknown makers', () => {
      setPhone('android', { Manufacturer: 'Google' });
      expect(makerPages()).toBeNull();

      setPhone('android', { Manufacturer: 'Fairphone' });
      expect(makerPages()).toBeNull();
    });

    it('returns null on Android when Manufacturer is missing, empty or Platform.constants is undefined', () => {
      setPhone('android', {});
      expect(makerPages()).toBeNull();

      setPhone('android', { Manufacturer: '   ' });
      expect(makerPages()).toBeNull();

      setPhone('android', undefined);
      expect(makerPages()).toBeNull();
    });

    it('returns null on iOS even when Manufacturer is xiaomi', () => {
      setPhone('ios', { Manufacturer: 'xiaomi' });
      expect(makerPages()).toBeNull();
    });
  });

  describe('openMakerPage', () => {
    it('passes the current maker pages, in order, to NativeModules.OfferAlert.openFirstSettings', () => {
      const openFirstSettings = jest.fn();
      NativeModules.OfferAlert = { openFirstSettings };

      setPhone('android', { Manufacturer: 'Xiaomi' });
      const xiaomiPages = makerPages();
      openMakerPage();
      expect(openFirstSettings).toHaveBeenNthCalledWith(1, xiaomiPages);

      setPhone('android', { Manufacturer: 'Samsung' });
      const samsungPages = makerPages();
      expect(samsungPages).not.toEqual(xiaomiPages);
      openMakerPage();
      expect(openFirstSettings).toHaveBeenNthCalledWith(2, samsungPages);

      expect(openSettingsSpy).not.toHaveBeenCalled();
    });

    it('falls back to Linking.openSettings once when NativeModules.OfferAlert is missing', () => {
      setPhone('android', { Manufacturer: 'Xiaomi' });
      NativeModules.OfferAlert = undefined;

      expect(() => openMakerPage()).not.toThrow();
      expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    });

    it('falls back to Linking.openSettings once when openFirstSettings is missing on the module', () => {
      setPhone('android', { Manufacturer: 'Xiaomi' });
      // Simulates an older native build that has OfferAlert without openFirstSettings.
      NativeModules.OfferAlert = {};

      expect(() => openMakerPage()).not.toThrow();
      expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    });

    it('falls back to Linking.openSettings once when openFirstSettings throws', () => {
      setPhone('android', { Manufacturer: 'Xiaomi' });
      NativeModules.OfferAlert = {
        openFirstSettings: jest.fn(() => {
          throw new Error('Activity failed to start');
        }),
      };

      expect(() => openMakerPage()).not.toThrow();
      expect(openSettingsSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('texts in both languages', () => {
    it('ring_check_maker_line says the app cannot check it in both English and Greek', () => {
      expect(en.ring_check_maker_line).toMatch(/can(?:'t|not)\s+check/i);
      expect(el.ring_check_maker_line).toMatch(/δεν μπορεί να.*ελέγξει/i);
    });

    it('ring_check_all_we_can never claims offers will ring in either language', () => {
      expect(en.ring_check_all_we_can).not.toMatch(/will ring/i);
      expect(en.ring_check_all_we_can).not.toBe(en.ring_check_all_good);

      expect(el.ring_check_all_we_can).not.toMatch(/θα χτυπήσουν/i);
      expect(el.ring_check_all_we_can).not.toBe(el.ring_check_all_good);
    });

    it('new texts are short and non-empty in both languages', () => {
      const keys = [
        'ring_check_maker',
        'ring_check_maker_line',
        'ring_check_all_we_can',
      ] as const;

      for (const key of keys) {
        expect(en[key].trim().length).toBeGreaterThan(0);
        expect(en[key].length).toBeLessThanOrEqual(80);
        expect(el[key].trim().length).toBeGreaterThan(0);
        expect(el[key].length).toBeLessThanOrEqual(80);
      }
    });
  });
});

// Source-only guard for the Kotlin module (does not replace checking on a real phone).
const modulePath = path.resolve(
  __dirname,
  '../../android/app/src/main/java/com/opendeli/OfferAlertModule.kt',
);

const stripKotlinComments = (source: string): string =>
  source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

// Finds the `{ ... }` body of a Kotlin function by counting braces from its opening `{`.
const extractFunctionBody = (
  source: string,
  signature: RegExp,
): string | null => {
  const match = signature.exec(source);
  if (!match) {
    return null;
  }
  const openBrace = source.indexOf('{', match.index + match[0].length - 1);
  if (openBrace === -1) {
    return null;
  }
  let depth = 0;
  for (let i = openBrace; i < source.length; i += 1) {
    if (source[i] === '{') {
      depth += 1;
    } else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openBrace + 1, i);
      }
    }
  }
  return null;
};

// Removes the first `for (...) { ... }` block so we can assert openOwnPage() runs after the loop.
const withoutFirstForLoop = (body: string): string | null => {
  const match = /\bfor\s*\(/.exec(body);
  if (!match) {
    return null;
  }
  // Walk past the `(...)` header (which may hold nested calls like `pages.size()`).
  let parenDepth = 0;
  let afterHeader = -1;
  for (let i = match.index + match[0].length - 1; i < body.length; i += 1) {
    if (body[i] === '(') {
      parenDepth += 1;
    } else if (body[i] === ')') {
      parenDepth -= 1;
      if (parenDepth === 0) {
        afterHeader = i + 1;
        break;
      }
    }
  }
  if (afterHeader === -1) {
    return null;
  }
  const openBrace = body.indexOf('{', afterHeader);
  if (openBrace === -1) {
    return null;
  }
  let braceDepth = 0;
  for (let i = openBrace; i < body.length; i += 1) {
    if (body[i] === '{') {
      braceDepth += 1;
    } else if (body[i] === '}') {
      braceDepth -= 1;
      if (braceDepth === 0) {
        return body.slice(0, match.index) + body.slice(i + 1);
      }
    }
  }
  return null;
};

describe('OfferAlertModule.kt openFirstSettings guard (Row 437)', () => {
  const source = stripKotlinComments(fs.readFileSync(modulePath, 'utf-8'));

  it('openFirstSettings catches a failed start, continues to the next page, and ends with openOwnPage()', () => {
    const body = extractFunctionBody(
      source,
      /@ReactMethod\s+fun\s+openFirstSettings\s*\(\s*pages:\s*ReadableArray\s*\)\s*\{/,
    );
    expect(body).not.toBeNull();

    // Tries each page inside a loop, returns on success, and catches any start failure so the loop continues.
    expect(body).toMatch(/\bfor\s*\(/);
    expect(body).toMatch(
      /\btry\s*\{[\s\S]*startActivity\([\s\S]*\breturn\b[\s\S]*\}\s*catch\s*\(/,
    );

    // Ends with openOwnPage() after the loop when no maker page opened.
    const outsideLoop = withoutFirstForLoop(body!);
    expect(outsideLoop).not.toBeNull();
    expect(outsideLoop).toMatch(/\bopenOwnPage\s*\(\s*\)/);
  });

  it('openOwnPage opens ACTION_APPLICATION_DETAILS_SETTINGS for this app', () => {
    const body = extractFunctionBody(
      source,
      /\bprivate\s+fun\s+openOwnPage\s*\(\s*\)\s*\{/,
    );
    expect(body).not.toBeNull();
    expect(body).toMatch(/Settings\.ACTION_APPLICATION_DETAILS_SETTINGS/);
    expect(body).toMatch(/startActivity\(/);
  });
});
