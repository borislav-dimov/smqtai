import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, TextInput, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardLift } from '@/hooks/useKeyboardLift';
import { space, useColors } from '@/theme';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  /** Extra bottom room, e.g. for the floating tab bar. */
  bottomInset?: number;
  contentStyle?: ViewStyle;
  footer?: ReactNode;
  /** Drawn behind the content, fixed (e.g. a header glow). */
  backdrop?: ReactNode;
};

/** Edge-to-edge screen with safe areas and keyboard-aware layout. */
export function ScreenContainer({ children, scroll = true, bottomInset = 0, contentStyle, footer, backdrop }: Props) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardLift();
  const aboveKeyboard = useAnimatedStyle(() => ({ paddingBottom: keyboard.get() }));
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ComponentRef<typeof View>>(null);
  const offset = useRef(0);
  // Last field focused on this screen; sheets keep their own focus events to themselves.
  const field = useRef<unknown>(null);
  // As the keyboard shrinks the scroll area to `height`, keeps the field being typed in visible.
  const revealInput = (height: number) => {
    const input = TextInput.State.currentlyFocusedInput();
    if (!content.current || !input || input !== field.current) return;
    input.measureLayout(content.current, (_x, y, _w, h) => {
      const target = y + h + space.lg - height;
      if (target > offset.current) scroller.current?.scrollTo({ y: target, animated: false });
    });
  };
  const padding = { paddingTop: insets.top + space.lg, paddingHorizontal: space.xl };

  return (
    <Animated.View
      onFocus={(e) => {
        field.current = e.target;
      }}
      style={[styles.flex, { backgroundColor: c.background }, aboveKeyboard]}
    >
      {backdrop}
      {scroll ? (
        <ScrollView
          ref={scroller}
          innerViewRef={content}
          onLayout={(e) => revealInput(e.nativeEvent.layout.height)}
          onScroll={(e) => {
            offset.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          style={styles.flex}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[padding, { paddingBottom: insets.bottom + space.xl + bottomInset }, contentStyle]}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, padding, contentStyle]}>{children}</View>
      )}
      {footer && <View style={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + space.lg, gap: space.sm }}>{footer}</View>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 } });
