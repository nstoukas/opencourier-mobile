import fs from 'fs';
import path from 'path';

// Row 403: without a small icon of its own, Android shows the colour launcher icon in the status bar as
// a black square. Every notification the app posts names the white one, and so does the manifest for a
// push that Android shows by itself.
describe('Source scan: the status bar icon of every notification (row 403)', () => {
  const srcDir = path.resolve(__dirname, '..');
  const mainDir = path.resolve(__dirname, '../../android/app/src/main');

  const sourceFiles = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        return entry.name === '__mocks__' ? [] : sourceFiles(full);
      }
      return /\.(ts|tsx)$/.test(entry.name) &&
        !/\.test\.(ts|tsx)$/.test(entry.name)
        ? [full]
        : [];
    });

  const posting = sourceFiles(srcDir).filter(file =>
    /\.(displayNotification|createTriggerNotification)\s*\(/.test(
      fs.readFileSync(file, 'utf-8'),
    ),
  );

  it('finds the files that post notifications (the scan is not empty)', () => {
    expect(posting.length).toBeGreaterThanOrEqual(16);
  });

  // Every notification with a channel is an Android one, and each of them must name the icon.
  it.each(posting.map(file => [path.relative(srcDir, file), file]))(
    '%s names the small icon in each of its notifications',
    (_name, file) => {
      const content = fs.readFileSync(file, 'utf-8');
      const blocks = content.split(/\bandroid:\s*\{/).slice(1);
      expect(blocks.length).toBeGreaterThan(0);
      for (const block of blocks) {
        expect(block.slice(0, 700)).toMatch(/smallIcon:\s*SMALL_ICON\b/);
      }
    },
  );

  it('the name is a drawable that exists, in one white colour, and the manifest names it too', () => {
    const { SMALL_ICON } = require('./notifications/smallIcon');
    expect(SMALL_ICON).toBe('ic_notification');

    const drawable = fs.readFileSync(
      path.join(mainDir, `res/drawable/${SMALL_ICON}.xml`),
      'utf-8',
    );
    const colours = [...drawable.matchAll(/fillColor="([^"]+)"/g)].map(
      m => m[1],
    );
    expect(colours.length).toBeGreaterThan(0);
    expect(new Set(colours)).toEqual(new Set(['#FFFFFFFF']));

    const manifest = fs.readFileSync(
      path.join(mainDir, 'AndroidManifest.xml'),
      'utf-8',
    );
    expect(manifest).toMatch(
      /com\.google\.firebase\.messaging\.default_notification_icon"\s+android:resource="@drawable\/ic_notification"/,
    );
  });
});
