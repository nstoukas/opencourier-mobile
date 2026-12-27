import React, { useSyncExternalStore } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootScreen, RootStackParamList } from '@app/navigation/types';
import { LoadingScreen } from '@app/screens/Loading/Loading';
import { AuthStack } from '@app/navigation/auth/AuthNavigation';
import { MainStack } from './main/MainNavigation';
import { StatusSheetScreen } from '@app/screens/StatusSheet/StatusSheetScreen';
import { useOfferPushRegistration } from '@app/services/offerPush/registration';
import { AddNote } from '@app/screens/AddNote/AddNote';
import {
  useGrantedLocationPermission,
  useLocationPermission,
} from '@app/hooks/useLocationPermission';
import useUser from '@app/hooks/useUser';
import {
  isLoginUnanswered,
  subscribeLoginUnanswered,
} from '@app/services/sessionStore';
import { UserStatus } from '@app/types/types';
import { useLocationTracking } from '@app/hooks/useLocationTracking';
import { useOfflineWithoutLocation } from '@app/hooks/useOfflineWithoutLocation';
import { useArrivalDetection } from '@app/hooks/useArrivalDetection';
import { useClearPassedReadyNotices } from '@app/hooks/useClearPassedReadyNotices';
import { useSos } from '@app/hooks/useSos';
import { SosScreen } from '@app/screens/Sos/SosScreen';
import { PrivacyNoticeOnce } from '@app/components/PrivacyNoticeOnce/PrivacyNoticeOnce';

const RootStack = createNativeStackNavigator<RootStackParamList>();

const DEFAULT_OPTIONS = { headerShown: false };

// Renders nothing: it only runs arrival detection (spec 0021).
const ArrivalDetector = ({ courierId }: { courierId: string | undefined }) => {
  useArrivalDetection(courierId);
  // Row 237: a food ready notice leaves the tray once its job moves past the restaurant.
  useClearPassedReadyNotices(courierId);
  return null;
};

export const Router = () => {
  const { user } = useUser();
  // The rider's saved details open the app before their login is read. When the phone gives no answer for the login, the
  // first screen comes back with "Try again" (spec 0118, AC-16).
  const loginUnanswered = useSyncExternalStore(
    subscribeLoginUnanswered,
    isLoginUnanswered,
  );
  const { locationPermission } = useLocationPermission();
  useGrantedLocationPermission();

  // Register this phone for offer alerts while a rider is logged in (row 58).
  useOfferPushRegistration(user?.id);
  // if (user.isLoading) {
  //   return <RootStack.Screen
  //     name={RootScreen.Loading}
  //     component={LoadingScreen}
  //     options={DEFAULT_OPTIONS}
  //   />
  // }

  // The rider's SOS (spec 0022): sends it, resumes it after a restart, and
  // says whether the phone shares its position for it right now.
  const sosSharing = useSos(user?.id);

  // The one location watch: only while Online, on a job (row 67), or during
  // the rider's own SOS (spec 0022), when it runs at SOS options.
  useLocationTracking(user, locationPermission, sosSharing);

  // Online with no job and location switched off: Offline on returning to the
  // app, with the reason (row 17, spec 0039, AC-16).
  useOfflineWithoutLocation(user);

  return (
    <>
      {/* Arrival at the restaurant and the customer, noticed from the
          location watch's fixes on the phone (spec 0021). Its own leaf, so
          each fix redraws only this, not the whole navigator (review nit). */}
      <ArrivalDetector courierId={user?.id} />
      {/* Spec 0078 (AC-24): a newly approved privacy notice, once, at a calm moment. */}
      {user ? (
        <PrivacyNoticeOnce
          courierId={user.id}
          offline={user.status === UserStatus.Offline}
        />
      ) : null}
      <RootStack.Navigator>
        {!user || loginUnanswered ? (
          <>
            <RootStack.Screen
              name={RootScreen.Loading}
              component={LoadingScreen}
              options={DEFAULT_OPTIONS}
            />
            <RootStack.Screen
              name={RootScreen.Auth}
              component={AuthStack}
              options={DEFAULT_OPTIONS}
            />
          </>
        ) : (
          <>
            <RootStack.Screen
              name={RootScreen.Main}
              component={MainStack}
              options={DEFAULT_OPTIONS}
            />
            <RootStack.Screen
              name={RootScreen.StatusSheet}
              component={StatusSheetScreen}
              options={{ headerShown: false, presentation: 'transparentModal' }}
            />
            <RootStack.Screen
              name={RootScreen.AddNoteModal}
              component={AddNote}
              options={DEFAULT_OPTIONS}
            />
            {/* Full screen over everything; Android Back leaves it while the
                SOS stays active (spec 0022, AC-3). */}
            <RootStack.Screen
              name={RootScreen.Sos}
              component={SosScreen}
              options={{ headerShown: false, presentation: 'fullScreenModal' }}
            />
          </>
        )}
      </RootStack.Navigator>
    </>
  );
};
