import React, { useEffect, useState } from 'react';
import { act, cleanup, render } from '@testing-library/react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MainStack } from '@app/navigation/main/MainNavigation';
import { MainScreens } from '@app/navigation/main/types';
import { navigationRef } from '@app/navigation/navigationRef';
import { RootScreen } from '@app/navigation/types';
import { TabScreens } from '@app/navigation/tabs/types';
import {
  clearChatNotice,
  openChatFromNotice,
} from '@app/services/chat/chatNotice';
import {
  clearComplaintNotice,
  openComplaintsFromNotice,
} from '@app/services/complaintNotice';
import {
  clearReviewNotice,
  openReviewsFromNotice,
} from '@app/services/reviewNotice';

// Spec 0088 (AC-12): a tapped notification opens its screen, and Back from there leads to the tabs,
// also when the app was closed. Real navigators; the screens are stand ins.

// A `function` declaration is hoisted above the imports, where the mocks below need it.
function mockScreen() {
  return () => null;
}
jest.mock('@app/hooks/useChat', () => ({ useChatUnseen: () => false }));
jest.mock('@app/screens/Home/Home', () => ({ HomeScreen: mockScreen() }));
jest.mock('@app/screens/Earnings/Earnings', () => ({ Earnings: mockScreen() }));
jest.mock('@app/screens/Settings/Settings', () => ({
  SettingsScreen: mockScreen(),
}));
jest.mock('@app/screens/More/More', () => ({ More: mockScreen() }));
jest.mock('@app/screens/Chat/Chat', () => ({ Chat: mockScreen() }));
jest.mock('@app/screens/Complaints/Complaints', () => ({
  Complaints: mockScreen(),
}));
jest.mock('@app/screens/HowItWorks/HowItWorks', () => ({
  HowItWorks: mockScreen(),
}));

const Root = createNativeStackNavigator();

// A closed app: the root already has Main, but the rider's screens are not drawn yet.
let showMain: () => void;
const SlowMain = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    showMain = () => setReady(true);
  }, []);
  return ready ? <MainStack /> : null;
};

const app = (component: React.ComponentType) => (
  <NavigationContainer ref={navigationRef}>
    <Root.Navigator>
      <Root.Screen name={RootScreen.Main} component={component} />
    </Root.Navigator>
  </NavigationContainer>
);

const current = () => navigationRef.getCurrentRoute()?.name;
const goBack = () =>
  act(() => {
    navigationRef.goBack();
  });

afterEach(() => {
  cleanup();
  clearChatNotice();
  clearComplaintNotice();
  clearReviewNotice();
});

describe.each([
  ['chat', openChatFromNotice, MainScreens.Chat],
  ['complaint', openComplaintsFromNotice, MainScreens.Complaints],
  ['review', openReviewsFromNotice, MainScreens.HowItWorks],
])('the %s notification', (_name, open, target) => {
  it('opens its screen with the app open, and Back leads to the tabs', () => {
    render(app(MainStack));
    act(() => open());
    expect(current()).toBe(target);
    goBack();
    expect(current()).toBe(TabScreens.Home);
  });

  it('opens its screen when the screens are not there yet, and Back leads to the tabs', async () => {
    render(app(SlowMain));
    act(() => open());
    await act(async () => showMain());
    expect(current()).toBe(target);
    expect(navigationRef.canGoBack()).toBe(true);
    goBack();
    expect(current()).toBe(TabScreens.Home);
  });

  it('opens its screen when tapped before the app is up (closed app)', async () => {
    act(() => open());
    render(app(MainStack));
    await act(async () => {});
    expect(current()).toBe(target);
    goBack();
    expect(current()).toBe(TabScreens.Home);
  });
});
