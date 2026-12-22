import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { HouseLineIcon } from 'phosphor-react-native/src/icons/HouseLine';
import { PackageIcon } from 'phosphor-react-native/src/icons/Package';
import { StorefrontIcon } from 'phosphor-react-native/src/icons/Storefront';
import { Icon } from '@app/components/Icon/Icon';
import { styles } from '@app/components/OfferPanel/OfferPanel.styles';
import { Order } from '@app/types/types';
import { boxSizeLine } from '@app/utilities/boxSize';
import { dropoffPlaceOf } from '@app/utilities/dropoffPlace';
import { legLine } from '@app/utilities/legs';
import { offerTripLines } from '@app/utilities/offerTrip';

// Spec 0085 (AC-4): a single offer's details, under its fixed time and pay (`offerPayOf`): the ride, what
// to carry, where from and where to. An unknown part is left out. Never the customer's name, phone,
// floor, doorbell or items, and no €/km (spec 0019).
export const NewOrderCell = ({ order }: { order: Order }) => {
  const { t } = useTranslation();
  const { toRestaurant, toCustomer } = offerTripLines(order.offerTrip, t);
  // "Medium order · Leg 1 of 2" (specs 0043 and 0046). `filter(Boolean)` drops the empty ones.
  const load = [boxSizeLine(order.boxSize, t), legLine(order, t)]
    .filter(Boolean)
    .join(' · ');
  // Spec 0083 (AC-1): the area and the street, so the rider can judge the trip.
  const dropoffPlace = dropoffPlaceOf(order);

  return (
    <View style={styles.details} testID="offer-card">
      {toRestaurant !== '' && (
        <Text style={styles.line} testID="offer-trip-restaurant">
          {toRestaurant}
        </Text>
      )}
      {toCustomer !== '' && (
        <Text style={styles.line} testID="offer-trip-customer">
          {toCustomer}
        </Text>
      )}
      {load !== '' && (
        <View style={styles.place}>
          <Icon icon={PackageIcon} />
          <Text
            style={[styles.placeText, styles.strong]}
            testID="offer-box-size">
            {load}
          </Text>
        </View>
      )}
      <View style={styles.place}>
        <Icon icon={StorefrontIcon} />
        <Text
          style={[styles.placeText, styles.strong]}
          testID="offer-restaurant">
          {order.pickupBusinessName}
        </Text>
      </View>
      {dropoffPlace !== '' && (
        <View style={styles.place}>
          <Icon icon={HouseLineIcon} />
          <Text style={styles.placeText} testID="offer-dropoff-area">
            {dropoffPlace}
          </Text>
        </View>
      )}
    </View>
  );
};
