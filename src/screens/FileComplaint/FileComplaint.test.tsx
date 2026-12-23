import React from 'react';
import { Alert } from 'react-native';
import { AxiosError } from 'axios';
import { launchImageLibrary } from 'react-native-image-picker';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from '@app/localization/i18n';
import { FileComplaint } from './FileComplaint';
import * as dialog from '@app/services/dialog';
import { services } from '@app/services/service';
import { COMPLAINT_PHOTO_MAX_BYTES } from '@app/services/complaintService';
import { tidyPickedPhotos } from '@app/services/complaintPhotoFiles';

jest.mock('@app/services/complaintPhotoFiles', () => ({
  tidyPickedPhotos: jest.fn(),
}));
jest.mock('react-native-image-picker', () => ({
  launchImageLibrary: jest.fn(),
}));

const tr = (key: string) => i18n.t(`translations:${key}`);
const URI = 'file:///cache/rn_image_picker_lib_temp_one.jpg';
const picker = launchImageLibrary as jest.Mock;
const tidy = tidyPickedPhotos as jest.Mock;

// Spec 0091 (AC-13), spec 0052 (AC-2, AC-9), row 83. The real filing hook, with only the server faked.
describe('FileComplaint screen', () => {
  const navigation: any = { goBack: jest.fn() };
  let client: QueryClient;
  let server: jest.SpyInstance;
  let openDialog: jest.SpyInstance;
  let alert: jest.SpyInstance;
  let settle: { resolve: (v: any) => void; reject: (e: unknown) => void };

  const element = () => (
    <QueryClientProvider client={client}>
      <FileComplaint
        navigation={navigation}
        route={
          {
            params: {
              deliveryId: 'del-comp-100',
              deliveryLabel: 'Souvlaki Express, 19 Nov',
            },
          } as any
        }
      />
    </QueryClientProvider>
  );
  const open = () => render(element());
  const leave = (view: ReturnType<typeof open>) =>
    view.rerender(
      <QueryClientProvider client={client}>{null}</QueryClientProvider>,
    );
  const tick = async (run: () => void = () => {}) => {
    await act(async () => {
      run();
      await jest.advanceTimersByTimeAsync(1);
    });
  };
  const tap = async (testID: string) => {
    await act(async () => {
      fireEvent.press(screen.getByTestId(testID));
    });
  };
  const about = (who: 'RESTAURANT' | 'CUSTOMER') =>
    tap(`complaint-about-${who}`);
  const category = (code: string) => tap(`complaint-category-${code}`);
  const checked = (testID: string) =>
    screen.getByTestId(testID).props.accessibilityState.checked;
  const words = () => screen.getByTestId('complaint-text');
  const type = async (text: string) => {
    await act(async () => {
      fireEvent.changeText(words(), text);
    });
  };
  const button = async (key: string) => {
    await act(async () => {
      fireEvent.press(screen.getByText(tr(key)));
    });
  };
  const sendButton = () =>
    screen.UNSAFE_getByProps({ title: tr('complaint_send') });
  const send = async () => {
    await act(async () => {
      fireEvent.press(screen.getByLabelText(tr('complaint_send')));
    });
    await tick();
  };
  const fill = async () => {
    await about('RESTAURANT');
    await category('LONG_WAIT');
    await type('  Waited 25 minutes  ');
  };
  const addPhoto = async (asset: object = {}) => {
    picker.mockResolvedValueOnce({
      assets: [{ uri: URI, type: 'image/jpeg', fileSize: 1000, ...asset }],
    });
    await button('complaint_add_photo');
  };
  const failureWords = () =>
    screen.getByTestId('form-failure').props.accessibilityLabel;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity },
      },
    });
    server = jest
      .spyOn(services.complaintService, 'fileComplaint')
      .mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            settle = { resolve, reject };
          }) as any,
      );
    openDialog = jest.spyOn(dialog, 'showDialog').mockImplementation(() => {});
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    act(() => {
      jest.runOnlyPendingTimers();
    });
    client.clear();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('one question at a time', () => {
    it('opens on the order and "Who is it about?" alone', () => {
      open();

      expect(screen.getByText('Souvlaki Express, 19 Nov')).toBeTruthy();
      expect(
        screen.getByLabelText(tr('complaint_who')).props.accessibilityRole,
      ).toBe('radiogroup');
      expect(screen.getAllByRole('radio')).toHaveLength(2);
      expect(screen.queryByTestId('complaint-text')).toBeNull();
      expect(screen.queryByText(tr('complaint_add_photo'))).toBeNull();
      expect(sendButton().props.disabled).toBe(true);
    });

    it.each([
      [
        'RESTAURANT',
        'LONG_WAIT,FOOD_NOT_READY,UNSAFE_PACKAGING,RUDE_STAFF,OTHER',
        'complaint_only_coop_restaurant',
      ],
      [
        'CUSTOMER',
        'ABUSE_OR_THREAT,UNSAFE_ADDRESS,NOT_ANSWERING,OTHER',
        'complaint_only_coop_customer',
      ],
    ] as const)(
      "about the %s: that side's categories, who reads it, and that the place of a photo is removed",
      async (who, codes, reader) => {
        open();
        await about(who);

        expect(checked(`complaint-about-${who}`)).toBe(true);
        expect(
          screen
            .getAllByTestId(/^complaint-category-/)
            .map(row => row.props.testID.replace('complaint-category-', ''))
            .filter((code, i, all) => all.indexOf(code) === i)
            .sort(),
        ).toEqual(codes.split(',').sort());
        expect(screen.getByText(tr(reader))).toBeTruthy();
        expect(screen.getByText(tr('complaint_photo_hint'))).toBeTruthy();
        expect(tr('complaint_photo_hint')).toContain('removed');
        expect(words().props.maxLength).toBe(1000);
        expect(words().props.placeholder).toBeUndefined();
      },
    );

    it('a change of side clears the category; the same side again keeps it', async () => {
      open();
      await about('RESTAURANT');
      await category('OTHER');
      await about('RESTAURANT');
      expect(checked('complaint-category-OTHER')).toBe(true);

      await about('CUSTOMER');
      // "OTHER" exists on both sides, and must not come across.
      expect(checked('complaint-category-OTHER')).toBe(false);
      await type('words');
      expect(sendButton().props.disabled).toBe(true);
      await send();
      expect(server).not.toHaveBeenCalled();
    });

    it.each(['', '     '])('cannot go with the words %j', async text => {
      open();
      await about('RESTAURANT');
      await category('LONG_WAIT');
      await type(text);

      expect(sendButton().props.disabled).toBe(true);
      await send();
      expect(server).not.toHaveBeenCalled();
    });

    it('sends the side, the category, the trimmed words and no photo', async () => {
      open();
      await fill();
      await send();

      expect(server.mock.calls[0][0]).toEqual({
        deliveryId: 'del-comp-100',
        about: 'RESTAURANT',
        category: 'LONG_WAIT',
        text: 'Waited 25 minutes',
        photo: null,
      });
    });
  });

  describe('the photo', () => {
    it('asks the picker for one small photo', async () => {
      open();
      await about('RESTAURANT');
      picker.mockResolvedValueOnce({ didCancel: true });
      await button('complaint_add_photo');

      expect(picker).toHaveBeenCalledWith({
        mediaType: 'photo',
        selectionLimit: 1,
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
        includeBase64: false,
        includeExtra: false,
      });
      expect(screen.queryByTestId('form-failure')).toBeNull();
      expect(screen.queryByTestId('complaint-photo-thumb')).toBeNull();
    });

    // Android's picker writes two files: all but the one kept are removed at once.
    it("a good pick removes the picker's other copy and keeps this one", async () => {
      open();
      await about('RESTAURANT');
      expect(tidy).not.toHaveBeenCalled();
      await addPhoto();

      expect(tidy.mock.calls).toEqual([[undefined, URI]]);
    });

    it('shows the photo with "Photo attached" and "Remove photo"; removing deletes the copy', async () => {
      open();
      await about('RESTAURANT');
      await addPhoto();

      expect(screen.getByTestId('complaint-photo-thumb').props.source).toEqual({
        uri: URI,
      });
      expect(screen.getByText(tr('complaint_photo_attached'))).toBeTruthy();
      expect(screen.queryByText(tr('complaint_add_photo'))).toBeNull();
      tidy.mockClear();

      await button('complaint_remove_photo');
      expect(tidy).toHaveBeenCalledWith(URI);
      expect(screen.queryByTestId('complaint-photo-thumb')).toBeNull();
      expect(screen.getByText(tr('complaint_add_photo'))).toBeTruthy();
    });

    it('deletes the copy when the rider leaves without sending', async () => {
      const view = open();
      await about('RESTAURANT');
      await addPhoto();
      tidy.mockClear();
      leave(view);

      expect(tidy).toHaveBeenCalledWith(URI);
    });

    it.each([
      ['image/png', 'photo.png'],
      ['image/jpeg', 'photo.jpg'],
    ])('sends a %s as %s', async (mime, name) => {
      open();
      await fill();
      await addPhoto({ type: mime });
      await send();

      expect(server.mock.calls[0][0].photo).toEqual({
        uri: URI,
        type: mime,
        name,
      });
    });

    it('keeps the copy while it is being sent, even if the rider leaves, and deletes it once sent', async () => {
      const view = open();
      await fill();
      await addPhoto();
      tidy.mockClear();
      await send();
      expect(tidy).not.toHaveBeenCalled();
      leave(view);
      expect(tidy).not.toHaveBeenCalled();

      await tick(() => settle.resolve({ id: 'c' }));
      expect(tidy.mock.calls).toEqual([[URI]]);
    });

    it.each([
      [
        'too big',
        { assets: [{ uri: URI, fileSize: COMPLAINT_PHOTO_MAX_BYTES + 1 }] },
        'complaint_photo_too_big',
      ],
      ['not opened', { errorCode: 'others' }, 'complaint_photo_failed'],
      ['with no file', { assets: [] }, 'complaint_photo_failed'],
    ])(
      'a photo that is %s: a red box, no pop up',
      async (_name, answer, title) => {
        open();
        await fill();
        picker.mockResolvedValueOnce(answer);
        await button('complaint_add_photo');

        expect(failureWords()).toBe(tr(title));
        expect(alert).not.toHaveBeenCalled();
        expect(screen.queryByTestId('complaint-photo-thumb')).toBeNull();
        expect(words().props.value).toBe('  Waited 25 minutes  ');
        if (title === 'complaint_photo_too_big') {
          expect(tidy).toHaveBeenCalledWith(URI);
        }
      },
    );

    it('a cancelled pick leaves the red box; a real pick takes it away', async () => {
      open();
      await fill();
      await send();
      await tick(() => settle.reject(new AxiosError('Network')));
      const before = failureWords();

      picker.mockResolvedValueOnce({ didCancel: true });
      await button('complaint_add_photo');
      expect(failureWords()).toBe(before);

      await addPhoto();
      expect(screen.queryByTestId('form-failure')).toBeNull();
    });

    it('a picker that throws gets the same box, and trying again takes it away', async () => {
      open();
      await about('CUSTOMER');
      picker.mockRejectedValueOnce(new Error('native'));
      await button('complaint_add_photo');
      expect(failureWords()).toBe(tr('complaint_photo_failed'));

      await addPhoto();
      expect(screen.queryByTestId('form-failure')).toBeNull();
    });
  });

  describe('while it goes (AC-2, AC-4)', () => {
    it('shows a spinner, takes no second tap, and nothing can be changed', async () => {
      open();
      await fill();
      await addPhoto();
      await send();
      await send();

      expect(server).toHaveBeenCalledTimes(1);
      expect(sendButton().props.isLoading).toBe(true);
      screen
        .getAllByRole('radio')
        .forEach(row =>
          expect(row.props.accessibilityState.disabled).toBe(true),
        );
      expect(words().props.editable).toBe(false);
      expect(
        screen.UNSAFE_getByProps({ title: tr('complaint_remove_photo') }).props
          .disabled,
      ).toBe(true);
    });
  });

  describe('not sent (AC-5)', () => {
    it('keeps every choice, word and the photo, and the next send sends the same', async () => {
      open();
      await fill();
      await addPhoto();
      tidy.mockClear();
      await send();
      await tick(() => settle.reject(new AxiosError('Network')));

      expect(failureWords()).toBe(
        `${tr('complaint_send_failed_title')}. ${tr(
          'complaint_no_connection',
        )}`,
      );
      expect(alert).not.toHaveBeenCalled();
      expect(openDialog).not.toHaveBeenCalled();
      expect(checked('complaint-about-RESTAURANT')).toBe(true);
      expect(checked('complaint-category-LONG_WAIT')).toBe(true);
      expect(words().props.value).toBe('  Waited 25 minutes  ');
      expect(screen.getByTestId('complaint-photo-thumb')).toBeTruthy();
      expect(tidy).not.toHaveBeenCalled();

      await send();
      expect(screen.queryByTestId('form-failure')).toBeNull();
      expect(server.mock.calls[1][0]).toEqual(server.mock.calls[0][0]);
    });

    it.each(['side', 'category', 'words', 'photo'])(
      'the box goes when the %s is changed',
      async changed => {
        open();
        await fill();
        await addPhoto();
        await send();
        await tick(() => settle.reject(new AxiosError('Network')));
        expect(screen.getByTestId('form-failure')).toBeTruthy();

        if (changed === 'side') {
          await about('CUSTOMER');
        } else if (changed === 'category') {
          await category('OTHER');
        } else if (changed === 'words') {
          await type('new');
        } else {
          await button('complaint_remove_photo');
        }
        expect(screen.queryByTestId('form-failure')).toBeNull();
      },
    );
  });

  describe('sent (AC-6)', () => {
    it('ends on the sent page with one button back', async () => {
      open();
      await fill();
      await send();
      await tick(() => settle.resolve({ id: 'c' }));

      expect(screen.getByTestId('form-sent')).toBeTruthy();
      expect(screen.getByText(tr('complaint_sent_title'))).toBeTruthy();
      expect(screen.getByText(tr('complaint_sent_body'))).toBeTruthy();
      expect(screen.queryByTestId('complaint-text')).toBeNull();
      expect(openDialog).not.toHaveBeenCalled();
      expect(alert).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent.press(screen.getByLabelText(tr('session_notice_ok')));
      });
      expect(navigation.goBack).toHaveBeenCalledTimes(1);
    });

    it.each(['sent', 'not sent'])(
      '%s after the rider left: said once in the dialog',
      async outcome => {
        const view = open();
        await fill();
        await send();
        leave(view);
        await tick(() =>
          outcome === 'sent'
            ? settle.resolve({ id: 'c' })
            : settle.reject(new AxiosError('Network')),
        );

        expect(openDialog.mock.calls).toEqual([
          [
            outcome === 'sent'
              ? {
                  title: tr('complaint_sent_title'),
                  body: tr('complaint_sent_body'),
                }
              : {
                  title: tr('complaint_send_failed_title'),
                  body: tr('complaint_no_connection'),
                },
          ],
        ]);
        expect(navigation.goBack).not.toHaveBeenCalled();
      },
    );
  });

  it('Back leaves without sending', () => {
    open();
    fireEvent.press(screen.getByTestId('screen-back'));

    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(server).not.toHaveBeenCalled();
  });
});
