import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Contact, Conversation } from '../../types';
import { colors, fontFamily } from '../../theme';
import { formatPhone } from '../../utils/formatPhone';
import { formatListTime } from '../../utils/formatTime';
import { displayName } from '../../utils/messageMeta';
import { AppText } from '../ui/AppText';
import { Avatar } from '../ui/Avatar';

interface ConversationListItemProps {
  conversation: Conversation;
  contact?: Contact;
  onPress: () => void;
}

/**
 * One row per contact: avatar, name (bold + blue dot when unread), the
 * latest message with its channel ("WhatsApp · You: …"), time, and
 * "Hours captured" when the message reported hours.
 */
export function ConversationListItem({ conversation, contact, onPress }: ConversationListItemProps) {
  const isNumber = conversation.contactId.startsWith('+');
  const number = conversation.number || (isNumber ? conversation.contactId : '');
  const name = contact?.name
    ? displayName(contact.name)
    : conversation.contactName
      ? displayName(conversation.contactName)
      : number
        ? formatPhone(number)
        : 'Unknown';
  const preview = `${conversation.lastSender === 'user' ? 'You: ' : ''}${conversation.lastMessagePreview}`;
  const unread = conversation.unreadCount > 0;
  const whatsapp = conversation.channel === 'whatsapp';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Conversation with ${name}${unread ? `, ${conversation.unreadCount} unread` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {contact || conversation.contactName ? (
        <Avatar name={name} size={44} />
      ) : (
        <View style={styles.unknown}>
          <AppText style={styles.unknownText}>?</AppText>
        </View>
      )}
      <View style={styles.texts}>
        <View style={styles.topRow}>
          <AppText numberOfLines={1} style={[styles.name, unread && styles.nameUnread]}>
            {name}
          </AppText>
          <AppText style={unread ? styles.timeUnread : styles.time}>
            {formatListTime(conversation.lastMessageAt)}
          </AppText>
        </View>
        <View style={styles.bottomRow}>
          <AppText variant="supporting" numberOfLines={1} style={styles.preview}>
            <AppText style={styles.channel} color={whatsapp ? colors.mintText : colors.aiBlue}>
              {whatsapp ? 'WhatsApp' : 'SMS'}
            </AppText>
            {' · '}
            {preview}
          </AppText>
          {unread ? <View style={styles.dot} accessibilityElementsHidden /> : null}
        </View>
        {conversation.hoursCaptured ? (
          <AppText style={styles.hours} color={colors.mintText}>
            Hours captured
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  pressed: {
    opacity: 0.6,
  },
  unknown: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unknownText: {
    fontFamily: fontFamily.extrabold,
    fontSize: 15,
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: 15,
  },
  nameUnread: {
    fontFamily: fontFamily.extrabold,
  },
  time: {
    fontFamily: fontFamily.semibold,
    fontSize: 12,
  },
  timeUnread: {
    fontFamily: fontFamily.extrabold,
    fontSize: 12,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  preview: {
    flex: 1,
  },
  channel: {
    fontFamily: fontFamily.bold,
    fontSize: 12.5,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.aiBlue,
  },
  hours: {
    fontFamily: fontFamily.bold,
    fontSize: 12,
  },
});
