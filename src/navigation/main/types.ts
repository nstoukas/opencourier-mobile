import { Order } from '@app/types/types';
import {
  CompositeNavigationProp,
  NavigationProp,
  RouteProp,
} from '@react-navigation/native';
// `import type` brings in only the type, so no runtime import cycle with ../types.
import type { RootStackParamList } from '../types';

export enum MainScreens {
  // The four tabs (spec 0088).
  Tabs = 'Tabs',
  // Spec 0027: booking shifts, from More while the co-op runs them.
  Shifts = 'Shifts',
  // Spec 0052: complaints the rider filed and the ones about them, with the reply box.
  Complaints = 'Complaints',
  // Spec 0092: one of them, from the list.
  ComplaintPage = 'ComplaintPage',
  // Location and notifications, once after a login (row 17, spec 0039, AC-15).
  Permissions = 'Permissions',
  // Spec 0090: the monthly statements, from Earnings.
  Statements = 'Statements',
  Licences = 'Licences',
  // Spec 0078 (AC-25): the riders' privacy notice, from Account.
  PrivacyNotice = 'PrivacyNotice',
  LanguageScreen = 'LanguageScreen',
  // Row 84: offer sound and volume, and "Is my phone set up to ring?".
  OfferSound = 'OfferSound',
  RingCheck = 'RingCheck',
  EmergencyContact = 'EmergencyContact',
  // Spec 0051 (row 108).
  ChangePassword = 'ChangePassword',
  // Spec 0117.
  SignedInPhones = 'SignedInPhones',
  AccountChanges = 'AccountChanges',
  // Row 84: Change password, Changes by the co-op and the licences, from More.
  Account = 'Account',
  NavigationScreen = 'NavigationScreen',
  ReportIssue = 'ReportIssue',
  ReportProduct = 'ReportProduct',
  RequestRemoval = 'RequestRemoval',
  RequestSplit = 'RequestSplit',
  // The rider's chat with dispatch (spec 0034).
  Chat = 'Chat',
  EarningsDelivery = 'EarningsDelivery',
  // How offers and pay work, the rider's review requests and what changed (spec 0038).
  HowItWorks = 'HowItWorks',
  RequestReview = 'RequestReview',
  // Spec 0052: a complaint about the restaurant or the customer of one job, from Earnings.
  FileComplaint = 'FileComplaint',
}

export type MainStackParamList = {
  Tabs: undefined;
  Shifts: undefined;
  Complaints: undefined;
  ComplaintPage: {
    complaintId: string;
  };
  Permissions: undefined;
  Statements: undefined;
  Licences: undefined;
  PrivacyNotice: undefined;
  LanguageScreen: undefined;
  OfferSound: undefined;
  RingCheck: undefined;
  EmergencyContact: undefined;
  ChangePassword: undefined;
  SignedInPhones: undefined;
  AccountChanges: undefined;
  Account: undefined;
  NavigationScreen: undefined;
  ReportIssue: {
    order: Order;
  };
  ReportProduct: {
    order: Order;
  };
  RequestRemoval: {
    order: Order;
  };
  // Spec 0047: the order does not fit one box.
  RequestSplit: {
    order: Order;
  };
  // Opened from a job, its messages are tagged with that delivery; from More, with none.
  Chat:
    | {
        deliveryId?: string;
        orderReference?: string | null;
      }
    | undefined;
  EarningsDelivery: {
    deliveryId: string;
  };
  HowItWorks: undefined;
  // From a delivery's pay breakdown: its id, a short label ("R101 Kitchen · #tz8n38") and the day its
  // pay counts on ("4 Dec", row 230). From the explanation page: none, for a general request.
  RequestReview:
    | {
        deliveryId?: string;
        deliveryLabel?: string;
        payDay?: string;
      }
    | undefined;
  // From a delivery's pay breakdown: its id and the same short label as RequestReview.
  FileComplaint: {
    deliveryId: string;
    deliveryLabel: string;
  };
};

/**
 * The main stack sits inside the root stack, so a main screen can also open the root's
 * screens (AddNoteModal, Sos). The composite type lets TypeScript
 * accept both sets of route names; at runtime React Navigation already bubbles the call up.
 */
export type MainNavigationProp = CompositeNavigationProp<
  NavigationProp<MainStackParamList>,
  NavigationProp<RootStackParamList>
>;
type MainRouteProp<T extends MainScreens> = RouteProp<MainStackParamList, T>;
export type MainScreenProp<T extends MainScreens> = {
  navigation: MainNavigationProp;
  route: MainRouteProp<T>;
};
