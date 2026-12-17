import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { client } from '@app/services/Client';
import { backendRoot } from '@app/utilities/config';

// Spec 0078 (AC-22, AC-24, AC-25): the riders' privacy notice.
type PublicNotice = {
  // Markdown, the markers already filled with the co-op's settings.
  content: string;
  // True until the co-op first approves it: the screen then says it is a draft.
  isDraft: boolean;
  approvedAt: string | null;
};

// What the signed in rider gets on top: the version to show once on its own, null while there is none (no approval).
type RiderNotice = PublicNotice & { showVersion: string | null };

// The backend's public page, readable before signing in. A plain request, not the API client: it needs no token, and a
// refusal here must never look like an ended session.
export const fetchPublicRiderNotice = async (
  language: 'el' | 'en',
): Promise<PublicNotice> => {
  const { data } = await axios.get(`${backendRoot}/privacy/riders`, {
    params: { lang: language },
    headers: { Accept: 'application/json' },
    timeout: 10_000,
  });
  // Every response is wrapped by the backend as { error, result }.
  return data.result;
};

// Signed in only, in the rider's own language.
export const fetchRiderNotice = async (): Promise<RiderNotice> => {
  const { data } = await client.get('config/privacy-notice');
  return data.result;
};

// AC-24: the version this phone last showed on its own. Kept on the phone and never sent anywhere: the server keeps
// no record of who read it. Cleared when the rider signs out (operator's call, review of slice 4), so the next rider on
// a shared phone is shown it too.
const PRIVACY_SEEN_KEY = 'oc_privacy_seen';

export async function getSeenPrivacyVersion(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PRIVACY_SEEN_KEY);
  } catch {
    // Unreadable storage shows the notice again, the safe side.
    return null;
  }
}

export async function markPrivacyVersionSeen(version: string): Promise<void> {
  await AsyncStorage.setItem(PRIVACY_SEEN_KEY, version);
}

// At sign out, with the rest of what is kept per rider.
export async function clearPrivacySeen(): Promise<void> {
  await AsyncStorage.removeItem(PRIVACY_SEEN_KEY);
}
