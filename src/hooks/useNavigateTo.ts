import { showDialog } from '@app/services/dialog';
import { useCallback } from 'react';
import { Linking } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MapLinkingOptions } from '@app/types/types';
import { RoutePoint } from '@app/types/route';
import { mapAppsFor, mapProbeUrl, mapRouteUrl } from '@app/utilities/mapLinks';
import {
  getNavigationApp,
  setNavigationApp,
} from '@app/services/mapPreferences';

// Whether the phone can open this app. A question that fails counts as no, so the rider reads that there is no
// navigation app instead of nothing at all (row 336's review).
const isInstalled = (app: MapLinkingOptions): Promise<boolean> =>
  Linking.canOpenURL(mapProbeUrl(app)).catch(() => false);

// The navigation apps this phone has, in the usual order (row 66's probe).
export const installedNavigationApps = async (): Promise<
  MapLinkingOptions[]
> => {
  const installed: MapLinkingOptions[] = [];
  for (const app of mapAppsFor()) {
    if (await isInstalled(app)) {
      installed.push(app);
    }
  }
  return installed;
};

const open = (app: MapLinkingOptions, point: RoutePoint) =>
  Linking.openURL(mapRouteUrl(app, point)).catch(error =>
    console.log('Could not open the map app', error),
  );

// Asks among the installed apps, one button each, and calls back with the one picked (nothing on Cancel).
const pickNavigationApp = (
  installed: MapLinkingOptions[],
  t: (key: string) => string,
  onPick: (app: MapLinkingOptions) => void,
) =>
  showDialog({
    title: t('translations:navigation_app_title'),
    buttons: [
      ...installed.map(app => ({
        text: t(`translations:${app}`),
        onPress: () => onPick(app),
      })),
      { text: t('translations:cancel'), tone: 'cancel' as const },
    ],
  });

// Spec 0018 (AC-12): one tap opens the rider's saved navigation app toward
// `point`. With none saved, or when that app is gone from the phone, it asks
// among the installed ones and remembers the pick. There is no turn by turn
// inside this app.
export const useNavigateTo = () => {
  const { t } = useTranslation();
  return useCallback(
    async (point: RoutePoint) => {
      const saved = await getNavigationApp();
      if (saved !== null && (await isInstalled(saved))) {
        open(saved, point);
        return;
      }
      const installed = await installedNavigationApps();
      if (installed.length === 0) {
        showDialog({
          title: t('translations:navigation_app_none'),
          body: t('translations:navigation_app_none_line'),
        });
        return;
      }
      pickNavigationApp(installed, t, app => {
        setNavigationApp(app).catch(() => undefined);
        open(app, point);
      });
    },
    [t],
  );
};
