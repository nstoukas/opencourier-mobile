import fs from 'fs';
import path from 'path';
import * as constants from '@app/utilities/constants';

// Row 436: dead code and leftover config files deleted in the cleanup must not
// return (for example via an upstream merge).

const rootDir = path.resolve(__dirname, '..');

// Removes // and /* */ comments while keeping string literals intact.
const stripComments = (source: string): string =>
  source.replace(
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (match, quoted) => (quoted ? match : ''),
  );

const readCode = (relativePath: string): string =>
  stripComments(fs.readFileSync(path.join(rootDir, relativePath), 'utf-8'));

const SUPPORTED_LIST = /\bSUPPORTED_[A-Z0-9_]+\b/;
const ORDER_STATUS_DECL = /\b(?:enum|type|interface)\s+OrderStatus\b/;
const USER_STATUS_DECL = /\b(?:enum|type|interface)\s+UserStatus\b/;

describe('dead code deleted in Row 436 does not return', () => {
  it('the guard patterns match what they are meant to catch', () => {
    expect(
      SUPPORTED_LIST.test(stripComments('export const SUPPORTED_THEMES = [];')),
    ).toBe(true);
    expect(
      SUPPORTED_LIST.test(stripComments('// SUPPORTED_THEMES was deleted')),
    ).toBe(false);
    expect(
      ORDER_STATUS_DECL.test(stripComments('export enum OrderStatus {}')),
    ).toBe(true);
    expect(
      USER_STATUS_DECL.test(stripComments('export enum UserStatus {}')),
    ).toBe(true);
  });

  it('src/utilities/constants.ts holds no SUPPORTED_ list', () => {
    const exportedNames = Object.keys(constants);
    expect(exportedNames).toContain('OFFER_END_CHECK_DELAY_MS');
    expect(exportedNames.filter(name => name.startsWith('SUPPORTED_'))).toEqual(
      [],
    );
    expect(SUPPORTED_LIST.test(readCode('src/utilities/constants.ts'))).toBe(
      false,
    );
  });

  it('src/types/types.ts declares no OrderStatus', () => {
    const code = readCode('src/types/types.ts');
    // Non-vacuous: UserStatus still lives in types.ts.
    expect(USER_STATUS_DECL.test(code)).toBe(true);
    expect(ORDER_STATUS_DECL.test(code)).toBe(false);
  });

  it('src/types/enums.ts declares no UserStatus', () => {
    const code = readCode('src/types/enums.ts');
    // Non-vacuous: OrderStatus still lives in enums.ts.
    expect(ORDER_STATUS_DECL.test(code)).toBe(true);
    expect(USER_STATUS_DECL.test(code)).toBe(false);
  });

  it.each([
    '.babelrc',
    'android/keystore.jks',
    'android/app/src/main/res/xml/network_security.xml',
    'android/app/src/debug/java/com/opendeli/res/xml/network_security.xml',
    'src/components/RemoteImage/RemoteImage.tsx',
    'src/components/StatusBadge/StatusBadge.tsx',
    'src/utilities/imageUri.ts',
    'src/utilities/touch.ts',
  ])('%s does not exist', relativePath => {
    expect(fs.existsSync(path.join(rootDir, relativePath))).toBe(false);
  });
});
