import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { StackStopList } from '@app/components/StackStopList/StackStopList';
import { styles } from '@app/components/OfferPanel/OfferPanel.styles';
import { Order, StackStop } from '@app/types/types';
import { boxSizeLine } from '@app/utilities/boxSize';
import { LegFigures } from '@app/utilities/routeLegs';
import { inStopOrder } from '@app/utilities/stack';

type Props = {
  // The two orders offered together (spec 0048, AC-4), and their stops in order.
  order: Order;
  partner: Order;
  stops: StackStop[];
  // The whole ride through the four stops, from the stack's route; undefined
  // while it loads or when the co-op's routing cannot answer.
  ride?: LegFigures;
};

// Spec 0085 (AC-5), spec 0048 (AC-10): the details of two orders offered together, under the total and
// each order's own pay (`offerPayOf`). One Accept and one Decline act on both.
export const StackOfferCell = ({ order, partner, stops, ride }: Props) => {
  const { t } = useTranslation();
  const sizes = inStopOrder([order, partner], stops).map(one =>
    boxSizeLine(one.boxSize, t),
  );

  return (
    <View style={styles.details} testID="stack-offer-card">
      <Text style={styles.strong}>{t('translations:stack_offer_title')}</Text>
      {ride && (
        <Text style={styles.line} testID="stack-offer-ride">
          {t('translations:stack_offer_ride', {
            km: ride.km,
            minutes: ride.minutes,
          })}
        </Text>
      )}
      {/* Both or none: one size alone would not say whose it is. */}
      {sizes.every(size => size !== '') && (
        <Text style={styles.line} testID="offer-box-size">
          {sizes.join(' · ')}
        </Text>
      )}
      <StackStopList stops={stops} orders={[order, partner]} isOffer={true} />
    </View>
  );
};
