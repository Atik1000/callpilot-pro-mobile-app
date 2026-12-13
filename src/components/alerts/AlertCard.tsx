import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppAlert } from '../../types';
import { colors, fontFamily, spacing } from '../../theme';
import { alertTone, AlertTone } from '../../utils/alertMeta';
import { AppButton } from '../ui/AppButton';
import { AppText } from '../ui/AppText';

interface AlertCardProps {
  alert: AppAlert;
  /** Opens the details; opening marks the alert read. */
  onPress?: () => void;
  onSend?: () => void;
  onDismiss?: () => void;
  /** EARLIER rows are faded. */
  faded?: boolean;
}

const TONE_COLOR: Record<AlertTone, string> = {
  mint: colors.mintText,
  blue: colors.aiBlue,
  amber: colors.amber,
  red: colors.red,
};

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const yesterday = new Date(today.getTime() - 86400000).toDateString() === d.toDateString();
  if (sameDay) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (yesterday) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * One line per alert (Fix list §6.1): coloured diamond · bold title · name ·
 * time · "View ›". No emoji or icons. Decisions that need approval keep
 * Send / Dismiss underneath.
 */
export function AlertCard({ alert, onPress, onSend, onDismiss, faded }: AlertCardProps) {
  const actioned = alert.status === 'actioned';
  const tone = TONE_COLOR[alert.tone ?? alertTone(alert.type)];
  const unread = !alert.isRead;

  return (
    <View style={[styles.wrap, faded && styles.faded]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${alert.title}${alert.name ? `, ${alert.name}` : ''}, ${timeLabel(alert.timestamp)}. View`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={[styles.diamond, { backgroundColor: tone }]} />
        <AppText numberOfLines={1} style={styles.line}>
          <AppText style={[styles.title, unread && styles.titleUnread]}>{alert.title}</AppText>
          {alert.name ? <AppText style={styles.meta}>{` · ${alert.name}`}</AppText> : null}
          <AppText style={styles.meta}>{` · ${timeLabel(alert.timestamp)}`}</AppText>
        </AppText>
        <AppText style={styles.view} color={colors.aiBlue}>
          View ›
        </AppText>
      </Pressable>

      {alert.requiresConfirmation && !actioned && onSend && onDismiss ? (
        <View style={styles.actions}>
          <AppButton label="Send" onPress={onSend} compact style={styles.action} />
          <AppButton label="Dismiss" onPress={onDismiss} variant="secondary" compact style={styles.action} />
        </View>
      ) : null}
      {actioned ? (
        <AppText variant="caption" style={styles.sent}>
          Approved · CallPilot is sending it
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  faded: {
    opacity: 0.55,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  pressed: {
    opacity: 0.6,
  },
  diamond: {
    width: 10,
    height: 10,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
    marginHorizontal: 2,
  },
  line: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
  },
  title: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
  },
  titleUnread: {
    fontFamily: fontFamily.extrabold,
  },
  meta: {
    fontFamily: fontFamily.medium,
    fontSize: 13.5,
  },
  view: {
    fontFamily: fontFamily.bold,
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingLeft: 24,
    paddingBottom: 12,
  },
  action: {
    flex: 1,
  },
  sent: {
    paddingLeft: 24,
    paddingBottom: 12,
  },
});
