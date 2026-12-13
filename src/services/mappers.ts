import type { CallSearchResult, ConversationSummary, MAlert, MMessage } from './mobileApi';
import { callKindFrom } from '../utils/callKind';
import {
  atsStatusLabel,
  attachmentKindFor,
  displayName,
  documentNameFromFile,
  documentTypeLabel,
  mentionsHours,
} from '../utils/messageMeta';
import { alertDetail, alertTitle, alertTypeOf } from '../utils/alertMeta';
import {
  ATSActivity,
  ATSDocument,
  AppAlert,
  Call,
  Contact,
  ContactCategory,
  Conversation,
  Message,
  MessageChannel,
  MessageDeliveryStatus,
  Voicemail,
} from '../types';

/* ---------- raw API shapes (as returned by the CallPilot API) ---------- */

export interface ApiContact {
  uid: string;
  name: string;
  kind: string;
  phone: string;
  email?: string;
  ats_id?: string;
  status?: string;
  favourite?: boolean;
  skills?: string[];
  metadata?: { source?: string; company?: string; company_phone?: string; office_phone?: string };
  mobile?: string | null;
  office_phone?: string | null;
  company_phone?: string | null;
  is_internal?: boolean;
  is_staff?: boolean;
  created_at?: string;
  ats_url?: string;
  /** Mobile directory (M contacts/) additions. */
  display_name?: string;
  display_kind?: string;
  warning?: string;
  documents?: ApiDocument[];
  activity?: ApiActivity[];
}

export interface ApiDocument {
  uid: string;
  contact: string;
  document_type: string;
  filename?: string;
  status: string;
  received_at?: string;
  created_at?: string;
}

export interface ApiActivity {
  uid: string;
  kind: string;
  status?: string;
  payload?: {
    summary?: string;
    command?: string;
    transcript_excerpt?: string;
    [key: string]: unknown;
  };
  created_at?: string;
}

export interface ApiCall {
  uid: string;
  direction: 'inbound' | 'outbound' | string;
  number: string;
  status: string;
  started_at: string;
  duration: number;
  has_voicemail?: boolean;
  contact_uid?: string | null;
  contact?: ApiContact | null;
  /** Name the dashboard shows for the caller. */
  contact_name?: string | null;
  hangup_cause?: string;
  /** answered, missed, no_answer or voicemail, when the server sends it. */
  outcome?: string | null;
  /** "ai_screening" calls are made by the AI agent and are not listed. */
  source?: string | null;
  /** The other party is one of the business's own staff numbers. */
  is_internal?: boolean;
  /** How the call was answered: app, browser, forwarded_mobile, voicemail or blank. */
  answer_path?: string | null;
  /** Route taken after the app did not answer, when there was one. */
  fallback_path?: string | null;
}

const CALL_PATH_LABELS: Record<string, string> = {
  app: 'Answered in app',
  browser: 'Answered on computer',
  forwarded_mobile: 'Forwarded to mobile',
  voicemail: 'Voicemail',
};

/** Only known routes are shown; an unrecognised server value is never echoed. */
export function callPathLabel(answerPath?: string | null, fallbackPath?: string | null): string | undefined {
  return CALL_PATH_LABELS[answerPath ?? ''] ?? CALL_PATH_LABELS[fallbackPath ?? ''];
}

export interface ApiMessage {
  uid: string;
  contact?: string | null;
  to_number?: string;
  body: string;
  channel: string;
  direction: 'inbound' | 'outbound' | string;
  status: string;
  template?: string;
  attachments?: {
    filename?: string;
    url?: string;
    content_type?: string;
    mime_type?: string;
    document_type?: string | null;
    classification?: string | null;
  }[];
  /** Set by the server when hours in the message were sent to Timesheets. */
  hours_captured?: boolean;
  is_read?: boolean;
  created_at: string;
}

export interface ApiVoicemail {
  uid: string;
  contact_uid?: string | null;
  number?: string;
  from_number?: string;
  /** Field name used by the dashboard's voicemail feed. */
  from?: string;
  duration?: number;
  transcript?: string;
  read?: boolean;
  is_read?: boolean;
  created_at?: string;
}

export interface ApiAlert {
  uid: string;
  title: string;
  body: string;
  kind: string;
  read: boolean;
  action?: string;
  payload?: { contact_uid?: string; command?: string; [key: string]: unknown };
  resolved_at?: string | null;
  created_at: string;
}

/* --------------------------------- mappers -------------------------------- */

/**
 * The API returns ISO timestamps with microseconds and mixed suffixes
 * ("…41.564646+00:00" and "…48.821405Z"). Hermes (the phone's JS engine)
 * only reliably parses millisecond precision, and the mixed suffixes break
 * string-based sorting, so every timestamp is normalised here once.
 */
function toIso(value: string | null | undefined): string {
  if (!value) return new Date().toISOString();
  const date = new Date(value.replace(/\.(\d{3})\d+/, '.$1'));
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

function toCategory(kind: string | null | undefined, isStaff?: boolean): ContactCategory {
  if (isStaff) return 'staff';
  const k = (kind ?? '').toLowerCase();
  if (/^(staff|internal|employee|team|user|consultant)$/.test(k)) return 'staff';
  if (k === 'candidate') return 'candidate';
  if (k === 'supplier') return 'supplier';
  return 'client';
}

/** Mobile first; contacts with no mobile use the company / office number. */
function bestPhone(...numbers: (string | null | undefined)[]): string {
  return numbers.find((n) => typeof n === 'string' && n.trim())?.trim() ?? '';
}

export function mapContact(api: ApiContact): Contact {
  return {
    id: api.uid,
    // Display only (never written back to the ATS): "ABDULLAH AL-AZZAWI" -> "Abdullah Al-Azzawi".
    name: api.display_name || displayName(api.name),
    phone: bestPhone(api.mobile, api.phone, api.office_phone, api.company_phone, api.metadata?.office_phone, api.metadata?.company_phone),
    email: api.email || undefined,
    category: toCategory(api.kind, api.is_internal || api.is_staff),
    company: api.metadata?.company,
    jobTitle: api.skills?.[0],
    isFavourite: Boolean(api.favourite),
    atsId: api.ats_id || undefined,
    atsStatus: atsStatusLabel(api.status),
    lastContact: api.created_at ? toIso(api.created_at) : undefined,
    warning: api.warning || undefined,
    atsUrl: api.ats_url || undefined,
  };
}

/** Contact as returned by production `/contacts/` (dashboard phone page). */
export interface ApiOrgContact {
  id: number | string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  phone?: string | null;
  email?: string;
  company_name?: string;
  mobile?: string | null;
  office_phone?: string | null;
  company_phone?: string | null;
  is_internal?: boolean;
  origin?: string | null;
  external_id?: string | null;
  candidate_id?: string | null;
  status?: string;
  created_at?: string;
}

export function mapOrgContact(api: ApiOrgContact): Contact {
  const name =
    api.full_name ||
    [api.first_name, api.last_name].filter(Boolean).join(' ').trim() ||
    api.email ||
    api.phone ||
    'Unknown contact';
  return {
    id: String(api.id),
    name: displayName(name),
    phone: bestPhone(api.mobile, api.phone, api.office_phone, api.company_phone),
    email: api.email || undefined,
    category: toCategory(api.origin ?? (api.candidate_id ? 'candidate' : 'contact'), api.is_internal),
    company: api.company_name || undefined,
    isFavourite: false,
    atsId: api.candidate_id || api.external_id || undefined,
    atsStatus: atsStatusLabel(api.status),
    lastContact: api.created_at ? toIso(api.created_at) : undefined,
  };
}

const DOC_STATUS: Record<string, ATSDocument['status']> = {
  received: 'received',
  received_unverified: 'received',
  verified: 'working',
  working: 'working',
  requested: 'waiting',
  waiting: 'waiting',
};

function humanize(value: string): string {
  const cleaned = value.replace(/[._-]+/g, ' ').trim();
  return cleaned ? cleaned[0].toUpperCase() + cleaned.slice(1) : value;
}

export function mapDocument(api: ApiDocument): ATSDocument {
  return {
    id: api.uid,
    contactId: api.contact,
    // Classified type ("Right to Work"); never "received.jpg" / "unclassified-…".
    name: documentTypeLabel(api.document_type) ?? documentNameFromFile(api.filename),
    status: DOC_STATUS[api.status] ?? 'waiting',
  };
}

export function mapActivity(api: ApiActivity, contactId: string): ATSActivity {
  const kind = api.kind ?? '';
  const type: ATSActivity['type'] = kind.includes('call')
    ? 'call'
    : kind.includes('voicemail')
      ? 'voicemail'
      : kind.includes('message') || kind.includes('sms') || kind.includes('whatsapp')
        ? 'message'
        : 'note';
  return {
    id: api.uid,
    contactId,
    type,
    title: humanize(kind) || 'Activity',
    detail:
      api.payload?.summary ??
      api.payload?.transcript_excerpt ??
      (api.status ? humanize(api.status) : ''),
    timestamp: toIso(api.created_at),
  };
}

export function mapCall(api: ApiCall, missed: boolean): Call {
  return {
    id: api.uid,
    contactId: api.contact?.uid ?? api.contact_uid ?? undefined,
    contactName: api.contact_name || api.contact?.name || undefined,
    phoneNumber: api.number ?? '',
    direction: missed ? 'missed' : api.direction === 'inbound' ? 'incoming' : 'outgoing',
    channel: 'business',
    durationSeconds: api.duration ?? 0,
    timestamp: toIso(api.started_at),
    isRecorded: false, // recording metadata is not exposed per call yet
    hasVoicemail: Boolean(api.has_voicemail),
    pathLabel: callPathLabel(api.answer_path, api.fallback_path),
    kind: callKindFrom({
      direction: api.direction,
      outcome: api.outcome,
      status: api.status,
      durationSeconds: api.duration ?? 0,
      hasVoicemail: Boolean(api.has_voicemail),
      missed,
    }),
    isStaff: api.is_internal === true,
  };
}

/** Mobile call (M calls/): status missed/no_answer is a missed call. */
export function mapMobileCall(api: CallSearchResult): Call {
  const missed = api.direction === 'inbound' && (api.status === 'missed' || api.status === 'no_answer');
  const staff = api.contact?.is_staff === true;
  return {
    ...mapCall(
      {
        uid: api.uid,
        direction: api.direction,
        number: api.number,
        status: api.status,
        started_at: api.started_at,
        duration: api.duration_seconds ?? 0,
        contact_uid: staff ? null : api.contact_uid,
        contact: staff ? null : (api.contact as ApiContact | null),
        contact_name: api.contact_name,
        answer_path: api.answer_path,
        is_internal: staff,
      },
      missed,
    ),
    isRecorded: (api.recordings?.length ?? 0) > 0,
  };
}

export const MESSAGE_STATUS_PUBLIC: Record<string, MessageDeliveryStatus> = {
  queued: 'pending',
  sending: 'pending',
  // Alerts-only (observe) mode records the message without sending it.
  observed: 'pending',
  cancelled: 'failed',
  sent: 'sent',
  delivered: 'delivered',
  read: 'read',
  failed: 'failed',
  needs_review: 'failed',
};

function toChannel(channel: string): MessageChannel {
  return channel === 'whatsapp' ? 'whatsapp' : 'sms';
}

/** Conversation ids encode contact + channel so chats open with no history. */
export function conversationId(contactId: string, channel: MessageChannel): string {
  return `${contactId}__${channel}`;
}

/**
 * Messages from numbers with no ATS contact are keyed by the number itself
 * (the web dashboard shows these too). Such ids start with "+".
 */
export function isPhoneConversationKey(contactId: string): boolean {
  return contactId.startsWith('+');
}

export function parseConversationId(
  id: string,
): { contactId: string; channel: MessageChannel } {
  const [contactId, channel] = id.split('__');
  return { contactId, channel: channel === 'whatsapp' ? 'whatsapp' : 'sms' };
}

export function mapMessage(api: ApiMessage): Message | null {
  // Conversations are keyed by the ATS contact when there is one,
  // otherwise by the phone number — matching the web dashboard.
  const key = api.contact ?? api.to_number;
  if (!key) return null;
  const channel = toChannel(api.channel);
  const attachment = api.attachments?.[0];
  const kind = attachmentKindFor(attachment?.filename, attachment?.content_type ?? attachment?.mime_type);
  return {
    id: api.uid,
    conversationId: conversationId(key, channel),
    sender: api.direction === 'inbound' ? 'contact' : 'user',
    channel,
    type: attachment ? (kind === 'document' ? 'file' : 'image') : 'text',
    title: api.template === 'document_request' ? 'Document request' : undefined,
    content: api.body,
    attachmentName: attachment?.filename,
    attachmentUri: attachment?.url,
    attachmentKind: attachment ? kind : undefined,
    documentType: documentTypeLabel(attachment?.document_type ?? attachment?.classification),
    hoursCaptured:
      api.hours_captured ?? (api.direction === 'inbound' && mentionsHours(api.body)),
    timestamp: toIso(api.created_at),
    status:
      api.direction === 'inbound' ? undefined : (MESSAGE_STATUS_PUBLIC[api.status] ?? 'sent'),
    isTemplate: Boolean(api.template),
  };
}

/**
 * Mobile API message (guide section 9) in a server thread. Attachments use
 * the origin-relative private `download_url`; hours are "captured" when
 * classified and "routed" only when payroll forwarding is confirmed.
 */
export function mapMobileMessage(api: MMessage, threadId: string): Message {
  const channel = toChannel(api.channel);
  const attachment = api.attachments?.[0];
  const kind = attachmentKindFor(attachment?.filename, attachment?.content_type);
  const outbound = api.direction !== 'inbound';
  return {
    id: api.uid,
    conversationId: threadId,
    sender: outbound ? 'user' : 'contact',
    channel,
    type: attachment ? (kind === 'document' ? 'file' : 'image') : 'text',
    title: api.template === 'document_request' ? 'Document request' : undefined,
    content: api.body,
    attachmentName: attachment?.filename,
    attachmentUri: attachment?.download_url,
    attachmentKind: attachment ? kind : undefined,
    documentType: documentTypeLabel(api.processing?.category),
    hoursCaptured: Boolean(api.processing?.hours_captured),
    hoursRouted: Boolean(api.processing?.routed_to_payroll),
    timestamp: toIso(api.created_at),
    status: outbound ? (MESSAGE_STATUS_PUBLIC[api.status] ?? 'sent') : undefined,
    serverStatus: api.status,
    failureReason: api.failure_reason || undefined,
    isTemplate: Boolean(api.template),
  };
}

/** One server thread per number across WhatsApp and SMS (M conversations/). */
export function mapConversationSummary(api: ConversationSummary): Conversation {
  const id = api.conversation_number;
  const last = api.last_message ? mapMobileMessage(api.last_message, id) : null;
  return {
    id,
    contactId: api.contact_uid ?? (api.number || id),
    channel: last?.channel ?? (api.channels.includes('whatsapp') ? 'whatsapp' : 'sms'),
    lastMessagePreview: last ? messagePreview(last) : '',
    lastMessageAt: last?.timestamp ?? '',
    unreadCount: api.unread_count ?? 0,
    lastSender: api.preview_prefix ? 'user' : last?.sender,
    hoursCaptured: Boolean(last?.hoursCaptured),
    number: api.number,
    contactName: api.contact_name || undefined,
    contactKind: api.contact_kind || undefined,
    serverThread: true,
    channels: api.channels.map(toChannel),
  };
}

/** "Document · timesheet.pdf", "Photo · id.jpg" or the text. */
export function messagePreview(message: Message): string {
  if (message.type === 'image' || message.type === 'file') {
    const label = message.attachmentKind === 'document' ? 'Document' : 'Photo';
    const name = message.documentType ?? message.attachmentName ?? (label === 'Document' ? 'file' : 'attachment');
    return message.content?.trim() ? `${label} · ${name} · ${message.content.trim()}` : `${label} · ${name}`;
  }
  return message.content ?? '';
}

/**
 * One row per contact (Fix list §3.1): SMS and WhatsApp threads with the
 * same person merge; the row shows the latest message and its channel.
 */
export function mergeConversationsByContact(conversations: Conversation[]): Conversation[] {
  const byContact = new Map<string, Conversation>();
  for (const c of conversations) {
    const key = isPhoneConversationKey(c.contactId) ? c.contactId.replace(/[^\d+]/g, '') : c.contactId;
    const existing = byContact.get(key);
    if (!existing) {
      byContact.set(key, { ...c });
      continue;
    }
    const unread = existing.unreadCount + c.unreadCount;
    byContact.set(key, c.lastMessageAt > existing.lastMessageAt ? { ...c, unreadCount: unread } : { ...existing, unreadCount: unread });
  }
  return [...byContact.values()].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export function buildConversations(messages: Message[]): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const message of messages) {
    const existing = byId.get(message.conversationId);
    const preview = messagePreview(message);
    if (!existing || message.timestamp > existing.lastMessageAt) {
      byId.set(message.conversationId, {
        id: message.conversationId,
        contactId: parseConversationId(message.conversationId).contactId,
        channel: message.channel,
        lastMessagePreview: preview,
        lastMessageAt: message.timestamp,
        // The API has no per-message read flag yet: treat a conversation
        // whose latest message is inbound as unread.
        unreadCount: message.sender === 'contact' ? 1 : 0,
        lastSender: message.sender,
        hoursCaptured: Boolean(message.hoursCaptured),
      });
    }
  }
  return [...byId.values()].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
}

export function mapVoicemail(api: ApiVoicemail): Voicemail {
  return {
    id: api.uid,
    contactId: api.contact_uid ?? undefined,
    phoneNumber: api.number ?? api.from_number ?? api.from ?? '',
    durationSeconds: api.duration ?? 0,
    timestamp: toIso(api.created_at),
    transcript: api.transcript ?? 'Transcript not available yet.',
    savedToATS: Boolean(api.contact_uid),
    consultantNotified: Boolean(api.read ?? api.is_read),
  };
}

/** Mobile API alert (M alerts/): server colour, section and links. */
export function mapMobileAlert(api: MAlert): AppAlert {
  const type = alertTypeOf(api.kind, api.title);
  return {
    id: api.uid,
    kind: api.kind.includes('document') ? 'documents' : api.kind.includes('missed') ? 'missed-call' : 'shift-fill',
    type,
    title: alertTitle(type, api.title),
    description: alertDetail(type, api.body),
    timestamp: toIso(api.created_at),
    status: 'new',
    isRead: Boolean(api.read),
    requiresConfirmation: false,
    relatedContactId: api.contact_uid ?? undefined,
    relatedCallId: api.call_uid ?? undefined,
    tone: api.color,
    mobile: true,
  };
}

export function mapAlert(api: ApiAlert): AppAlert {
  const type = alertTypeOf(api.kind, api.title);
  const payload = api.payload ?? {};
  const rawName = [payload.contact_name, payload.name, payload.candidate_name, payload.client_name]
    .find((v): v is string => typeof v === 'string' && v.trim().length > 0);
  const needsDecision =
    !api.resolved_at && (api.kind.includes('voice') || Boolean(api.payload?.command));
  return {
    id: api.uid,
    kind:
      api.kind.includes('voice') || api.kind.includes('decision')
        ? 'ai-suggestion'
        : api.kind.includes('document')
          ? 'documents'
          : api.kind.includes('missed')
            ? 'missed-call'
            : api.kind.includes('order')
              ? 'client-order'
              : 'shift-fill',
    type,
    name: rawName ? displayName(rawName) : undefined,
    title: alertTitle(type, api.title),
    description: alertDetail(type, api.body),
    timestamp: toIso(api.created_at),
    status: api.resolved_at ? 'actioned' : 'new',
    isRead: Boolean(api.read),
    requiresConfirmation: needsDecision,
    relatedContactId: api.payload?.contact_uid,
  };
}
