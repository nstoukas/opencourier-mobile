import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PackageIcon } from 'phosphor-react-native/src/icons/Package';
import { Icon } from '@app/components/Icon/Icon';
import { orderCodeOf } from '@app/utilities/jobCard';
import { Order } from '@app/types/types';
import { color, radius, space, typeScale } from '@app/styles/theme';

// "Ταβέρνα Αλκυόνη → Κέντρο, #tz8n38", for a form opened from a job.
export const orderLineOf = (order: Order): string => {
  const area = order.dropoffArea?.trim();
  const place = area
    ? `${order.pickupBusinessName} → ${area}`
    : order.pickupBusinessName;
  return `${place}, #${orderCodeOf(order.id)}`;
};

// Spec 0091 (AC-1): the order a form is about, at its top.
export const OrderLine = ({ text }: { text: string }) => (
  <View style={styles.box} testID="order-line">
    <Icon icon={PackageIcon} size={20} />
    <Text style={styles.text}>{text}</Text>
  </View>
);

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['2'],
    paddingHorizontal: space['3'],
    borderRadius: radius.md,
    backgroundColor: color.muted,
  },
  text: {
    ...typeScale.body,
    color: color.foreground,
    flex: 1,
  },
});
