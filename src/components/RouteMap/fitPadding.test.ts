import { EDGE, MIN_BAND, MIN_TOP, fitPadding } from './fitPadding';

describe('fitPadding (row 215: map fit keeps pins clear of top slot and leaves a band)', () => {
  it('exports the expected edge, minimum top floor, and minimum band constants', () => {
    expect(EDGE).toBe(48);
    expect(MIN_TOP).toBe(96);
    expect(MIN_BAND).toBe(120);
  });

  it('keeps the 96 dp top floor before the top slot is measured (topInset 0) or when it is short', () => {
    // Unmeasured slot: 0 + 48 is below 96, so top stays at the 96 dp floor.
    expect(fitPadding(915, 0, 0)).toEqual({
      top: 96,
      right: 48,
      bottom: 48,
      left: 48,
    });

    // Short slot (30 + 48 = 78 < 96): still clamped up to 96.
    expect(fitPadding(915, 30, 200)).toEqual({
      top: 96,
      right: 48,
      bottom: 248,
      left: 48,
    });

    // Right at the boundary: 48 + 48 = 96, 49 + 48 = 97.
    expect(fitPadding(915, 48, 200).top).toBe(96);
    expect(fitPadding(915, 49, 200).top).toBe(97);
  });

  it('leaves full topInset + 48 and bottomInset + 48 on a portrait screen with plenty of room', () => {
    // Pixel 8a portrait (915 dp), top slot ~118 dp, bottom card ~300 dp.
    const result = fitPadding(915, 118, 300);

    expect(result).toEqual({
      top: 166,
      right: 48,
      bottom: 348,
      left: 48,
    });
    expect(915 - result.top - result.bottom).toBeGreaterThanOrEqual(MIN_BAND);
  });

  it('shrinks top padding first under a tall banner while keeping bottom intact and top at least 96', () => {
    // Short 640 dp screen: room = 640 - 120 = 520.
    // Wanted top = 200 + 48 = 248, bottom = 320 + 48 = 368 (sum = 616 > 520).
    // Top gives way to 520 - 368 = 152 (>= 96), bottom stays untouched at 368.
    const result = fitPadding(640, 200, 320);

    expect(result).toEqual({
      top: 152,
      right: 48,
      bottom: 368,
      left: 48,
    });
    expect(640 - result.top - result.bottom).toBe(MIN_BAND);
  });

  it('stops top at 96 before shrinking both top and bottom by the same share when still too tall', () => {
    // 640 dp screen: room = 520. Wanted top = 248, bottom = 380 + 48 = 428.
    // First step caps top at MIN_TOP (96) since 520 - 428 = 92 < 96.
    // Second step scales (96, 428) by 520 / (96 + 428) = 520 / 524.
    const result = fitPadding(640, 200, 380);

    expect(result).toEqual({
      top: Math.floor((96 * 520) / 524),
      right: 48,
      bottom: Math.floor((428 * 520) / 524),
      left: 48,
    });
    expect(640 - result.top - result.bottom).toBeGreaterThanOrEqual(MIN_BAND);
  });

  it('keeps at least the 120 dp band in landscape (~411 dp height)', () => {
    // Landscape with tall card: room = 411 - 120 = 291; top caps at 96, bottom = 358.
    // Scaled by 291 / 454 -> top = 61, bottom = 229, leaving 121 dp.
    const tallCard = fitPadding(411, 118, 310);
    expect(tallCard).toEqual({
      top: 61,
      right: 48,
      bottom: 229,
      left: 48,
    });
    expect(411 - tallCard.top - tallCard.bottom).toBeGreaterThanOrEqual(
      MIN_BAND,
    );

    // Landscape with half-screen card (~206 dp): bottom = 254, room = 291.
    // Scaled by 291 / 350 -> top = 79, bottom = 211, leaving 121 dp.
    const mediumCard = fitPadding(411, 118, 206);
    expect(mediumCard).toEqual({
      top: 79,
      right: 48,
      bottom: 211,
      left: 48,
    });
    expect(411 - mediumCard.top - mediumCard.bottom).toBeGreaterThanOrEqual(
      MIN_BAND,
    );
  });

  it('does not shrink when top + bottom exactly equals mapHeight - MIN_BAND', () => {
    // mapHeight = 500 -> room = 380. top = 100 + 48 = 148, bottom = 184 + 48 = 232 (sum = 380).
    expect(fitPadding(500, 100, 184)).toEqual({
      top: 148,
      right: 48,
      bottom: 232,
      left: 48,
    });
  });

  it('handles extreme heights without returning negative padding or NaN', () => {
    // Map height equal to or smaller than MIN_BAND leaves room = 0 -> top and bottom both 0.
    for (const mapHeight of [120, 80, 0]) {
      const result = fitPadding(mapHeight, 150, 300);
      expect(result).toEqual({ top: 0, right: 48, bottom: 0, left: 48 });
      expect(Number.isNaN(result.top)).toBe(false);
      expect(Number.isNaN(result.bottom)).toBe(false);
    }

    // Even with zero insets on a zero-height map, there is no 0/0 NaN.
    expect(fitPadding(0, 0, 0)).toEqual({
      top: 0,
      right: 48,
      bottom: 0,
      left: 48,
    });

    // Very tall stacked banners taller than the map itself still preserve the band.
    const hugeBanner = fitPadding(915, 800, 400);
    expect(915 - hugeBanner.top - hugeBanner.bottom).toBeGreaterThanOrEqual(
      MIN_BAND,
    );
    expect(hugeBanner.bottom).toBe(448);
    expect(hugeBanner.top).toBe(915 - MIN_BAND - 448);
  });

  it('always preserves the minimum band and non-negative padding across realistic and extreme combinations', () => {
    const mapHeights = [120, 320, 411, 640, 800, 915, 1200];
    const topInsets = [0, 30, 48, 118, 220, 400, 900];
    const bottomInsets = [0, 100, 206, 320, 450, 800];

    for (const mapHeight of mapHeights) {
      for (const topInset of topInsets) {
        for (const bottomInset of bottomInsets) {
          const pad = fitPadding(mapHeight, topInset, bottomInset);
          expect(pad.top).toBeGreaterThanOrEqual(0);
          expect(pad.bottom).toBeGreaterThanOrEqual(0);
          expect(pad.left).toBe(EDGE);
          expect(pad.right).toBe(EDGE);
          expect(mapHeight - pad.top - pad.bottom).toBeGreaterThanOrEqual(
            MIN_BAND,
          );
        }
      }
    }
  });

  describe('with dropoff street label (spec 0083, AC-6)', () => {
    it('gives 88 dp at the sides and 48 dp more at the bottom when hasLabel is true, and leaves every figure unchanged when false or omitted', () => {
      // Without a label: identical whether hasLabel is omitted or false.
      const withoutOmitted = fitPadding(915, 118, 300);
      const withoutFalse = fitPadding(915, 118, 300, false);
      expect(withoutOmitted).toEqual({
        top: 166,
        right: 48,
        bottom: 348,
        left: 48,
      });
      expect(withoutFalse).toEqual(withoutOmitted);

      // With a label: sides widen to 88, bottom grows by 48 (348 + 48 = 396), top stays 166.
      const withLabel = fitPadding(915, 118, 300, true);
      expect(withLabel).toEqual({
        top: 166,
        right: 88,
        bottom: 396,
        left: 88,
      });
    });

    it('still preserves the 120 dp minimum band when the extra 48 dp bottom room pushes past mapHeight', () => {
      // Short 640 dp screen: room = 520.
      // Wanted top = 200 + 48 = 248, wanted bottom = 320 + 48 + 48 = 416 (sum = 664 > 520).
      // Top shrinks to 520 - 416 = 104 (>= 96), bottom keeps full 416, sides stay 88.
      const result = fitPadding(640, 200, 320, true);
      expect(result).toEqual({
        top: 104,
        right: 88,
        bottom: 416,
        left: 88,
      });
      expect(640 - result.top - result.bottom).toBe(MIN_BAND);

      // Landscape 411 dp screen with tall card: room = 291.
      // Top caps at 96, bottom = 310 + 48 + 48 = 406 -> scaled by 291 / 502.
      const landscape = fitPadding(411, 118, 310, true);
      expect(landscape).toEqual({
        top: Math.floor((96 * 291) / 502),
        right: 88,
        bottom: Math.floor((406 * 291) / 502),
        left: 88,
      });
      expect(411 - landscape.top - landscape.bottom).toBeGreaterThanOrEqual(
        MIN_BAND,
      );
    });
  });
});
