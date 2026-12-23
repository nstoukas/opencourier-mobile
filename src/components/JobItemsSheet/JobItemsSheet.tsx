import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Icon } from '@app/components/Icon/Icon';
import { CheckSquareIcon } from 'phosphor-react-native/src/icons/CheckSquare';
import { SquareIcon } from 'phosphor-react-native/src/icons/Square';
import { JobSheet } from '@app/components/JobSheet/JobSheet';
import { OrderItem } from '@app/types/types';
import { itemsDrinksFirst } from '@app/utilities/itemKinds';
import { itemSizeWord } from '@app/utilities/boxSize';
import { color, control, space, typeScale } from '@app/styles/theme';

// Ticks per delivery, in memory only: they are never sent (value 5) and never
// block the "Picked up" swipe. Kept outside the component so moving between
// jobs with the pager keeps them; gone when the app closes (spec 0021, AC-7).
const ticksByDelivery = new Map<string, Set<number>>();

type Props = {
  deliveryId: string;
  items: OrderItem[];
  visible: boolean;
  onClose: () => void;
};

// The order's items with a tick box each (spec 0021, AC-7). Spec 0028: drinks and sides come first, with
// a label; ticks stay keyed by each item's index in the order sent.
export const JobItemsSheet = ({
  deliveryId,
  items,
  visible,
  onClose,
}: Props) => {
  const { t } = useTranslation();
  // A number that changes with each tick, so the sheet draws again.
  const [, setVersion] = useState(0);
  const ticks = ticksByDelivery.get(deliveryId) ?? new Set<number>();
  const toggle = (index: number) => {
    const next = new Set(ticks);
    if (next.has(index)) {
      next.delete(index);
    } else {
      next.add(index);
    }
    ticksByDelivery.set(deliveryId, next);
    setVersion(v => v + 1);
  };
  return (
    <JobSheet
      visible={visible}
      title={t('translations:items_title')}
      onClose={onClose}
      testID="job-items-sheet">
      {itemsDrinksFirst(items).map(({ item, sentIndex: index }) => {
        const ticked = ticks.has(index);
        const sizeWord = itemSizeWord(item.size, t);
        return (
          <TouchableOpacity
            key={index}
            style={styles.item}
            onPress={() => toggle(index)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: ticked }}
            testID={`job-item-${index}`}>
            <Icon
              icon={ticked ? CheckSquareIcon : SquareIcon}
              weight={ticked ? 'fill' : 'regular'}
              tone={ticked ? 'success' : 'muted-foreground'}
            />
            <View style={styles.itemText}>
              <Text style={styles.itemName}>
                {item.quantity > 1
                  ? `${item.quantity} × ${item.name}`
                  : item.name}
              </Text>
              {/* Only the two known marks; anything else shows no pill (row 103 tests). */}
              {item.kind === 'DRINK' || item.kind === 'SIDE' ? (
                <Text style={styles.kind} testID={`job-item-kind-${index}`}>
                  {t(
                    item.kind === 'DRINK'
                      ? 'translations:item_kind_drink'
                      : 'translations:item_kind_side',
                  )}
                </Text>
              ) : null}
              {/* With several lines the size is the order's, not this line's (spec 0028). */}
              {sizeWord && items.length === 1 ? (
                <Text style={styles.itemSize}>{sizeWord}</Text>
              ) : null}
            </View>
          </TouchableOpacity>
        );
      })}
    </JobSheet>
  );
};

// For tests only: forget every tick.
export const resetItemTicksForTests = () => ticksByDelivery.clear();

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: control.bar,
    paddingVertical: space['2'],
    borderBottomWidth: 1,
    borderBottomColor: color.border,
  },
  itemText: { flex: 1 },
  itemName: { ...typeScale.body, color: color.foreground },
  itemSize: { ...typeScale.caption, color: color['muted-foreground'] },
  // The drink or side mark, under the name (spec 0028).
  kind: { ...typeScale.caption, color: color['muted-foreground'] },
});
