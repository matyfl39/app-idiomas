import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, Platform, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/**
 * Pushes its content up by the keyboard's height so a text box at the bottom
 * stays visible while typing. The app draws edge to edge on Android, where the
 * window no longer shrinks for the keyboard, so this works on both platforms.
 */
export function KeyboardAware({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // The bottom bar already leaves room for the phone's bottom inset.
  const padding = Math.max(0, height - insets.bottom);
  return <View style={[{ flex: 1, paddingBottom: padding }, style]}>{children}</View>;
}
