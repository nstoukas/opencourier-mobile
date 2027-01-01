// Row 437: some makers add their own limits on apps in the background, on top of Android's. They can stop an offer from
// ringing, and the app has no way to read them. So the app says it can't check, and opens the maker's page.
//
// The maker's name is read from the phone when needed. It is never stored or sent (value 5).

import { Linking, Platform } from 'react-native';
import { openFirstSettings } from '@app/services/offerPush/phone';

const XIAOMI = [
  'com.miui.securitycenter/com.miui.permcenter.autostart.AutoStartManagementActivity',
];
const HUAWEI = [
  'com.huawei.systemmanager/com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
  'com.huawei.systemmanager/com.huawei.systemmanager.appcontrol.activity.StartupAppControlActivity',
  'com.huawei.systemmanager/com.huawei.systemmanager.optimize.process.ProtectActivity',
];
const OPPO = [
  'com.coloros.safecenter/com.coloros.safecenter.permission.startup.StartupAppListActivity',
  'com.coloros.safecenter/com.coloros.safecenter.startupapp.StartupAppListActivity',
  'com.oppo.safe/com.oppo.safe.permission.startup.StartupAppListActivity',
];

// From the maker's name, in small letters, to its pages as 'package/page', tried in this order. Most come from
// notifee's own list. None is promised by the maker: an old one costs nothing, because the next one is tried.
const MAKER_PAGES: Record<string, string[]> = {
  xiaomi: XIAOMI,
  redmi: XIAOMI,
  poco: XIAOMI,
  samsung: [
    'com.samsung.android.lool/com.samsung.android.sm.battery.ui.BatteryActivity',
    'com.samsung.android.lool/com.samsung.android.sm.ui.battery.BatteryActivity',
    'com.samsung.android.sm/com.samsung.android.sm.ui.battery.BatteryActivity',
  ],
  huawei: HUAWEI,
  honor: HUAWEI,
  oppo: OPPO,
  // Assumed to share OPPO's pages.
  realme: OPPO,
  oneplus: [
    'com.oneplus.security/com.oneplus.security.chainlaunch.view.ChainLaunchAppListActivity',
  ],
  vivo: [
    'com.vivo.permissionmanager/com.vivo.permissionmanager.activity.BgStartUpManagerActivity',
    'com.iqoo.secure/com.iqoo.secure.ui.phoneoptimize.BgStartUpManager',
  ],
};

// This phone's pages, or null when its maker is not in the list (and on iPhone): then the rider sees nothing new.
export const makerPages = (): string[] | null => {
  if (Platform.OS !== 'android') {
    return null;
  }
  // `Partial`: the maker may have left its name out, whatever the type says.
  const { Manufacturer }: Partial<typeof Platform.constants> =
    Platform.constants ?? {};
  const maker = Manufacturer?.trim().toLowerCase() ?? '';
  return MAKER_PAGES[maker] ?? null;
};

// Opens the first of the maker's pages this phone has, else this app's own page in the phone's settings.
export const openMakerPage = () => {
  try {
    openFirstSettings(makerPages() ?? []);
  } catch (error) {
    console.log("Could not open the maker's page", String(error));
    Linking.openSettings().catch(() => undefined);
  }
};
