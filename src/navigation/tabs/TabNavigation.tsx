import React from 'react';
import {
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { TabParamList, TabScreens } from '@app/navigation/tabs/types';
import { TabBar } from '@app/components/TabBar/TabBar';
import { HomeScreen } from '@app/screens/Home/Home';
import { Earnings } from '@app/screens/Earnings/Earnings';
import { SettingsScreen } from '@app/screens/Settings/Settings';
import { More } from '@app/screens/More/More';

// Same idea as the main stack: the param list types each tab's route.
const TabNavigator = createBottomTabNavigator<TabParamList>();

const SCREEN_OPTIONS = { headerShown: false };

// Outside the component, so the bar is not made anew each time the tabs are drawn.
const drawBar = (props: BottomTabBarProps) => <TabBar {...props} />;

// Spec 0088 (AC-1). Each tab stays alive under the others: Home reads the offers, rings and accepts by
// itself, so it must never be unmounted or frozen. Android's back goes to the first tab, then out.
export const Tabs = () => (
  <TabNavigator.Navigator
    initialRouteName={TabScreens.Home}
    screenOptions={SCREEN_OPTIONS}
    tabBar={drawBar}>
    <TabNavigator.Screen name={TabScreens.Home} component={HomeScreen} />
    <TabNavigator.Screen name={TabScreens.Earnings} component={Earnings} />
    <TabNavigator.Screen
      name={TabScreens.Settings}
      component={SettingsScreen}
    />
    <TabNavigator.Screen name={TabScreens.More} component={More} />
  </TabNavigator.Navigator>
);
