import React from 'react';
import { ActivityIndicator, Text } from 'react-native';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Query, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import {
  fetchSignedInPhones,
  SignedInPhone,
  signOutOtherPhones,
} from '@app/services/account/accountApi';
import * as dialog from '@app/services/dialog';
import { shouldKeepQuery } from '@app/services/queryPersistence';
import { setAppLocale } from '@app/utilities/locale';
import { QueryKeys } from '@app/utilities/queryKeys';
import { SignedInPhones } from './SignedInPhones';

// The two calls the screen makes. The tests decide what the server answers.
jest.mock('@app/services/account/accountApi', () => ({
  fetchSignedInPhones: jest.fn(),
  signOutOtherPhones: jest.fn(),
}));

const mockFetch = fetchSignedInPhones as jest.Mock;
const mockSignOut = signOutOtherPhones as jest.Mock;

const phone = (overrides: Partial<SignedInPhone>): SignedInPhone => ({
  id: 'login-1',
  platform: 'ANDROID',
  phoneModel: 'Samsung SM-A546B',
  signedInAt: '2026-12-13T12:20:00.000Z',
  isThisPhone: false,
  ...overrides,
});

const THIS = phone({ id: 'this', isThisPhone: true });
const OLD = phone({ id: 'old', phoneModel: 'Xiaomi Redmi Note 12' });
const OLDER = phone({ id: 'older', phoneModel: 'iPhone', platform: 'IOS' });
const OLDEST = phone({ id: 'oldest', phoneModel: 'Nokia G21' });

// What `GET courier/logins` answers: the true total, and the lines (at most 50 of them).
const answer = (logins: SignedInPhone[], total = logins.length) => ({
  total,
  logins,
});

// A refusal as the backend words it: { error: true, result: [{ code, message, statusCode }] }.
const refusal = (status: number, code?: string, message?: string) => ({
  response: {
    status,
    data: code
      ? { error: true, result: [{ code, message, statusCode: status }] }
      : {},
  },
});

// A request the test ends by hand.
const pending = () => {
  let succeed!: () => void;
  let fail!: (error: unknown) => void;
  const work = new Promise<void>((resolve, reject) => {
    succeed = resolve;
    fail = reject;
  });
  return { work, succeed, fail };
};

const BUTTON = 'Sign out the others';
const NOT_SIGNED_OUT = 'The other phones were not signed out. Try again.';

// Spec 0117: "Signed in phones", from Account.
describe('SignedInPhones (spec 0117)', () => {
  let queryClient: QueryClient;
  let showDialog: jest.SpyInstance;
  const navigation: any = { goBack: jest.fn() };

  const renderScreen = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <SignedInPhones navigation={navigation} route={{} as any} />
      </QueryClientProvider>,
    );

  // Every text on the screen, top to bottom.
  const texts = (): string[] =>
    screen
      .UNSAFE_getAllByType(Text)
      .map(node => [node.props.children].flat(Infinity).join('').trim());

  const button = () => screen.queryByLabelText(BUTTON);

  // The question the screen asked, and a press on one of its answers.
  const asked = (): dialog.Dialog => showDialog.mock.calls[0][0];
  const answerWith = async (text: string) => {
    const chosen = asked().buttons!.find(b => b.text === text)!;
    // Not awaited: the request it starts may still be waiting for its answer.
    await act(async () => {
      chosen.onPress?.();
    });
  };
  const pressButton = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(BUTTON));
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFetch.mockReset();
    mockSignOut.mockReset();
    dialog.clearDialogs();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    });
    showDialog = jest.spyOn(dialog, 'showDialog');
  });

  afterEach(async () => {
    cleanup();
    queryClient.clear();
    dialog.clearDialogs();
    jest.restoreAllMocks();
    if (i18n.language !== 'en') {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
    setAppLocale('en');
  });

  describe('the list (AC-2)', () => {
    it('is titled "Signed in phones", and Back goes back', async () => {
      mockFetch.mockResolvedValue(answer([THIS]));
      renderScreen();

      expect(screen.getByText('Signed in phones')).toBeTruthy();
      await screen.findByText('Samsung SM-A546B');
      fireEvent.press(screen.getByTestId('screen-back'));
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it('draws the phones in the order the server sent them, without sorting them again', async () => {
      // Not by model and not by time: only the server's own order explains this one.
      mockFetch.mockResolvedValue(
        answer([
          phone({
            id: 'this',
            isThisPhone: true,
            phoneModel: 'Samsung SM-A546B',
            signedInAt: '2026-12-01T08:00:00.000Z',
          }),
          phone({
            id: 'c',
            phoneModel: 'Xiaomi Redmi Note 12',
            signedInAt: '2026-12-10T08:00:00.000Z',
          }),
          phone({
            id: 'b',
            phoneModel: 'iPhone',
            signedInAt: '2026-12-05T08:00:00.000Z',
          }),
          phone({
            id: 'a',
            phoneModel: 'Nokia G21',
            signedInAt: '2026-12-07T08:00:00.000Z',
          }),
        ]),
      );
      renderScreen();

      await screen.findByText('Nokia G21');
      const models = [
        'Samsung SM-A546B',
        'Xiaomi Redmi Note 12',
        'iPhone',
        'Nokia G21',
      ];
      expect(texts().filter(text => models.includes(text))).toEqual(models);
    });

    it('says "Phone" for a phone whose model the server does not know', async () => {
      mockFetch.mockResolvedValue(
        answer([THIS, phone({ id: 'unknown', phoneModel: null })]),
      );
      renderScreen();

      expect(await screen.findByText('Phone')).toBeTruthy();
      expect(screen.queryByText(/null|undefined/)).toBeNull();
    });

    it('marks exactly one line "This phone": the one the server says is this phone', async () => {
      mockFetch.mockResolvedValue(
        // Two lines of the very same model: only the server's mark tells them apart.
        answer([THIS, phone({ id: 'twin' }), OLD]),
      );
      renderScreen();

      await screen.findByText('Xiaomi Redmi Note 12');
      expect(screen.getAllByText('This phone')).toHaveLength(1);
      // The mark comes right after this phone's own model and sign in time, before the next phone.
      const all = texts();
      const mark = all.indexOf('This phone');
      expect(all.indexOf('Samsung SM-A546B')).toBeLessThan(mark);
      expect(mark).toBeLessThan(all.lastIndexOf('Samsung SM-A546B'));
    });

    describe("the sign in time, on the co-op's clock (Europe/Athens)", () => {
      beforeEach(() => {
        // "This year" for the day's label: December 2026.
        jest
          .spyOn(Date, 'now')
          .mockReturnValue(Date.parse('2026-12-20T10:00:00.000Z'));
      });

      it('reads "Signed in 13/12, 14:20" for 12:20 UTC', async () => {
        mockFetch.mockResolvedValue(
          answer([phone({ signedInAt: '2026-12-13T12:20:00.000Z' })]),
        );
        renderScreen();

        expect(await screen.findByText('Signed in 13/12, 14:20')).toBeTruthy();
        // Never the raw time.
        expect(screen.queryByText(/2026-12-13|12:20/)).toBeNull();
      });

      // The same moments on a phone in another time zone are tested in dateLabels.test.ts (coopDayOf), which
      // starts a second Node with another TZ; a running Jest cannot change its own.
      it('close to midnight, shows the Athens day and time: 22:30 UTC on the 13th is 00:30 on the 14th', async () => {
        mockFetch.mockResolvedValue(
          answer([
            phone({ id: 'late', signedInAt: '2026-12-13T22:30:00.000Z' }),
            phone({
              id: 'summer',
              phoneModel: 'iPhone',
              // Summer time: Athens is three hours ahead, so 21:30 UTC on 30 June is 00:30 on 1 July.
              signedInAt: '2026-06-30T21:30:00.000Z',
            }),
          ]),
        );
        renderScreen();

        expect(await screen.findByText('Signed in 14/12, 00:30')).toBeTruthy();
        expect(screen.getByText('Signed in 01/07, 00:30')).toBeTruthy();
      });

      it('names the year of a sign in from another year', async () => {
        mockFetch.mockResolvedValue(
          answer([phone({ signedInAt: '2025-11-13T12:20:00.000Z' })]),
        );
        renderScreen();

        expect(
          await screen.findByText('Signed in 13/11/2025, 14:20'),
        ).toBeTruthy();
      });
    });

    it("is read again on each visit, and the last visit's list is not shown meanwhile", async () => {
      mockFetch.mockResolvedValueOnce(answer([THIS, OLD]));
      const first = renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      first.unmount();
      // Lets the cache drop what nobody looks at any more.
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
      });

      // The second visit's read gets no answer yet.
      mockFetch.mockReturnValueOnce(new Promise(() => {}));
      renderScreen();

      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      expect(screen.queryByText('Xiaomi Redmi Note 12')).toBeNull();
      expect(screen.queryByText('Samsung SM-A546B')).toBeNull();
      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    });

    it('is never among the queries saved on the phone', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');

      // Every query that holds a phone's model, whatever its key is called.
      const withPhones = queryClient
        .getQueryCache()
        .getAll()
        .filter(query =>
          JSON.stringify(query.state.data ?? null).includes('Xiaomi'),
        );
      expect(withPhones).toHaveLength(1);
      expect(withPhones.map(shouldKeepQuery)).toEqual([false]);
      // And by its name, with data and in every status.
      for (const status of ['success', 'error', 'pending']) {
        const query = {
          queryKey: [QueryKeys.signedInPhones],
          state: { status, data: answer([THIS, OLD]) },
        } as unknown as Query;
        expect(shouldKeepQuery(query)).toBe(false);
      }
    });
  });

  describe('the screen states', () => {
    it('loading: a spinner, no phone, no button and no "could not load"', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderScreen();

      expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
      expect(screen.queryByText('Could not load your phones.')).toBeNull();
      expect(screen.queryByText('This phone')).toBeNull();
      expect(button()).toBeNull();
    });

    it('could not load: says so with "Try again", which reads again and then shows the list', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network Error'));
      renderScreen();

      expect(
        await screen.findByText('Could not load your phones.'),
      ).toBeTruthy();
      expect(button()).toBeNull();
      expect(screen.queryByText('This phone')).toBeNull();

      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      fireEvent.press(screen.getByText('Try again'));

      expect(await screen.findByText('Xiaomi Redmi Note 12')).toBeTruthy();
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(screen.queryByText('Could not load your phones.')).toBeNull();
      expect(button()).toBeTruthy();
    });
  });

  describe('the button and its question (AC-5)', () => {
    it('with no other phone there is no button', async () => {
      mockFetch.mockResolvedValue(answer([THIS]));
      renderScreen();

      await screen.findByText('This phone');
      expect(button()).toBeNull();
      expect(screen.queryByText(BUTTON)).toBeNull();
      expect(screen.queryByTestId('form-footer')).toBeNull();
    });

    it('with one other phone, asks once "Sign out the other phone?", with no number', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');

      expect(screen.getAllByLabelText(BUTTON)).toHaveLength(1);
      await pressButton();

      expect(showDialog).toHaveBeenCalledTimes(1);
      expect(asked().title).toBe('Sign out the other phone?');
      expect(`${asked().title}${asked().body ?? ''}`).not.toMatch(/\d/);
      expect(asked().buttons!.map(b => [b.text, b.tone])).toEqual([
        [BUTTON, 'destructive'],
        ['Cancel', 'cancel'],
      ]);
      // Nothing is sent before the rider answers.
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it('with three others, asks "Sign out the 3 other phones?"', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD, OLDER, OLDEST]));
      renderScreen();
      await screen.findByText('Nokia G21');

      await pressButton();

      expect(asked().title).toBe('Sign out the 3 other phones?');
    });

    it('counts the others from the total, not from the lines sent: a total of 60 with 50 lines asks about 59', async () => {
      const fifty = [
        THIS,
        ...Array.from({ length: 49 }, (_unused, i) =>
          phone({ id: `other-${i}`, phoneModel: `Phone number ${i}` }),
        ),
      ];
      mockFetch.mockResolvedValue(answer(fifty, 60));
      renderScreen();
      await screen.findByText('Phone number 48');

      await pressButton();

      expect(asked().title).toBe('Sign out the 59 other phones?');
    });

    it("a total of 2 shows the button even when only this phone's line came", async () => {
      mockFetch.mockResolvedValue(answer([THIS], 2));
      renderScreen();
      await screen.findByText('This phone');

      await pressButton();

      expect(asked().title).toBe('Sign out the other phone?');
    });

    it('Cancel sends nothing and changes nothing', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      await pressButton();

      await answerWith('Cancel');

      expect(mockSignOut).not.toHaveBeenCalled();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Xiaomi Redmi Note 12')).toBeTruthy();
      expect(button()!.props.accessibilityState.busy).toBe(false);
      expect(screen.queryByTestId('sign-out-others-error')).toBeNull();
    });

    it('one tap on the confirm sends one request, and the button is busy until its answer', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      const request = pending();
      mockSignOut.mockReturnValue(request.work);
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      expect(button()!.props.accessibilityState.busy).toBe(false);
      await pressButton();

      await answerWith(BUTTON);

      expect(mockSignOut).toHaveBeenCalledTimes(1);
      // The rider's id is never sent: the server reads it from the token.
      expect(mockSignOut.mock.calls[0]).toEqual([]);
      expect(button()!.props.accessibilityState.busy).toBe(true);

      // A tap on the busy button asks nothing and sends nothing more.
      await pressButton();
      expect(showDialog).toHaveBeenCalledTimes(1);
      expect(mockSignOut).toHaveBeenCalledTimes(1);

      mockFetch.mockResolvedValue(answer([THIS]));
      await act(async () => {
        request.succeed();
      });

      await waitFor(() => expect(button()).toBeNull());
      expect(mockSignOut).toHaveBeenCalledTimes(1);
    });

    it('the button is busy until a refusal too, then works again', async () => {
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      const request = pending();
      mockSignOut.mockReturnValue(request.work);
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      await pressButton();
      await answerWith(BUTTON);
      expect(button()!.props.accessibilityState.busy).toBe(true);

      await act(async () => {
        request.fail(refusal(500));
      });

      await waitFor(() =>
        expect(button()!.props.accessibilityState.busy).toBe(false),
      );
    });
  });

  describe('after the sign out (AC-8, AC-10, AC-19, "Screen states")', () => {
    beforeEach(() => {
      // December 2026 is "this year": the sign in line below has no year in it.
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-12-20T10:00:00.000Z'));
    });

    // Opens the screen with these phones, taps the button and confirms.
    const signOutFrom = async (logins: SignedInPhone[]) => {
      mockFetch.mockResolvedValueOnce(answer(logins));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      await pressButton();
      await answerWith(BUTTON);
    };

    const expectOnlyThisPhone = () => {
      expect(screen.getByText('Samsung SM-A546B')).toBeTruthy();
      expect(screen.getAllByText('This phone')).toHaveLength(1);
      expect(screen.queryByText('Xiaomi Redmi Note 12')).toBeNull();
      expect(screen.queryByText('iPhone')).toBeNull();
      expect(button()).toBeNull();
    };

    // AC-10: no message at all, and not one word about the password.
    const expectNothingSaid = () => {
      expect(screen.queryByTestId('sign-out-others-error')).toBeNull();
      // Only the question itself was ever a dialog.
      expect(showDialog).toHaveBeenCalledTimes(1);
      const words = [
        ...texts(),
        ...showDialog.mock.calls.map(
          ([asking]) => `${asking.title ?? ''} ${asking.body ?? ''}`,
        ),
      ].join(' | ');
      expect(words).not.toMatch(/password|κωδικ/i);
      // What stands on the screen is the title, this phone's three lines, and nothing more.
      expect(texts().filter(text => text !== '')).toEqual([
        i18n.t('translations:signed_in_phones'),
        'Samsung SM-A546B',
        expect.stringMatching(/^(Signed in|Σύνδεση) 13\/12, 14:20$/),
        i18n.t('translations:signed_in_phones_this'),
      ]);
    };

    it('that worked: the list is read again, only this phone shows, the button is gone and nothing is said', async () => {
      mockSignOut.mockResolvedValue(undefined);
      mockFetch.mockResolvedValue(answer([THIS]));

      await signOutFrom([THIS, OLD, OLDER]);

      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      await waitFor(() => expectOnlyThisPhone());
      expectNothingSaid();
    });

    it('that worked, but the read after it failed: still only this phone, no button, and nothing said', async () => {
      jest.spyOn(console, 'log').mockImplementation(() => {});
      mockSignOut.mockResolvedValue(undefined);
      mockFetch.mockRejectedValue(new Error('Network Error'));

      await signOutFrom([THIS, OLD, OLDER]);

      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      await waitFor(() => expectOnlyThisPhone());
      expect(screen.queryByText('Could not load your phones.')).toBeNull();
      expectNothingSaid();
    });

    it('that worked in Greek says nothing about the password either', async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      setAppLocale('el');
      mockSignOut.mockResolvedValue(undefined);
      mockFetch.mockResolvedValueOnce(answer([THIS, OLD]));
      mockFetch.mockResolvedValue(answer([THIS]));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');
      await act(async () => {
        fireEvent.press(screen.getByLabelText('Αποσύνδεση των άλλων'));
      });
      await answerWith('Αποσύνδεση των άλλων');

      await waitFor(() =>
        expect(screen.queryByText('Xiaomi Redmi Note 12')).toBeNull(),
      );
      expect(screen.queryByLabelText('Αποσύνδεση των άλλων')).toBeNull();
      expectNothingSaid();
    });

    it('that failed: the red message, the list is read again, and the button stays for another try', async () => {
      mockSignOut.mockRejectedValue(refusal(500));
      mockFetch.mockResolvedValue(answer([THIS, OLD, OLDER]));

      await signOutFrom([THIS, OLD, OLDER]);

      const message = await screen.findByTestId('sign-out-others-error');
      expect(screen.getByText(NOT_SIGNED_OUT)).toBeTruthy();
      expect(
        [message.props.accessibilityLabel, ...texts()].join(' | '),
      ).toContain(NOT_SIGNED_OUT);
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
      // Nothing was signed out, so nothing is taken off the list.
      expect(screen.getByText('Xiaomi Redmi Note 12')).toBeTruthy();
      expect(screen.getByText('iPhone')).toBeTruthy();
      expect(button()!.props.accessibilityState.busy).toBe(false);
      // On the screen, not in a dialog.
      expect(showDialog).toHaveBeenCalledTimes(1);
    });

    it('with no answer at all (no signal): the same message, and the list is read again', async () => {
      mockSignOut.mockRejectedValue(new Error('Network Error'));
      mockFetch.mockResolvedValue(answer([THIS, OLD]));

      await signOutFrom([THIS, OLD]);

      expect(await screen.findByText(NOT_SIGNED_OUT)).toBeTruthy();
      await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    // Review of 27 December: a sign out can work on the server and its answer get lost. The list read
    // again is the server's own, so it decides what the screen says.
    describe('with no answer, when the list read again decides', () => {
      const noSignal = () => new Error('Network Error');
      const timedOut = () =>
        Object.assign(new Error('timeout of 10000ms exceeded'), {
          code: 'ECONNABORTED',
        });

      it.each([
        ['no signal', noSignal],
        ['a timeout', timedOut],
      ])(
        'it worked on the server (%s): the list read again has only this phone, and no "not signed out" message is left',
        async (_name, failure) => {
          mockSignOut.mockRejectedValue(failure());
          mockFetch.mockResolvedValue(answer([THIS]));

          await signOutFrom([THIS, OLD]);

          await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
          await waitFor(() => expect(button()).toBeNull());
          expect(screen.queryByText(NOT_SIGNED_OUT)).toBeNull();
          expectOnlyThisPhone();
          expectNothingSaid();
        },
      );

      it('it worked on the server for three other phones: the same', async () => {
        mockSignOut.mockRejectedValue(noSignal());
        mockFetch.mockResolvedValue(answer([THIS]));

        await signOutFrom([THIS, OLD, OLDER, OLDEST]);

        await waitFor(() => expect(button()).toBeNull());
        expect(screen.queryByText(NOT_SIGNED_OUT)).toBeNull();
        expectOnlyThisPhone();
        expectNothingSaid();
      });

      it('the other phone is still in the list read again: the message stays, with the button for another try', async () => {
        mockSignOut.mockRejectedValue(noSignal());
        mockFetch.mockResolvedValue(answer([THIS, OLD]));

        await signOutFrom([THIS, OLD]);

        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
        await waitFor(() =>
          expect(button()!.props.accessibilityState.busy).toBe(false),
        );
        // Still there once the fresh list is drawn, not only while it was on its way.
        expect(screen.getByText(NOT_SIGNED_OUT)).toBeTruthy();
        expect(screen.getByTestId('sign-out-others-error')).toBeTruthy();
        expect(screen.getByText('Xiaomi Redmi Note 12')).toBeTruthy();
        expect(button()).not.toBeNull();
      });

      it('only some of the others are gone from the list read again: the message stays', async () => {
        mockSignOut.mockRejectedValue(noSignal());
        mockFetch.mockResolvedValue(answer([THIS, OLD]));

        await signOutFrom([THIS, OLD, OLDER]);

        await waitFor(() => expect(screen.queryByText('iPhone')).toBeNull());
        await waitFor(() =>
          expect(button()!.props.accessibilityState.busy).toBe(false),
        );
        expect(screen.getByText(NOT_SIGNED_OUT)).toBeTruthy();
        expect(screen.getByText('Xiaomi Redmi Note 12')).toBeTruthy();
      });

      it("the total says another phone is left though only this phone's line came: the message stays", async () => {
        mockSignOut.mockRejectedValue(noSignal());
        mockFetch.mockResolvedValue(answer([THIS], 2));

        await signOutFrom([THIS, OLD]);

        await waitFor(() =>
          expect(screen.queryByText('Xiaomi Redmi Note 12')).toBeNull(),
        );
        await waitFor(() =>
          expect(button()!.props.accessibilityState.busy).toBe(false),
        );
        expect(screen.getByText(NOT_SIGNED_OUT)).toBeTruthy();
      });
    });

    it('a second try after a failure clears the old message while it works', async () => {
      mockSignOut.mockRejectedValueOnce(refusal(500));
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      await signOutFrom([THIS, OLD]);
      await screen.findByText(NOT_SIGNED_OUT);

      mockSignOut.mockResolvedValue(undefined);
      mockFetch.mockResolvedValue(answer([THIS]));
      await pressButton();
      // The dialog the second tap asked.
      const second: dialog.Dialog = showDialog.mock.calls[1][0];
      await act(async () => {
        second.buttons!.find(b => b.text === BUTTON)!.onPress?.();
      });

      await waitFor(() => expect(button()).toBeNull());
      expect(screen.queryByText(NOT_SIGNED_OUT)).toBeNull();
      expect(mockSignOut).toHaveBeenCalledTimes(2);
    });

    describe('AC-19: an open SOS (409, SIGN_OUT_DURING_SOS)', () => {
      const SOS_REFUSAL = refusal(
        409,
        'SIGN_OUT_DURING_SOS',
        'You have an open SOS. Try again when it ends.',
      );

      it("shows the server's sentence, not the general one, and signs nothing out", async () => {
        mockSignOut.mockRejectedValue(SOS_REFUSAL);
        mockFetch.mockResolvedValue(answer([THIS, OLD]));

        await signOutFrom([THIS, OLD]);

        expect(
          await screen.findByText(
            'You have an open SOS. Try again when it ends.',
          ),
        ).toBeTruthy();
        expect(screen.getByTestId('sign-out-others-error')).toBeTruthy();
        expect(screen.queryByText(NOT_SIGNED_OUT)).toBeNull();
        expect(screen.getByText('Xiaomi Redmi Note 12')).toBeTruthy();
        expect(button()).toBeTruthy();
      });

      it("in Greek, shows it in Greek though the server's own sentence came in English", async () => {
        await act(async () => {
          await i18n.changeLanguage('el');
        });
        setAppLocale('el');
        mockSignOut.mockRejectedValue(SOS_REFUSAL);
        mockFetch.mockResolvedValue(answer([THIS, OLD]));
        renderScreen();
        await screen.findByText('Xiaomi Redmi Note 12');
        await act(async () => {
          fireEvent.press(screen.getByLabelText('Αποσύνδεση των άλλων'));
        });
        await answerWith('Αποσύνδεση των άλλων');

        expect(
          await screen.findByText(
            'Έχετε ανοιχτό SOS. Δοκιμάστε ξανά όταν λήξει.',
          ),
        ).toBeTruthy();
        expect(screen.queryByText(/open SOS/)).toBeNull();
      });

      it('another 409 keeps the general sentence', async () => {
        mockSignOut.mockRejectedValue(
          refusal(409, 'SOMETHING_ELSE', 'Some other refusal'),
        );
        mockFetch.mockResolvedValue(answer([THIS, OLD]));

        await signOutFrom([THIS, OLD]);

        expect(await screen.findByText(NOT_SIGNED_OUT)).toBeTruthy();
      });
    });

    it('a 401 says nothing here: the session itself tells the rider why', async () => {
      const request = pending();
      mockSignOut.mockReturnValue(request.work);
      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      await signOutFrom([THIS, OLD]);

      await act(async () => {
        request.fail(
          refusal(401, 'SIGNED_OUT', 'You were signed out. Log in again.'),
        );
      });

      await waitFor(() =>
        expect(button()!.props.accessibilityState.busy).toBe(false),
      );
      expect(screen.queryByTestId('sign-out-others-error')).toBeNull();
      expect(screen.queryByText(NOT_SIGNED_OUT)).toBeNull();
      expect(screen.queryByText(/signed out\./i)).toBeNull();
      // Only the question was a dialog.
      expect(showDialog).toHaveBeenCalledTimes(1);
    });

    describe('the rider went back before the answer came', () => {
      const leaveBeforeTheAnswer = async () => {
        const request = pending();
        mockSignOut.mockReturnValue(request.work);
        mockFetch.mockResolvedValue(answer([THIS, OLD]));
        await signOutFrom([THIS, OLD]);
        cleanup();
        return request;
      };

      it('a failure is told in a dialog, and nothing crashes', async () => {
        const errors = jest.spyOn(console, 'error');
        const request = await leaveBeforeTheAnswer();

        await act(async () => {
          request.fail(refusal(500));
          await new Promise(resolve => setTimeout(resolve, 20));
        });

        expect(showDialog).toHaveBeenCalledTimes(2);
        expect(showDialog.mock.calls[1][0].title).toBe(NOT_SIGNED_OUT);
        // No "state update on an unmounted component" and no error thrown on the way.
        expect(errors).not.toHaveBeenCalled();
      });

      it('an open SOS is told in a dialog too, in its own sentence', async () => {
        const request = await leaveBeforeTheAnswer();

        await act(async () => {
          request.fail(
            refusal(
              409,
              'SIGN_OUT_DURING_SOS',
              'You have an open SOS. Try again when it ends.',
            ),
          );
          await new Promise(resolve => setTimeout(resolve, 20));
        });

        expect(showDialog.mock.calls[1][0].title).toBe(
          'You have an open SOS. Try again when it ends.',
        );
      });

      it('a sign out that worked says nothing', async () => {
        const errors = jest.spyOn(console, 'error');
        const request = await leaveBeforeTheAnswer();

        await act(async () => {
          request.succeed();
          await new Promise(resolve => setTimeout(resolve, 20));
        });

        expect(showDialog).toHaveBeenCalledTimes(1);
        expect(errors).not.toHaveBeenCalled();
      });

      it('a 401 says nothing here either', async () => {
        const request = await leaveBeforeTheAnswer();

        await act(async () => {
          request.fail(refusal(401, 'SIGNED_OUT'));
          await new Promise(resolve => setTimeout(resolve, 20));
        });

        expect(showDialog).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('in Greek (AC-18)', () => {
    beforeEach(async () => {
      await act(async () => {
        await i18n.changeLanguage('el');
      });
      setAppLocale('el');
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(Date.parse('2026-12-20T10:00:00.000Z'));
    });

    it("draws the title, the mark, the unknown model, the line and the button in the spec's words", async () => {
      mockFetch.mockResolvedValue(
        answer([THIS, phone({ id: 'unknown', phoneModel: null })]),
      );
      renderScreen();

      expect(await screen.findByText('Κινητό')).toBeTruthy();
      expect(screen.getByText('Συνδεδεμένα κινητά')).toBeTruthy();
      expect(screen.getAllByText('Αυτό το κινητό')).toHaveLength(1);
      expect(screen.getAllByText('Σύνδεση 13/12, 14:20')).toHaveLength(2);
      expect(screen.getByLabelText('Αποσύνδεση των άλλων')).toBeTruthy();
    });

    it.each([
      [1, 'Αποσύνδεση του άλλου κινητού;'],
      [3, 'Αποσύνδεση των 3 άλλων κινητών;'],
    ])('with %i other(s) asks "%s"', async (others, question) => {
      mockFetch.mockResolvedValue(answer([THIS, OLD], others + 1));
      renderScreen();
      await screen.findByText('Xiaomi Redmi Note 12');

      await act(async () => {
        fireEvent.press(screen.getByLabelText('Αποσύνδεση των άλλων'));
      });

      expect(asked().title).toBe(question);
      expect(asked().buttons!.map(b => b.text)).toEqual([
        'Αποσύνδεση των άλλων',
        'Άκυρο',
      ]);
    });

    it('could not load, and a failed sign out', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network Error'));
      renderScreen();

      expect(
        await screen.findByText('Δεν φορτώθηκαν τα κινητά σας.'),
      ).toBeTruthy();

      mockFetch.mockResolvedValue(answer([THIS, OLD]));
      mockSignOut.mockRejectedValue(refusal(500));
      fireEvent.press(screen.getByText('Δοκιμάστε ξανά'));
      await screen.findByText('Xiaomi Redmi Note 12');
      await act(async () => {
        fireEvent.press(screen.getByLabelText('Αποσύνδεση των άλλων'));
      });
      await answerWith('Αποσύνδεση των άλλων');

      expect(
        await screen.findByText(
          'Τα άλλα κινητά δεν αποσυνδέθηκαν. Δοκιμάστε ξανά.',
        ),
      ).toBeTruthy();
    });
  });
});
