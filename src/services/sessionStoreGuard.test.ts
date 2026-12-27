import fs from 'fs';
import path from 'path';

// Spec 0118, AC-3: only `sessionStore.ts` reads or writes the stored login. This test reads the app's source files
// (never the tests) and fails if another one hands 'token', 'refreshToken' or 'session' to an AsyncStorage call.

const rootDir = path.resolve(__dirname, '../..');
const srcDir = path.resolve(__dirname, '..');
const THE_ONE_FILE = path.join(srcDir, 'services', 'sessionStore.ts');

const LOGIN_KEYS = ['token', 'refreshToken', 'session'];
// One of the three names as a whole text in quotes: 'token', "token" or `token`, but not 'tokenListeners'.
const QUOTED_LOGIN_KEY = new RegExp(
  `(['"\`])(${LOGIN_KEYS.join('|')})\\1`,
  'g',
);

function sourceFilesUnder(dir: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...sourceFilesUnder(full));
    } else if (
      /\.(ts|tsx|js|jsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx|js|jsx)$/.test(entry.name)
    ) {
      files.push(full);
    }
  }
  return files;
}

// The text between the brackets of each `AsyncStorage.something( ... )` call in a file.
function asyncStorageCalls(content: string): string[] {
  const calls: string[] = [];
  const start = /AsyncStorage\s*\.\s*\w+\s*\(/g;
  let match = start.exec(content);
  while (match) {
    // Walk to the bracket that closes this call, counting the ones opened inside it.
    let depth = 1;
    let at = match.index + match[0].length;
    while (at < content.length && depth > 0) {
      if (content[at] === '(') {
        depth += 1;
      } else if (content[at] === ')') {
        depth -= 1;
      }
      at += 1;
    }
    calls.push(content.slice(match.index, at));
    match = start.exec(content);
  }
  return calls;
}

// What a file does with the stored login, as lines to show in the failure. Empty when it does nothing.
function loginKeyUses(content: string): string[] {
  const found: string[] = [];
  // 1. A key written straight into the call: AsyncStorage.getItem('token').
  for (const call of asyncStorageCalls(content)) {
    for (const key of call.match(QUOTED_LOGIN_KEY) ?? []) {
      found.push(`${key} in ${call.replace(/\s+/g, ' ')}`);
    }
  }
  // 2. A key kept in a constant first: const KEY = 'token'; AsyncStorage.getItem(KEY). A file that uses AsyncStorage
  // (by its name or by its package, for a `require`) has no reason to name one of the three at all.
  if (/AsyncStorage|async-storage/.test(content)) {
    for (const key of content.match(QUOTED_LOGIN_KEY) ?? []) {
      found.push(`${key} in a file that uses AsyncStorage`);
    }
  }
  return found;
}

describe('AC-3 guard: only sessionStore.ts touches the stored login (spec 0118)', () => {
  const sourceFiles = [
    ...sourceFilesUnder(srcDir),
    path.join(rootDir, 'App.tsx'),
    path.join(rootDir, 'index.js'),
  ].filter(file => fs.existsSync(file));
  const relative = (file: string) => path.relative(rootDir, file);

  it('really reads the source: the files that used to read the token are in the list', () => {
    // An empty or wrong list would let the test below pass without checking anything.
    expect(sourceFiles.length).toBeGreaterThan(100);
    const names = sourceFiles.map(relative);
    for (const name of [
      'src/services/sessionStore.ts',
      'src/services/session.ts',
      'src/services/Client.ts',
      'src/services/socket.tsx',
      'src/services/liveConnection.ts',
      'src/services/statements/statementsApi.ts',
      'src/services/offerPush/pushHandlers.ts',
      'src/services/offerPush/answerOffer.ts',
      'src/services/upgradeGate.ts',
      'src/hooks/useLogout.ts',
      'src/screens/Loading/Loading.tsx',
    ]) {
      expect(names).toContain(name);
    }
    expect(names.filter(name => /\.test\./.test(name))).toEqual([]);
  });

  it('finds the keys in the one file that may use them, so the search itself works on real code', () => {
    const uses = loginKeyUses(fs.readFileSync(THE_ONE_FILE, 'utf8'));

    for (const key of LOGIN_KEYS) {
      expect(uses.some(use => use.startsWith(`'${key}'`))).toBe(true);
    }
  });

  it('no other source file passes token, refreshToken or session to AsyncStorage', () => {
    const offenders: string[] = [];
    let checked = 0;
    for (const file of sourceFiles) {
      if (file === THE_ONE_FILE) {
        continue;
      }
      checked += 1;
      for (const use of loginKeyUses(fs.readFileSync(file, 'utf8'))) {
        offenders.push(`${relative(file)}: ${use}`);
      }
    }

    expect(checked).toBeGreaterThan(100);
    expect(offenders).toEqual([]);
  });

  describe('what the search catches', () => {
    it.each([
      ["await AsyncStorage.getItem('token');", "'token'"],
      ['AsyncStorage.getItem("refreshToken")', '"refreshToken"'],
      ['AsyncStorage.setItem(`session`, locked)', '`session`'],
      ["AsyncStorage.multiRemove(['token', 'refreshToken']);", "'token'"],
      [
        "AsyncStorage.multiSet([\n  ['token', accessToken],\n  ['refreshToken', refreshToken],\n]);",
        "'refreshToken'",
      ],
      ["AsyncStorage\n  .removeItem('session')", "'session'"],
      ["AsyncStorage.getItem(keyOf('token')).then(() => other())", "'token'"],
      [
        "import AsyncStorage from 'x';\nconst KEY = 'token';\nAsyncStorage.getItem(KEY);",
        "'token'",
      ],
      [
        "require('@react-native-async-storage/async-storage').default.multiRemove(['token']);",
        "'token'",
      ],
    ])('%s', (source, key) => {
      const uses = loginKeyUses(source);

      expect(uses.length).toBeGreaterThan(0);
      expect(uses.join('\n')).toContain(key);
    });

    it.each([
      // Other keys, and names that only begin or end like one of the three.
      "AsyncStorage.getItem('answered_offer_ids');",
      "AsyncStorage.multiRemove(['push_token', 'sessionNotes', 'tokens']);",
      // The app's own store, which is the way in.
      "import { readAccessToken } from './sessionStore';\nconst token = await readAccessToken();",
      // The word in a file that never touches AsyncStorage (a type, a push field).
      "export type Notice = { kind: 'session' | 'token' };",
      // The word after the call has closed.
      "AsyncStorage.getItem('other').then(() => track('session'));\n",
    ])('lets through: %s', source => {
      const direct = asyncStorageCalls(source).flatMap(
        call => call.match(QUOTED_LOGIN_KEY) ?? [],
      );

      expect(direct).toEqual([]);
    });

    it('a file that does not use AsyncStorage may say the words', () => {
      expect(
        loginKeyUses("export type Notice = { kind: 'session' | 'token' };"),
      ).toEqual([]);
    });
  });
});
