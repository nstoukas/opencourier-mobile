import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StackStopList } from '@app/components/StackStopList/StackStopList';
import { styles } from '@app/components/OfferPanel/OfferPanel.styles';
import { Order, StackStop } from '@app/types/types';
import { boxSizeLine } from '@app/utilities/boxSize';
import { formatCurrencyFromCents } from '@app/utilities/currency';

type Props = {
  // The add on offer (spec 0048, row 81), the job the rider is on, and the
  // stops of both in riding order. Review fix: `job` is undefined while the
  // phone's job list has not caught up; the card then still says it is an add
  // on and what it adds, without the stops or the total.
  order: Order;
  job?: Order;
  stops: StackStop[];
  // Cross check 2: the rider carries food already, so the card asks them to
  // answer only once they are stopped.
  calm: boolean;
};

// Spec 0085 (AC-6), spec 0048 (AC-10, row 81): the details of one more order on the way, under its own pay
// and what it adds (`offerPayOf`). The answer is for the added order only; declining is free. Never
// accepted by the phone itself (AC-8), so it shows even to a rider on auto accept.
export const AddOnOfferCell = ({ order, job, stops, calm }: Props) => {
  const { t } = useTranslation();
  // Review fix: the total only when both pays are known. A missing pay counted
  // as 0 showed the add on alone as "with your current job", and a wrong pay
  // figure is worse than none.
  const total =
    order.totalCompensation != null && job?.totalCompensation != null
      ? order.totalCompensation + job.totalCompensation
      : null;
  const boxSize = boxSizeLine(order.boxSize, t);

  return (
    <View style={styles.details} testID="add-on-offer-card">
      {calm && (
        <Text style={styles.strong} testID="add-on-offer-stopped">
          {t('translations:add_on_offer_when_stopped')}
        </Text>
      )}
      {total !== null && (
        <Text style={styles.line} testID="add-on-offer-total">
          {t('translations:add_on_offer_with_job', {
            total: formatCurrencyFromCents(total, order.currencyCode),
          })}
        </Text>
      )}
      {boxSize !== '' && (
        <Text style={styles.line} testID="offer-box-size">
          {boxSize}
        </Text>
      )}
      {job && stops.length > 0 && (
        <StackStopList
          stops={stops}
          orders={[order, job]}
          isOffer={true}
          addOn={true}
        />
      )}
    </View>
  );
};
