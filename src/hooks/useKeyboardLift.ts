import { useEffect } from 'react';
import { Keyboard } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isIOS } from '@/theme';

/**
 * How far content must rise to clear the open keyboard, on top of the bottom safe area it already keeps free.
 * Uses the keyboard's own height, so it works the same under a header and inside a Modal. (Reanimated's
 * useAnimatedKeyboard stays at 0 in an Android Modal, and KeyboardAvoidingView needs exact screen positions.)
 */
export function useKeyboardLift() {
  const { bottom } = useSafeAreaInsets();
  const lift = useSharedValue(0);

  useEffect(() => {
    // iOS reports the height including the bottom safe area, Android without it.
    const show = Keyboard.addListener(isIOS ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      lift.set(withTiming(Math.max(0, e.endCoordinates.height - (isIOS ? bottom : 0)), { duration: e.duration || 200 }));
    });
    const hide = Keyboard.addListener(isIOS ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      lift.set(withTiming(0, { duration: e.duration || 200 }));
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [bottom, lift]);

  return lift;
}
