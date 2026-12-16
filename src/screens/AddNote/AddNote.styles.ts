import { Colors } from '@app/styles/colors';
import { StyleSheet } from 'react-native';
import { radius, typeScale } from '@app/styles/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.transparentModalBackground,
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  aboveKeyboard: {
    flex: 1,
  },
  scrollContent: {
    justifyContent: 'center',
    // Row 287: `flexGrow`, not `flex`, which held the content to the screen's height: at a large font
    // the notes rules were cut at both ends and nothing scrolled, with OK and the close button outside.
    flexGrow: 1,
  },
  content: {
    borderRadius: radius.lg,
    backgroundColor: Colors.white,
    padding: 8,
  },
  // `row-reverse` draws the title to the right of the close arrow. The title takes the width that is
  // left and wraps there, so large letters never cover the arrow.
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: typeScale.h3.fontSize,
    fontWeight: '600',
    color: Colors.black1,
    flex: 1,
    textAlign: 'center',
  },
  separator: {
    height: 1,
    backgroundColor: Colors.gray8,
    marginBottom: 8,
  },
  input: {
    backgroundColor: Colors.gray1,
    minHeight: 100,
    borderRadius: radius.xl,
    padding: 10,
    marginBottom: 4,
    marginHorizontal: 8,
  },
  containerInfo: {
    flexDirection: 'row',
    marginVertical: 2,
    alignItems: 'center',
    marginBottom: 8,
    marginHorizontal: 8,
  },
  textInfo: {
    fontSize: typeScale.caption.fontSize,
    fontWeight: '600',
    lineHeight: typeScale.caption.lineHeight,
  },
  iconinfo: {
    marginRight: 2,
  },
  // Spec 0053: the hint wraps over two lines beside its icon.
  hint: {
    flexShrink: 1,
  },
  rules: {
    paddingHorizontal: 8,
    paddingBottom: 8,
    gap: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
});
