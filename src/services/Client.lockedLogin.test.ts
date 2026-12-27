import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { InternalAxiosRequestConfig } from 'axios';
import { io } from 'socket.io-client';
import { client } from './Client';
import { createCourierSocket } from './liveConnection';
import { resetSessionStoreForTests, writeSession } from './sessionStore';

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => ({ on: jest.fn(), disconnect: jest.fn() })),
}));

// Spec 0118 (AC-13): every request and the live connection send the access token as before, now read from the
// locked login. The lock is Kotlin, so a pretend `NativeModules.SessionLock` stands in for it.

const ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoxfQ.access-signature-Qm9iQWxpY2U';
const REFRESH =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjoyfQ.refresh-signature-Q2Fyb2xEYXZl';
const NEW_ACCESS =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJyaWRlci0xIiwiZXhwIjozfQ.renewed-access-RXZlRnJhbms';
const LOGIN_TEXT = JSON.stringify({
  accessToken: ACCESS,
  refreshToken: REFRESH,
});
const lockedTextOf = (text: string) =>
  `v1:${Buffer.from(text, 'utf8').toString('base64')}`;

const lock = jest.fn<Promise<string>, [string]>();
const unlock = jest.fn<Promise<string>, [string]>();
const broken = () =>
  Object.assign(new Error('AEADBadTagException'), { code: 'BROKEN' });

describe('requests and the live connection with a locked login (spec 0118, AC-13)', () => {
  // Sends a request through the app's client and answers it here, so nothing reaches a network. Gives back the
  // Authorization header the request went out with.
  const authorizationSent = async (headers?: Record<string, string>) => {
    let sent: InternalAxiosRequestConfig | undefined;
    await client.get('deliveries', {
      headers,
      adapter: async config => {
        sent = config;
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
      },
    });
    return sent?.headers.Authorization;
  };
  // What the live connection hands the server at a connection attempt.
  const socketAuth = () => {
    createCourierSocket('http://localhost:3000', 'token-at-opening');
    const calls = (io as jest.Mock).mock.calls;
    const { auth } = calls[calls.length - 1][1];
    return new Promise(resolve => auth(resolve));
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    lock.mockReset().mockImplementation(async text => lockedTextOf(text));
    unlock.mockReset().mockResolvedValue(LOGIN_TEXT);
    NativeModules.SessionLock = { lock, unlock };
    // A new start of the app: the locked login is stored and nothing is in memory.
    await AsyncStorage.setItem('session', lockedTextOf(LOGIN_TEXT));
    resetSessionStoreForTests();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete NativeModules.SessionLock;
  });

  it('a request goes out with the unlocked access token', async () => {
    expect(await authorizationSent()).toBe(`Bearer ${ACCESS}`);
  });

  it('many requests use the key once', async () => {
    await Promise.all([authorizationSent(), authorizationSent()]);
    await authorizationSent();

    expect(unlock).toHaveBeenCalledTimes(1);
  });

  it('after a renewal the next request carries the new token', async () => {
    await authorizationSent();
    await writeSession(NEW_ACCESS, REFRESH);

    expect(await authorizationSent()).toBe(`Bearer ${NEW_ACCESS}`);
  });

  it('a request that brings its own Authorization keeps it', async () => {
    expect(await authorizationSent({ Authorization: 'Bearer its-own' })).toBe(
      'Bearer its-own',
    );
    expect(unlock).not.toHaveBeenCalled();
  });

  it('with nobody signed in, or a login the phone can not unlock, the request goes on without a token', async () => {
    unlock.mockRejectedValue(broken());
    expect(await authorizationSent()).toBeUndefined();

    await AsyncStorage.clear();
    resetSessionStoreForTests();
    expect(await authorizationSent()).toBeUndefined();
  });

  it('the live connection sends the unlocked token, and the renewed one at its next attempt', async () => {
    expect(await socketAuth()).toEqual({ authorization: `Bearer ${ACCESS}` });

    await writeSession(NEW_ACCESS, REFRESH);
    expect(await socketAuth()).toEqual({
      authorization: `Bearer ${NEW_ACCESS}`,
    });
  });

  it('the live connection falls back to the token it was opened with when the login can not be unlocked', async () => {
    unlock.mockRejectedValue(broken());

    expect(await socketAuth()).toEqual({
      authorization: 'Bearer token-at-opening',
    });
  });
});
