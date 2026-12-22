import { useTranslation } from 'react-i18next';
import React from 'react';
import { Image, View } from 'react-native';
import { Images } from '@app/utilities/images';
import { styles } from './ProfileBadge.styles';
import { UserStatus } from '@app/types/types';
import { StatusDot } from '@app/components/HomeBar/StatusDot';

type Props = {
  // Missing for a moment after logout, while the side menu is still drawn (row 116).
  userStatus: UserStatus | undefined;
};

// The avatar at the top of the side menu, with the rider's status as a dot on its corner. A screen
// reader hears the status in words.
export const ProfileBadge = ({ userStatus }: Props) => {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityLabel={
        userStatus ? t(`translations:${userStatus.toLowerCase()}`) : undefined
      }
      testID="profile-badge"
      style={styles.container}>
      <View style={styles.containerImage}>
        <Image source={Images.Avatar} />
      </View>
      {userStatus ? (
        <View style={styles.dot}>
          <StatusDot status={userStatus} />
        </View>
      ) : null}
    </View>
  );
};
