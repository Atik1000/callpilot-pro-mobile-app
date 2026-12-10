import { ArrowDownLeft, ArrowUpRight, Phone } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Call, Contact } from '../../types';
import { colors, fontFamily } from '../../theme';
import { formatPhone } from '../../utils/formatPhone';
import { CallKind, callDetailLine, callKindOf } from '../../utils/callKind';
import { AppText } from '../ui/AppText';
import { Avatar } from '../ui/Avatar';

interface CallListItemProps {
  call: Call;
  contact?: Contact;
  onPress: () => void;
  onAddUnknown?: () => void;
  onCallBack?: () => void;
}

/** Contact type shown in the detail line; unknown callers show none. */
const TYPE_LABEL: Record<Contact['category'], string> = {
  candidate: 'Candidate',
  client: 'Client',
  supplier: 'Supplier',
  staff: 'Staff',
};

/** Colour is carried by the arrow only; all writing stays black. */
const KIND_ARROW: Record<CallKind, { Icon: typeof ArrowUpRight; color: string }> = {
  outgoing: { Icon: ArrowUpRight, color: colors.aiBlue },
  received: { Icon: ArrowDownLeft, color: colors.mint },
  voicemail: { Icon: ArrowDownLeft, color: colors.amber },
  missed: { Icon: ArrowDownLeft, color: colors.red },
  no_answer: { Icon: ArrowUpRight, color: colors.red },
};

function timeLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Call row: black avatar, black name, one-line detail ("Received · Candidate · 4:05")
 * with a small coloured arrow for the call type, time, and a call-back button.
 */
export function CallListItem({ call, contact, onPress, onCallBack }: CallListItemProps) {
  // A staff number is never shown under a candidate or client record.
  const linked = call.isStaff ? undefined : contact;
  const name = linked?.name || call.contactName;
  const title = name || formatPhone(call.phoneNumber);
  const kind = callKindOf(call);
  const { Icon, color } = KIND_ARROW[kind];
  const detail = callDetailLine(call, linked ? TYPE_LABEL[linked.category] : undefined);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${detail}`}
        onPress={onPress}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <Avatar name={name || '#'} size={44} />
        <View style={styles.texts}>
          <AppText variant="cardTitle" color={colors.black} numberOfLines={1}>
            {title}
          </AppText>
          <View style={styles.subRow}>
            <Icon size={15} color={color} strokeWidth={2.6} />
            <AppText
              variant="supporting"
              color={colors.black}
              numberOfLines={1}
              ellipsizeMode="tail"
              style={styles.sub}
            >
              {detail}
            </AppText>
          </View>
        </View>
      </Pressable>
      <AppText variant="caption" color={colors.black} style={styles.time}>
        {timeLabel(call.timestamp)}
      </AppText>
      {onCallBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Call ${title}`}
          onPress={onCallBack}
          hitSlop={8}
          style={({ pressed }) => [styles.callBack, pressed && styles.pressed]}
        >
          <Phone size={18} color={colors.aiBlue} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    opacity: 0.6,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sub: {
    flexShrink: 1,
  },
  time: {
    fontFamily: fontFamily.semibold,
  },
  callBack: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.aiBlueTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
