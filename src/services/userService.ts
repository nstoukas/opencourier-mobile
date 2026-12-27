import { thisPhone } from '@app/utilities/thisPhone';
import { clearDialogs } from '@app/services/dialog';
import { User, UserResponse } from '@app/types/types';
import { UClient } from './Client';
import {
  LoginParams,
  UserServiceResponse,
  LoginResponse,
  UserSettings,
} from './types';
import { saveSession } from './session';

type ResetPasswordParams = {
  email: string;
  code: string;
  password: string;
};

export interface UserService {
  login: (params: LoginParams) => Promise<LoginResponse>;
  // Row 17 (spec 0039): asks for a reset code by email. The server answers 202
  // whether or not the email has an account.
  forgotPassword: (email: string) => Promise<void>;
  // Sets a new password with the emailed code and logs the rider in, like login.
  resetPassword: (params: ResetPasswordParams) => Promise<LoginResponse>;
  getUser: () => Promise<User>;
  getUserSettings: () => Promise<UserSettings>;
  // Row 84: getUserSettings and updateUserSettings have no caller left (their one user,
  // useUserSetttings, went with the upstream setting screens). Kept only because
  // userService.test.ts still calls them; delete both, and the UserSettings types in
  // ./types, when that test is updated.
  updateUserSettings: (
    params: Partial<UserSettings>,
  ) => Promise<UserServiceResponse>;
  // `options.timeoutMs` replaces the client's usual 10 s wait, for a call
  // that must not hold the rider up (logging out, spec 0002).
  setUserStatus: (
    status: string,
    options?: { timeoutMs?: number },
  ) => Promise<any>;
  setDeliverySettings: (settings: string) => Promise<any>;
  setUserLocation: (params: {
    latitude: number;
    longitude: number;
  }) => Promise<any>;
}

const userService = (client: UClient): UserService => {
  const login = async (params: LoginParams): Promise<LoginResponse> => {
    const { data } = await client.post<LoginResponse>('auth/login', {
      ...params,
      ...thisPhone(),
    });
    const { accessToken, refreshToken } = data.result.session;
    // Both tokens: the refresh token renews the login when it expires (row 66).
    // A late answer to the last rider's question may have left a dialog open.
    clearDialogs();
    await saveSession(accessToken, refreshToken, client);
    return data;
  };

  const forgotPassword = async (email: string): Promise<void> => {
    await client.post('auth/forgot-password', { email });
  };

  const resetPassword = async (
    params: ResetPasswordParams,
  ): Promise<LoginResponse> => {
    const { data } = await client.post<LoginResponse>('auth/reset-password', {
      ...params,
      ...thisPhone(),
    });
    // The answer is a login's: the session is saved the same way.
    const { accessToken, refreshToken } = data.result.session;
    // A late answer to the last rider's question may have left a dialog open.
    clearDialogs();
    await saveSession(accessToken, refreshToken, client);
    return data;
  };

  const getUser = async (): Promise<User> => {
    const { data } = await client.get<UserResponse>('auth/me');
    const { email, courier, role } = data.result;
    const user = { email, role, ...courier };
    return user;
  };

  const setUserStatus = async (
    status: string,
    options?: { timeoutMs?: number },
  ): Promise<any> => {
    return client.patch(
      'courier/status',
      { status: status.toUpperCase() },
      // `?.` reads `timeoutMs` only if `options` was given; with no timeout
      // here axios keeps the client's own 10 s.
      { timeout: options?.timeoutMs },
    );
  };

  const setDeliverySettings = async (deliverySetting: string): Promise<any> => {
    return client.patch('courier/delivery-setting', { deliverySetting });
  };

  const getUserSettings = async (): Promise<UserSettings> => {
    const { data } = await client.get('courier-settings');
    return data.result;
  };

  const updateUserSettings = async (
    params: Partial<UserSettings>,
  ): Promise<UserServiceResponse> => {
    return client.patch('courier-settings', params);
  };

  const setUserLocation = async (params: {
    latitude: number;
    longitude: number;
  }) => {
    return client.patch('courier/location', params);
  };

  return {
    login,
    forgotPassword,
    resetPassword,
    getUser,
    getUserSettings,
    updateUserSettings,
    setUserLocation,
    setUserStatus,
    setDeliverySettings,
  };
};

export default userService;
