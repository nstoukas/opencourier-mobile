import { isNoAppForFile } from './statementsApi';

// Row 380: only react-native-blob-util's "no app" code counts; every other failure keeps the old words.
describe('isNoAppForFile (row 380)', () => {
  it('is true for the ENOAPP code only', () => {
    expect(isNoAppForFile({ code: 'ENOAPP' })).toBe(true);
    expect(isNoAppForFile({ code: 'ENOENT' })).toBe(false);
    expect(isNoAppForFile(new Error('ENOAPP'))).toBe(false);
    expect(isNoAppForFile(null)).toBe(false);
    expect(isNoAppForFile(undefined)).toBe(false);
  });
});
