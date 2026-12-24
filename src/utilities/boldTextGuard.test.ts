import fs from 'fs';
import path from 'path';

// Row 353: with the phone's "Bold text" on, the last word of some texts was cut off. Every screen of our own (an Android
// "activity") therefore ignores that setting, and has to ask for it in attachBaseContext: later is too late, Android
// throws. Jest runs no Kotlin, so this reads the manifest and the sources, and a new activity cannot be forgotten.

const MAIN = path.resolve(__dirname, '../../android/app/src/main');
const PACKAGE = 'com.opendeli';

// The activities the manifest declares, by full name. Comments and <activity-alias> are left out.
function activitiesIn(manifest: string): string[] {
  const tags =
    manifest
      .replace(/<!--[\s\S]*?-->/g, '')
      .match(/<activity(?=[\s/>])[^>]*>/g) ?? [];
  return tags.map(tag => {
    const name = /\sandroid:name="([^"]*)"/.exec(tag)?.[1] ?? '';
    return name.startsWith('.') ? PACKAGE + name : name;
  });
}

// What stands between the braces of `fun attachBaseContext`, comments left out; empty when there is none.
function attachBaseContextBody(kotlin: string): string {
  const code = kotlin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const start = /override fun attachBaseContext\([^)]*\)\s*\{/.exec(code);
  if (!start) {
    return '';
  }
  const from = start.index + start[0].length;
  let depth = 1;
  let end = from;
  while (depth > 0 && end < code.length) {
    depth += code[end] === '{' ? 1 : code[end] === '}' ? -1 : 0;
    end += 1;
  }
  return code.slice(from, end - 1);
}

const ignoresBoldText = (kotlin: string) =>
  /^\s*ignoreBoldTextSetting\(\)\s*$/m.test(attachBaseContextBody(kotlin));

describe("the phone's bold text cuts no words (row 353)", () => {
  const ours = activitiesIn(
    fs.readFileSync(path.join(MAIN, 'AndroidManifest.xml'), 'utf8'),
  ).filter(name => name.startsWith(`${PACKAGE}.`));

  it('finds the two activities of our own', () => {
    expect(ours).toEqual(
      expect.arrayContaining([
        `${PACKAGE}.MainActivity`,
        `${PACKAGE}.OfferAlertActivity`,
      ]),
    );
  });

  it.each(ours)('%s ignores the setting in attachBaseContext', name => {
    const file = path.join(MAIN, 'java', `${name.replace(/\./g, '/')}.kt`);

    expect(ignoresBoldText(fs.readFileSync(file, 'utf8'))).toBe(true);
  });

  it('ignoring it means the weight adjustment is set to 0', () => {
    const helper = fs.readFileSync(
      path.join(MAIN, 'java/com/opendeli/BoldText.kt'),
      'utf8',
    );

    expect(helper).toMatch(
      /applyOverrideConfiguration\(Configuration\(\)\.apply \{ fontWeightAdjustment = 0 \}\)/,
    );
  });

  it.each([
    [
      'called in onCreate',
      'override fun attachBaseContext(c: Context?) { super.attachBaseContext(c) }\noverride fun onCreate(b: Bundle?) {\n  ignoreBoldTextSetting()\n}',
    ],
    [
      'commented out',
      'override fun attachBaseContext(c: Context?) {\n  // ignoreBoldTextSetting()\n}',
    ],
    ['never called', 'class NewActivity : ReactActivity() {}'],
  ])('would notice it %s', (_what, kotlin) => {
    expect(ignoresBoldText(kotlin)).toBe(false);
  });
});
