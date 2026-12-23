import fs from 'fs';
import path from 'path';
import en from './en/translations';
import el from './el/translations';

// Every `translations:<key>` the app names has words in both languages. A missing one draws the key's own
// name on the rider's screen, and a test comparing through i18n.t still passes.
const src = path.resolve(__dirname, '..');

const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sources(file);
    }
    return /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) ? [file] : [];
  });

// A key built from a variable is skipped: its name is followed by `${`, or ends in `_` before a `+`.
const NAMED =
  /['"`]translations:([A-Za-z0-9_]+)(?![A-Za-z0-9_$])(?!['"]\s*\+)/g;

// DatePicker asks for `done`, which neither language has: a gap older than spec 0090.
const OLD_GAPS = ['done'];

// The file without its comment lines, which name keys as examples.
const code = (file: string) =>
  fs.readFileSync(file, 'utf-8').replace(/^\s*\/\/.*$/gm, '');

const used = [
  ...new Set(
    sources(src).flatMap(file =>
      [...code(file).matchAll(NAMED)].map(m => m[1]),
    ),
  ),
].filter(key => !OLD_GAPS.includes(key));

describe('every translation key the app names exists', () => {
  it('finds the keys', () => {
    expect(used.length).toBeGreaterThan(300);
    expect(used).toContain('earnings_pull_to_retry');
  });

  it.each([
    ['en', en],
    ['el', el],
  ])('in %s', (_language, words) => {
    const has = (key: string) =>
      key in words || (`${key}_one` in words && `${key}_other` in words);

    expect(used.filter(key => !has(key))).toEqual([]);
  });
});
