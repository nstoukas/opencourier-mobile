import React, { useState } from 'react';
import { RefreshControl, ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ChatCenteredTextIcon } from 'phosphor-react-native/src/icons/ChatCenteredText';
import { CloudSlashIcon } from 'phosphor-react-native/src/icons/CloudSlash';
import { Button, ButtonType } from '@app/components/Button/Button';
import { ComplaintRow } from '@app/components/ComplaintRow/ComplaintRow';
import { EmptyPage } from '@app/components/EmptyPage/EmptyPage';
import { LoadingBlocks } from '@app/components/LoadingBlocks/LoadingBlocks';
import { ScreenHeader } from '@app/components/ScreenHeader/ScreenHeader';
import { ScreenSafeArea } from '@app/components/ScreenSafeArea/ScreenSafeArea';
import { StatusBox } from '@app/components/StatusBox/StatusBox';
import { useComplaintsInView } from '@app/hooks/useComplaints';
import { usePageBottom } from '@app/hooks/usePageBottom';
import { MainScreenProp, MainScreens } from '@app/navigation/main/types';
import { pageStyles } from '@app/styles/page';
import { space } from '@app/styles/theme';
import { repliesFirst } from '@app/utilities/complaints';

type Props = MainScreenProp<MainScreens.Complaints>;

// Spec 0052, in the new design since spec 0092: the complaints the rider filed and the ones about them, opened from
// More. Each has its own page. New ones are filed from a job in Earnings. Nothing here counts them (value 5).
export const Complaints = ({ navigation }: Props) => {
  const { t } = useTranslation();
  const bottom = usePageBottom();
  const complaints = useComplaintsInView(navigation);
  const all = repliesFirst(
    complaints.data?.pages.flatMap(page => page.data) ?? [],
  );
  // Only the rider's own pull shows the spinner; the read on each visit does not (as EarningsDelivery).
  const [pulling, setPulling] = useState(false);
  const onRefresh = () => {
    setPulling(true);
    complaints.refetch().finally(() => setPulling(false));
  };

  // Not read: said over what is there, or by the older ones' button when it was that one that failed.
  const notRead = complaints.isError ? (
    <StatusBox
      tone="yellow"
      icon={CloudSlashIcon}
      title={t('translations:complaint_list_failed')}
      // Over the list there is no button to try again with, only the pull.
      line={
        complaints.isFetchNextPageError
          ? t('translations:try_again_line')
          : undefined
      }
      announce
      testID="complaints-old"
    />
  ) : null;

  const body = () => {
    if (!complaints.data) {
      return complaints.isError ? (
        <EmptyPage
          icon={CloudSlashIcon}
          title={t('translations:complaint_list_failed')}
          button={{
            title: t('translations:removal_try_again'),
            onPress: () => complaints.refetch(),
            busy: complaints.isFetching,
          }}
          testID="complaints-failed"
        />
      ) : (
        <LoadingBlocks />
      );
    }
    if (all.length === 0) {
      return (
        <>
          {notRead}
          <EmptyPage
            icon={ChatCenteredTextIcon}
            title={t('translations:complaint_none')}
            line={t('translations:complaint_none_body')}
            testID="complaints-none"
          />
        </>
      );
    }
    return (
      <>
        {complaints.isFetchNextPageError ? null : notRead}
        {all.map(complaint => (
          <ComplaintRow
            key={complaint.id}
            complaint={complaint}
            onPress={() =>
              navigation.navigate(MainScreens.ComplaintPage, {
                complaintId: complaint.id,
              })
            }
          />
        ))}
        {complaints.isFetchNextPageError ? notRead : null}
        {complaints.hasNextPage ? (
          <Button
            type={ButtonType.white}
            title={t('translations:show_older')}
            accessibilityLabel={t('translations:show_older')}
            onPress={() => complaints.fetchNextPage()}
            disabled={complaints.isFetchingNextPage}
            isLoading={complaints.isFetchingNextPage}
          />
        ) : null}
      </>
    );
  };

  return (
    <ScreenSafeArea style={pageStyles.screen}>
      <ScreenHeader
        title={t('translations:complaints')}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={[
          pageStyles.content,
          { paddingBottom: bottom + space['4'] },
        ]}
        refreshControl={
          <RefreshControl refreshing={pulling} onRefresh={onRefresh} />
        }>
        {body()}
      </ScrollView>
    </ScreenSafeArea>
  );
};
