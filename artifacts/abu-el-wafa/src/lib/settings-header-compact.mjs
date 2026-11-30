// The settings header shrinks when the content is scrolled. Shrinking changes the viewport height
// (and moves the side list), which changes the scroll position/range, which can flip the header
// back: a visible up/down jitter on short sections. Use hysteresis plus a minimum scroll range.
export const HEADER_COMPACT_ENTER_PX = 60;
export const HEADER_COMPACT_EXIT_PX = 8;
export const HEADER_COMPACT_MIN_OVERFLOW_PX = 140;

export function nextHeaderCompact(current, scrollTop, scrollHeight, clientHeight) {
  const overflow = scrollHeight - clientHeight;
  if (current) return !(scrollTop < HEADER_COMPACT_EXIT_PX);
  return scrollTop > HEADER_COMPACT_ENTER_PX && overflow >= HEADER_COMPACT_MIN_OVERFLOW_PX;
}
