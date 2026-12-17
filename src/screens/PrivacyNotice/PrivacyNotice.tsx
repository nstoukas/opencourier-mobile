import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { BackNavButton } from '@app/components/BackNavButton/BackNavButton';
import { NoticeText } from '@app/components/NoticeText/NoticeText';
import { currentLanguage } from '@app/localization/appLanguage';
import { fetchPublicRiderNotice } from '@app/services/privacyNotice';
import { QueryKeys } from '@app/utilities/queryKeys';
import { coopDate } from '@app/utilities/timeWorked';
import { styles } from './PrivacyNotice.styles';

// The approval day as people write it here, 17/12/2026, on the co-op's clock.
const approvalDay = (iso: string): string =>
  coopDate(Date.parse(iso)).split('-').reverse().join('/');

// Spec 0078 (AC-21, AC-22, AC-25): the riders' privacy notice, from Account and from the sign in screen. Read from the
// backend's public page, so it works before signing in too. Registered in both stacks, so it asks only for goBack.
export const PrivacyNoticeScreen = ({
  navigation,
}: {
  navigation: { goBack: () => void };
}) => {
  const { t } = useTranslation();
  const language = currentLanguage();
  const notice = useQuery({
    queryKey: [QueryKeys.privacyNotice, language],
    queryFn: () => fetchPublicRiderNotice(language),
  });

  return (
    <View style={styles.container}>
      <ScreenSafeArea style={styles.safe}>
        <View style={styles.navHeader}>
          <BackNavButton onPress={() => navigation.goBack()} />
          <Text style={styles.title} accessibilityRole="header">
            {t('translations:privacy_notice')}
          </Text>
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={notice.isRefetching}
              onRefresh={() => notice.refetch()}
            />
          }>
          {notice.data ? (
            <>
              {/* AC-22: a draft says so; an approved notice shows its day. */}
              {notice.data.isDraft ? (
                <Text style={styles.draft}>
                  {t('translations:privacy_notice_draft')}
                </Text>
              ) : notice.data.approvedAt ? (
                <Text style={styles.muted}>
                  {t('translations:privacy_notice_approved', {
                    date: approvalDay(notice.data.approvedAt),
                  })}
                </Text>
              ) : null}
              <NoticeText markdown={notice.data.content} />
            </>
          ) : notice.isError ? (
            <Text style={styles.muted}>
              {t('translations:privacy_notice_failed')}
            </Text>
          ) : (
            <ActivityIndicator />
          )}
        </ScrollView>
      </ScreenSafeArea>
    </View>
  );
};
