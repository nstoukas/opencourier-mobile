import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { control, radius, typeScale } from '@app/styles/theme';

const TOTAL_HORIZONTAL_SPACING = 32;

// Row 217: the tabs' widths for a window this wide, worked out on every draw
// from the window's current width (never a width read once at start).
export function tabWidthsFor(windowWidth: number) {
  const tabsWidth = windowWidth - TOTAL_HORIZONTAL_SPACING;
  return { tabs: tabsWidth, tab: tabsWidth / 2 };
}

export const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
  },
  tabs: {
    flexDirection: 'row',
  },
  tab: {
    // A rider taps this: at least 48 px tall (spec 0007).
    minHeight: control.xl,
  },
  indicator: {
    height: 4,
    backgroundColor: Colors.black1,
    marginTop: 12,
    marginBottom: 2,
  },
  textTab: {
    fontWeight: '700',
    fontSize: typeScale.h3.fontSize,
    alignSelf: 'center',
  },
  containerTabText: {
    flexDirection: 'row',
    alignSelf: 'center',
  },
  containerCount: {
    width: 22,
    height: 22,
    borderRadius: radius.full,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
  },
  textCount: {
    fontWeight: '900',
    fontSize: typeScale.caption.fontSize,
    color: Colors.white,
  },
});
