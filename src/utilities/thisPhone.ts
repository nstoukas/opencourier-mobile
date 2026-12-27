import { Platform } from 'react-native';

type ThisPhone = { platform: 'ANDROID' | 'IOS'; phoneModel?: string };

// Spec 0117 (AC-3): what this phone calls itself when the rider signs in, for their list of signed in phones. React
// Native already knows it, so no new package.
export const thisPhone = (): ThisPhone => {
  if (Platform.OS !== 'android') {
    const isPad = Platform.OS === 'ios' && Platform.isPad;
    return { platform: 'IOS', phoneModel: isPad ? 'iPad' : 'iPhone' };
  }
  // `Partial`: a phone's maker may have left either one out, whatever the type says.
  const { Brand, Model }: Partial<typeof Platform.constants> =
    Platform.constants ?? {};
  const brand = Brand?.trim() ?? '';
  const model = Model?.trim() ?? '';
  // "samsung" and "SM-A546B" make "Samsung SM-A546B"; "OnePlus" and "ONEPLUS A6003" stay "ONEPLUS A6003".
  const saysBrand = model.toLowerCase().startsWith(brand.toLowerCase());
  const phoneModel =
    model && !saysBrand
      ? `${brand.charAt(0).toUpperCase()}${brand.slice(1)} ${model}`
      : model;
  return { platform: 'ANDROID', phoneModel: phoneModel || undefined };
};
