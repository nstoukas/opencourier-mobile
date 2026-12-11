import fs from 'fs';
import path from 'path';

// Scope row 216 (docs/scope/courier-app.md): the Android app stays upright on both
// MainActivity and OfferAlertActivity, and iPhone keeps its portrait-only setting in Info.plist.
// This guard reads both native config files directly so the orientation lock cannot be dropped unseen.

// Describes one <activity ...> opening tag found in AndroidManifest.xml.
interface ActivityOrientation {
  name: string;
  orientations: string[];
}

// Removes XML comments (<!-- ... -->) so a comment mentioning "portrait" never satisfies a check.
function stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, '');
}

// Extracts every <activity ...> opening tag from an Android manifest, returning its android:name
// and every android:screenOrientation attribute declared on that exact tag.
function readActivityOrientations(manifestXml: string): ActivityOrientation[] {
  const withoutComments = stripXmlComments(manifestXml);
  // Lookahead (?=[\s/>]) matches <activity ...> while ignoring <activity-alias ...>.
  const openingTags = withoutComments.match(/<activity(?=[\s/>])[^>]*>/g) ?? [];

  return openingTags.map(tag => {
    const nameMatch = /(?:^|\s)android:name\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(
      tag,
    );
    const name = nameMatch ? nameMatch[1] ?? nameMatch[2] ?? '' : '';

    // Collect all android:screenOrientation values on this tag so duplicates are caught too.
    const orientations: string[] = [];
    const orientationRegex =
      /(?:^|\s)android:screenOrientation\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let match = orientationRegex.exec(tag);
    while (match !== null) {
      orientations.push(match[1] ?? match[2] ?? '');
      match = orientationRegex.exec(tag);
    }

    return { name, orientations };
  });
}

// Returns the entries listed under iPhone's <key>UISupportedInterfaceOrientations</key> array.
// Returns null if the key is missing, duplicated, or not followed by an <array>; ignores ~ipad.
function readIphoneSupportedOrientations(plistXml: string): string[] | null {
  const withoutComments = stripXmlComments(plistXml);
  const keyOccurrences =
    withoutComments.match(
      /<key>\s*UISupportedInterfaceOrientations\s*<\/key>/g,
    ) ?? [];
  if (keyOccurrences.length !== 1) {
    return null;
  }

  // Matches the exact iPhone key (never UISupportedInterfaceOrientations~ipad) and its <array>.
  const arrayMatch =
    /<key>\s*UISupportedInterfaceOrientations\s*<\/key>\s*(?:<array\s*\/>|<array>([\s\S]*?)<\/array>)/.exec(
      withoutComments,
    );
  if (!arrayMatch) {
    return null;
  }

  const arrayBody = arrayMatch[1] ?? '';
  const values: string[] = [];
  const stringRegex = /<string>([\s\S]*?)<\/string>/g;
  let match = stringRegex.exec(arrayBody);
  while (match !== null) {
    values.push(match[1].trim());
    match = stringRegex.exec(arrayBody);
  }
  return values;
}

describe('Portrait-only orientation lock (Scope row 216)', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const manifestPath = path.join(
    rootDir,
    'android/app/src/main/AndroidManifest.xml',
  );
  const infoPlistPath = path.join(rootDir, 'ios/OpenCourier/Info.plist');

  describe('real native config files', () => {
    it('locks MainActivity to portrait in AndroidManifest.xml', () => {
      const manifest = fs.readFileSync(manifestPath, 'utf-8');
      const mainActivities = readActivityOrientations(manifest).filter(
        activity => activity.name === '.MainActivity',
      );

      expect(mainActivities).toEqual([
        { name: '.MainActivity', orientations: ['portrait'] },
      ]);
    });

    it('locks OfferAlertActivity to portrait in AndroidManifest.xml', () => {
      const manifest = fs.readFileSync(manifestPath, 'utf-8');
      const alertActivities = readActivityOrientations(manifest).filter(
        activity => activity.name === '.OfferAlertActivity',
      );

      expect(alertActivities).toEqual([
        { name: '.OfferAlertActivity', orientations: ['portrait'] },
      ]);
    });

    it('locks every declared activity in AndroidManifest.xml to portrait', () => {
      const manifest = fs.readFileSync(manifestPath, 'utf-8');
      const activities = readActivityOrientations(manifest);

      expect(activities.length).toBeGreaterThanOrEqual(2);
      for (const activity of activities) {
        expect(activity.orientations).toEqual(['portrait']);
      }
    });

    it('keeps iPhone portrait-only in ios/OpenCourier/Info.plist', () => {
      const plist = fs.readFileSync(infoPlistPath, 'utf-8');

      // Only the iPhone UISupportedInterfaceOrientations list is pinned; ~ipad is out of scope.
      expect(readIphoneSupportedOrientations(plist)).toEqual([
        'UIInterfaceOrientationPortrait',
      ]);
    });
  });

  describe('Android manifest parser checks', () => {
    const validManifestSample = `
      <manifest xmlns:android="http://schemas.android.com/apk/res/android">
        <application>
          <activity
            android:name=".MainActivity"
            android:screenOrientation="portrait"
            android:exported="true">
            <intent-filter />
          </activity>
          <activity
            android:name=".OfferAlertActivity"
            android:screenOrientation="portrait"
            android:exported="false" />
        </application>
      </manifest>
    `;

    it('reads portrait on both open-and-close and self-closing activity tags', () => {
      expect(readActivityOrientations(validManifestSample)).toEqual([
        { name: '.MainActivity', orientations: ['portrait'] },
        { name: '.OfferAlertActivity', orientations: ['portrait'] },
      ]);
    });

    it('reports missing orientation on MainActivity even when OfferAlertActivity still has it', () => {
      const withoutMainLock = validManifestSample.replace(
        'android:screenOrientation="portrait"',
        '',
      );
      const activities = readActivityOrientations(withoutMainLock);

      expect(
        activities.find(activity => activity.name === '.MainActivity')
          ?.orientations,
      ).toEqual([]);
      expect(
        activities.find(activity => activity.name === '.OfferAlertActivity')
          ?.orientations,
      ).toEqual(['portrait']);
    });

    it('reports missing orientation on OfferAlertActivity even when MainActivity still has it', () => {
      const withoutAlertLock = validManifestSample.replace(
        /(android:name="\.OfferAlertActivity"[\s\S]*?)android:screenOrientation="portrait"/,
        '$1',
      );
      const activities = readActivityOrientations(withoutAlertLock);

      expect(
        activities.find(activity => activity.name === '.MainActivity')
          ?.orientations,
      ).toEqual(['portrait']);
      expect(
        activities.find(activity => activity.name === '.OfferAlertActivity')
          ?.orientations,
      ).toEqual([]);
    });

    it.each(['sensorLandscape', 'unspecified', 'fullSensor', 'landscape'])(
      'reads non-portrait android:screenOrientation="%s" so it fails the portrait assertion',
      wrongValue => {
        const mutated = validManifestSample.replace(
          'android:screenOrientation="portrait"',
          `android:screenOrientation="${wrongValue}"`,
        );
        const mainActivity = readActivityOrientations(mutated).find(
          activity => activity.name === '.MainActivity',
        );

        expect(mainActivity?.orientations).toEqual([wrongValue]);
        expect(mainActivity?.orientations).not.toEqual(['portrait']);
      },
    );

    it('catches when portrait moves from MainActivity to a different activity', () => {
      const movedManifest = `
        <manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <application>
            <activity android:name=".MainActivity" android:exported="true" />
            <activity
              android:name=".OtherActivity"
              android:screenOrientation="portrait" />
          </application>
        </manifest>
      `;
      const mainActivity = readActivityOrientations(movedManifest).find(
        activity => activity.name === '.MainActivity',
      );

      expect(mainActivity?.orientations).toEqual([]);
    });

    it('does not let comments mentioning portrait or a commented-out activity satisfy the check', () => {
      const commentOnlyManifest = `
        <manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <application>
            <!-- Row 216: android:screenOrientation="portrait" -->
            <!--
              <activity android:name=".MainActivity" android:screenOrientation="portrait" />
            -->
            <activity android:name=".MainActivity" android:exported="true" />
            <!-- portrait only -->
            <activity android:name=".OfferAlertActivity" android:exported="false" />
          </application>
        </manifest>
      `;

      expect(readActivityOrientations(commentOnlyManifest)).toEqual([
        { name: '.MainActivity', orientations: [] },
        { name: '.OfferAlertActivity', orientations: [] },
      ]);
    });

    it('ignores <activity-alias> tags and does not bleed attributes across sibling activities', () => {
      const manifestWithAlias = `
        <manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <application>
            <activity-alias
              android:name=".MainActivity"
              android:screenOrientation="portrait" />
            <activity android:name=".MainActivity" android:exported="true" />
            <activity
              android:name=".OfferAlertActivity"
              android:screenOrientation="portrait" />
          </application>
        </manifest>
      `;

      expect(readActivityOrientations(manifestWithAlias)).toEqual([
        { name: '.MainActivity', orientations: [] },
        { name: '.OfferAlertActivity', orientations: ['portrait'] },
      ]);
    });

    it('records duplicate android:screenOrientation attributes on the same activity', () => {
      const duplicateAttrManifest = `
        <manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <application>
            <activity
              android:name=".MainActivity"
              android:screenOrientation="portrait"
              android:screenOrientation="fullSensor" />
          </application>
        </manifest>
      `;

      expect(readActivityOrientations(duplicateAttrManifest)).toEqual([
        { name: '.MainActivity', orientations: ['portrait', 'fullSensor'] },
      ]);
    });
  });

  describe('iOS Info.plist parser checks', () => {
    const validPlistSample = `
      <?xml version="1.0" encoding="UTF-8"?>
      <plist version="1.0">
      <dict>
        <key>UISupportedInterfaceOrientations</key>
        <array>
          <string>UIInterfaceOrientationPortrait</string>
        </array>
        <key>UISupportedInterfaceOrientations~ipad</key>
        <array>
          <string>UIInterfaceOrientationLandscapeLeft</string>
          <string>UIInterfaceOrientationLandscapeRight</string>
          <string>UIInterfaceOrientationPortrait</string>
        </array>
      </dict>
      </plist>
    `;

    it('reads only the iPhone UISupportedInterfaceOrientations list and ignores ~ipad', () => {
      expect(readIphoneSupportedOrientations(validPlistSample)).toEqual([
        'UIInterfaceOrientationPortrait',
      ]);
    });

    it.each([
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
      'UIInterfaceOrientationPortraitUpsideDown',
    ])('detects when %s is added to the iPhone orientation list', extra => {
      const withExtra = validPlistSample.replace(
        '<string>UIInterfaceOrientationPortrait</string>',
        `<string>UIInterfaceOrientationPortrait</string>\n          <string>${extra}</string>`,
      );

      expect(readIphoneSupportedOrientations(withExtra)).toEqual([
        'UIInterfaceOrientationPortrait',
        extra,
      ]);
    });

    it('returns null when UISupportedInterfaceOrientations is missing', () => {
      const ipadOnlyPlist = `
        <plist version="1.0">
        <dict>
          <key>UISupportedInterfaceOrientations~ipad</key>
          <array>
            <string>UIInterfaceOrientationPortrait</string>
          </array>
        </dict>
        </plist>
      `;

      expect(readIphoneSupportedOrientations(ipadOnlyPlist)).toBeNull();
    });

    it('returns an empty list when UISupportedInterfaceOrientations has an empty array', () => {
      const emptyArrayPlist = `
        <plist version="1.0">
        <dict>
          <key>UISupportedInterfaceOrientations</key>
          <array />
        </dict>
        </plist>
      `;

      expect(readIphoneSupportedOrientations(emptyArrayPlist)).toEqual([]);
    });

    it('ignores a commented-out portrait entry in Info.plist', () => {
      const commentedPlist = `
        <plist version="1.0">
        <dict>
          <!--
            <key>UISupportedInterfaceOrientations</key>
            <array>
              <string>UIInterfaceOrientationPortrait</string>
            </array>
          -->
          <key>UISupportedInterfaceOrientations</key>
          <array>
            <!-- <string>UIInterfaceOrientationPortrait</string> -->
            <string>UIInterfaceOrientationLandscapeLeft</string>
          </array>
        </dict>
        </plist>
      `;

      expect(readIphoneSupportedOrientations(commentedPlist)).toEqual([
        'UIInterfaceOrientationLandscapeLeft',
      ]);
    });
  });
});
