import i18n from '@app/localization/i18n';
import { AuthScreenKind, authFailureOf } from './authErrors';

// Specs 0039 (AC-5, AC-6, AC-11), 0051 (AC-2) and 0093 (AC-9): what a logged out screen says.
const refusal = (status: number, code?: string, message?: string) => ({
  response: {
    status,
    data: code
      ? { error: true, result: [{ code, message, statusCode: status }] }
      : {},
  },
});

const SERVER_SENTENCE =
  'Your account was deactivated by the co-op. If you think this is a mistake, call the co-op on +30 24210 12345.';

const NO_CONNECTION = {
  tone: 'yellow',
  title: 'No connection',
  line: 'Check your signal and try again.',
};
const TOO_MANY = {
  tone: 'red',
  title: 'Too many tries',
  line: 'Wait a minute and try again.',
};
const WRONG_LOGIN = {
  tone: 'red',
  title: "That email and password don't match",
  line: 'Try again, or reset your password.',
};
const RESET_OFF = {
  tone: 'red',
  title: "Reset by email isn't set up yet",
  line: 'Ask the co-op to set a new password.',
};
const WRONG_CODE = {
  tone: 'red',
  title: 'That code is wrong or has expired',
  line: 'Ask for a new one.',
};
const OTHER = {
  tone: 'red',
  title: 'Something went wrong',
  line: 'Try again in a minute.',
};

const SCREENS: AuthScreenKind[] = ['login', 'forgot', 'reset', 'load'];

describe('authFailureOf (spec 0093, AC-9)', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it.each(SCREENS)('no answer at all on %s is yellow "No connection"', s => {
    expect(authFailureOf(new Error('Network Error'), s)).toEqual(NO_CONNECTION);
    expect(authFailureOf(undefined, s)).toEqual(NO_CONNECTION);
  });

  it.each(SCREENS)('429 on %s is "Too many tries"', s => {
    expect(authFailureOf(refusal(429), s)).toEqual(TOO_MANY);
  });

  it.each(SCREENS)('a server error on %s is the general sentence', s => {
    expect(authFailureOf(refusal(500), s)).toEqual(OTHER);
  });

  it.each<[number, AuthScreenKind, object]>([
    [403, 'login', WRONG_LOGIN],
    [403, 'forgot', OTHER],
    [403, 'reset', OTHER],
    [403, 'load', OTHER],
    [503, 'forgot', RESET_OFF],
    [503, 'login', OTHER],
    [503, 'reset', OTHER],
    [503, 'load', OTHER],
    [400, 'reset', WRONG_CODE],
    [400, 'login', OTHER],
    [400, 'forgot', OTHER],
    [401, 'login', OTHER],
    [401, 'reset', OTHER],
    // A login that could not be renewed for want of signal (AC-7).
    [401, 'load', NO_CONNECTION],
  ])('%d on %s', (status, s, expected) => {
    expect(authFailureOf(refusal(status), s)).toEqual(expected);
  });

  it.each(SCREENS)("a deactivated account on %s: the server's own words", s => {
    expect(
      authFailureOf(refusal(401, 'ACCOUNT_DEACTIVATED', SERVER_SENTENCE), s),
    ).toEqual({
      tone: 'red',
      title: 'Your account was deactivated',
      line: SERVER_SENTENCE,
    });
  });

  it("with no sentence from the server, the app's own deactivated words", () => {
    expect(
      authFailureOf(refusal(401, 'ACCOUNT_DEACTIVATED'), 'login').line,
    ).toBe(
      'Your account was deactivated by the co-op. If you think this is a mistake, contact the co-op.',
    );
  });

  it('the code decides, never the message', () => {
    expect(
      authFailureOf(refusal(403, 'FORBIDDEN', SERVER_SENTENCE), 'login'),
    ).toEqual(WRONG_LOGIN);
  });

  it('never shows an HTTP code or the error code', () => {
    const shown = Object.values(
      authFailureOf(
        refusal(401, 'ACCOUNT_DEACTIVATED', SERVER_SENTENCE),
        'login',
      ),
    ).join(' ');
    expect(shown).not.toContain('401');
    expect(shown).not.toContain('ACCOUNT_DEACTIVATED');
  });

  it('every title and line has its Greek words', async () => {
    await i18n.changeLanguage('el');
    for (const error of [
      new Error('x'),
      refusal(429),
      refusal(500),
      refusal(403),
    ]) {
      const { title, line } = authFailureOf(error, 'login');
      expect(title).toMatch(/\p{Script=Greek}/u);
      expect(line).toMatch(/\p{Script=Greek}/u);
    }
    expect(authFailureOf(refusal(503), 'forgot').title).toMatch(
      /\p{Script=Greek}/u,
    );
    expect(authFailureOf(refusal(400), 'reset').title).toMatch(
      /\p{Script=Greek}/u,
    );
  });
});
