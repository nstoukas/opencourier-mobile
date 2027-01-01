import fs from 'fs';
import path from 'path';

/**
 * Scope row 434 guard ('The rider app ships small'):
 * Pins the Android build settings, alert sounds, ProGuard settings (-dontobfuscate and
 * proguard-android.txt), removed libraries, and pre-bundle cleanup so a later edit cannot
 * quietly bloat the APK or silence an offer.
 *
 * Every helper strips comments first so a commented-out line never satisfies a check.
 */

const REMOVED_PACKAGES = [
  '@thevsstech/react-native-skeleton',
  'react-native-linear-gradient',
  'patch-package',
] as const;

interface CheckResult {
  valid: boolean;
  reason?: string;
}

// Removes /* ... */ and // ... comments while keeping string literals intact.
function stripCodeComments(code: string): string {
  return code.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    match => (match.startsWith('/') ? '' : match),
  );
}

function stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, '');
}

// Strips `# ...` comments from ProGuard or properties files and returns non-empty lines.
function activeHashLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map(line => line.replace(/#.*/, '').trim())
    .filter(Boolean);
}

// Walks from an opening `{` to its matching `}`, ignoring braces inside string literals.
function extractBraceBody(
  code: string,
  openBraceIndex: number,
): { body: string; endIndex: number } | null {
  if (code[openBraceIndex] !== '{') {
    return null;
  }
  let depth = 1;
  let i = openBraceIndex + 1;
  let quote: string | null = null;
  while (i < code.length && depth > 0) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
    }
    i++;
  }
  if (depth !== 0) {
    return null;
  }
  return { body: code.substring(openBraceIndex + 1, i - 1), endIndex: i };
}

// Finds `<name> { ... }` (ignoring braces inside quotes) and returns the text inside the braces.
function extractNamedBlock(code: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*\\{`).exec(code);
  if (!match) {
    return null;
  }
  const openBrace = match.index + match[0].length - 1;
  return extractBraceBody(code, openBrace)?.body ?? null;
}

function extractQuotedStrings(text: string): string[] {
  const values: string[] = [];
  const re = /['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    values.push(match[1]);
  }
  return values;
}

function extractReleaseBlock(gradleContent: string): string | null {
  const cleaned = stripCodeComments(gradleContent);
  const androidBlock = extractNamedBlock(cleaned, 'android');
  if (!androidBlock) {
    return null;
  }
  const buildTypes = extractNamedBlock(androidBlock, 'buildTypes');
  if (!buildTypes) {
    return null;
  }
  return extractNamedBlock(buildTypes, 'release');
}

function extractDefaultConfigBlock(gradleContent: string): string | null {
  const cleaned = stripCodeComments(gradleContent);
  const androidBlock = extractNamedBlock(cleaned, 'android');
  if (!androidBlock) {
    return null;
  }
  return extractNamedBlock(androidBlock, 'defaultConfig');
}

// 1. Reads abiFilters from buildTypes.release.ndk only (never buildTypes.measure).
function validateReleaseAbiFilters(gradleContent: string): CheckResult {
  const releaseBlock = extractReleaseBlock(gradleContent);
  if (!releaseBlock) {
    return { valid: false, reason: 'buildTypes.release block not found' };
  }
  const ndkBlock = extractNamedBlock(releaseBlock, 'ndk');
  if (!ndkBlock) {
    return {
      valid: false,
      reason: 'ndk block not found inside buildTypes.release',
    };
  }

  const abis: string[] = [];
  const re = /\babiFilters?\b([^\n;{}]+)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(ndkBlock)) !== null) {
    abis.push(...extractQuotedStrings(match[1]));
  }

  const sorted = [...abis].sort();
  if (
    sorted.length !== 2 ||
    sorted[0] !== 'arm64-v8a' ||
    sorted[1] !== 'armeabi-v7a'
  ) {
    return {
      valid: false,
      reason: `release ndk abiFilters must be exactly armeabi-v7a and arm64-v8a, got [${abis.join(
        ', ',
      )}]`,
    };
  }

  // defaultConfig abiFilters would also apply to release and could pull emulator chips back in.
  const defaultConfig = extractDefaultConfigBlock(gradleContent) ?? '';
  if (/\babiFilters?\b/.test(defaultConfig)) {
    return {
      valid: false,
      reason: 'defaultConfig must not set abiFilters (keep them in release)',
    };
  }

  return { valid: true };
}

// 2. Checks R8 is on (minifyEnabled true) and shrinkResources is false in buildTypes.release.
function validateReleaseR8AndShrinkResources(
  gradleContent: string,
): CheckResult {
  const releaseBlock = extractReleaseBlock(gradleContent);
  if (!releaseBlock) {
    return { valid: false, reason: 'buildTypes.release block not found' };
  }

  const valuesOf = (propPattern: string): string[] => {
    const found: string[] = [];
    const re = new RegExp(`\\b(?:${propPattern})\\s*(?:=\\s*)?([^\\s;]+)`, 'g');
    let match: RegExpExecArray | null;
    while ((match = re.exec(releaseBlock)) !== null) {
      found.push(match[1]);
    }
    return found;
  };

  const minifyValues = valuesOf('minifyEnabled|isMinifyEnabled');
  if (minifyValues.length === 0 || minifyValues.some(v => v !== 'true')) {
    return {
      valid: false,
      reason: `buildTypes.release must set minifyEnabled true, got [${minifyValues.join(
        ', ',
      )}]`,
    };
  }

  const shrinkValues = valuesOf('shrinkResources|isShrinkResources');
  if (shrinkValues.length === 0 || shrinkValues.some(v => v !== 'false')) {
    return {
      valid: false,
      reason: `buildTypes.release must set shrinkResources false, got [${shrinkValues.join(
        ', ',
      )}]`,
    };
  }

  return { valid: true };
}

// 3. Checks TypeScript notification code still passes the expected raw sound name to notifee.
function codeRequestsNotifeeSound(source: string, soundName: string): boolean {
  const cleaned = stripCodeComments(source);
  const direct = new RegExp(`\\bsound\\s*:\\s*['"]${soundName}['"]`);
  if (direct.test(cleaned)) {
    return true;
  }

  // Also allow `const SOUND_CONST = '<soundName>'` followed by `sound: SOUND_CONST`.
  const constRe = new RegExp(
    `\\b(?:const|let|var)\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\s*=\\s*['"]${soundName}['"]`,
    'g',
  );
  let match: RegExpExecArray | null;
  while ((match = constRe.exec(cleaned)) !== null) {
    const identifier = match[1];
    if (new RegExp(`\\bsound\\s*:\\s*${identifier}\\b`).test(cleaned)) {
      return true;
    }
  }
  return false;
}

// 4. Checks nothing compresses native libraries in Gradle files or Android manifests.
function validateUncompressedNativeLibs(inputs: {
  gradleFiles: Array<{ path: string; content: string }>;
  gradleProperties: string;
  manifests: Array<{ path: string; content: string }>;
}): CheckResult {
  for (const file of inputs.gradleFiles) {
    const cleaned = stripCodeComments(file.content);
    if (/\buseLegacyPackaging\s*(?:=\s*)?true\b/.test(cleaned)) {
      return {
        valid: false,
        reason: `${file.path} sets useLegacyPackaging true`,
      };
    }
  }

  for (const line of activeHashLines(inputs.gradleProperties)) {
    if (/\buseLegacyPackaging\s*=\s*true\b/i.test(line)) {
      return {
        valid: false,
        reason: 'android/gradle.properties sets useLegacyPackaging=true',
      };
    }
    if (
      /android\.bundle\.enableUncompressedNativeLibs\s*=\s*false\b/i.test(line)
    ) {
      return {
        valid: false,
        reason:
          'android/gradle.properties disables uncompressed native libraries',
      };
    }
  }

  for (const manifest of inputs.manifests) {
    const cleaned = stripXmlComments(manifest.content);
    if (/\bextractNativeLibs\s*=\s*["']true["']/i.test(cleaned)) {
      return {
        valid: false,
        reason: `${manifest.path} sets extractNativeLibs="true"`,
      };
    }
  }

  return { valid: true };
}

// 5. Checks minSdkVersion is 24 and defaultConfig keeps only en and el library texts.
function validateMinSdkAndLocales(
  rootGradleContent: string,
  appGradleContent: string,
): CheckResult {
  const rootCleaned = stripCodeComments(rootGradleContent);
  const buildscript = extractNamedBlock(rootCleaned, 'buildscript');
  const extBlock = buildscript ? extractNamedBlock(buildscript, 'ext') : null;
  if (!extBlock) {
    return {
      valid: false,
      reason: 'buildscript.ext block not found in android/build.gradle',
    };
  }

  const rootMinSdkMatches: string[] = [];
  const rootMinSdkRe = /\bminSdkVersion\s*=\s*([^\s;]+)/g;
  let match: RegExpExecArray | null;
  while ((match = rootMinSdkRe.exec(extBlock)) !== null) {
    rootMinSdkMatches.push(match[1]);
  }
  if (
    rootMinSdkMatches.length === 0 ||
    rootMinSdkMatches.some(v => v !== '24')
  ) {
    return {
      valid: false,
      reason: `android/build.gradle minSdkVersion must be 24, got [${rootMinSdkMatches.join(
        ', ',
      )}]`,
    };
  }

  const defaultConfig = extractDefaultConfigBlock(appGradleContent);
  if (!defaultConfig) {
    return {
      valid: false,
      reason: 'defaultConfig block not found in android/app/build.gradle',
    };
  }

  const appMinSdkMatches: string[] = [];
  const appMinSdkRe = /\b(?:minSdkVersion|minSdk)\s*(?:=\s*)?([^\s;]+)/g;
  while ((match = appMinSdkRe.exec(defaultConfig)) !== null) {
    appMinSdkMatches.push(match[1]);
  }
  if (
    appMinSdkMatches.length === 0 ||
    appMinSdkMatches.some(
      v => v !== '24' && v !== 'rootProject.ext.minSdkVersion',
    )
  ) {
    return {
      valid: false,
      reason: `defaultConfig minSdkVersion must be 24 or rootProject.ext.minSdkVersion, got [${appMinSdkMatches.join(
        ', ',
      )}]`,
    };
  }

  const locales: string[] = [];
  const localeRe = /\b(?:resourceConfigurations|resConfigs)\b([^\n;{}]+)/g;
  while ((match = localeRe.exec(defaultConfig)) !== null) {
    locales.push(...extractQuotedStrings(match[1]));
  }
  const sortedLocales = [...locales].sort();
  if (
    sortedLocales.length !== 2 ||
    sortedLocales[0] !== 'el' ||
    sortedLocales[1] !== 'en'
  ) {
    return {
      valid: false,
      reason: `defaultConfig resourceConfigurations must keep only en and el, got [${locales.join(
        ', ',
      )}]`,
    };
  }

  return { valid: true };
}

// 6. Checks -dontobfuscate is active in proguard-rules.pro and release uses
// proguard-android.txt (never proguard-android-optimize.txt, whose R8 optimiser
// merges and inlines library classes that were never driven with offers).
function validateProguardSettings(
  proguardContent: string,
  appGradleContent: string,
): CheckResult {
  const active = activeHashLines(proguardContent);
  if (!active.includes('-dontobfuscate')) {
    return {
      valid: false,
      reason: '-dontobfuscate is not an active line in proguard-rules.pro',
    };
  }

  // extractReleaseBlock strips /* ... */ and // ... comments first.
  const releaseBlock = extractReleaseBlock(appGradleContent);
  if (!releaseBlock) {
    return { valid: false, reason: 'buildTypes.release block not found' };
  }

  if (/\bproguard-android-optimize\.txt\b/.test(releaseBlock)) {
    return {
      valid: false,
      reason:
        'buildTypes.release must never use proguard-android-optimize.txt (R8 optimiser merges and inlines library classes)',
    };
  }

  if (
    !/\bproguardFiles?\b[^\n;{}]*['"]proguard-android\.txt['"]/.test(
      releaseBlock,
    )
  ) {
    return {
      valid: false,
      reason:
        'buildTypes.release must name proguard-android.txt in proguardFiles',
    };
  }

  if (
    !/\bproguardFiles?\b[^\n;{}]*['"]proguard-rules\.pro['"]/.test(releaseBlock)
  ) {
    return {
      valid: false,
      reason: 'buildTypes.release does not include proguard-rules.pro',
    };
  }

  return { valid: true };
}

// 7. Finds yarn.lock top-level entry header lines resolving a given package name.
// Ignores indented lines (such as peerDependencies) and comments.
function findYarnLockEntryHeaders(
  lockContent: string,
  packageName: string,
): string[] {
  const matches: string[] = [];
  const prefix = `${packageName}@`;

  for (const rawLine of lockContent.split(/\r?\n/)) {
    // Entry headers start at column 0 (no leading whitespace), are not comments, and end with `:`.
    if (!rawLine || /^\s|#/.test(rawLine) || !rawLine.endsWith(':')) {
      continue;
    }
    const headerBody = rawLine
      .slice(0, -1)
      .trim()
      .replace(/^"(.*)"$/, '$1');
    const descriptors = headerBody.split(',').map(part => part.trim());
    if (descriptors.some(desc => desc.startsWith(prefix))) {
      matches.push(rawLine);
    }
  }
  return matches;
}

// Extracts module specifiers from import/export/require/declare module in comment-stripped source.
function findRemovedPackageImports(
  source: string,
  packages: readonly string[],
): string[] {
  const cleaned = stripCodeComments(source);
  const specifiers: string[] = [];
  const re =
    /(?:\b(?:import|export)\b[^;'\n]*?\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|\bdeclare\s+module\s+)['"]([^'"]+)['"]/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(cleaned)) !== null) {
    const spec = match[1];
    if (packages.some(pkg => spec === pkg || spec.startsWith(`${pkg}/`))) {
      specifiers.push(spec);
    }
  }
  return specifiers;
}

// 8. Checks the Gradle hook that empties React Native's bundle picture folder before each build.
function validateBundleResourcesCleanup(gradleContent: string): CheckResult {
  const cleaned = stripCodeComments(gradleContent);
  const matchingRe = /\btasks\.matching\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = matchingRe.exec(cleaned)) !== null) {
    const filterOpen = match.index + match[0].length - 1;
    const filterBlock = extractBraceBody(cleaned, filterOpen);
    if (!filterBlock) {
      continue;
    }

    const afterFilter = cleaned.substring(filterBlock.endIndex);
    const configMatch = /^\s*\.\s*configureEach\s*\{/.exec(afterFilter);
    if (!configMatch) {
      continue;
    }

    const configOpen =
      filterBlock.endIndex + configMatch.index + configMatch[0].length - 1;
    const configBlock = extractBraceBody(cleaned, configOpen);
    if (!configBlock) {
      continue;
    }

    // Verify the task filter targets React Native's createBundle*JsAndAssets tasks.
    const regexMatch = /[=]=~\s*\/([^/]+)\//.exec(filterBlock.body);
    let matchesBundleTasks = false;
    if (regexMatch) {
      const taskPattern = new RegExp(`^(?:${regexMatch[1]})$`);
      matchesBundleTasks =
        taskPattern.test('createBundleReleaseJsAndAssets') &&
        taskPattern.test('createBundleDebugJsAndAssets') &&
        taskPattern.test('createBundleMeasureJsAndAssets');
    } else if (
      filterBlock.body.includes('createBundle') &&
      filterBlock.body.includes('JsAndAssets')
    ) {
      matchesBundleTasks = true;
    }

    if (!matchesBundleTasks) {
      continue;
    }

    const doFirstBlock = extractNamedBlock(configBlock.body, 'doFirst');
    if (
      doFirstBlock &&
      /\bdelete\b[\s\S]*\bresourcesDir\b/.test(doFirstBlock)
    ) {
      return { valid: true };
    }
  }

  return {
    valid: false,
    reason:
      'android/app/build.gradle must have a tasks.matching(createBundle*JsAndAssets).configureEach { doFirst { delete ...resourcesDir... } } step',
  };
}

function listFilesRecursively(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursively(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

describe('Release build size guards (scope row 434)', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const appBuildGradlePath = path.join(rootDir, 'android/app/build.gradle');
  const rootBuildGradlePath = path.join(rootDir, 'android/build.gradle');
  const settingsGradlePath = path.join(rootDir, 'android/settings.gradle');
  const gradlePropsPath = path.join(rootDir, 'android/gradle.properties');
  const proguardPath = path.join(rootDir, 'android/app/proguard-rules.pro');
  const rawResDir = path.join(rootDir, 'android/app/src/main/res/raw');
  const packageJsonPath = path.join(rootDir, 'package.json');
  const yarnLockPath = path.join(rootDir, 'yarn.lock');
  const licensesJsonPath = path.join(rootDir, 'licenses.json');

  describe('real build files on disk', () => {
    it('1. pins release ndk abiFilters to exactly armeabi-v7a and arm64-v8a without being confused by measure', () => {
      const appGradle = fs.readFileSync(appBuildGradlePath, 'utf-8');
      expect(validateReleaseAbiFilters(appGradle)).toEqual({ valid: true });
    });

    it('2. turns R8 on (minifyEnabled true) and keeps shrinkResources false in release', () => {
      const appGradle = fs.readFileSync(appBuildGradlePath, 'utf-8');
      expect(validateReleaseR8AndShrinkResources(appGradle)).toEqual({
        valid: true,
      });
    });

    it('3. keeps both non-empty alert sound files in res/raw and code asking Android for those names', () => {
      const offerRingPath = path.join(rawResDir, 'offer_ring.wav');
      const autoAcceptPath = path.join(rawResDir, 'auto_accept.wav');

      expect(fs.existsSync(offerRingPath)).toBe(true);
      expect(fs.statSync(offerRingPath).size).toBeGreaterThan(0);

      expect(fs.existsSync(autoAcceptPath)).toBe(true);
      expect(fs.statSync(autoAcceptPath).size).toBeGreaterThan(0);

      // Kotlin fallback player for the offer ring.
      const offerAlertModuleKt = fs.readFileSync(
        path.join(
          rootDir,
          'android/app/src/main/java/com/opendeli/OfferAlertModule.kt',
        ),
        'utf-8',
      );
      expect(stripCodeComments(offerAlertModuleKt)).toMatch(
        /\bR\.raw\.offer_ring\b/,
      );

      // TypeScript notifee channels for both sounds.
      const offerAlertTs = fs.readFileSync(
        path.join(rootDir, 'src/services/offerPush/offerAlert.ts'),
        'utf-8',
      );
      const autoAcceptedTs = fs.readFileSync(
        path.join(rootDir, 'src/services/offerPush/autoAccepted.ts'),
        'utf-8',
      );
      expect(codeRequestsNotifeeSound(offerAlertTs, 'offer_ring')).toBe(true);
      expect(codeRequestsNotifeeSound(autoAcceptedTs, 'auto_accept')).toBe(
        true,
      );
    });

    it('4. keeps native libraries uncompressed (no useLegacyPackaging true or extractNativeLibs="true")', () => {
      const gradleFiles = [
        appBuildGradlePath,
        rootBuildGradlePath,
        settingsGradlePath,
      ].map(filePath => ({
        path: path.relative(rootDir, filePath),
        content: fs.readFileSync(filePath, 'utf-8'),
      }));

      const gradleProperties = fs.readFileSync(gradlePropsPath, 'utf-8');

      const androidSrcDir = path.join(rootDir, 'android/app/src');
      const manifestPaths = listFilesRecursively(androidSrcDir).filter(
        filePath => path.basename(filePath) === 'AndroidManifest.xml',
      );
      // Confirm the real main manifest was actually scanned.
      expect(
        manifestPaths.map(p => path.relative(rootDir, p).replace(/\\/g, '/')),
      ).toContain('android/app/src/main/AndroidManifest.xml');

      const manifests = manifestPaths.map(filePath => ({
        path: path.relative(rootDir, filePath),
        content: fs.readFileSync(filePath, 'utf-8'),
      }));

      expect(
        validateUncompressedNativeLibs({
          gradleFiles,
          gradleProperties,
          manifests,
        }),
      ).toEqual({ valid: true });
    });

    it('5. sets minSdkVersion to 24 and keeps only en and el library texts', () => {
      const rootGradle = fs.readFileSync(rootBuildGradlePath, 'utf-8');
      const appGradle = fs.readFileSync(appBuildGradlePath, 'utf-8');
      expect(validateMinSdkAndLocales(rootGradle, appGradle)).toEqual({
        valid: true,
      });
    });

    it('6. keeps -dontobfuscate active and uses proguard-android.txt (never proguard-android-optimize.txt) in release', () => {
      const proguard = fs.readFileSync(proguardPath, 'utf-8');
      const appGradle = fs.readFileSync(appBuildGradlePath, 'utf-8');
      expect(validateProguardSettings(proguard, appGradle)).toEqual({
        valid: true,
      });
    });

    it('7. keeps removed packages out of package.json, yarn.lock entry headers, licenses.json, and source imports', () => {
      const pkgJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };

      const depSections = [
        pkgJson.dependencies ?? {},
        pkgJson.devDependencies ?? {},
        pkgJson.peerDependencies ?? {},
        pkgJson.optionalDependencies ?? {},
      ];
      for (const removed of REMOVED_PACKAGES) {
        for (const section of depSections) {
          expect(section).not.toHaveProperty(removed);
        }
        for (const scriptValue of Object.values(pkgJson.scripts ?? {})) {
          expect(scriptValue).not.toContain(removed);
        }
      }

      // Check yarn.lock entry headers, not bare word mentions.
      const lockContent = fs.readFileSync(yarnLockPath, 'utf-8');
      for (const removed of REMOVED_PACKAGES) {
        expect(findYarnLockEntryHeaders(lockContent, removed)).toEqual([]);
      }

      // Check licenses.json keys (`<name>@<version>`).
      const licenses = JSON.parse(
        fs.readFileSync(licensesJsonPath, 'utf-8'),
      ) as Record<string, unknown>;
      const licenseKeys = Object.keys(licenses);
      expect(licenseKeys.length).toBeGreaterThan(0);
      for (const removed of REMOVED_PACKAGES) {
        const offendingKeys = licenseKeys.filter(
          key => key === removed || key.startsWith(`${removed}@`),
        );
        expect(offendingKeys).toEqual([]);
      }

      // Check no non-test source file imports or declares any of the removed packages.
      const srcDir = path.join(rootDir, 'src');
      const sourceFiles = [
        ...listFilesRecursively(srcDir).filter(
          filePath =>
            /\.(ts|tsx|js|jsx)$/.test(filePath) &&
            !/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath),
        ),
        path.join(rootDir, 'App.tsx'),
      ].filter(filePath => fs.existsSync(filePath));

      expect(sourceFiles.length).toBeGreaterThan(100);

      const offendingImports: string[] = [];
      for (const filePath of sourceFiles) {
        const content = fs.readFileSync(filePath, 'utf-8');
        const found = findRemovedPackageImports(content, REMOVED_PACKAGES);
        if (found.length > 0) {
          offendingImports.push(
            `${path.relative(rootDir, filePath)}: ${found.join(', ')}`,
          );
        }
      }
      expect(offendingImports).toEqual([]);
    });

    it('8. keeps the Gradle step that empties the bundle picture folder before each build', () => {
      const appGradle = fs.readFileSync(appBuildGradlePath, 'utf-8');
      expect(validateBundleResourcesCleanup(appGradle)).toEqual({
        valid: true,
      });
    });
  });

  describe('guard catches broken inputs and ignores comments', () => {
    const validAppGradle = `
      android {
          defaultConfig {
              minSdkVersion rootProject.ext.minSdkVersion
              resourceConfigurations += ['en', 'el']
          }
          buildTypes {
              release {
                  minifyEnabled true
                  proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
                  shrinkResources false
                  ndk { abiFilters 'armeabi-v7a', 'arm64-v8a' }
              }
              measure {
                  initWith release
                  ndk { abiFilters 'x86_64' }
              }
          }
      }
      tasks.matching { it.name ==~ /createBundle.+JsAndAssets/ }.configureEach { bundle ->
          doFirst { delete bundle.resourcesDir.get().asFile }
      }
    `;

    const validRootGradle = `
      buildscript {
          ext {
              minSdkVersion = 24
          }
      }
    `;

    it('1. catches extra, missing, or commented-out abiFilters in release while allowing x86_64 in measure', () => {
      expect(validateReleaseAbiFilters(validAppGradle)).toEqual({
        valid: true,
      });

      const withX86InRelease = validAppGradle.replace(
        "abiFilters 'armeabi-v7a', 'arm64-v8a'",
        "abiFilters 'armeabi-v7a', 'arm64-v8a', 'x86_64'",
      );
      expect(validateReleaseAbiFilters(withX86InRelease).valid).toBe(false);

      const commentedOut = validAppGradle.replace(
        "ndk { abiFilters 'armeabi-v7a', 'arm64-v8a' }",
        "// ndk { abiFilters 'armeabi-v7a', 'arm64-v8a' }",
      );
      expect(validateReleaseAbiFilters(commentedOut).valid).toBe(false);
    });

    it('2. catches disabled R8, enabled shrinkResources, or commented-out flags in release', () => {
      expect(validateReleaseR8AndShrinkResources(validAppGradle)).toEqual({
        valid: true,
      });

      const minifyOff = validAppGradle.replace(
        'minifyEnabled true',
        'minifyEnabled false',
      );
      expect(validateReleaseR8AndShrinkResources(minifyOff).valid).toBe(false);

      const minifyCommented = validAppGradle.replace(
        'minifyEnabled true',
        '/* minifyEnabled true */',
      );
      expect(validateReleaseR8AndShrinkResources(minifyCommented).valid).toBe(
        false,
      );

      const shrinkOn = validAppGradle.replace(
        'shrinkResources false',
        'shrinkResources true',
      );
      expect(validateReleaseR8AndShrinkResources(shrinkOn).valid).toBe(false);

      const shrinkCommented = validAppGradle.replace(
        'shrinkResources false',
        '// shrinkResources false',
      );
      expect(validateReleaseR8AndShrinkResources(shrinkCommented).valid).toBe(
        false,
      );
    });

    it('3. ignores commented-out sound names in TypeScript notification code', () => {
      expect(
        codeRequestsNotifeeSound(
          "const S = 'offer_ring'; createChannel({ sound: S });",
          'offer_ring',
        ),
      ).toBe(true);
      expect(
        codeRequestsNotifeeSound(
          "// const S = 'offer_ring';\ncreateChannel({ sound: 'other' });",
          'offer_ring',
        ),
      ).toBe(false);
    });

    it('4. catches active useLegacyPackaging true and extractNativeLibs="true", ignoring comments', () => {
      const commentedSafe = validateUncompressedNativeLibs({
        gradleFiles: [
          {
            path: 'android/app/build.gradle',
            content: '// jniLibs { useLegacyPackaging = true }',
          },
        ],
        gradleProperties: '# useLegacyPackaging=true',
        manifests: [
          {
            path: 'android/app/src/main/AndroidManifest.xml',
            content: '<!-- android:extractNativeLibs="true" --><application />',
          },
        ],
      });
      expect(commentedSafe).toEqual({ valid: true });

      const legacyPackagingOn = validateUncompressedNativeLibs({
        gradleFiles: [
          {
            path: 'android/app/build.gradle',
            content: 'packagingOptions { jniLibs { useLegacyPackaging true } }',
          },
        ],
        gradleProperties: '',
        manifests: [],
      });
      expect(legacyPackagingOn.valid).toBe(false);

      const extractLibsOn = validateUncompressedNativeLibs({
        gradleFiles: [],
        gradleProperties: '',
        manifests: [
          {
            path: 'android/app/src/main/AndroidManifest.xml',
            content: '<application android:extractNativeLibs="true" />',
          },
        ],
      });
      expect(extractLibsOn.valid).toBe(false);
    });

    it('5. catches wrong minSdkVersion or extra/commented resourceConfigurations', () => {
      expect(validateMinSdkAndLocales(validRootGradle, validAppGradle)).toEqual(
        { valid: true },
      );

      const oldMinSdk = validRootGradle.replace(
        'minSdkVersion = 24',
        'minSdkVersion = 23',
      );
      expect(validateMinSdkAndLocales(oldMinSdk, validAppGradle).valid).toBe(
        false,
      );

      const extraLocale = validAppGradle.replace(
        "['en', 'el']",
        "['en', 'el', 'fr']",
      );
      expect(validateMinSdkAndLocales(validRootGradle, extraLocale).valid).toBe(
        false,
      );

      const commentedLocales = validAppGradle.replace(
        "resourceConfigurations += ['en', 'el']",
        "// resourceConfigurations += ['en', 'el']",
      );
      expect(
        validateMinSdkAndLocales(validRootGradle, commentedLocales).valid,
      ).toBe(false);
    });

    it('6. rejects commented-out -dontobfuscate, missing proguard-android.txt, or proguard-android-optimize.txt in release', () => {
      const activeProguard = '# keep names\n-dontobfuscate\n';
      expect(validateProguardSettings(activeProguard, validAppGradle)).toEqual({
        valid: true,
      });

      // A comment mentioning proguard-android-optimize.txt must not trigger a false failure.
      const optimizeInCommentOnly = validAppGradle.replace(
        'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"',
        '// Do not switch to proguard-android-optimize.txt\nproguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"',
      );
      expect(
        validateProguardSettings(activeProguard, optimizeInCommentOnly),
      ).toEqual({ valid: true });

      expect(
        validateProguardSettings('# -dontobfuscate\n', validAppGradle).valid,
      ).toBe(false);

      const withOptimize = validAppGradle.replace(
        'proguard-android.txt',
        'proguard-android-optimize.txt',
      );
      expect(
        validateProguardSettings(activeProguard, withOptimize).valid,
      ).toBe(false);

      // Commenting out the safe line while using the optimising one must still fail.
      const safeCommentedOptimizeActive = validAppGradle.replace(
        'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"',
        '// proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"\nproguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"',
      );
      expect(
        validateProguardSettings(activeProguard, safeCommentedOptimizeActive)
          .valid,
      ).toBe(false);

      // Naming both defaults at once must still fail because optimize is forbidden.
      const withBothDefaults = validAppGradle.replace(
        'proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"',
        'proguardFiles getDefaultProguardFile("proguard-android.txt"), getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"',
      );
      expect(
        validateProguardSettings(activeProguard, withBothDefaults).valid,
      ).toBe(false);

      const missingDefaultFile = validAppGradle.replace(
        'getDefaultProguardFile("proguard-android.txt"), ',
        '',
      );
      expect(
        validateProguardSettings(activeProguard, missingDefaultFile).valid,
      ).toBe(false);

      const missingProjectRules = validAppGradle.replace(
        ', "proguard-rules.pro"',
        '',
      );
      expect(
        validateProguardSettings(activeProguard, missingProjectRules).valid,
      ).toBe(false);
    });

    it('7. matches yarn.lock entry header lines while ignoring indented peerDependencies mentions', () => {
      const lockSample = [
        '"some-other-pkg@npm:^1.0.0":',
        '  version: 1.0.0',
        '  peerDependencies:',
        '    react-native-linear-gradient: ^2.5.6',
        '',
        '"patch-package@npm:^8.0.0":',
        '  version: 8.0.1',
      ].join('\n');

      expect(
        findYarnLockEntryHeaders(lockSample, 'react-native-linear-gradient'),
      ).toEqual([]);
      expect(findYarnLockEntryHeaders(lockSample, 'patch-package')).toEqual([
        '"patch-package@npm:^8.0.0":',
      ]);
    });

    it('8. catches missing, commented-out, or doLast bundle cleanup hooks', () => {
      expect(validateBundleResourcesCleanup(validAppGradle)).toEqual({
        valid: true,
      });

      const commentedHook = validAppGradle.replace(
        'doFirst { delete bundle.resourcesDir.get().asFile }',
        '// doFirst { delete bundle.resourcesDir.get().asFile }',
      );
      expect(validateBundleResourcesCleanup(commentedHook).valid).toBe(false);

      const wrongTiming = validAppGradle.replace('doFirst', 'doLast');
      expect(validateBundleResourcesCleanup(wrongTiming).valid).toBe(false);
    });
  });
});
