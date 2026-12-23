import fs from 'fs';
import path from 'path';

// Spec 0093 (AC-18): React Native says a keyboard is there only when it opens, so the app reports each
// new height itself. Kotlin cannot run here: this only checks that the report is wired in and sends the
// event `KeyboardAvoidingView` listens to.
const java = path.resolve(
  __dirname,
  '../android/app/src/main/java/com/opendeli',
);
const read = (file: string) =>
  fs
    .readFileSync(path.join(java, file), 'utf-8')
    .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

describe('the keyboard height report (spec 0093, AC-18)', () => {
  it('MainActivity starts it in onCreate', () => {
    const onCreate = read('MainActivity.kt').match(
      /override fun onCreate\([^)]*\)\s*\{([^}]*)\}/,
    );
    expect(onCreate).not.toBeNull();
    expect(onCreate![1]).toMatch(/\breportKeyboardHeightChanges\(\)/);
  });

  it("KeyboardHeight.kt sends React Native's own keyboardDidShow", () => {
    expect(read('KeyboardHeight.kt')).toMatch(
      /fun ReactActivity\.reportKeyboardHeightChanges\(\)/,
    );
    expect(read('KeyboardHeight.kt')).toMatch(/\.emit\("keyboardDidShow",/);
  });
});
