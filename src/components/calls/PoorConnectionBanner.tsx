import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useConnectionKind } from '../../hooks/useConnectionStatus';
import { useCallStore } from '../../store/callStore';
import { colors, fontFamily, spacing } from '../../theme';
import { AppText } from '../ui/AppText';

/**
 * Amber warning inside the In Call screen after ~4 s of poor quality
 * (latency, jitter, packet loss). Clears when quality recovers.
 */
export function PoorConnectionBanner() {
  const poor = useCallStore((s) => s.poorConnection);
  const kind = useConnectionKind();
  if (!poor) return null;
  // On Wi-Fi the phone may hand the call over to mobile data.
  const subtitle = kind === 'wifi' ? 'Call quality may drop · switching to 4G / 5G' : 'Call quality may drop';
  return (
    <Animated.View
      entering={FadeInUp.duration(250).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(200).reduceMotion(ReduceMotion.System)}
      style={styles.banner}
      accessibilityRole="alert"
      accessibilityLabel={`Poor Connection. ${subtitle}`}
    >
      <View style={styles.diamond} />
      <View style={styles.texts}>
        <AppText style={styles.title}>Poor Connection</AppText>
        <AppText style={styles.subtitle}>{subtitle}</AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.amber,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.background,
  },
  diamond: { width: 10, height: 10, backgroundColor: colors.amber, transform: [{ rotate: '45deg' }] },
  texts: { flex: 1, gap: 1 },
  title: { fontFamily: fontFamily.semibold, fontSize: 15, lineHeight: 20, color: colors.textPrimary },
  subtitle: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 17, color: colors.textPrimary },
});
