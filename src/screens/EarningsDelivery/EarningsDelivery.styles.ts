import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { color, radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.gray14,
    paddingHorizontal: 16,
  },
  safe: {
    flex: 1,
  },
  gradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  navHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 22,
  },
  title: {
    fontSize: typeScale.h1.fontSize,
    fontWeight: '700',
    color: Colors.black1,
    marginLeft: 16,
    flexShrink: 1,
  },
  card: {
    borderRadius: radius['2xl'],
    backgroundColor: Colors.white,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  total: {
    fontSize: typeScale.h1.fontSize,
    fontWeight: '700',
    color: Colors.black1,
  },
  totalLabel: {
    fontSize: typeScale['body-sm'].fontSize,
    color: Colors.gray13,
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  reviewButton: {
    marginTop: 10,
  },
  // Row 229: an open review past its due date.
  reviewOverdue: {
    fontSize: typeScale['body-sm'].fontSize,
    fontWeight: '600',
    color: color.destructive,
  },
  // Spec 0078: a small line that belongs to the row above it.
  underRow: {
    fontSize: typeScale.caption.fontSize,
    color: color['muted-foreground'],
    textAlign: 'right',
    marginTop: -6,
    paddingBottom: 10,
  },
  rowSeparator: {
    height: 1,
    backgroundColor: Colors.gray1,
  },
  rowLabel: {
    fontSize: typeScale['body-sm'].fontSize,
    color: Colors.gray13,
    marginRight: 16,
  },
  rowValue: {
    fontSize: typeScale['body-sm'].fontSize,
    color: Colors.black1,
    flexShrink: 1,
    textAlign: 'right',
  },
  rowValueStrong: {
    fontWeight: '700',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
  },
  emptyTitle: {
    fontWeight: '700',
    color: Colors.black1,
  },
  emptySubtitle: {
    color: Colors.black1,
    marginTop: 10,
    textAlign: 'center',
  },
  // Spec 0042: the card titles and the timeline lines.
  cardTitle: {
    fontSize: typeScale.body.fontSize,
    fontWeight: '700',
    color: color.foreground,
    marginBottom: 6,
  },
  note: {
    fontSize: typeScale.caption.fontSize,
    color: color['muted-foreground'],
  },
  timelineLine: {
    flexDirection: 'row',
    paddingVertical: 6,
  },
  timelineTime: {
    width: 52,
    fontSize: typeScale['body-sm'].fontSize,
    fontWeight: '600',
    color: color.foreground,
  },
  timelineText: {
    flex: 1,
    fontSize: typeScale['body-sm'].fontSize,
    color: color.foreground,
  },
});
