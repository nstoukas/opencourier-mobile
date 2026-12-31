import fs from 'fs';
import path from 'path';

/**
 * Scope row 433 guard ('The rider app is measured the same way every time'):
 * The parts that make the measuring build a test build must exist ONLY in the `measure` build,
 * never in the release or main build that goes to riders.
 *
 * Every helper strips comments first so a commented-out line or explanation never satisfies a check.
 */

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

// Finds the balanced `def <fnName>() { ... }` body in comment-stripped Gradle code.
function extractGroovyFunction(code: string, fnName: string): string | null {
  const match = new RegExp(`\\bdef\\s+${fnName}\\s*\\([^)]*\\)\\s*\\{`).exec(
    code,
  );
  if (!match) {
    return null;
  }
  const openBrace = match.index + match[0].length - 1;
  return extractBraceBody(code, openBrace)?.body ?? null;
}

const MEASURE_BUILD_FALSE_RE =
  /buildConfigField\s+['"]boolean['"]\s*,\s*['"]MEASURE_BUILD['"]\s*,\s*['"]false['"]/g;
const MEASURE_BUILD_TRUE_RE =
  /buildConfigField\s+['"]boolean['"]\s*,\s*['"]MEASURE_BUILD['"]\s*,\s*['"]true['"]/g;

interface CheckResult {
  valid: boolean;
  reason?: string;
}

// Validates android/app/build.gradle for MEASURE_BUILD isolation and `initWith release`.
function validateBuildGradleMeasureConfig(gradleContent: string): CheckResult {
  const cleaned = stripCodeComments(gradleContent);
  const androidBlock = extractNamedBlock(cleaned, 'android');
  if (!androidBlock) {
    return { valid: false, reason: 'android block not found in build.gradle' };
  }

  const defaultConfig = extractNamedBlock(androidBlock, 'defaultConfig');
  if (!defaultConfig) {
    return {
      valid: false,
      reason: 'defaultConfig block not found in build.gradle',
    };
  }

  if (!MEASURE_BUILD_FALSE_RE.test(defaultConfig)) {
    return {
      valid: false,
      reason: 'defaultConfig must set MEASURE_BUILD to "false"',
    };
  }
  MEASURE_BUILD_FALSE_RE.lastIndex = 0;

  if (MEASURE_BUILD_TRUE_RE.test(defaultConfig)) {
    MEASURE_BUILD_TRUE_RE.lastIndex = 0;
    return {
      valid: false,
      reason: 'defaultConfig must never set MEASURE_BUILD to "true"',
    };
  }
  MEASURE_BUILD_TRUE_RE.lastIndex = 0;

  const buildTypes = extractNamedBlock(androidBlock, 'buildTypes');
  if (!buildTypes) {
    return {
      valid: false,
      reason: 'buildTypes block not found in build.gradle',
    };
  }

  const measureBlock = extractNamedBlock(buildTypes, 'measure');
  if (!measureBlock) {
    return {
      valid: false,
      reason: 'buildTypes.measure block not found in build.gradle',
    };
  }

  if (!/^\s*initWith\s+release\b/.test(measureBlock)) {
    return {
      valid: false,
      reason: 'buildTypes.measure must start with "initWith release"',
    };
  }

  const trueInMeasure = measureBlock.match(MEASURE_BUILD_TRUE_RE) ?? [];
  if (trueInMeasure.length !== 1) {
    return {
      valid: false,
      reason: 'buildTypes.measure must set MEASURE_BUILD to "true"',
    };
  }

  const trueAnywhere = cleaned.match(MEASURE_BUILD_TRUE_RE) ?? [];
  if (trueAnywhere.length !== 1) {
    return {
      valid: false,
      reason:
        'MEASURE_BUILD may be set to "true" ONLY inside buildTypes.measure',
    };
  }

  return { valid: true };
}

// Validates signingConfig in buildTypes.release (must stay signingConfigs.release) and
// buildTypes.measure (must override initWith release with signingConfigs.debug so a test
// build signed with the co-op's key can never replace a rider's app).
function validateBuildGradleSigningConfigs(gradleContent: string): CheckResult {
  const cleaned = stripCodeComments(gradleContent);
  const androidBlock = extractNamedBlock(cleaned, 'android');
  if (!androidBlock) {
    return { valid: false, reason: 'android block not found in build.gradle' };
  }

  const buildTypes = extractNamedBlock(androidBlock, 'buildTypes');
  if (!buildTypes) {
    return {
      valid: false,
      reason: 'buildTypes block not found in build.gradle',
    };
  }

  const releaseBlock = extractNamedBlock(buildTypes, 'release');
  if (!releaseBlock) {
    return {
      valid: false,
      reason: 'buildTypes.release block not found in build.gradle',
    };
  }

  const measureBlock = extractNamedBlock(buildTypes, 'measure');
  if (!measureBlock) {
    return {
      valid: false,
      reason: 'buildTypes.measure block not found in build.gradle',
    };
  }

  const signingConfigsIn = (block: string): string[] => {
    const found: string[] = [];
    const re = /\bsigningConfig\s*(?:=\s*)?([^\s;]+)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(block)) !== null) {
      found.push(m[1]);
    }
    return found;
  };

  const releaseSigning = signingConfigsIn(releaseBlock);
  if (
    releaseSigning.length === 0 ||
    releaseSigning.some(cfg => cfg !== 'signingConfigs.release')
  ) {
    return {
      valid: false,
      reason:
        'buildTypes.release must keep signingConfig signingConfigs.release',
    };
  }

  const measureSigning = signingConfigsIn(measureBlock);
  if (
    measureSigning.length === 0 ||
    measureSigning.some(cfg => cfg !== 'signingConfigs.debug')
  ) {
    return {
      valid: false,
      reason: 'buildTypes.measure must keep signingConfig signingConfigs.debug',
    };
  }

  // initWith release copies release's signingConfig, so signingConfigs.debug must appear after it.
  const initWithMatch = /\binitWith\s+release\b/.exec(measureBlock);
  const debugSigningMatch =
    /\bsigningConfig\s*(?:=\s*)?signingConfigs\.debug\b/.exec(measureBlock);
  if (
    !initWithMatch ||
    !debugSigningMatch ||
    debugSigningMatch.index < initWithMatch.index
  ) {
    return {
      valid: false,
      reason:
        'buildTypes.measure must set signingConfig signingConfigs.debug after initWith release',
    };
  }

  return { valid: true };
}

// Finds the `if (...)` condition guarding `throw new GradleException` inside mapsApiKey().
function validateMapsApiKeyStopsMeasureBuild(
  gradleContent: string,
): CheckResult {
  const cleaned = stripCodeComments(gradleContent);
  const fnBody = extractGroovyFunction(cleaned, 'mapsApiKey');
  if (!fnBody) {
    return { valid: false, reason: 'mapsApiKey() function not found' };
  }

  // Scan every `if (...) { ... }` inside mapsApiKey() for the one that throws GradleException.
  const ifRe = /\bif\s*\(/g;
  let match: RegExpExecArray | null;
  while ((match = ifRe.exec(fnBody)) !== null) {
    let i = match.index + match[0].length;
    let parenDepth = 1;
    while (i < fnBody.length && parenDepth > 0) {
      if (fnBody[i] === '(') {
        parenDepth++;
      } else if (fnBody[i] === ')') {
        parenDepth--;
      }
      i++;
    }
    if (parenDepth !== 0) {
      continue;
    }
    const condition = fnBody.substring(match.index + match[0].length, i - 1);
    const afterParen = fnBody.substring(i);
    const braceOffset = afterParen.search(/\{/);
    if (braceOffset === -1) {
      continue;
    }
    const bodyStart = i + braceOffset + 1;
    let braceDepth = 1;
    let j = bodyStart;
    while (j < fnBody.length && braceDepth > 0) {
      if (fnBody[j] === '{') {
        braceDepth++;
      } else if (fnBody[j] === '}') {
        braceDepth--;
      }
      j++;
    }
    const body = fnBody.substring(bodyStart, j - 1);
    // Skip outer blocks like `if (!key)` and inspect the innermost `if` that directly throws.
    if (
      /\bif\s*\(/.test(body) ||
      !/\bthrow\s+new\s+GradleException\b/.test(body)
    ) {
      continue;
    }

    if (!/\btaskNames\b/.test(condition)) {
      return {
        valid: false,
        reason:
          'GradleException guard in mapsApiKey() does not inspect taskNames',
      };
    }

    // Either a Groovy regex (=~ /.../) that matches release and measure (and not debug),
    // or explicit string checks for both 'release' and 'measure'.
    const regexMatch = /[=]~\s*\/([^/]+)\//.exec(condition);
    if (regexMatch) {
      const pattern = new RegExp(regexMatch[1], 'i');
      if (
        pattern.test('assemblerelease') &&
        pattern.test('assemblemeasure') &&
        !pattern.test('assembledebug')
      ) {
        return { valid: true };
      }
      return {
        valid: false,
        reason: `mapsApiKey() taskNames pattern /${regexMatch[1]}/ must match release and measure, not debug`,
      };
    }

    const checksRelease = /['"]release['"]/.test(condition);
    const checksMeasure = /['"]measure['"]/.test(condition);
    if (checksRelease && checksMeasure) {
      return { valid: true };
    }

    return {
      valid: false,
      reason:
        'mapsApiKey() must stop both release and measure builds when MAPS_API_KEY is missing',
    };
  }

  return {
    valid: false,
    reason: 'No GradleException guard found in mapsApiKey()',
  };
}

// Validates that the measure manifest declares MeasurePushReceiver with android.permission.DUMP.
function validateMeasureManifestReceiver(manifestXml: string): CheckResult {
  const cleaned = stripXmlComments(manifestXml);
  const receiverTags =
    cleaned.match(/<receiver\b[\s\S]*?(?:\/>|<\/receiver>)/g) ?? [];
  const measureReceiver = receiverTags.find(tag =>
    /android:name="(?:\.MeasurePushReceiver|com\.opendeli\.MeasurePushReceiver)"/.test(
      tag,
    ),
  );
  if (!measureReceiver) {
    return {
      valid: false,
      reason: 'MeasurePushReceiver is not declared in the measure manifest',
    };
  }
  if (!/android:permission="android\.permission\.DUMP"/.test(measureReceiver)) {
    return {
      valid: false,
      reason:
        'MeasurePushReceiver must require android:permission="android.permission.DUMP"',
    };
  }
  return { valid: true };
}

function extractAppName(stringsXml: string): string | null {
  const cleaned = stripXmlComments(stringsXml);
  const match = /<string\s+name="app_name">([^<]*)<\/string>/.exec(cleaned);
  return match ? match[1] : null;
}

function validateOfferAlertPackageRegistersMeasure(
  kotlinSource: string,
): CheckResult {
  const cleaned = stripCodeComments(kotlinSource);
  const fnIndex = cleaned.indexOf('createNativeModules');
  if (fnIndex === -1) {
    return {
      valid: false,
      reason: 'createNativeModules not found in OfferAlertPackage.kt',
    };
  }
  const rest = cleaned.substring(fnIndex);
  const nextFn = rest.indexOf('createViewManagers');
  const createBody = nextFn === -1 ? rest : rest.substring(0, nextFn);
  if (!/\bMeasureModule\s*\(\s*context\s*\)/.test(createBody)) {
    return {
      valid: false,
      reason:
        'MeasureModule(context) is not registered in OfferAlertPackage.createNativeModules',
    };
  }
  return { valid: true };
}

// Scans source files (not tests) for `useReportReady(` calls, ignoring comments and the hook's own definition.
function findReportReadyCallers(
  files: Array<{ relativePath: string; content: string }>,
): string[] {
  const callers: string[] = [];
  for (const file of files) {
    const normalized = file.relativePath.replace(/\\/g, '/');
    if (normalized === 'src/hooks/useReportReady.ts') {
      continue;
    }
    const cleaned = stripCodeComments(file.content);
    if (/\buseReportReady\s*\(/.test(cleaned)) {
      callers.push(normalized);
    }
  }
  return callers.sort();
}

// Extracts every balanced `{ ... }` body opened by a pattern (e.g., `addUIBlock {` or `.post {`).
function extractAllBlockBodies(code: string, opener: RegExp): string[] {
  const bodies: string[] = [];
  const re = new RegExp(opener.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(code)) !== null) {
    const openBrace = match.index + match[0].length - 1;
    const extracted = extractBraceBody(code, openBrace);
    if (extracted) {
      bodies.push(extracted.body);
      re.lastIndex = extracted.endIndex;
    }
  }
  return bodies;
}

// Validates that MeasureModule.kt calls reportFullyDrawn() ONLY inside addUIBlock and after a post,
// never directly from reportReady() (calling it directly was 16 to 93 ms too early at Home).
function validateMeasureModuleReportReady(kotlinSource: string): CheckResult {
  const cleaned = stripCodeComments(kotlinSource);
  const reportReadyHeader =
    /@ReactMethod\s+fun\s+reportReady\s*\(\s*\)\s*\{/.exec(cleaned);
  if (!reportReadyHeader) {
    return {
      valid: false,
      reason: '@ReactMethod fun reportReady() not found in MeasureModule.kt',
    };
  }
  const openBrace = reportReadyHeader.index + reportReadyHeader[0].length - 1;
  const reportReadyBlock = extractBraceBody(cleaned, openBrace);
  if (!reportReadyBlock) {
    return {
      valid: false,
      reason: 'Unbalanced braces in MeasureModule.kt reportReady()',
    };
  }

  const countFullyDrawn = (text: string): number =>
    (text.match(/\breportFullyDrawn\s*\(/g) ?? []).length;

  const totalCalls = countFullyDrawn(cleaned);
  if (totalCalls === 0) {
    return {
      valid: false,
      reason: 'reportFullyDrawn() is never called in MeasureModule.kt',
    };
  }

  const callsInReportReady = countFullyDrawn(reportReadyBlock.body);
  if (callsInReportReady !== totalCalls) {
    return {
      valid: false,
      reason:
        'reportFullyDrawn() may only be called inside reportReady(), nowhere else in MeasureModule.kt',
    };
  }

  // Every reportFullyDrawn() must live inside an addUIBlock lambda AND inside a post lambda nested in it.
  const uiBlockBodies = extractAllBlockBodies(
    reportReadyBlock.body,
    /\baddUIBlock\s*(?:\(\s*(?:UIBlock\s*)?)?\{/,
  );
  let callsInUiBlockPost = 0;
  for (const uiBlockBody of uiBlockBodies) {
    const postBodies = extractAllBlockBodies(
      uiBlockBody,
      /\bpost\s*(?:\(\s*(?:Runnable\s*)?)?\{/,
    );
    for (const postBody of postBodies) {
      callsInUiBlockPost += countFullyDrawn(postBody);
    }
  }

  if (callsInUiBlockPost === 0 || callsInUiBlockPost !== totalCalls) {
    return {
      valid: false,
      reason:
        'reportFullyDrawn() must be called only inside addUIBlock and after a post, never directly from reportReady',
    };
  }

  return { valid: true };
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

describe('Measuring build Android guards (scope row 433)', () => {
  const rootDir = path.resolve(__dirname, '../..');
  const buildGradlePath = path.join(rootDir, 'android/app/build.gradle');
  const measureManifestPath = path.join(
    rootDir,
    'android/app/src/measure/AndroidManifest.xml',
  );
  const mainDir = path.join(rootDir, 'android/app/src/main');
  const measureStringsPath = path.join(
    rootDir,
    'android/app/src/measure/res/values/strings.xml',
  );
  const mainStringsPath = path.join(
    rootDir,
    'android/app/src/main/res/values/strings.xml',
  );
  const offerAlertPackagePath = path.join(
    rootDir,
    'android/app/src/main/java/com/opendeli/OfferAlertPackage.kt',
  );
  const measureModulePath = path.join(
    rootDir,
    'android/app/src/main/java/com/opendeli/MeasureModule.kt',
  );
  const measurePushReceiverPath = path.join(
    rootDir,
    'android/app/src/measure/java/com/opendeli/MeasurePushReceiver.kt',
  );

  describe('real Android files on disk', () => {
    it('sets MEASURE_BUILD to "false" in defaultConfig and "true" only in buildTypes.measure, starting with initWith release', () => {
      const gradleContent = fs.readFileSync(buildGradlePath, 'utf-8');
      expect(validateBuildGradleMeasureConfig(gradleContent)).toEqual({
        valid: true,
      });
    });

    it('keeps signingConfig signingConfigs.debug in buildTypes.measure and signingConfigs.release in buildTypes.release', () => {
      const gradleContent = fs.readFileSync(buildGradlePath, 'utf-8');
      expect(validateBuildGradleSigningConfigs(gradleContent)).toEqual({
        valid: true,
      });
    });

    it('stops a measuring build when MAPS_API_KEY is missing, just as a release build does', () => {
      const gradleContent = fs.readFileSync(buildGradlePath, 'utf-8');
      expect(validateMapsApiKeyStopsMeasureBuild(gradleContent)).toEqual({
        valid: true,
      });
    });

    it('declares MeasurePushReceiver with android.permission.DUMP in android/app/src/measure/AndroidManifest.xml', () => {
      const manifestXml = fs.readFileSync(measureManifestPath, 'utf-8');
      expect(validateMeasureManifestReceiver(manifestXml)).toEqual({
        valid: true,
      });
      expect(fs.existsSync(measurePushReceiverPath)).toBe(true);
    });

    it('does not declare or include MeasurePushReceiver anywhere under android/app/src/main', () => {
      const mainFiles = listFilesRecursively(mainDir);
      const offenders: string[] = [];
      for (const filePath of mainFiles) {
        const relative = path.relative(rootDir, filePath);
        if (/MeasurePushReceiver/i.test(path.basename(filePath))) {
          offenders.push(`file name: ${relative}`);
          continue;
        }
        // Only inspect text source and XML files (skip binary images/fonts).
        if (!/\.(xml|kt|java|gradle)$/i.test(filePath)) {
          continue;
        }
        const raw = fs.readFileSync(filePath, 'utf-8');
        const cleaned = filePath.endsWith('.xml')
          ? stripXmlComments(raw)
          : stripCodeComments(raw);
        if (/\bMeasurePushReceiver\b/.test(cleaned)) {
          offenders.push(relative);
        }
      }
      expect(offenders).toEqual([]);
    });

    it('names the measuring build "OpenCourier TEST" while the main app name is not', () => {
      const measureAppName = extractAppName(
        fs.readFileSync(measureStringsPath, 'utf-8'),
      );
      const mainAppName = extractAppName(
        fs.readFileSync(mainStringsPath, 'utf-8'),
      );

      expect(measureAppName).toBe('OpenCourier TEST');
      expect(mainAppName).toBeTruthy();
      expect(mainAppName).not.toBe('OpenCourier TEST');
    });

    it('registers MeasureModule in OfferAlertPackage.kt and exposes BuildConfig.MEASURE_BUILD and reportReady()', () => {
      const packageSource = fs.readFileSync(offerAlertPackagePath, 'utf-8');
      expect(validateOfferAlertPackageRegistersMeasure(packageSource)).toEqual({
        valid: true,
      });

      const rawModuleSource = fs.readFileSync(measureModulePath, 'utf-8');
      const moduleSource = stripCodeComments(rawModuleSource);
      expect(moduleSource).toMatch(
        /fun\s+getName\s*\(\s*\)\s*:\s*String\s*=\s*"Measure"/,
      );
      expect(moduleSource).toMatch(
        /"isMeasureBuild"\s+to\s+BuildConfig\.MEASURE_BUILD/,
      );
      expect(validateMeasureModuleReportReady(rawModuleSource)).toEqual({
        valid: true,
      });
    });

    it('calls useReportReady( in exactly Home.tsx and Login.tsx among non-test files under src/', () => {
      const srcDir = path.join(rootDir, 'src');
      const sourceFiles = listFilesRecursively(srcDir)
        .filter(
          filePath =>
            /\.(ts|tsx|js|jsx)$/.test(filePath) &&
            !/\.(test|spec)\.(ts|tsx|js|jsx)$/.test(filePath),
        )
        .map(filePath => ({
          relativePath: path.relative(rootDir, filePath).replace(/\\/g, '/'),
          content: fs.readFileSync(filePath, 'utf-8'),
        }));

      // Confirm the scan covered the real app tree, including Loading (which must never call it).
      expect(sourceFiles.length).toBeGreaterThan(100);
      const scannedPaths = sourceFiles.map(file => file.relativePath);
      expect(scannedPaths).toContain('src/screens/Loading/Loading.tsx');
      expect(scannedPaths).toContain('src/hooks/useReportReady.ts');

      expect(findReportReadyCallers(sourceFiles)).toEqual([
        'src/screens/Home/Home.tsx',
        'src/screens/auth/Login/Login.tsx',
      ]);
    });
  });

  describe('guard catches broken inputs and ignores comments', () => {
    const validGradle = `
      def mapsApiKey() {
          def key = System.getenv('MAPS_API_KEY')
          if (!key) {
              if (gradle.startParameter.taskNames.any { it.toLowerCase() =~ /release|measure/ }) {
                  throw new GradleException('missing')
              }
              return ''
          }
          return key
      }
      android {
          defaultConfig {
              buildConfigField "boolean", "MEASURE_BUILD", "false"
          }
          buildTypes {
              release {
                  signingConfig signingConfigs.release
              }
              measure {
                  initWith release
                  signingConfig signingConfigs.debug
                  buildConfigField "boolean", "MEASURE_BUILD", "true"
              }
          }
      }
    `;

    const validMeasureModule = `
      package com.opendeli
      class MeasureModule(private val reactContext: ReactApplicationContext) :
          ReactContextBaseJavaModule(reactContext) {
        override fun getName(): String = "Measure"
        override fun getConstants(): Map<String, Any> = mapOf("isMeasureBuild" to BuildConfig.MEASURE_BUILD)
        @ReactMethod
        fun reportReady() {
          val activity = reactContext.currentActivity ?: return
          val screens = reactContext.getNativeModule(UIManagerModule::class.java) ?: return
          screens.addUIBlock {
            activity.window.decorView.post { activity.reportFullyDrawn() }
          }
        }
      }
    `;

    it('passes on a valid Gradle snippet', () => {
      expect(validateBuildGradleMeasureConfig(validGradle)).toEqual({
        valid: true,
      });
      expect(validateBuildGradleSigningConfigs(validGradle)).toEqual({
        valid: true,
      });
      expect(validateMapsApiKeyStopsMeasureBuild(validGradle)).toEqual({
        valid: true,
      });
    });

    it('fails when buildTypes.measure drops signingConfig signingConfigs.debug or only has it in a comment', () => {
      const removed = validGradle.replace(
        'signingConfig signingConfigs.debug',
        '',
      );
      expect(validateBuildGradleSigningConfigs(removed).valid).toBe(false);

      const commented = validGradle.replace(
        'signingConfig signingConfigs.debug',
        '// signingConfig signingConfigs.debug',
      );
      expect(validateBuildGradleSigningConfigs(commented).valid).toBe(false);
    });

    it('fails when buildTypes.measure signs with signingConfigs.release or puts debug signing before initWith release', () => {
      const usesReleaseKey = validGradle.replace(
        'signingConfig signingConfigs.debug',
        'signingConfig signingConfigs.release',
      );
      expect(validateBuildGradleSigningConfigs(usesReleaseKey).valid).toBe(
        false,
      );

      const overriddenLater = validGradle.replace(
        'signingConfig signingConfigs.debug',
        'signingConfig signingConfigs.debug\n                  signingConfig signingConfigs.release',
      );
      expect(validateBuildGradleSigningConfigs(overriddenLater).valid).toBe(
        false,
      );

      const beforeInitWith = validGradle.replace(
        'initWith release\n                  signingConfig signingConfigs.debug',
        'signingConfig signingConfigs.debug\n                  initWith release',
      );
      expect(validateBuildGradleSigningConfigs(beforeInitWith).valid).toBe(
        false,
      );
    });

    it('fails when buildTypes.release drops signingConfig signingConfigs.release, comments it out, or uses debug', () => {
      const removed = validGradle.replace(
        'signingConfig signingConfigs.release',
        '',
      );
      expect(validateBuildGradleSigningConfigs(removed).valid).toBe(false);

      const commented = validGradle.replace(
        'signingConfig signingConfigs.release',
        '/* signingConfig signingConfigs.release */',
      );
      expect(validateBuildGradleSigningConfigs(commented).valid).toBe(false);

      const usesDebugKey = validGradle.replace(
        'signingConfig signingConfigs.release',
        'signingConfig signingConfigs.debug',
      );
      expect(validateBuildGradleSigningConfigs(usesDebugKey).valid).toBe(false);
    });

    it('catches a stray useReportReady( call, a missing call, and ignores comments and the hook definition', () => {
      const baseFiles = [
        {
          relativePath: 'src/hooks/useReportReady.ts',
          content: 'export function useReportReady() { /* definition */ }',
        },
        {
          relativePath: 'src/screens/Home/Home.tsx',
          content:
            'export const Home = () => { useReportReady(); return null; };',
        },
        {
          relativePath: 'src/screens/auth/Login/Login.tsx',
          content:
            'export const Login = () => { useReportReady(); return null; };',
        },
        {
          relativePath: 'src/screens/Loading/Loading.tsx',
          content:
            '// Do not call useReportReady() on a spinner.\nexport const Loading = () => null;',
        },
      ];

      expect(findReportReadyCallers(baseFiles)).toEqual([
        'src/screens/Home/Home.tsx',
        'src/screens/auth/Login/Login.tsx',
      ]);

      const withStrayLoadingCall = baseFiles.map(file =>
        file.relativePath === 'src/screens/Loading/Loading.tsx'
          ? {
              ...file,
              content:
                'export const Loading = () => { useReportReady(); return null; };',
            }
          : file,
      );
      expect(findReportReadyCallers(withStrayLoadingCall)).toContain(
        'src/screens/Loading/Loading.tsx',
      );

      const withCommentedHomeCall = baseFiles.map(file =>
        file.relativePath === 'src/screens/Home/Home.tsx'
          ? {
              ...file,
              content:
                'export const Home = () => { // useReportReady();\n return null; };',
            }
          : file,
      );
      expect(findReportReadyCallers(withCommentedHomeCall)).toEqual([
        'src/screens/auth/Login/Login.tsx',
      ]);
    });

    it('validates that MeasureModule.kt calls reportFullyDrawn() only inside addUIBlock and after a post', () => {
      expect(validateMeasureModuleReportReady(validMeasureModule)).toEqual({
        valid: true,
      });

      const directInUiThread = validMeasureModule.replace(
        /val screens[\s\S]*?\}\s*\}/,
        'UiThreadUtil.runOnUiThread { activity.reportFullyDrawn() }',
      );
      expect(validateMeasureModuleReportReady(directInUiThread).valid).toBe(
        false,
      );

      const directInReportReady = validMeasureModule.replace(
        /val screens[\s\S]*?\}\s*\}/,
        'activity.reportFullyDrawn()',
      );
      expect(validateMeasureModuleReportReady(directInReportReady).valid).toBe(
        false,
      );

      const insideAddUiBlockWithoutPost = validMeasureModule.replace(
        'activity.window.decorView.post { activity.reportFullyDrawn() }',
        'activity.reportFullyDrawn()',
      );
      expect(
        validateMeasureModuleReportReady(insideAddUiBlockWithoutPost).valid,
      ).toBe(false);

      const insidePostWithoutAddUiBlock = validMeasureModule.replace(
        /screens\.addUIBlock\s*\{\s*activity\.window\.decorView\.post\s*\{\s*activity\.reportFullyDrawn\(\)\s*\}\s*\}/,
        'activity.window.decorView.post { activity.reportFullyDrawn() }',
      );
      expect(
        validateMeasureModuleReportReady(insidePostWithoutAddUiBlock).valid,
      ).toBe(false);

      const reversedOrderPostOutsideAddUiBlock = validMeasureModule.replace(
        /screens\.addUIBlock\s*\{\s*activity\.window\.decorView\.post\s*\{\s*activity\.reportFullyDrawn\(\)\s*\}\s*\}/,
        'activity.window.decorView.post { screens.addUIBlock { activity.reportFullyDrawn() } }',
      );
      expect(
        validateMeasureModuleReportReady(reversedOrderPostOutsideAddUiBlock)
          .valid,
      ).toBe(false);

      const afterPostNotInsidePost = validMeasureModule.replace(
        'activity.window.decorView.post { activity.reportFullyDrawn() }',
        'activity.window.decorView.post { }\nactivity.reportFullyDrawn()',
      );
      expect(
        validateMeasureModuleReportReady(afterPostNotInsidePost).valid,
      ).toBe(false);

      const extraDirectCallBesideNested = validMeasureModule.replace(
        'val screens =',
        'activity.reportFullyDrawn()\n          val screens =',
      );
      expect(
        validateMeasureModuleReportReady(extraDirectCallBesideNested).valid,
      ).toBe(false);

      const commentedWrappers = validMeasureModule.replace(
        /screens\.addUIBlock\s*\{\s*activity\.window\.decorView\.post\s*\{\s*activity\.reportFullyDrawn\(\)\s*\}\s*\}/,
        '// screens.addUIBlock { activity.window.decorView.post {\nactivity.reportFullyDrawn()\n// } }',
      );
      expect(validateMeasureModuleReportReady(commentedWrappers).valid).toBe(
        false,
      );
    });

    it('fails when MEASURE_BUILD is "true" in defaultConfig', () => {
      const broken = validGradle.replace(
        'buildConfigField "boolean", "MEASURE_BUILD", "false"',
        'buildConfigField "boolean", "MEASURE_BUILD", "true"',
      );
      expect(validateBuildGradleMeasureConfig(broken).valid).toBe(false);
    });

    it('fails when buildTypes.measure does not start with initWith release (even if commented)', () => {
      const broken = validGradle.replace(
        'initWith release',
        '// initWith release\nversionNameSuffix "-measure"',
      );
      expect(validateBuildGradleMeasureConfig(broken).valid).toBe(false);
    });

    it('fails when mapsApiKey() only stops release builds (even if a comment mentions measure)', () => {
      const broken = validGradle.replace(
        'it.toLowerCase() =~ /release|measure/',
        "// release|measure\nit.toLowerCase().contains('release')",
      );
      expect(validateMapsApiKeyStopsMeasureBuild(broken).valid).toBe(false);
    });

    it('fails when MeasurePushReceiver lacks android.permission.DUMP', () => {
      const withoutDump = `
        <manifest xmlns:android="http://schemas.android.com/apk/res/android">
          <application>
            <!-- android:permission="android.permission.DUMP" -->
            <receiver android:name=".MeasurePushReceiver" android:exported="true" />
          </application>
        </manifest>
      `;
      expect(validateMeasureManifestReceiver(withoutDump).valid).toBe(false);
    });

    it('fails when MeasureModule is only mentioned in a comment in OfferAlertPackage.kt', () => {
      const commentedOnly = `
        class OfferAlertPackage : ReactPackage {
          override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
              listOf(OfferAlertModule(context), SessionLockModule(context)) // MeasureModule(context)
        }
      `;
      expect(
        validateOfferAlertPackageRegistersMeasure(commentedOnly).valid,
      ).toBe(false);
    });
  });
});
