import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, fontFamily } from '../../theme';
import { AppText } from '../ui/AppText';

/**
 * Under a message that reported hours (Fix list §4.4). "sent to Timesheets"
 * only when the server confirmed payroll forwarding (routed_to_payroll).
 */
export function HoursCapturedNote({ routed = true }: { routed?: boolean }) {
  const text = routed ? 'Hours captured · sent to Timesheets' : 'Hours captured';
  return (
    <View style={styles.row} accessibilityLabel={routed ? 'Hours captured and sent to Timesheets' : 'Hours captured'}>
      <Check size={13} color={colors.mintText} strokeWidth={3} />
      <AppText style={styles.text} color={colors.mintText}>
        {text}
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
