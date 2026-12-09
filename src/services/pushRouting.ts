import { ApiError, apiRequest, tokenStore } from './api';
import { ApiMessage, conversationId, mapMessage } from './mappers';

/** Nonsecret identifiers from a CallPilot server push; never message text. */
export type PushData = Record<string, unknown>;

interface PushSource {
  notification: {
    request: {
      content: { data?: PushData | null };
      trigger?: unknown;
    };
  };
}

export const MESSAGES_URL = '/(tabs)/messages';
export const ALERTS_URL = '/(tabs)/alerts';

/**
 * A push shown by Android while the app was closed carries its FCM data on the
 * remote message; one presented by the app carries it on the content. Read both.
 */
export function pushDataOf(source: PushSource | { request: PushSource['notification']['request'] } | null | undefined): PushData {
  const request = source && ('notification' in source ? source.notification.request : source.request);
  if (!request) return {};
  const trigger = request.trigger as { remoteMessage?: { data?: PushData | null } } | null | undefined;
  return { ...(trigger?.remoteMessage?.data ?? {}), ...(request.content.data ?? {}) };
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function pushKind(data: PushData): 'message' | 'alert' | 'other' {
  const kind = text(data.kind);
  if (kind === 'callpilot_message') return 'message';
  if (kind === 'callpilot_alert') return 'alert';
  return 'other';
}

/**
 * Screen to open for a tapped notification, or null when it is not ours to open.
 * The push is only a pointer: the thread is resolved from authenticated server state.
 */
export async function resolvePushUrl(data: PushData): Promise<string | null> {
  const url = text(data.url);
  if (url.startsWith('/')) return url;
  const kind = pushKind(data);
  if (kind === 'other') return null;
  // A push for another business must not open this account's data.
  const organization = text(data.organization_uid);
  const current = tokenStore.getSession().organizationUid;
  if (organization && current && organization !== current) return null;
  if (kind === 'alert') return ALERTS_URL;
  const uid = text(data.message_uid);
  if (!uid) return MESSAGES_URL;
  try {
    const result = await apiRequest<{ message?: ApiMessage; conversation_number?: string }>(
      `/jigsaw/messages/${encodeURIComponent(uid)}/`,
    );
    const mapped = result.message ? mapMessage(result.message) : null;
    if (mapped) return `/chat/${encodeURIComponent(mapped.conversationId)}`;
    if (result.conversation_number) {
      const channel = result.message?.channel === 'whatsapp' ? 'whatsapp' : 'sms';
      return `/chat/${encodeURIComponent(conversationId(result.conversation_number, channel))}`;
    }
  } catch (error) {
    // Signed out or revoked: do not navigate into protected screens.
    if (error instanceof ApiError && [401, 403].includes(error.status)) return null;
  }
  return MESSAGES_URL;
}
