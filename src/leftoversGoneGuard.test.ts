import fs from 'fs';
import path from 'path';

// Spec 0093 (AC-16): after row 339 nothing uses `Alert.alert` or the old colours, and the old parts
// are gone.
const src = __dirname;

const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sources(full);
    }
    return /\.(ts|tsx|js)$/.test(entry.name) && !/\.test\./.test(entry.name)
      ? [full]
      : [];
  });

// Comments may still name what the app no longer does.
const code = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\/|(?<!:)\/\/[^\n]*/g, '');
const POP_UP = /\bAlert\s*\.\s*alert\b/;
const OLD_COLOURS = /styles\/colors['"]|from\s+['"]\.\/colors['"]/;

// The app's root component stands outside src.
const files = [...sources(src), path.resolve(src, '../App.tsx')];
const found = (pattern: RegExp) =>
  files
    .filter(file => pattern.test(code(fs.readFileSync(file, 'utf-8'))))
    .map(file => path.relative(src, file));

describe('the leftovers are gone (spec 0093, AC-16)', () => {
  it('reads the source files, tests left out', () => {
    expect(files.length).toBeGreaterThan(200);
    expect(files.map(file => path.relative(src, file))).toEqual(
      expect.arrayContaining([
        'screens/Sos/SosScreen.tsx',
        path.join('..', 'App.tsx'),
      ]),
    );
    expect(files.filter(file => /\.test\./.test(file))).toEqual([]);
  });

  it('the patterns catch what they are for', () => {
    expect(POP_UP.test(code("Alert.alert('x');"))).toBe(true);
    expect(POP_UP.test(code('// Alert.alert is gone'))).toBe(false);
    expect(
      OLD_COLOURS.test(code("import { Colors } from '@app/styles/colors';")),
    ).toBe(true);
  });

  it('no source file uses Alert.alert', () => {
    expect(found(POP_UP)).toEqual([]);
  });

  it('no source file imports the old colours', () => {
    expect(found(OLD_COLOURS)).toEqual([]);
  });

  it.each([
    'styles/colors.ts',
    'utilities/styles.ts',
    'utilities/images.ts',
    'components/BackNavButton',
    'components/Toast',
    'components/StatusPopup',
    'screens/StatusPopup',
    'navigation/modalCallbacks.ts',
    'components/SessionEndedNotice',
    'screens/auth/AuthFrame.tsx',
    'screens/auth/auth.styles.ts',
    'screens/auth/showAuthError.ts',
    'assets/icons',
  ])('%s does not exist', gone => {
    const full = path.join(src, gone);
    // An empty folder left behind holds nothing.
    const holds = fs.existsSync(full)
      ? fs.statSync(full).isFile() || fs.readdirSync(full).length > 0
      : false;
    expect(holds).toBe(false);
  });

  it('the old logo badge is nowhere', () => {
    expect(found(/LogoBadge/)).toEqual([]);
    expect(fs.readdirSync(path.join(src, 'assets/images'))).toEqual([
      'opencourier-sign.png',
    ]);
  });
});
