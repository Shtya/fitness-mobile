// helpers/barSpace.js
//
// The tab bar floats over the screens instead of taking a strip of the window. Screens that
// scroll end their content with useBarSpace(), so the last item can always be scrolled clear
// of the bar.
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const BAR_H = 70;

/**
 * Gap between the bar and the bottom edge of the screen.
 * Android: above the system area, whatever its height (three buttons, the gesture line, none).
 * iPhone: the inset already holds more room than the home line needs, so the bar sits a little into it.
 */
export function barBottom(insets) {
  const system = insets?.bottom || 0;
  if (Platform.OS === 'ios') return system ? Math.max(system - 8, 16) : 16;
  return Math.max(system + 10, 16);
}

/** Bottom padding for scrolling content under the bar. `extra` is the air left above it. */
export function useBarSpace(extra = 20) {
  return barBottom(useSafeAreaInsets()) + BAR_H + extra;
}
