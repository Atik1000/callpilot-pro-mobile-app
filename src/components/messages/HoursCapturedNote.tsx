import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, fontFamily } from '../../theme';
import { AppText } from '../ui/AppText';

/** "Hours captured · sent to Timesheets" under a message (Fix list §4.4). */
export function HoursCapturedNote() {
  return (
    <View style={styles.row} accessibilityLabel="Hours captured and sent to Timesheets">
      <Check size={13} color={colors.mintText} strokeWidth={3} />
      <AppText style={styles.text} color={colors.mintText}>
        Hours captured · sent to Timesheets
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  text: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
  },
});
