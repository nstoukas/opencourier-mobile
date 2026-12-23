import { CompositeNavigationProp, RouteProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { MainNavigationProp } from '@app/navigation/main/types';

// Spec 0088: the four tabs. `Home` is the map; its name decides whether an offer rings (navigationRef.ts).
export enum TabScreens {
  Home = 'Home',
  Earnings = 'Earnings',
  Settings = 'Settings',
  More = 'More',
}

export type TabParamList = {
  Home: undefined;
  Earnings: undefined;
  Settings: undefined;
  More: undefined;
};

/**
 * The tabs sit inside the main stack, so a tab can navigate to either.
 * CompositeNavigationProp unions the two, which is what lets Earnings push the stack
 * screens EarningsDelivery / PayoutActivity without TypeScript rejecting the route name.
 */
export type TabNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList>,
  MainNavigationProp
>;
export type TabScreenProp<T extends TabScreens> = {
  navigation: TabNavigationProp;
  route: RouteProp<TabParamList, T>;
};
