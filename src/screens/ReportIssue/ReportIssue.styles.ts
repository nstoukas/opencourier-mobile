import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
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
  },
  // Centred, but kept 48 px clear of each side so a long (Greek) title never runs under the
  // 40 px back button; the screen also lets it shrink its letters to fit one line.
  title: {
    position: 'absolute',
    left: 48,
    right: 48,
    textAlign: 'center',
    fontWeight: '700',
    fontSize: typeScale.h1.fontSize,
  },
  subtitle: {
    fontSize: typeScale.h3.fontSize,
    textAlign: 'center',
    marginVertical: 22,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.gray12,
  },
  cellHorizonal: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 38,
  },
  cellText: {
    fontSize: typeScale.caption.fontSize,
    fontWeight: '600',
    flex: 1,
  },
  // Fills the space under the header, so the note box sits at its bottom.
  keyboardArea: {
    flex: 1,
  },
  // A row that waits while a note is written (decision 66.17).
  rowWaiting: {
    opacity: 0.4,
  },
  noteBox: {
    marginTop: 16,
  },
  noteInput: {
    backgroundColor: Colors.gray1,
    minHeight: 100,
    borderRadius: radius.xl,
    padding: 10,
    fontSize: typeScale.body.fontSize,
    textAlignVertical: 'top',
  },
  noteCount: {
    fontSize: typeScale.caption.fontSize,
    color: Colors.gray12,
    textAlign: 'right',
    marginVertical: 6,
  },
  contentReported: {
    flex: 1,
    alignItems: 'center',
  },
  textThanks: {
    fontSize: typeScale.body.fontSize,
    fontWeight: '700',
    textAlign: 'center',
  },
  textErrors: {
    fontSize: typeScale.body.fontSize,
    textAlign: 'center',
    marginVertical: 10,
  },
  callDispatch: {
    marginBottom: 10,
  },
});
