import { Platform } from 'react-native';
import { thisPhone } from './thisPhone';

// Spec 0117 (AC-3, "Value sourcing"): what the phone says about itself when the rider signs in. On Android
// the brand (first letter upper case) and the model, without the brand when the model already starts with
// it, and the model alone when there is no brand; on iOS "iPhone" or "iPad".
describe('thisPhone (spec 0117, AC-3)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  // `Platform.constants` is a getter in React Native, so it is replaced with a spy on that getter.
  const onAndroid = (constants: unknown) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest
      .spyOn(Platform, 'constants', 'get')
      .mockReturnValue(constants as typeof Platform.constants);
  };

  const onIos = (isPad: boolean) => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    jest
      .spyOn(Platform as unknown as { isPad: boolean }, 'isPad', 'get')
      .mockReturnValue(isPad);
  };

  describe('on Android', () => {
    it('"samsung" and "SM-A546B" give "Samsung SM-A546B"', () => {
      onAndroid({ Brand: 'samsung', Model: 'SM-A546B' });

      expect(thisPhone()).toEqual({
        platform: 'ANDROID',
        phoneModel: 'Samsung SM-A546B',
      });
    });

    it('"OnePlus" and "ONEPLUS A6003" give "ONEPLUS A6003": the brand is not said twice', () => {
      onAndroid({ Brand: 'OnePlus', Model: 'ONEPLUS A6003' });

      expect(thisPhone().phoneModel).toBe('ONEPLUS A6003');
    });

    it('only the first letter of the brand is made upper case', () => {
      onAndroid({ Brand: 'xiaomi', Model: 'Redmi Note 12' });

      expect(thisPhone().phoneModel).toBe('Xiaomi Redmi Note 12');
    });

    it.each([
      ['a missing brand', { Model: 'Pixel 7' }],
      ['an empty brand', { Brand: '', Model: 'Pixel 7' }],
    ])('%s gives the model alone', (_name, constants) => {
      onAndroid(constants);

      expect(thisPhone()).toEqual({
        platform: 'ANDROID',
        phoneModel: 'Pixel 7',
      });
    });

    it.each([
      ['a missing model', { Brand: 'samsung' }],
      ['an empty model', { Brand: 'samsung', Model: '' }],
      ['neither', {}],
    ])('%s gives no phoneModel, and never the brand alone', (_name, c) => {
      onAndroid(c);

      const phone = thisPhone();

      expect(phone.platform).toBe('ANDROID');
      expect(phone.phoneModel).toBeUndefined();
      // What is sent to the server: no model at all, not an empty one.
      expect(JSON.parse(JSON.stringify(phone))).toEqual({
        platform: 'ANDROID',
      });
    });

    it('does not throw when Platform.constants is missing', () => {
      onAndroid(undefined);

      expect(() => thisPhone()).not.toThrow();
      expect(JSON.parse(JSON.stringify(thisPhone()))).toEqual({
        platform: 'ANDROID',
      });
    });
  });

  describe('on iOS', () => {
    it('an iPhone is "iPhone"', () => {
      onIos(false);

      expect(thisPhone()).toEqual({ platform: 'IOS', phoneModel: 'iPhone' });
    });

    it('an iPad is "iPad"', () => {
      onIos(true);

      expect(thisPhone()).toEqual({ platform: 'IOS', phoneModel: 'iPad' });
    });
  });
});
