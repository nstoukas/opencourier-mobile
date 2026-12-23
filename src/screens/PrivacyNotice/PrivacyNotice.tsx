import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
} from 'react-native';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { NoticeText } from '@app/components/NoticeText/NoticeText';
import { currentLanguage } from '@app/localization/appLanguage';
import { fetchPublicRiderNotice } from '@app/services/privacyNotice';
import { QueryKeys } from '@app/utilities/queryKeys';
import { coopDate } from '@app/utilities/timeWorked';
import { pageStyles } from '@app/styles/page';
import { color, radius, space, typeScale } from '@app/styles/theme';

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

  const bottom = usePageBottom();
  const state = notice.data?.isDraft
    ? t('translations:privacy_notice_draft')
    : notice.data?.approvedAt
    ? t('translations:privacy_notice_approved', {
        date: approvalDay(notice.data.approvedAt),
      })
    : undefined;

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:privacy_notice')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[
          pageStyles.content,
          { paddingBottom: bottom + space['4'] },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={notice.isRefetching}
            onRefresh={() => notice.refetch()}
          />
        }>
        {notice.data ? (
          <>
            {/* AC-22: a draft says so; an approved notice shows its day. */}
            {state ? <Text style={styles.badge}>{state}</Text> : null}
            <NoticeText markdown={notice.data.content} />
          </>
        ) : notice.isError ? (
          <EmptyPage
            icon={CloudSlashIcon}
            title={t('translations:privacy_notice_failed')}
            button={{
              title: t('translations:removal_try_again'),
              onPress: () => notice.refetch(),
            }}
          />
        ) : (
          <ActivityIndicator />
        )}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const styles = StyleSheet.create({
  badge: {
    ...typeScale['body-sm'],
    color: color.foreground,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.full,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
  },
});
