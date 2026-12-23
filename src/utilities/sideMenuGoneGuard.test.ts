import fs from 'fs';
import path from 'path';
import en from '@app/localization/en/translations';
import el from '@app/localization/el/translations';
import { Images } from '@app/utilities/images';

// Spec 0088 (AC-16): no unused file, package or word is left from the side menu.

const rootDir = path.resolve(__dirname, '../..');
const srcDir = path.resolve(__dirname, '..');
const read = (file: string) =>
  fs.readFileSync(path.join(rootDir, file), 'utf-8');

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

// Comments may still say "the old side menu"; code may not name it.
const code = (file: string) =>
  fs.readFileSync(file, 'utf-8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

const files = [...sources(srcDir), path.join(rootDir, 'App.tsx')];

describe('the side menu is gone (spec 0088, AC-16)', () => {
  it('the drawer package is out of package.json, the lock file and the licences', () => {
    const { dependencies, devDependencies } = JSON.parse(read('package.json'));
    const names = Object.keys({ ...dependencies, ...devDependencies });
    expect(names).toContain('@react-navigation/bottom-tabs');
    expect(names).not.toContain('@react-navigation/drawer');
    expect(read('yarn.lock')).not.toContain('@react-navigation/drawer');
    expect(read('licenses.json')).not.toContain('@react-navigation/drawer');
  });

  it('no source file names the drawer or the side menu in its code', () => {
    expect(files.length).toBeGreaterThan(60);
    const found = files.filter(file =>
      /drawer|side_?menu|UserStatusSelector|ProfileBadge/i.test(code(file)),
    );
    expect(found.map(file => path.relative(rootDir, file))).toEqual([]);
  });

  it("the menu's files are gone", () => {
    for (const gone of [
      'navigation/drawer',
      'screens/SideMenu',
      'components/SideMenuItemPlain',
      'components/SideMenuItemSwitch',
      'components/UserStatusSelector',
      'components/ProfileBadge',
    ]) {
      const dir = path.join(srcDir, gone);
      expect(fs.existsSync(dir) ? fs.readdirSync(dir) : []).toEqual([]);
    }
  });

  it.each(['hi', 'orders', 'menu_button_a11y_plain'])(
    'the word "%s" is in neither language',
    key => {
      expect(Object.keys(en)).not.toContain(key);
      expect(Object.keys(el)).not.toContain(key);
    },
  );

  it('the new words are as the spec has them', () => {
    expect([en.tab_map, en.tab_more, en.location_permission_off]).toEqual([
      'Map',
      'More',
      'Off. You get no offers.',
    ]);
    expect([el.tab_map, el.tab_more, el.location_permission_off]).toEqual([
      'Χάρτης',
      'Περισσότερα',
      'Κλειστή. Δεν λαμβάνετε προτάσεις.',
    ]);
  });

  // The avatar was drawn only by the menu's ProfileBadge: it goes with it, or something else draws it.
  it('the menu avatar picture is not left unused', () => {
    const drawn = files.some(file => /Images\.Avatar\b/.test(code(file)));
    expect('Avatar' in Images && !drawn).toBe(false);
  });
});
