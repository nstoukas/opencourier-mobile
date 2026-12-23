import fs from 'fs';
import path from 'path';

// Android gives a swipe only to what sits inside `GestureHandlerRootView`, and says nothing when it does
// not. The app's one is in App.tsx (checked in App.smoke.test.tsx). A React Native `Modal` is a window of
// its own, outside it, and so is any other root registered with React Native.

const rootDir = path.resolve(__dirname, '../../..');
const srcDir = path.join(rootDir, 'src');
const swipe = path.join(srcDir, 'components/ButtonSwipe/ButtonSwipe.tsx');

const sources = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return sources(full);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)
      ? [full]
      : [];
  });

const read = (file: string) =>
  fs.readFileSync(file, 'utf-8').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

// The file an import names, or nothing for a package.
const resolve = (from: string, name: string): string | undefined => {
  let base: string;
  if (name.startsWith('@app/')) {
    base = path.join(srcDir, name.slice('@app/'.length));
  } else if (name.startsWith('.')) {
    base = path.resolve(path.dirname(from), name);
  } else {
    return undefined;
  }
  return ['.tsx', '.ts', '/index.tsx', '/index.ts']
    .map(end => base + end)
    .find(file => fs.existsSync(file));
};

// What a file imports for use when the app runs; `import type` draws nothing.
const imports = (file: string): string[] =>
  [
    ...read(file).matchAll(
      /(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g,
    ),
  ]
    .map(match => resolve(file, match[1]))
    .filter((found): found is string => found !== undefined);

// The chain of files from `start` to the swipe button, or nothing.
const pathToSwipe = (start: string): string[] | undefined => {
  const seen = new Set<string>();
  const walk = (file: string): string[] | undefined => {
    if (file === swipe) {
      return [file];
    }
    if (seen.has(file)) {
      return undefined;
    }
    seen.add(file);
    for (const next of imports(file)) {
      const found = walk(next);
      if (found) {
        return [file, ...found];
      }
    }
    return undefined;
  };
  return walk(start)?.map(file => path.relative(rootDir, file));
};

const files = sources(srcDir);

describe('a swipe button is never drawn outside the gesture wrapper', () => {
  it('finds the files it guards', () => {
    expect(fs.existsSync(swipe)).toBe(true);
    // The walk works: Home reaches the swipe through its card.
    expect(
      pathToSwipe(path.join(srcDir, 'screens/Home/Home.tsx')),
    ).toBeDefined();
  });

  // `JobSheet` puts what it is given into a Modal, so whoever draws one counts too.
  const inModal = files.filter(file => /<(Modal|JobSheet)\b/.test(read(file)));

  it('knows the sheets and dialogs that are Modals', () => {
    const names = inModal.map(file => path.basename(file));
    expect(names).toEqual(
      expect.arrayContaining(['JobSheet.tsx', 'DialogHost.tsx']),
    );
  });

  it('nothing in a Modal or a JobSheet brings in ButtonSwipe', () => {
    expect(inModal.map(pathToSwipe).filter(Boolean)).toEqual([]);
  });

  it('no other root registered with React Native brings in ButtonSwipe', () => {
    const index = path.join(rootDir, 'index.js');
    const code = read(index);
    const roots = [...code.matchAll(/import\s[^'";]*?from\s+['"]([^'"]+)['"]/g)]
      .map(match => resolve(index, match[1]))
      .filter((file): file is string => file !== undefined)
      // App holds the wrapper itself.
      .filter(file => file !== path.join(rootDir, 'App.tsx'));
    expect(roots.length).toBeGreaterThan(0);
    expect(roots.map(pathToSwipe).filter(Boolean)).toEqual([]);
  });
});
