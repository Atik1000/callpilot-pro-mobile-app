export type MessageChannel = 'whatsapp' | 'sms';

export type MessageType = 'text' | 'image' | 'file' | 'system';

export type MessageDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'delivered'
  | 'read'
  | 'failed';

export interface Message {
  id: string;
  conversationId: string;

  sender: 'user' | 'contact' | 'system';

  channel: MessageChannel;
  type: MessageType;

  /** Bold heading inside a bubble (e.g. "Document request") */
  title?: string;
  content?: string;
  attachmentUri?: string;
  attachmentName?: string;
  attachmentKind?: 'photo' | 'document';
  /** Classified document type, e.g. "Right to Work". */
  documentType?: string;
  /** Hours in this message were captured and sent to Timesheets. */
  hoursCaptured?: boolean;

  timestamp: string;

  status?: MessageDeliveryStatus;
  isTemplate?: boolean;
  savedToATS?: boolean;
  /** Dot colour for system notices */
  systemTone?: 'success' | 'warning';
}

export interface Conversation {
  id: string;
  contactId: string;
  channel: MessageChannel;
  lastMessagePreview: string;
  lastMessageAt: string;
  unreadCount: number;
  /** Who sent the latest message ("You:" prefix when it was us). */
  lastSender?: 'user' | 'contact' | 'system';
  /** Latest message contains hours captured for Timesheets. */
  hoursCaptured?: boolean;
}
