import fs from 'fs';
import os from 'os';
import path from 'path';
import { findDesignSystemRoot } from './themeParity.test';
import { mapStyle } from './mapStyle';

// Relative path inside the workspace root where design-system-build writes the Google Maps style.
const GENERATED_MAP_STYLE_REL = path.join(
  'design-system-build',
  'out',
  'native',
  'mapStyle.ts',
);

interface MapStyleSourceLocation {
  rootDir: string | null;
  generatedPath: string | null;
  shouldSkip: boolean;
  requireRoot: boolean;
}

function resolveMapStyleSource(options?: {
  startDir?: string;
  env?: Record<string, string | undefined>;
}): MapStyleSourceLocation {
  const env = options?.env ?? process.env;
  const requireRoot = env.REQUIRE_DESIGN_SYSTEM === '1';

  if (env.DESIGN_SYSTEM_ROOT) {
    const rootDir = path.resolve(env.DESIGN_SYSTEM_ROOT);
    return {
      rootDir,
      generatedPath: path.join(rootDir, GENERATED_MAP_STYLE_REL),
      shouldSkip: false,
      requireRoot,
    };
  }

  const rootDir = findDesignSystemRoot(options?.startDir ?? __dirname);
  if (!rootDir) {
    return {
      rootDir: null,
      generatedPath: null,
      shouldSkip: !requireRoot,
      requireRoot,
    };
  }

  return {
    rootDir,
    generatedPath: path.join(rootDir, GENERATED_MAP_STYLE_REL),
    shouldSkip: false,
    requireRoot,
  };
}

let loggedSkipWarning = false;

function warnDesignSystemAbsentOnce(startDir: string) {
  if (!loggedSkipWarning) {
    loggedSkipWarning = true;
    console.warn(
      '\n=================================================================================\n' +
        `WARNING: design-system-build folder not found walking up from ${startDir}.\n` +
        'Skipping native mapStyle.ts byte-for-byte parity check because workspace root is absent.\n' +
        '=================================================================================\n',
    );
  }
}

// Spec 0084 (AC-1): src/styles/mapStyle.ts is a byte-for-byte copy of
// design-system-build/out/native/mapStyle.ts, skipping only when that folder is absent.
describe('Map style parity with design-system-build (spec 0084 AC-1; row 309)', () => {
  const appMapStylePath = path.resolve(__dirname, 'mapStyle.ts');
  const location = resolveMapStyleSource();

  if (location.shouldSkip) {
    warnDesignSystemAbsentOnce(__dirname);
  }

  const itWhenRootPresent = location.shouldSkip ? it.skip : it;

  itWhenRootPresent(
    'matches design-system-build/out/native/mapStyle.ts byte for byte',
    () => {
      if (!location.generatedPath) {
        throw new Error(
          `REQUIRE_DESIGN_SYSTEM=1 is set, but design-system-build was not found walking up from ${__dirname}`,
        );
      }
      if (!fs.existsSync(location.generatedPath)) {
        throw new Error(
          `Generated native mapStyle missing at ${location.generatedPath}`,
        );
      }

      const appBytes = fs.readFileSync(appMapStylePath);
      const generatedBytes = fs.readFileSync(location.generatedPath);

      // Compare raw Buffers so even a whitespace or formatting change fails immediately.
      expect(Buffer.compare(appBytes, generatedBytes)).toBe(0);
    },
  );

  describe('skip behavior when design-system-build folder is absent', () => {
    it('marks shouldSkip when no ancestor contains design-system-build', () => {
      const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-no-ds-map-'));
      try {
        const resolved = resolveMapStyleSource({
          startDir: isolated,
          env: {},
        });
        expect(resolved.rootDir).toBeNull();
        expect(resolved.shouldSkip).toBe(true);
      } finally {
        fs.rmSync(isolated, { recursive: true, force: true });
      }
    });

    it('does not skip when REQUIRE_DESIGN_SYSTEM=1 is set and the folder is absent', () => {
      const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-req-ds-map-'));
      try {
        const resolved = resolveMapStyleSource({
          startDir: isolated,
          env: { REQUIRE_DESIGN_SYSTEM: '1' },
        });
        expect(resolved.rootDir).toBeNull();
        expect(resolved.shouldSkip).toBe(false);
        expect(resolved.requireRoot).toBe(true);
      } finally {
        fs.rmSync(isolated, { recursive: true, force: true });
      }
    });
  });

  it('exports a non-empty Google Maps style rule array', () => {
    expect(Array.isArray(mapStyle)).toBe(true);
    expect(mapStyle.length).toBeGreaterThan(0);
  });
});
