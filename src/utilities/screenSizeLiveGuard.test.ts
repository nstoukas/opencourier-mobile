import fs from 'fs';
import path from 'path';
import * as constants from './constants';

// Scope row 217 guard (Clauses 2 & 3):
// Fails if any non-test source file under src/ (or App.tsx) calls Dimensions.get(
// or exports SCREEN_WIDTH or SCREEN_HEIGHT again, or if constants.ts re-adds the
// deleted screen-size constants.
// Not caught (row 217 review): `Dimensions` imported under another name,
// `initialWindowMetrics` from safe area context, or a size read in root index.js.

const rootDir = path.resolve(__dirname, '../..');
const srcDir = path.resolve(__dirname, '..');

function getSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...getSourceFiles(full));
    } else if (
      /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)
    ) {
      files.push(full);
    }
  }
  return files;
}

// Removes // and /* */ comments while leaving string literals intact so
// explanatory comments about row 217 do not trigger false positives.
export function stripComments(source: string): string {
  return source.replace(
    /('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (match, quoted) => (quoted ? match : match.replace(/[^\n]/g, ' ')),
  );
}

const DIMENSIONS_GET_REGEX =
  /\bDimensions\s*(?:\.\s*get|\[\s*['"]get['"]\s*\])\s*\(/g;

// Matches direct, destructured, or named re-exports of SCREEN_WIDTH / SCREEN_HEIGHT.
const FROZEN_EXPORT_BLOCKS = [
  /\bexport\s+(?:const|let|var)\s+(?:SCREEN_WIDTH|SCREEN_HEIGHT)\b/g,
  /\bexport\s+(?:const|let|var)\s*\{[^}]*\}/g,
  /\bexport\s*\{[^}]*\}/g,
];

const FROZEN_NAME_REGEX = /\b(SCREEN_WIDTH|SCREEN_HEIGHT)\b/g;

export function findDimensionsGetCalls(source: string): string[] {
  const code = stripComments(source);
  return code.match(DIMENSIONS_GET_REGEX) ?? [];
}

export function findFrozenScreenSizeExports(source: string): string[] {
  const code = stripComments(source);
  const found: string[] = [];
  for (const pattern of FROZEN_EXPORT_BLOCKS) {
    const blocks = code.match(pattern) ?? [];
    for (const block of blocks) {
      const names = block.match(FROZEN_NAME_REGEX) ?? [];
      found.push(...names);
    }
  }
  return found;
}

describe('Screen size live guard (scope row 217, Clauses 2 & 3)', () => {
  const sourceFiles = [
    ...getSourceFiles(srcDir),
    path.join(rootDir, 'App.tsx'),
  ];

  it('scans a substantial number of source files including constants.ts and App.tsx', () => {
    expect(sourceFiles.length).toBeGreaterThan(60);
    expect(sourceFiles).toContain(path.join(srcDir, 'utilities/constants.ts'));
    expect(sourceFiles).toContain(
      path.join(srcDir, 'components/ButtonSwipe/ButtonSwipe.tsx'),
    );
    expect(sourceFiles).toContain(
      path.join(srcDir, 'components/HomeCard/HomeCard.tsx'),
    );
    expect(sourceFiles).toContain(path.join(rootDir, 'App.tsx'));
  });

  it('Clause 2: constants.ts no longer exports SCREEN_WIDTH, SCREEN_HEIGHT, or isSmallDevice', () => {
    const exportedKeys = Object.keys(constants);
    expect(exportedKeys).not.toContain('SCREEN_WIDTH');
    expect(exportedKeys).not.toContain('SCREEN_HEIGHT');
    expect(exportedKeys).not.toContain('isSmallDevice');
  });

  it('Clause 3: no non-test source file under src/ or App.tsx calls Dimensions.get(', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const relative = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf-8');
      const calls = findDimensionsGetCalls(content);
      if (calls.length > 0) {
        violations.push(`${relative} calls ${calls.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('Clause 2 & 3: no non-test source file under src/ or App.tsx exports SCREEN_WIDTH or SCREEN_HEIGHT', () => {
    const violations: string[] = [];
    for (const file of sourceFiles) {
      const relative = path.relative(rootDir, file);
      const content = fs.readFileSync(file, 'utf-8');
      const exports = findFrozenScreenSizeExports(content);
      if (exports.length > 0) {
        violations.push(`${relative} exports ${exports.join(', ')}`);
      }
    }
    expect(violations).toEqual([]);
  });

  describe('guard helper behavior checks', () => {
    it('allows components that read live size with useWindowDimensions and ignores comments', () => {
      const clean = `
        import { useWindowDimensions } from 'react-native';
        // Never use Dimensions.get('window') or export const SCREEN_WIDTH here.
        /* export const SCREEN_HEIGHT = Dimensions.get('window').height; */
        export function Box() {
          const { width, height } = useWindowDimensions();
          return width + height;
        }
      `;
      expect(findDimensionsGetCalls(clean)).toEqual([]);
      expect(findFrozenScreenSizeExports(clean)).toEqual([]);
    });

    it('flags Dimensions.get( calls with any target or spacing', () => {
      expect(
        findDimensionsGetCalls(`const w = Dimensions.get('window').width;`),
      ).toHaveLength(1);
      expect(
        findDimensionsGetCalls(`const h = Dimensions .get( "screen" ).height;`),
      ).toHaveLength(1);
      expect(
        findDimensionsGetCalls(`const w = Dimensions['get']('window').width;`),
      ).toHaveLength(1);
    });

    it('flags direct, destructured, and named exports of SCREEN_WIDTH or SCREEN_HEIGHT', () => {
      expect(
        findFrozenScreenSizeExports(`export const SCREEN_WIDTH = 390;`),
      ).toContain('SCREEN_WIDTH');
      expect(
        findFrozenScreenSizeExports(`export let SCREEN_HEIGHT = 844;`),
      ).toContain('SCREEN_HEIGHT');
      const destructured = findFrozenScreenSizeExports(
        `export const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = size;`,
      );
      expect(destructured).toContain('SCREEN_WIDTH');
      expect(destructured).toContain('SCREEN_HEIGHT');
      expect(
        findFrozenScreenSizeExports(`export { w as SCREEN_WIDTH };`),
      ).toContain('SCREEN_WIDTH');
      expect(
        findFrozenScreenSizeExports(`export {\n  SCREEN_HEIGHT,\n};`),
      ).toContain('SCREEN_HEIGHT');
    });
  });
});
