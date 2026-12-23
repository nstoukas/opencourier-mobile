import { MainScreens } from './types';

describe('MainScreens navigation routes (Row 18, spec 0021: no photos, trimmed settings, quicker delivery)', () => {
  const removedScreens = [
    'PhotoAttachment',
    'ThemeScreen',
    'Accessibility',
    'MyLanguages',
    'RestaurantTypeScreen',
    'CuisineTypeScreen',
    'EarningsMethodScreen',
    'WeightOrderScreen',
    'OrderPreferenceScreen',
    'ItemsCollected',
    'MarkAsDelivered',
    'EarningsDay',
    'OperatingArea',
    'DefaultSound',
    'VolumeScreen',
    'VehicleTypeScreen',
    'ShiftAvailabilityScreen',
    // Spec 0088: the side menu's drawer is now the four tabs.
    'Drawer',
    // Spec 0090 (AC-23): the payout screen, which nothing opened.
    'PayoutActivity',
  ];

  const keptScreens = [
    'Tabs',
    'Shifts',
    'Complaints',
    'ComplaintPage',
    'Permissions',
    'Statements',
    'Licences',
    'PrivacyNotice',
    'LanguageScreen',
    'OfferSound',
    'RingCheck',
    'EmergencyContact',
    'ChangePassword',
    'AccountChanges',
    'Account',
    'NavigationScreen',
    'ReportIssue',
    'ReportProduct',
    'RequestRemoval',
    'RequestSplit',
    'Chat',
    'EarningsDelivery',
    'HowItWorks',
    'RequestReview',
    'FileComplaint',
  ];

  it.each(removedScreens)(
    'MainScreens does not define or contain %s',
    screenName => {
      expect((MainScreens as any)[screenName]).toBeUndefined();
      expect(Object.keys(MainScreens)).not.toContain(screenName);
      expect(Object.values(MainScreens)).not.toContain(screenName);
    },
  );

  it.each(keptScreens)('MainScreens retains %s', screenName => {
    expect((MainScreens as any)[screenName]).toBeDefined();
  });
});
