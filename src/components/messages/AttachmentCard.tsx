import { Image } from 'expo-image';
import { FileText, Image as ImageIcon } from 'lucide-react-native';
import React from 'react';
import { Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { authHeaders, mediaUrl } from '../../services/api';
import { openPrivateFile } from '../../services/attachments';
import { Message } from '../../types';
import { colors, fontFamily, radius, spacing } from '../../theme';
import { formatClockTime } from '../../utils/formatTime';
import { isPdf } from '../../utils/messageMeta';
import { AppText } from '../ui/AppText';
import { HoursCapturedNote } from './HoursCapturedNote';

interface AttachmentCardProps {
  message: Message;
}

/**
 * Attachment inside a chat. Photos show a preview with the classified
 * document type tag ("Right to Work"); PDFs and other files show as a
 * document with a PDF/file icon, never as "Photo".
 */
export function AttachmentCard({ message }: AttachmentCardProps) {
  const outgoing = message.sender === 'user';
  const isPhoto = message.attachmentKind !== 'document';
  const pdf = !isPhoto && isPdf(message.attachmentName);
  const uri = message.attachmentUri;
  // Server attachments are private, origin-relative paths: fetched with auth headers.
  const isPrivate = Boolean(uri?.startsWith('/'));
  const open = uri
    ? () => {
        if (isPrivate) {
          void openPrivateFile(uri, message.attachmentName ?? 'attachment').catch((error: unknown) =>
            Alert.alert('Attachment', error instanceof Error ? error.message : 'The file could not be opened.'),
          );
        } else {
          void Linking.openURL(uri).catch(() => undefined);
        }
      }
    : undefined;
  const label = message.documentType ?? (isPhoto ? 'Photo' : pdf ? 'PDF document' : 'Document');

  return (
    <View style={[styles.wrap, outgoing ? styles.wrapOut : styles.wrapIn]}>
      <Pressable
        onPress={open}
        disabled={!open}
        accessibilityRole={open ? 'button' : undefined}
        accessibilityLabel={`${label}${message.attachmentName ? `, ${message.attachmentName}` : ''}`}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      >
        {isPhoto && message.attachmentUri ? (
          <View>
            <Image
              source={isPrivate ? { uri: mediaUrl(uri as string), headers: authHeaders() } : { uri }}
              style={styles.preview}
              contentFit="cover"
              transition={150}
              accessibilityIgnoresInvertColors
            />
            {message.documentType ? (
              <View style={styles.tag}>
                <AppText style={styles.tagText} color={colors.white}>
                  {message.documentType}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.fileRow}>
            <View style={styles.iconBox}>
              {isPhoto ? (
                <ImageIcon size={22} color={colors.aiBlue} />
              ) : (
                <>
                  <FileText size={22} color={pdf ? colors.red : colors.aiBlue} />
                  {pdf ? (
                    <AppText style={styles.pdfText} color={colors.red}>
                      PDF
                    </AppText>
                  ) : null}
                </>
              )}
            </View>
            <View style={styles.texts}>
              <AppText variant="cardTitle" numberOfLines={1}>
                {label}
              </AppText>
              {message.attachmentName ? (
                <AppText variant="supporting" numberOfLines={1}>
                  {message.attachmentName}
                </AppText>
              ) : null}
            </View>
          </View>
        )}
        {message.content?.trim() ? (
          <AppText variant="body" style={styles.caption}>
            {message.content.trim()}
          </AppText>
        ) : null}
        <AppText variant="caption" color={colors.textMuted} style={styles.time}>
          {formatClockTime(message.timestamp)}
        </AppText>
      </Pressable>
      {message.hoursCaptured ? <HoursCapturedNote routed={message.hoursRouted ?? true} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.md,
    maxWidth: '82%',
  },
  wrapOut: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  wrapIn: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  card: {
    backgroundColor: colors.lightGrey,
    borderRadius: radius.lg,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  pressed: {
    opacity: 0.7,
  },
  preview: {
    width: 220,
    height: 160,
    borderRadius: radius.md,
    backgroundColor: colors.line,
  },
  tag: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: colors.black,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  tagText: {
    fontFamily: fontFamily.bold,
    fontSize: 11.5,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xs,
  },
  iconBox: {
    width: 48,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pdfText: {
    fontFamily: fontFamily.extrabold,
    fontSize: 9,
    marginTop: 1,
  },
  texts: {
    gap: 2,
    flexShrink: 1,
  },
  caption: {
    paddingHorizontal: spacing.xs,
  },
  time: {
    alignSelf: 'flex-end',
    paddingHorizontal: spacing.xs,
  },
});
