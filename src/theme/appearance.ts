import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * White / Black appearance (New Features #21). Read synchronously at start
 * so every StyleSheet is built with the right colours; changing it reloads
 * the app once (the colours are fixed for a session).
 */
export type Appearance = 'white' | 'black';

const KEY = 'callpilot.appearance';

export function readAppearance(): Appearance {
  try {
    const value =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(KEY)
        : SecureStore.getItem(KEY);
    return value === 'black' ? 'black' : 'white';
  } catch {
    return 'white';
  }
}

export function writeAppearance(value: Appearance): void {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, value);
    else SecureStore.setItem(KEY, value);
  } catch {
    // Keep the current look if storage is unavailable.
  }
}
