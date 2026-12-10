import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../../theme';
import { AppText } from '../ui/AppText';
import { PressableScale } from '../ui/motion';

interface CallControlButtonProps {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  active?: boolean;
}

/** Dark circular in-call control (Mute, Keypad, Speaker, Hold, Transfer, Note). */
export function CallControlButton({ icon, label, onPress, active = false }: CallControlButtonProps) {
  return (
    <View style={styles.wrapper}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        onPress={onPress}
        scaleTo={0.85}
        style={[styles.circle, active && styles.circleActive]}
      >
        {React.isValidElement<{ color?: string }>(icon)
          ? React.cloneElement(icon, { color: '#FFFFFF' })
          : icon}
      </PressableScale>
      <AppText variant="supporting" color={colors.textPrimary}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: spacing.sm,
    width: 84,
  },
  circle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.darkControl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleActive: {
    // Active (muted, speaker on, on hold): AI Blue, icon stays white.
    backgroundColor: colors.aiBlue,
  },
});
