import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, Platform } from 'react-native';

/**
 * How much of the window the keyboard covers, 0 when it is closed. The app draws behind the system
 * bars, so Android does not make room for the keyboard: every screen with a field has to.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', e => setHeight(Math.max(1, Dimensions.get('window').height - e.endCoordinates.screenY)));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}

export const useKeyboardOpen = () => useKeyboardHeight() > 0;
