import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';
import i18next from '@app/localization/i18n';
import { DISPATCH_STOP_CHANNEL_ID } from '@app/services/dispatchStopNotice/dispatchStopNotice';
import { READY_CHANNEL_ID } from '@app/services/readyNotice/readyNotice';
import { ONLINE_CHANNEL_ID } from '@app/services/onlineService';
import {
  CHANNEL_NAME_KEYS,
  keepChannelNamesInLanguage,
  renameNotificationChannels,
} from './channelNames';

const SRC_DIR = path.resolve(__dirname, '../..');

// Walk src/ to collect every non-test TypeScript file.
const listSourceFiles = (dir: string): string[] => {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(full));
    } else if (
      /\.tsx?$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name)
    ) {
      out.push(full);
    }
  }
  return out;
};

// Row 237 (item 1): Android notification channel names must follow the app's language,
// without touching channels the phone has not created or lowering the rider's chosen importance.
describe('channelNames (row 237, item 1)', () => {
  const originalOS = Platform.OS;

  beforeEach(async () => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
    await i18next.changeLanguage('el');
  });

  afterEach(async () => {
    (Platform as any).OS = originalOS;
    await i18next.changeLanguage('en');
  });

  describe('CHANNEL_NAME_KEYS coverage guard', () => {
    it('has one entry per createChannel id used anywhere in src/ (16 channels) and matching name keys', () => {
      const files = listSourceFiles(SRC_DIR).filter(
        file => !file.endsWith(path.join('notifications', 'channelNames.ts')),
      );
      const found: Record<string, string> = {};

      for (const file of files) {
        const text = fs.readFileSync(file, 'utf8');
        if (!text.includes('createChannel(')) {
          continue;
        }
        // Resolve local `const FOO_CHANNEL_ID = 'bar'` declarations in the same file.
        const constValues: Record<string, string> = {};
        for (const match of text.matchAll(
          /(?:export\s+)?const\s+([A-Z0-9_]+)\s*=\s*['"]([^'"]+)['"]/g,
        )) {
          constValues[match[1]] = match[2];
        }
        // Match each `notifee.createChannel({ id: ..., name: i18next.t('translations:...') })`.
        for (const call of text.matchAll(
          /createChannel\(\s*\{([\s\S]*?)\}\s*\)/g,
        )) {
          const body = call[1];
          const idMatch = /\bid:\s*(?:['"]([^'"]+)['"]|([A-Z0-9_]+))/.exec(
            body,
          );
          const keyMatch =
            /\bname:\s*i18next\.t\(\s*['"]translations:([^'"]+)['"]\s*\)/.exec(
              body,
            );
          expect(idMatch).not.toBeNull();
          expect(keyMatch).not.toBeNull();
          const channelId = idMatch![1] ?? constValues[idMatch![2]];
          expect(channelId).toBeTruthy();
          found[channelId] = keyMatch![1];
        }
      }

      // Every createChannel id in src/ is present (16) with the exact same name key.
      expect(Object.keys(found)).toHaveLength(16);
      expect(Object.keys(CHANNEL_NAME_KEYS)).toHaveLength(16);
      expect(CHANNEL_NAME_KEYS).toEqual(found);
    });

    it('every key in CHANNEL_NAME_KEYS resolves to a real translation in both el and en', () => {
      for (const key of Object.values(CHANNEL_NAME_KEYS)) {
        const el = i18next.t(`translations:${key}`, { lng: 'el' });
        const en = i18next.t(`translations:${key}`, { lng: 'en' });
        expect(el).toBeTruthy();
        expect(en).toBeTruthy();
        expect(el).not.toBe(key);
        expect(en).not.toBe(key);
      }
    });
  });

  describe('renameNotificationChannels', () => {
    it('renames only channels in CHANNEL_NAME_KEYS whose name differs, passing back each channel’s own importance', async () => {
      const greekReadyName = i18next.t('translations:ready_channel', {
        lng: 'el',
      });
      const greekDispatchStopName = i18next.t(
        'translations:dispatch_stop_channel',
        { lng: 'el' },
      );

      // Phone has: one English channel with rider-lowered importance (LOW),
      // one already in Greek, and one unknown channel from outside CHANNEL_NAME_KEYS.
      // All other 14 channels have never been created on this phone.
      (notifee.getChannels as jest.Mock).mockResolvedValueOnce([
        {
          id: DISPATCH_STOP_CHANNEL_ID,
          name: 'Dispatch stops',
          importance: AndroidImportance.LOW,
        },
        {
          id: READY_CHANNEL_ID,
          name: greekReadyName,
          importance: AndroidImportance.HIGH,
        },
        {
          id: 'third-party-channel',
          name: 'Other',
          importance: AndroidImportance.DEFAULT,
        },
      ]);

      await renameNotificationChannels();

      // Only the out-of-date known channel is renamed, preserving its LOW importance.
      expect(notifee.createChannel).toHaveBeenCalledTimes(1);
      expect(notifee.createChannel).toHaveBeenCalledWith({
        id: DISPATCH_STOP_CHANNEL_ID,
        name: greekDispatchStopName,
        importance: AndroidImportance.LOW,
      });
    });

    it('leaves channels the phone has not made alone when getChannels returns empty', async () => {
      (notifee.getChannels as jest.Mock).mockResolvedValueOnce([]);

      await renameNotificationChannels();

      expect(notifee.createChannel).not.toHaveBeenCalled();
    });

    it('does nothing on iOS', async () => {
      (Platform as any).OS = 'ios';

      await renameNotificationChannels();

      expect(notifee.getChannels).not.toHaveBeenCalled();
      expect(notifee.createChannel).not.toHaveBeenCalled();
    });

    it('never throws when getChannels rejects', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      (notifee.getChannels as jest.Mock).mockRejectedValueOnce(
        new Error('notifee failed'),
      );

      await expect(renameNotificationChannels()).resolves.toBeUndefined();
      logSpy.mockRestore();
    });

    it('never throws when createChannel rejects', async () => {
      const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
      (notifee.getChannels as jest.Mock).mockResolvedValueOnce([
        {
          id: ONLINE_CHANNEL_ID,
          name: 'Online',
          importance: AndroidImportance.LOW,
        },
      ]);
      (notifee.createChannel as jest.Mock).mockRejectedValueOnce(
        new Error('channel write failed'),
      );

      await expect(renameNotificationChannels()).resolves.toBeUndefined();
      logSpy.mockRestore();
    });
  });

  describe('keepChannelNamesInLanguage', () => {
    it('runs rename again whenever i18next emits languageChanged', async () => {
      const added: Array<(...args: any[]) => void> = [];
      const onSpy = jest.spyOn(i18next, 'on');
      onSpy.mockImplementation(((event: string, listener: any) => {
        if (event === 'languageChanged') {
          added.push(listener);
        }
        return Object.getPrototypeOf(i18next).on.call(i18next, event, listener);
      }) as any);

      (notifee.getChannels as jest.Mock).mockResolvedValue([
        {
          id: DISPATCH_STOP_CHANNEL_ID,
          name: 'Dispatch stops',
          importance: AndroidImportance.HIGH,
        },
      ]);

      try {
        keepChannelNamesInLanguage();
        // Let the initial languageReady.then() microtasks settle.
        await new Promise(resolve => setImmediate(resolve));
        (notifee.createChannel as jest.Mock).mockClear();

        // Switch to English -> channel already named "Dispatch stops", then switch to Greek -> renames.
        await i18next.changeLanguage('en');
        await new Promise(resolve => setImmediate(resolve));
        expect(notifee.createChannel).not.toHaveBeenCalled();

        await i18next.changeLanguage('el');
        await new Promise(resolve => setImmediate(resolve));
        expect(notifee.createChannel).toHaveBeenCalledWith({
          id: DISPATCH_STOP_CHANNEL_ID,
          name: i18next.t('translations:dispatch_stop_channel', { lng: 'el' }),
          importance: AndroidImportance.HIGH,
        });
      } finally {
        onSpy.mockRestore();
        for (const listener of added) {
          i18next.off('languageChanged', listener);
        }
      }
    });
  });
});
