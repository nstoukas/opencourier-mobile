import React from 'react';
import { Image, StyleSheet } from 'react-native';
// `require` hands Metro (the bundler) the picture; on white only (design system).
const sign = require('@app/assets/images/opencourier-sign.png');

// The hanging sign, the co-op app's logo. A picture for the eye: a screen reader passes over it.
export const CoopSign = () => (
  <Image
    source={sign}
    style={styles.sign}
    accessible={false}
    accessibilityIgnoresInvertColors
  />
);

const styles = StyleSheet.create({
  // The picture is 216 by 249.
  sign: {
    width: 96,
    height: 111,
  },
});
