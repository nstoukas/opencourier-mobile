import fs from 'fs';
import os from 'os';
import path from 'path';
import * as theme from './theme';

// Relative path inside the workspace root where design-system-build writes the React Native theme.
const GENERATED_THEME_REL = path.join(
  'design-system-build',
  'out',
  'native',
  'theme.ts',
);

// Walks up from a starting directory until it finds a folder containing `design-system-build`.
// This works from a normal checkout (3 levels up) and from a git worktree under `.wt/<row>/` (5 levels up).
export function findDesignSystemRoot(startDir: string): string | null {
  let current = path.resolve(startDir);
  while (true) {
    if (fs.existsSync(path.join(current, 'design-system-build'))) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

interface ThemeSourceLocation {
  rootDir: string | null;
  generatedThemePath: string | null;
  shouldSkip: boolean;
  requireRoot: boolean;
}

// Resolves where the generated native theme lives and whether the parity test should skip.
function resolveThemeSource(options?: {
  startDir?: string;
  env?: Record<string, string | undefined>;
}): ThemeSourceLocation {
  const env = options?.env ?? process.env;
  const requireRoot = env.REQUIRE_DESIGN_SYSTEM === '1';

  if (env.DESIGN_SYSTEM_ROOT) {
    const rootDir = path.resolve(env.DESIGN_SYSTEM_ROOT);
    return {
      rootDir,
      generatedThemePath: path.join(rootDir, GENERATED_THEME_REL),
      shouldSkip: false,
      requireRoot,
    };
  }

  const rootDir = findDesignSystemRoot(options?.startDir ?? __dirname);
  if (!rootDir) {
    return {
      rootDir: null,
      generatedThemePath: null,
      shouldSkip: !requireRoot,
      requireRoot,
    };
  }

  return {
    rootDir,
    generatedThemePath: path.join(rootDir, GENERATED_THEME_REL),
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
        'Skipping native theme.ts byte-for-byte parity check because workspace root is absent.\n' +
        '=================================================================================\n',
    );
  }
}

// Computes WCAG 2.1 relative luminance and contrast ratio for two #rrggbb hex colours (spec 0082, AC-8).
function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const channels = [0, 2, 4].map(offset => {
    const srgb = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928
      ? srgb / 12.92
      : Math.pow((srgb + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA);
  const lumB = relativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Theme parity with design-system-build (spec 0082 AC-6, AC-8; row 306)', () => {
  const appThemePath = path.resolve(__dirname, 'theme.ts');
  const location = resolveThemeSource();

  if (location.shouldSkip) {
    warnDesignSystemAbsentOnce(__dirname);
  }

  const itWhenRootPresent = location.shouldSkip ? it.skip : it;

  itWhenRootPresent(
    'matches design-system-build/out/native/theme.ts byte for byte',
    () => {
      if (!location.generatedThemePath) {
        throw new Error(
          `REQUIRE_DESIGN_SYSTEM=1 is set, but design-system-build was not found walking up from ${__dirname}`,
        );
      }
      if (!fs.existsSync(location.generatedThemePath)) {
        throw new Error(
          `Generated native theme missing at ${location.generatedThemePath}`,
        );
      }

      const appBytes = fs.readFileSync(appThemePath);
      const generatedBytes = fs.readFileSync(location.generatedThemePath);

      // Compare raw Buffers so even a whitespace or formatting change fails immediately.
      expect(Buffer.compare(appBytes, generatedBytes)).toBe(0);
    },
  );

  describe('workspace root walk-up and skip behavior', () => {
    it('finds a parent containing design-system-build from nested subdirectories', () => {
      const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-ds-root-'));
      try {
        fs.mkdirSync(path.join(tempRoot, 'design-system-build'));
        const nested = path.join(
          tempRoot,
          '.wt',
          'r306',
          'opencourier-mobile',
          'src',
          'styles',
        );
        fs.mkdirSync(nested, { recursive: true });

        expect(findDesignSystemRoot(nested)).toBe(tempRoot);
      } finally {
        fs.rmSync(tempRoot, { recursive: true, force: true });
      }
    });

    it('returns null and marks shouldSkip when no ancestor contains design-system-build', () => {
      const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-no-ds-'));
      try {
        const resolved = resolveThemeSource({ startDir: isolated, env: {} });
        expect(resolved.rootDir).toBeNull();
        expect(resolved.shouldSkip).toBe(true);
      } finally {
        fs.rmSync(isolated, { recursive: true, force: true });
      }
    });

    it('does not skip when REQUIRE_DESIGN_SYSTEM=1 is set and the folder is absent', () => {
      const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'oc-req-ds-'));
      try {
        const resolved = resolveThemeSource({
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

  // Expected values below come directly from spec 0082 and design-system-new/opencourier/tokens.json,
  // so they still protect the app in a standalone clone where design-system-build is absent.
  describe('AC-6 and AC-8: required exports and design tokens', () => {
    it('keeps every expected export name so app imports keep working (AC-6)', () => {
      const requiredExports = [
        'colors',
        'space',
        'radius',
        'control',
        'borderWidth',
        'duration',
        'type',
        'shadow',
        'color',
        'withAlpha',
        'typeScale',
      ] as const;

      for (const name of requiredExports) {
        expect(theme).toHaveProperty(name);
      }
      expect(theme.color).toBe(theme.colors.light);
      expect(theme.typeScale).toBe(theme.type);
    });

    it('sets input edge color and 2 px control border width from tokens.json (AC-7)', () => {
      expect(theme.color.input).toBe('#8f8d88');
      expect(theme.colors.dark.input).toBe('#7d7a74');
      expect(theme.borderWidth.default).toBe(1);
      expect(theme.borderWidth.control).toBe(2);
    });

    it('sets route to #2a78d6 with at least 3:1 contrast on map ground, roads and parks (AC-8)', () => {
      expect(theme.color.route).toBe('#2a78d6');
      expect(theme.colors.dark.route).toBe('#2a78d6');

      // Spec 0082 AC-8: route contrast >= 3:1 on map-ground, map-road and map-park.
      expect(
        contrastRatio(theme.color.route, theme.color['map-ground']),
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(theme.color.route, theme.color['map-road']),
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrastRatio(theme.color.route, theme.color['map-park']),
      ).toBeGreaterThanOrEqual(3);
    });
  });
});
