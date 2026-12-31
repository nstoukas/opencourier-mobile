import { NativeModules } from 'react-native';
//@ts-ignore
import { AUTH0_DOMAIN, AUTH0_CLIENT_ID, API_URL } from '@env';

export const auth0Domain = AUTH0_DOMAIN;
export const auth0ClientId = AUTH0_CLIENT_ID;

// Row 17 (spec 0039, AC-1): the app talks to exactly one server, the co-op's, fixed when the app is
// built from `API_URL` in `.env`. Nothing the rider does can change it.

// The API address with any trailing slash removed, e.g. `https://coop.gr/api/courier/v1`.
export const toApiUrl = (raw: unknown): string =>
  typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';

// The live connection's address: the origin (scheme, host and port) of the API address, with
// `http` turned into `ws` and `https` into `wss`. Socket.IO runs on the backend's own HTTP server.
export const toSocketUrl = (api: string): string => {
  const match = /^(https?):\/\/([^/?#]+)/i.exec(api);
  if (!match) {
    return '';
  }
  const scheme = match[1].toLowerCase() === 'https' ? 'wss' : 'ws';
  return `${scheme}://${match[2]}`;
};

// Spec 0078 (AC-25): the backend's own address, the API address without its `/api/courier/v1`, for the public pages
// it serves itself (the privacy notice a rider can read before signing in).
export const toBackendRoot = (api: string): string =>
  api.replace(/\/api\/courier\/v1$/i, '');

export const apiUrl = toApiUrl(API_URL);
export const socketUrl = toSocketUrl(apiUrl);
export const backendRoot = toBackendRoot(apiUrl);

// Row 433: the measuring build, a release app that talks to the dev backend through the cable (`adb reverse`). It may
// use nothing but this phone's own `localhost`, so one that reached a rider could never reach any server.
const isThisPhone = (api: string): boolean =>
  /^http:\/\/localhost(:\d+)?\//i.test(api);

// AC-4: a release build (`__DEV__` false) needs an `https://` address. Without one the login screen
// says so and sends nothing. Dev builds may use `http://localhost`.
export const isAddressUsable = (
  api: string,
  isDev: boolean,
  isMeasureBuild: boolean = false,
): boolean =>
  isMeasureBuild
    ? isThisPhone(api)
    : api !== '' && (isDev || /^https:\/\//i.test(api));

export const hasUsableAddress = isAddressUsable(
  apiUrl,
  __DEV__,
  // Set by the Android build itself (MeasureModule.kt). Missing on iPhone, which reads as false.
  NativeModules.Measure?.isMeasureBuild === true,
);
