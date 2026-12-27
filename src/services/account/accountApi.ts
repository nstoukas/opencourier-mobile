import { client } from '@app/services/Client';
import { saveSession, whileChangingCredentials } from '@app/services/session';

// Spec 0051 (row 108): the rider's own account. Every answer is wrapped by the backend as { error, result }.

// DEACTIVATED, REACTIVATED, FIELD_EDITED or PASSWORD_CHANGED; `by` is "the co-op" or "you", never a name.
export type AccountChange = {
  id: string;
  kind: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  reason: string | null;
  by: 'the co-op' | 'you';
  createdAt: string;
};

export type EmergencyContact = { name: string | null; phone: string | null };

export const fetchAccountChanges = async (): Promise<AccountChange[]> => {
  const { data } = await client.get('courier/account-changes');
  return data.result as AccountChange[];
};

export const fetchEmergencyContact = async (): Promise<EmergencyContact> => {
  const { data } = await client.get('courier/emergency-contact');
  return data.result as EmergencyContact;
};

export const saveEmergencyContact = async (
  contact: EmergencyContact,
): Promise<EmergencyContact> => {
  const { data } = await client.put('courier/emergency-contact', contact);
  return data.result as EmergencyContact;
};

// Spec 0117: one phone signed in to the rider's account. `phoneModel` is null when the phone did not say.
export type SignedInPhone = {
  id: string;
  platform: 'ANDROID' | 'IOS' | null;
  phoneModel: string | null;
  signedInAt: string;
  isThisPhone: boolean;
};

// `total` counts them all; `logins` holds at most 50, this phone first.
export type SignedInPhones = { total: number; logins: SignedInPhone[] };

export const fetchSignedInPhones = async (): Promise<SignedInPhones> => {
  const { data } = await client.get('courier/logins');
  return data.result as SignedInPhones;
};

export const signOutOtherPhones = async (): Promise<void> => {
  await client.post('courier/logins/sign-out-others');
};

// Spec 0117 (AC-11): ends this phone's sign in on the server. `timeoutMs` replaces the client's usual 10 s wait.
export const endThisSignIn = async (timeoutMs: number): Promise<void> => {
  await client.post('auth/logout', undefined, { timeout: timeoutMs });
};

// AC-8: the server checks the current password, signs out the other phones and answers with fresh tokens
// for this one, saved here like a login. `pushToken` keeps this phone's offer pushes.
export const changePassword = async (params: {
  currentPassword: string;
  newPassword: string;
  pushToken?: string;
}): Promise<void> =>
  whileChangingCredentials(
    (async () => {
      const { data } = await client.post('auth/change-password', params);
      const { accessToken, refreshToken } = data.result.session;
      await saveSession(accessToken, refreshToken, client);
    })(),
  );
