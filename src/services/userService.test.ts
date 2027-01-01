import { Platform } from 'react-native';
import userService from './userService';
import { UClient } from './Client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as dialog from './dialog';

describe('userService (spec 0002, M5 & Row 66 Clause 3)', () => {
  // Spec 0117 (AC-3): the phone these tests run on calls itself a Samsung SM-A546B.
  const THIS_PHONE = { platform: 'ANDROID', phoneModel: 'Samsung SM-A546B' };

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    jest.replaceProperty(Platform, 'OS', 'android');
    // `Platform.constants` is a getter, so the spy stands on the getter.
    jest.spyOn(Platform, 'constants', 'get').mockReturnValue({
      Brand: 'samsung',
      Model: 'SM-A546B',
    } as typeof Platform.constants);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('calls client.patch with uppercase status and no timeout when options are omitted', async () => {
    const mockPatch = jest.fn().mockResolvedValue({ data: {} });
    const client = { patch: mockPatch } as unknown as UClient;
    const service = userService(client);

    await service.setUserStatus('offline');

    expect(mockPatch).toHaveBeenCalledTimes(1);
    expect(mockPatch).toHaveBeenCalledWith(
      'courier/status',
      { status: 'OFFLINE' },
      { timeout: undefined },
    );
  });

  it('passes timeoutMs option to client.patch when specified (M5: LOGOUT_OFFLINE_TIMEOUT_MS)', async () => {
    const mockPatch = jest.fn().mockResolvedValue({ data: {} });
    const client = { patch: mockPatch } as unknown as UClient;
    const service = userService(client);

    await service.setUserStatus('offline', { timeoutMs: 3000 });

    expect(mockPatch).toHaveBeenCalledTimes(1);
    expect(mockPatch).toHaveBeenCalledWith(
      'courier/status',
      { status: 'OFFLINE' },
      { timeout: 3000 },
    );
  });

  it('login saves BOTH accessToken and refreshToken in AsyncStorage and sets Authorization header (Row 66)', async () => {
    const mockPost = jest.fn().mockResolvedValue({
      data: {
        result: {
          session: {
            accessToken: 'login-access-token',
            refreshToken: 'login-refresh-token',
            tokenType: 'Bearer',
            expiresIn: 3600,
          },
        },
      },
    });

    const client = {
      post: mockPost,
      defaults: {
        headers: {
          common: {},
        },
      },
    } as unknown as UClient;

    const service = userService(client);
    const result = await service.login({
      email: 'test@example.com',
      password: 'password123',
    });

    // Spec 0117 (AC-3): the login also says which phone this is.
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('auth/login', {
      email: 'test@example.com',
      password: 'password123',
      ...THIS_PHONE,
    });
    expect(result.result.session.accessToken).toBe('login-access-token');

    // Both tokens saved in AsyncStorage
    expect(await AsyncStorage.getItem('token')).toBe('login-access-token');
    expect(await AsyncStorage.getItem('refreshToken')).toBe(
      'login-refresh-token',
    );

    // Authorization header set on client
    expect(client.defaults.headers.common.Authorization).toBe(
      'Bearer login-access-token',
    );
  });

  it('userService has no signup property and no service method calls auth/register across login and other methods (spec 0013 AC-7)', async () => {
    const mockPost = jest.fn().mockResolvedValue({
      data: {
        result: {
          session: {
            accessToken: 'test-access-token',
            refreshToken: 'test-refresh-token',
            tokenType: 'Bearer',
            expiresIn: 3600,
          },
        },
      },
    });
    const mockGet = jest.fn().mockImplementation((url: string) => {
      if (url === 'auth/me') {
        return Promise.resolve({
          data: {
            result: {
              email: 'rider@example.com',
              role: 'COURIER',
              courier: { id: 'c1', firstName: 'Rider', lastName: 'One' },
            },
          },
        });
      }
      return Promise.resolve({ data: { result: {} } });
    });
    const mockPatch = jest.fn().mockResolvedValue({ data: { result: {} } });

    const client = {
      post: mockPost,
      get: mockGet,
      patch: mockPatch,
      defaults: {
        headers: {
          common: {},
        },
      },
    } as unknown as UClient;

    const service = userService(client);

    // Spec 0013 AC-7: The service object has no signup property
    expect((service as any).signup).toBeUndefined();
    expect('signup' in service).toBe(false);
    // Row 436: deleted settings methods are gone
    expect('getUserSettings' in service).toBe(false);
    expect('updateUserSettings' in service).toBe(false);

    // Exercise all service methods across login and the other methods
    await service.login({
      email: 'rider@example.com',
      password: 'password123',
    });
    await service.getUser();
    await service.setUserStatus('offline');
    await service.setDeliverySettings('manual');
    await service.setUserLocation({ latitude: 39.36, longitude: 22.94 });

    // mockPost was called with auth/login, and non-vacuously not called with auth/register
    expect(mockPost).toHaveBeenCalledWith('auth/login', {
      email: 'rider@example.com',
      password: 'password123',
      ...THIS_PHONE,
    });
    expect(mockPost).not.toHaveBeenCalledWith(
      expect.stringContaining('auth/register'),
      expect.anything(),
    );

    // No client mock call across all service methods ever uses auth/register
    const allCalledEndpoints = [
      ...mockPost.mock.calls.map(call => call[0]),
      ...mockGet.mock.calls.map(call => call[0]),
      ...mockPatch.mock.calls.map(call => call[0]),
    ];
    for (const endpoint of allCalledEndpoints) {
      expect(endpoint).not.toContain('auth/register');
    }
  });

  it('login propagates rejection and does not save tokens when client.post rejects (failure case)', async () => {
    const mockPost = jest
      .fn()
      .mockRejectedValue(new Error('Invalid email or password'));
    const client = {
      post: mockPost,
      defaults: {
        headers: {
          common: {},
        },
      },
    } as unknown as UClient;

    const service = userService(client);
    await expect(
      service.login({
        email: 'rider@example.com',
        password: 'wrongpassword',
      }),
    ).rejects.toThrow('Invalid email or password');

    // AsyncStorage does not save any token on failure
    expect(await AsyncStorage.getItem('token')).toBeNull();
    expect(await AsyncStorage.getItem('refreshToken')).toBeNull();
  });

  // Spec 0117 (AC-3, "Value sourcing"): a sign in, by login or by a reset, says the platform and the model.
  describe('which phone signs in (spec 0117, AC-3)', () => {
    const sessionAnswer = {
      data: {
        result: {
          session: { accessToken: 'access', refreshToken: 'refresh' },
        },
      },
    };
    const clientAnswering = () => {
      const post = jest.fn().mockResolvedValue(sessionAnswer);
      const client = {
        post,
        defaults: { headers: { common: {} } },
      } as unknown as UClient;
      return { post, client };
    };

    it('a password reset sends the platform and the model with the code and the new password', async () => {
      const { post, client } = clientAnswering();

      await userService(client).resetPassword({
        email: 'rider@example.com',
        code: '123456',
        password: 'a-new-password',
      });

      expect(post).toHaveBeenCalledTimes(1);
      expect(post).toHaveBeenCalledWith('auth/reset-password', {
        email: 'rider@example.com',
        code: '123456',
        password: 'a-new-password',
        ...THIS_PHONE,
      });
    });

    it('an iPhone logs in as IOS and "iPhone"', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios');
      const { post, client } = clientAnswering();

      await userService(client).login({
        email: 'rider@example.com',
        password: 'password123',
      });

      expect(post).toHaveBeenCalledWith('auth/login', {
        email: 'rider@example.com',
        password: 'password123',
        platform: 'IOS',
        phoneModel: 'iPhone',
      });
    });

    it.each([
      [
        'login',
        (service: ReturnType<typeof userService>) =>
          service.login({ email: 'rider@example.com', password: 'password1' }),
      ],
      [
        'reset password',
        (service: ReturnType<typeof userService>) =>
          service.resetPassword({
            email: 'rider@example.com',
            code: '123456',
            password: 'password1',
          }),
      ],
    ])(
      '%s from a phone that names no model still signs in, with the platform alone',
      async (_name, signIn) => {
        jest
          .spyOn(Platform, 'constants', 'get')
          .mockReturnValue(undefined as unknown as typeof Platform.constants);
        const { post, client } = clientAnswering();

        await signIn(userService(client));

        // As the request is sent: JSON drops a value that is not there.
        const sent = JSON.parse(JSON.stringify(post.mock.calls[0][1]));
        expect(sent.platform).toBe('ANDROID');
        expect(sent).not.toHaveProperty('phoneModel');
        expect(await AsyncStorage.getItem('token')).toBe('access');
      },
    );
  });

  // Row 333: a late answer to the last rider's question may have left a dialog open.
  describe.each([
    [
      'login',
      (service: ReturnType<typeof userService>) =>
        service.login({ email: 'next@example.com', password: 'password123' }),
    ],
    [
      'reset password',
      (service: ReturnType<typeof userService>) =>
        service.resetPassword({
          email: 'next@example.com',
          code: '123456',
          password: 'password123',
        }),
    ],
  ])('%s and the last rider’s dialogs', (_name, signIn) => {
    const theirs = { text: 'Give it back', onPress: jest.fn() };

    it('drops them, running none of their buttons nor onDismiss', async () => {
      dialog.clearDialogs();
      const onDismiss = jest.fn();
      dialog.showDialog({ body: 'theirs', buttons: [theirs], onDismiss });
      dialog.showDialog({ body: 'theirs too', onDismiss });
      const clear = jest.spyOn(dialog, 'clearDialogs');
      const client = {
        post: jest.fn().mockResolvedValue({
          data: {
            result: {
              session: { accessToken: 'next', refreshToken: 'next-refresh' },
            },
          },
        }),
        defaults: { headers: { common: {} } },
      } as unknown as UClient;

      await signIn(userService(client));

      expect(clear).toHaveBeenCalledTimes(1);
      // The ids are handed out in order, so every one asked so far is tried.
      for (let id = 1; id <= 100; id += 1) {
        expect(dialog.pressDialogButton(id, theirs)).toBe(false);
      }
      expect(theirs.onPress).not.toHaveBeenCalled();
      expect(onDismiss).not.toHaveBeenCalled();
      clear.mockRestore();
    });
  });
});
