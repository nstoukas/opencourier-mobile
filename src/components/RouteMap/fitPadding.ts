// Row 215: the room the map's fit leaves at each edge, so pins stay clear of the
// top slot and the bottom card, while always leaving a band of map to fit into.

// The room past each overlay. A pin's picture is drawn around its point, so this
// also keeps the picture itself clear.
export const EDGE = 48;

// The least room at the top, the fixed margin the fit used before the top slot
// was measured.
export const MIN_TOP = EDGE * 2;

// The least height left between the top and bottom room for the points
// themselves. Below it the fit has nowhere to go: it zooms right in and shows
// none of the pins, and Google Maps may refuse the padding outright.
export const MIN_BAND = 120;

// Spec 0083 (AC-6): the street label under the customer's pin is up to 160 wide
// and hangs below it, so it needs more room at the sides and the bottom.
const LABEL_SIDE = 88;
const LABEL_BOTTOM = 48;

export type FitPadding = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

// All figures in dp. `mapHeight` is the map's height on screen (the whole
// window on Home); `topInset` and `bottomInset` are the measured heights of
// the top slot and the bottom card, 0 while not yet measured. `hasLabel` is true
// when the customer's pin has its street under it.
export function fitPadding(
  mapHeight: number,
  topInset: number,
  bottomInset: number,
  hasLabel = false,
): FitPadding {
  let top = Math.max(MIN_TOP, topInset + EDGE);
  let bottom = bottomInset + EDGE + (hasLabel ? LABEL_BOTTOM : 0);
  const side = hasLabel ? LABEL_SIDE : EDGE;

  // What the two may take between them and still leave the band.
  const room = Math.max(0, mapHeight - MIN_BAND);

  // Too much: the top gives way first, but not below its old fixed margin,
  // since the card's room is what keeps the route above the swipe.
  if (top + bottom > room) {
    top = Math.max(MIN_TOP, room - bottom);
  }
  // Still too much (a landscape screen, or a tall card under tall banners):
  // both shrink by the same share, so the band always stays.
  if (top + bottom > room) {
    const share = room / (top + bottom);
    top = Math.floor(top * share);
    bottom = Math.floor(bottom * share);
  }

  return { top, right: side, bottom, left: side };
}
